import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';
import {
  createAdminSessionToken,
  getContactRateLimit,
  getLoginRateLimit,
  hasEnvAdminPassword,
  hashPassword,
  isValidEmail,
  needsAdminSetup,
  readStore,
  revokeToken,
  sanitizePlainText,
  verifyAdminPassword,
  verifyAdminSessionToken,
  writeStore,
  type ContactSubmission,
  type FaqEntry,
} from './serverAuth';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-2.5-flash';
const INBOX_BRIEFING_MODEL = 'gemini-helium';
const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';
const MAX_AUDIO_BYTES = 12 * 1024 * 1024;
const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/aac',
  'audio/flac',
]);

const defaultJsonParser = express.json({ limit: '1mb' });
const audioJsonParser = express.json({ limit: '20mb' });

app.use((req, res, next) => {
  if (req.path === '/api/ai/transcribe') {
    next();
    return;
  }
  defaultJsonParser(req, res, next);
});

let cachedAudioAi: GoogleGenAI | null = null;
let cachedAudioAiKey: string | null = null;

function getAudioGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured in server environment. Please check Settings > Secrets.');
    (err as Error & { statusCode?: number }).statusCode = 500;
    throw err;
  }
  if (!cachedAudioAi || cachedAudioAiKey !== apiKey) {
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedAudioAiKey = apiKey;
  }
  return cachedAudioAi;
}

function normalizeAudioMimeType(rawMime: unknown): string | null {
  if (typeof rawMime !== 'string') return null;
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (!ALLOWED_AUDIO_MIME_TYPES.has(base)) return null;
  if (base === 'audio/m4a' || base === 'audio/x-m4a') return 'audio/mp4';
  if (base === 'audio/x-wav') return 'audio/wav';
  if (base === 'audio/mp3') return 'audio/mpeg';
  return base;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured in server environment. Please check Settings > Secrets.');
    (err as Error & { statusCode?: number }).statusCode = 500;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getFriendlyGeminiError(error: unknown, modelName: string = GEMINI_MODEL): { status: number; message: string } {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const statusCode =
    typeof error === 'object' && error !== null && 'statusCode' in error
      ? Number((error as { statusCode?: number }).statusCode)
      : typeof error === 'object' && error !== null && 'status' in error
        ? Number((error as { status?: number }).status)
        : 500;

  if (statusCode === 403 || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'API key permission denied or invalid. Please check your key in Settings > Secrets.',
    };
  }
  if (statusCode === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Rate limit or quota reached for Gemini API. Please try again shortly or check your billing tier in Settings > Secrets.',
    };
  }
  if (statusCode === 404 || rawMessage.includes('NOT_FOUND')) {
    return {
      status: 404,
      message: `Model "${modelName}" was not found or is unavailable for this API key.`,
    };
  }
  return {
    status: statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    message: rawMessage || 'Failed to generate AI response.',
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', model: GEMINI_MODEL, transcribeModel: TRANSCRIBE_MODEL });
});

app.post('/api/ai/transcribe', audioJsonParser, async (req, res) => {
  try {
    const body = req.body ?? {};
    const rawAudio = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const mimeType = normalizeAudioMimeType(body.mimeType);
    const contextHint =
      typeof body.contextHint === 'string'
        ? sanitizePlainText(body.contextHint, 120)
        : '';

    if (!rawAudio) {
      res.status(400).json({ error: 'Audio recording data is required.' });
      return;
    }

    if (!mimeType) {
      res.status(400).json({ error: 'Unsupported audio format. Please record using your microphone (WebM, MP4, OGG, WAV, or MP3).' });
      return;
    }

    // Strip any accidental data URL prefix before validating base64 bytes.
    const base64Audio = rawAudio.includes(',') ? rawAudio.slice(rawAudio.indexOf(',') + 1).trim() : rawAudio;
    const base64Clean = base64Audio.replace(/\s+/g, '');
    if (!base64Clean || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64Clean)) {
      res.status(400).json({ error: 'Invalid base64 audio payload.' });
      return;
    }

    const decodedSize = Buffer.from(base64Clean, 'base64').byteLength;
    if (decodedSize < 128) {
      res.status(400).json({ error: 'Recording was too short. Please speak for at least one second and try again.' });
      return;
    }
    if (decodedSize > MAX_AUDIO_BYTES) {
      res.status(413).json({ error: 'Audio recording exceeds the 12 MB limit. Please record a shorter clip.' });
      return;
    }

    const instruction = contextHint
      ? `Transcribe this spoken audio accurately (${contextHint}). Output only the clean transcript with proper punctuation and capitalization, with no intro labels or commentary.`
      : 'Transcribe this spoken audio accurately. Output only the clean transcript with proper punctuation and capitalization, with no intro labels or commentary.';

    const audioAi = getAudioGeminiClient();
    const interaction = await audioAi.interactions.create({
      model: TRANSCRIBE_MODEL,
      input: [
        {
          type: 'audio',
          data: base64Clean,
          mime_type: mimeType,
        },
        {
          type: 'text',
          text: instruction,
        },
      ],
      store: false,
    });

    const transcript = typeof interaction.output_text === 'string' ? interaction.output_text.trim() : '';
    res.json({
      transcript,
      model: TRANSCRIBE_MODEL,
    });
  } catch (error) {
    const friendly = getFriendlyGeminiError(error, TRANSCRIBE_MODEL);
    res.status(friendly.status).json({ error: friendly.message });
  }
});

app.post('/api/ai/inbox-reply', async (req, res) => {
  try {
    const body = req.body ?? {};
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 120) : 'Customer';
    const channel = typeof body.channel === 'string' ? body.channel.trim().slice(0, 40) : 'Website Chat';
    const organizationName = typeof body.organizationName === 'string' ? body.organizationName.trim().slice(0, 120) : 'Our Business';
    const tone = typeof body.tone === 'string' ? body.tone.trim().slice(0, 40) : 'Warm & Professional';
    const messages = Array.isArray(body.messages) ? body.messages : [];

    if (messages.length === 0) {
      res.status(400).json({ error: 'At least one message is required to generate a reply.' });
      return;
    }

    const transcript = messages
      .slice(-12)
      .map((m: { sender?: string; text?: string }) => {
        const role = m.sender === 'customer' ? `${customerName} (Customer)` : 'Business Agent';
        const text = typeof m.text === 'string' ? m.text.slice(0, 1200) : '';
        return `${role}: ${text}`;
      })
      .join('\n');

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        `You are an expert customer success and sales AI agent representing "${organizationName}". ` +
        `Respond to the customer's latest message on ${channel}. ` +
        `Tone: ${tone}. ` +
        `Write a concise, polite, context-aware business reply (2-4 sentences) that directly answers their question and suggests a helpful next step (such as booking a demo, confirming an order, or offering pricing details). ` +
        `Also provide an estimated lead temperature ("Hot", "Warm", or "Cold") and a brief suggested CRM action in JSON format.`,
      input: `Conversation history:\n${transcript}\n\nGenerate the next business reply and lead assessment.`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: { type: 'string', description: 'The customer-facing reply message.' },
            leadScore: { type: 'string', enum: ['Hot', 'Warm', 'Cold'] },
            intent: { type: 'string', description: 'Short 2-4 word summary of customer intent.' },
            suggestedAction: { type: 'string', description: 'Recommended internal next step.' },
          },
          required: ['reply', 'leadScore', 'intent', 'suggestedAction'],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty response.' });
      return;
    }

    let parsed: { reply: string; leadScore: string; intent: string; suggestedAction: string };
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = {
        reply: rawText,
        leadScore: 'Warm',
        intent: 'General Inquiry',
        suggestedAction: 'Review and follow up in CRM',
      };
    }

    res.json({
      reply: parsed.reply,
      leadScore: parsed.leadScore,
      intent: parsed.intent,
      suggestedAction: parsed.suggestedAction,
      model: GEMINI_MODEL,
    });
  } catch (error) {
    const { status, message } = getFriendlyGeminiError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/inbox-thread-summary', async (req, res) => {
  try {
    const body = req.body ?? {};
    const organizationName =
      typeof body.organizationName === 'string'
        ? sanitizePlainText(body.organizationName, 120)
        : 'Our Business';
    const conversation =
      body.conversation && typeof body.conversation === 'object' ? body.conversation : null;

    if (!conversation || !Array.isArray(conversation.messages) || conversation.messages.length === 0) {
      res.status(400).json({ error: 'At least one message is required to summarize a conversation.' });
      return;
    }

    const customerName = sanitizePlainText(String(conversation.customerName ?? 'Customer'), 120);
    const company = sanitizePlainText(String(conversation.company ?? ''), 120);
    const channel = sanitizePlainText(String(conversation.channel ?? 'Website Chat'), 40);
    const currentScore = sanitizePlainText(String(conversation.leadScore ?? 'Warm'), 20);
    const linkedLead =
      body.linkedLead && typeof body.linkedLead === 'object' ? body.linkedLead : null;

    const transcript = conversation.messages
      .slice(-24)
      .map((m: { sender?: string; text?: string; timestamp?: string }) => {
        const role =
          m.sender === 'customer'
            ? `${customerName} (Customer)`
            : m.sender === 'ai'
              ? 'AI Agent'
              : 'Team Agent';
        const time = typeof m.timestamp === 'string' ? ` [${sanitizePlainText(m.timestamp, 24)}]` : '';
        const text = sanitizePlainText(String(m.text ?? ''), 1200);
        return `${role}${time}: ${text}`;
      })
      .join('\n');

    const leadContext = linkedLead
      ? `\nLinked CRM Lead: ${sanitizePlainText(String(linkedLead.name ?? ''), 120)} · Stage: ${sanitizePlainText(String(linkedLead.stage ?? ''), 40)} · Value: $${Number(linkedLead.value) || 0} · Score: ${sanitizePlainText(String(linkedLead.score ?? ''), 20)}`
      : '';

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: INBOX_BRIEFING_MODEL,
      system_instruction:
        `You are a senior customer operations and revenue analyst for "${organizationName}". ` +
        `Produce a crisp, factual interaction summary and handoff brief for the omnichannel ${channel} conversation below. ` +
        `Use ONLY facts present in the transcript and CRM metadata. Never invent quotes, promises, or pricing not mentioned. ` +
        `Keep bullets short, specific, and immediately useful for a sales or support teammate picking up the thread.`,
      input:
        `Customer: ${customerName}${company ? ` (${company})` : ''}\n` +
        `Channel: ${channel}\nCurrent Lead Score: ${currentScore}${leadContext}\n\n` +
        `Transcript:\n${transcript}\n\n` +
        `Return the structured JSON summary.`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: {
              type: 'string',
              description: '2-3 concise sentences capturing what the customer wants, what was answered, and current momentum.',
            },
            sentiment: {
              type: 'string',
              enum: ['Positive', 'Buying Ready', 'Neutral', 'Frustrated'],
            },
            intent: {
              type: 'string',
              description: 'Short 2-5 word label describing customer intent.',
            },
            keyPoints: {
              type: 'array',
              items: { type: 'string' },
              description: '2-4 factual takeaways from the conversation.',
            },
            openQuestions: {
              type: 'array',
              items: { type: 'string' },
              description: '0-3 unanswered customer questions or pending confirmations.',
            },
            nextSteps: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  detail: { type: 'string' },
                  priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                },
                required: ['title', 'detail', 'priority'],
              },
              description: '2-3 concrete recommended follow-up actions.',
            },
            recommendedLeadScore: {
              type: 'string',
              enum: ['Hot', 'Warm', 'Cold'],
            },
            suggestedReplyOpener: {
              type: 'string',
              description: 'Polite 1-2 sentence opening line an agent can paste directly into the reply box.',
            },
          },
          required: [
            'summary',
            'sentiment',
            'intent',
            'keyPoints',
            'openQuestions',
            'nextSteps',
            'recommendedLeadScore',
            'suggestedReplyOpener',
          ],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty conversation summary.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    const validSentiments = ['Positive', 'Buying Ready', 'Neutral', 'Frustrated'];
    const validScores = ['Hot', 'Warm', 'Cold'];

    res.json({
      summary: typeof parsed.summary === 'string' ? parsed.summary : '',
      sentiment: validSentiments.includes(parsed.sentiment) ? parsed.sentiment : 'Neutral',
      intent: typeof parsed.intent === 'string' ? parsed.intent : 'General Inquiry',
      keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints.slice(0, 4) : [],
      openQuestions: Array.isArray(parsed.openQuestions) ? parsed.openQuestions.slice(0, 3) : [],
      nextSteps: Array.isArray(parsed.nextSteps)
        ? parsed.nextSteps.slice(0, 3).map((step: { title?: string; detail?: string; priority?: string }) => ({
            title: typeof step.title === 'string' ? step.title : 'Follow up',
            detail: typeof step.detail === 'string' ? step.detail : '',
            priority:
              step.priority === 'High' || step.priority === 'Medium' || step.priority === 'Low'
                ? step.priority
                : 'Medium',
            completed: false,
          }))
        : [],
      recommendedLeadScore: validScores.includes(parsed.recommendedLeadScore)
        ? parsed.recommendedLeadScore
        : currentScore,
      suggestedReplyOpener:
        typeof parsed.suggestedReplyOpener === 'string' ? parsed.suggestedReplyOpener : '',
      generatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      model: INBOX_BRIEFING_MODEL,
    });
  } catch (error) {
    const { status, message } = getFriendlyGeminiError(error, INBOX_BRIEFING_MODEL);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/inbox-daily-briefing', async (req, res) => {
  try {
    const body = req.body ?? {};
    const organizationName =
      typeof body.organizationName === 'string'
        ? sanitizePlainText(body.organizationName, 120)
        : 'Our Business';
    const channelScope =
      typeof body.channelScope === 'string'
        ? sanitizePlainText(body.channelScope, 40)
        : 'All';
    const focusNote =
      typeof body.focusNote === 'string' ? sanitizePlainText(body.focusNote, 400) : '';
    const conversations = Array.isArray(body.conversations) ? body.conversations.slice(0, 20) : [];

    if (conversations.length === 0) {
      res.status(400).json({ error: 'No omnichannel conversations are available to brief yet.' });
      return;
    }

    const digestInput = conversations.map((c: Record<string, unknown>) => ({
      id: sanitizePlainText(String(c.id ?? ''), 80),
      customerName: sanitizePlainText(String(c.customerName ?? 'Customer'), 100),
      company: sanitizePlainText(String(c.company ?? ''), 100),
      channel: sanitizePlainText(String(c.channel ?? 'Website Chat'), 40),
      leadScore: sanitizePlainText(String(c.leadScore ?? 'Warm'), 20),
      unread: Boolean(c.unread),
      lastMessageTime: sanitizePlainText(String(c.lastMessageTime ?? ''), 40),
      suggestedAction: sanitizePlainText(String(c.suggestedAction ?? ''), 180),
      messageCount: Array.isArray(c.messages) ? c.messages.length : 0,
      recentMessages: Array.isArray(c.messages)
        ? c.messages.slice(-5).map((m: { sender?: string; text?: string }) => ({
            sender: sanitizePlainText(String(m.sender ?? 'customer'), 20),
            text: sanitizePlainText(String(m.text ?? ''), 320),
          }))
        : [],
    }));

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: INBOX_BRIEFING_MODEL,
      system_instruction:
        `You are an executive head of customer communications for "${organizationName}". ` +
        `Generate an automated daily briefing synthesizing all provided omnichannel inbox threads (${channelScope === 'All' ? 'Website Chat, WhatsApp, Facebook Messenger' : channelScope}). ` +
        `Cite ONLY real customers, conversation IDs, channels, and details found in the JSON payload. Never invent fake conversations or metrics. ` +
        `Prioritize Hot leads, unread threads, pricing/upgrade inquiries, and unanswered questions.`,
      input:
        `Daily inbox threads JSON (${conversations.length} conversations):\n${JSON.stringify(digestInput).slice(0, 7500)}\n` +
        (focusNote ? `\nTeam focus note:\n${focusNote}\n` : '') +
        `\nReturn a concise, executive-ready daily briefing JSON.`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: {
              type: 'string',
              description: 'Short crisp briefing headline (max 11 words).',
            },
            executiveSummary: {
              type: 'string',
              description: '2-3 sharp sentences summarizing today’s omnichannel volume, buyer temperature, and top priority.',
            },
            overallSentiment: {
              type: 'string',
              enum: ['Positive', 'Mixed', 'Urgent', 'Neutral'],
            },
            channelBreakdown: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  channel: {
                    type: 'string',
                    enum: ['Website Chat', 'WhatsApp', 'Facebook Messenger'],
                  },
                  threadCount: { type: 'integer' },
                  highlight: { type: 'string' },
                },
                required: ['channel', 'threadCount', 'highlight'],
              },
            },
            priorityThreads: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  conversationId: { type: 'string' },
                  customerName: { type: 'string' },
                  channel: {
                    type: 'string',
                    enum: ['Website Chat', 'WhatsApp', 'Facebook Messenger'],
                  },
                  urgency: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                  reason: { type: 'string' },
                  suggestedNextStep: { type: 'string' },
                },
                required: [
                  'conversationId',
                  'customerName',
                  'channel',
                  'urgency',
                  'reason',
                  'suggestedNextStep',
                ],
              },
            },
            keyThemes: {
              type: 'array',
              items: { type: 'string' },
              description: '2-4 recurring customer themes or objections.',
            },
            quickWins: {
              type: 'array',
              items: { type: 'string' },
              description: '2-3 fast actions the team can finish right now.',
            },
          },
          required: [
            'headline',
            'executiveSummary',
            'overallSentiment',
            'channelBreakdown',
            'priorityThreads',
            'keyThemes',
            'quickWins',
          ],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty daily inbox briefing.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    const validSentiments = ['Positive', 'Mixed', 'Urgent', 'Neutral'];
    const validChannels = ['Website Chat', 'WhatsApp', 'Facebook Messenger'];
    const convIds = new Set<string>(digestInput.map((d: { id: string }) => d.id));

    const priorityThreads = Array.isArray(parsed.priorityThreads)
      ? parsed.priorityThreads
          .filter(
            (p: { conversationId?: string }) =>
              typeof p.conversationId === 'string' && convIds.has(p.conversationId)
          )
          .slice(0, 4)
      : [];

    const now = new Date();
    const generatedDate = now.toISOString().slice(0, 10);

    res.json({
      headline:
        typeof parsed.headline === 'string' ? parsed.headline : 'Daily Omnichannel Inbox Briefing',
      executiveSummary:
        typeof parsed.executiveSummary === 'string' ? parsed.executiveSummary : '',
      overallSentiment: validSentiments.includes(parsed.overallSentiment)
        ? parsed.overallSentiment
        : 'Neutral',
      channelBreakdown: Array.isArray(parsed.channelBreakdown)
        ? parsed.channelBreakdown
            .filter((ch: { channel?: string }) => validChannels.includes(String(ch.channel)))
            .slice(0, 3)
        : [],
      priorityThreads,
      keyThemes: Array.isArray(parsed.keyThemes) ? parsed.keyThemes.slice(0, 4) : [],
      quickWins: Array.isArray(parsed.quickWins) ? parsed.quickWins.slice(0, 3) : [],
      channelScope,
      conversationCount: conversations.length,
      generatedDate,
      generatedAt: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      model: INBOX_BRIEFING_MODEL,
    });
  } catch (error) {
    const { status, message } = getFriendlyGeminiError(error, INBOX_BRIEFING_MODEL);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/pitch-coach/turn', async (req, res) => {
  try {
    const body = req.body ?? {};
    const organizationName =
      typeof body.organizationName === 'string'
        ? sanitizePlainText(body.organizationName, 120)
        : 'Business Automation Software';
    const scenario =
      typeof body.scenario === 'string'
        ? sanitizePlainText(body.scenario, 60)
        : 'Discovery Call';
    const difficulty =
      typeof body.difficulty === 'string'
        ? sanitizePlainText(body.difficulty, 60)
        : 'Skeptical Buyer';
    const goal =
      typeof body.goal === 'string' ? sanitizePlainText(body.goal, 240) : '';
    const repMessage =
      typeof body.repMessage === 'string' ? sanitizePlainText(body.repMessage, 1200) : '';
    const currentBuyIn =
      typeof body.currentBuyIn === 'number' && Number.isFinite(body.currentBuyIn)
        ? Math.max(0, Math.min(100, Math.round(body.currentBuyIn)))
        : 45;

    const leadObj =
      body.lead && typeof body.lead === 'object' ? (body.lead as Record<string, unknown>) : null;
    const prospectName = leadObj?.name
      ? sanitizePlainText(String(leadObj.name), 100)
      : 'Jordan Patel';
    const prospectCompany = leadObj?.company
      ? sanitizePlainText(String(leadObj.company), 120)
      : 'Northstar Ops';
    const prospectStage = leadObj?.stage
      ? sanitizePlainText(String(leadObj.stage), 60)
      : 'Discovery';
    const prospectScore = leadObj?.score
      ? sanitizePlainText(String(leadObj.score), 30)
      : 'Warm';
    const prospectValue = leadObj?.value ? sanitizePlainText(String(leadObj.value), 40) : '';
    const prospectNotes = leadObj?.notes
      ? sanitizePlainText(String(leadObj.notes), 500)
      : '';
    const prospectSource = leadObj?.source
      ? sanitizePlainText(String(leadObj.source), 60)
      : 'Inbound';

    const rawTranscript = Array.isArray(body.transcript) ? body.transcript.slice(-16) : [];
    const formattedTranscript = rawTranscript
      .map((entry: Record<string, unknown>) => {
        const speaker = entry.role === 'rep' ? 'Sales Rep' : `${prospectName} (Prospect)`;
        const text = sanitizePlainText(String(entry.text ?? ''), 600);
        return text ? `${speaker}: ${text}` : '';
      })
      .filter(Boolean)
      .join('\n');

    const isOpeningTurn = !repMessage;

    const personaToneGuide =
      difficulty === 'Warm & Curious'
        ? 'Be friendly, open-minded, and genuinely curious, though still ask practical business questions about rollout, team adoption, and ROI.'
        : difficulty === 'Tough Procurement'
          ? 'Be blunt, time-pressed, analytical, and skeptical of vague buzzwords. Push hard on total cost, security, switching risk, and measurable payback.'
          : 'Be busy, polite but guarded, and mildly skeptical. Raise realistic objections (time, budget, existing tools, or proof) until the rep earns trust with specific answers.';

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: INBOX_BRIEFING_MODEL,
      system_instruction:
        `You are simulating a live B2B phone call as "${prospectName}" from "${prospectCompany}" speaking with a sales rep from "${organizationName}". ` +
        `Scenario: ${scenario}. Buyer persona: ${difficulty}. ${personaToneGuide} ` +
        `Keep your spoken prospect reply natural, realistic, and concise (1 to 3 sentences — sound like a real human on a call, never like a chatbot or bullet list). ` +
        `Also act as an expert hidden sales coach evaluating the rep's latest line honestly (if present). ` +
        `Adjust buyInLevel (0-100) fairly based on how well the rep listened, addressed your concern, showed specific value, and respected your time.`,
      input:
        `Prospect CRM Context:\n` +
        `- Name: ${prospectName}\n` +
        `- Company: ${prospectCompany}\n` +
        `- Pipeline Stage: ${prospectStage}\n` +
        `- Lead Temperature: ${prospectScore}\n` +
        `- Deal Size: ${prospectValue || 'Not specified'}\n` +
        `- Source: ${prospectSource}\n` +
        (prospectNotes ? `- Notes: ${prospectNotes}\n` : '') +
        (goal ? `- Rep Call Objective: ${goal}\n` : '') +
        `- Current Buy-In Level: ${currentBuyIn}/100\n\n` +
        (formattedTranscript ? `Transcript so far:\n${formattedTranscript}\n\n` : '') +
        (isOpeningTurn
          ? `Start the simulated call right now with ${prospectName} picking up the phone and setting up the ${scenario} naturally. Because the rep has not spoken yet, set liveFeedback.score to 0, tone to "Opening", tip to one crisp opener cue, and objectionStatus to "Open".`
          : `Sales Rep just said:\n"${repMessage}"\n\nRespond IN CHARACTER as ${prospectName}, update mood/buyInLevel/objectionTag, score the rep's latest line from 1-10 in liveFeedback, and provide 2-3 short suggested response angles for the rep's next turn.`),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            prospectReply: {
              type: 'string',
              description: 'Natural 1-3 sentence spoken response from the prospect.',
            },
            mood: {
              type: 'string',
              enum: ['Interested', 'Neutral', 'Skeptical', 'Guarded', 'Convinced'],
            },
            buyInLevel: {
              type: 'integer',
              description: 'Updated prospect buy-in score from 0 to 100.',
            },
            objectionTag: {
              type: 'string',
              description:
                'Short 2-4 word label for the current focus or objection (e.g. Budget Pushback, Proof Needed, Timing Delay, Ready to Advance).',
            },
            liveFeedback: {
              type: 'object',
              properties: {
                score: {
                  type: 'integer',
                  description: '1-10 score for the rep line (0 on opening turn).',
                },
                tone: {
                  type: 'string',
                  description: '1-2 word label describing rep delivery (e.g. Consultative, Pushy, Vague, Crisp).',
                },
                tip: {
                  type: 'string',
                  description: 'One concise, actionable coaching tip (max 18 words).',
                },
                objectionStatus: {
                  type: 'string',
                  enum: ['Resolved', 'Open', 'Escalated'],
                },
              },
              required: ['score', 'tone', 'tip', 'objectionStatus'],
            },
            suggestedAngles: {
              type: 'array',
              items: { type: 'string' },
              description: '2-3 crisp short talking points the rep could say next (each max 16 words).',
            },
          },
          required: [
            'prospectReply',
            'mood',
            'buyInLevel',
            'objectionTag',
            'liveFeedback',
            'suggestedAngles',
          ],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty Sales Pitch Coach response.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    const validMoods = ['Interested', 'Neutral', 'Skeptical', 'Guarded', 'Convinced'];
    const validObjStatuses = ['Resolved', 'Open', 'Escalated'];

    res.json({
      prospectReply:
        typeof parsed.prospectReply === 'string' && parsed.prospectReply.trim()
          ? parsed.prospectReply.trim()
          : 'Hey, I have a few minutes before my next meeting—what did you want to walk through?',
      mood: validMoods.includes(parsed.mood) ? parsed.mood : 'Neutral',
      buyInLevel:
        typeof parsed.buyInLevel === 'number' && Number.isFinite(parsed.buyInLevel)
          ? Math.max(0, Math.min(100, Math.round(parsed.buyInLevel)))
          : currentBuyIn,
      objectionTag:
        typeof parsed.objectionTag === 'string' && parsed.objectionTag.trim()
          ? parsed.objectionTag.trim().slice(0, 40)
          : 'Open',
      liveFeedback: isOpeningTurn
        ? null
        : {
            score:
              typeof parsed.liveFeedback?.score === 'number' &&
              Number.isFinite(parsed.liveFeedback.score)
                ? Math.max(1, Math.min(10, Math.round(parsed.liveFeedback.score)))
                : 6,
            tone:
              typeof parsed.liveFeedback?.tone === 'string'
                ? parsed.liveFeedback.tone.slice(0, 32)
                : 'Balanced',
            tip:
              typeof parsed.liveFeedback?.tip === 'string'
                ? parsed.liveFeedback.tip
                : 'Tie your next point to a concrete metric or question.',
            objectionStatus: validObjStatuses.includes(parsed.liveFeedback?.objectionStatus)
              ? parsed.liveFeedback.objectionStatus
              : 'Open',
          },
      suggestedAngles: Array.isArray(parsed.suggestedAngles)
        ? parsed.suggestedAngles
            .filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
            .slice(0, 3)
        : [],
      model: INBOX_BRIEFING_MODEL,
    });
  } catch (error) {
    const { status, message } = getFriendlyGeminiError(error, INBOX_BRIEFING_MODEL);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/pitch-coach/scorecard', async (req, res) => {
  try {
    const body = req.body ?? {};
    const organizationName =
      typeof body.organizationName === 'string'
        ? sanitizePlainText(body.organizationName, 120)
        : 'Business Automation Software';
    const scenario =
      typeof body.scenario === 'string'
        ? sanitizePlainText(body.scenario, 60)
        : 'Discovery Call';
    const difficulty =
      typeof body.difficulty === 'string'
        ? sanitizePlainText(body.difficulty, 60)
        : 'Skeptical Buyer';
    const goal =
      typeof body.goal === 'string' ? sanitizePlainText(body.goal, 240) : '';
    const finalBuyIn =
      typeof body.buyInLevel === 'number' && Number.isFinite(body.buyInLevel)
        ? Math.max(0, Math.min(100, Math.round(body.buyInLevel)))
        : 50;

    const leadObj =
      body.lead && typeof body.lead === 'object' ? (body.lead as Record<string, unknown>) : null;
    const prospectName = leadObj?.name
      ? sanitizePlainText(String(leadObj.name), 100)
      : 'Prospect';
    const prospectCompany = leadObj?.company
      ? sanitizePlainText(String(leadObj.company), 120)
      : 'Target Company';
    const prospectValue = leadObj?.value ? sanitizePlainText(String(leadObj.value), 40) : '';

    const rawTranscript = Array.isArray(body.transcript) ? body.transcript.slice(-24) : [];
    const repTurns = rawTranscript.filter(
      (entry: Record<string, unknown>) => entry.role === 'rep' && String(entry.text ?? '').trim()
    );
    if (repTurns.length === 0) {
      res.status(400).json({
        error: 'Send at least one pitch response before ending and scoring the call.',
      });
      return;
    }

    const formattedTranscript = rawTranscript
      .map((entry: Record<string, unknown>) => {
        const speaker = entry.role === 'rep' ? 'Sales Rep' : `${prospectName} (Prospect)`;
        const text = sanitizePlainText(String(entry.text ?? ''), 600);
        return text ? `${speaker}: ${text}` : '';
      })
      .filter(Boolean)
      .join('\n');

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: INBOX_BRIEFING_MODEL,
      system_instruction:
        `You are an elite B2B VP of Sales reviewing a recorded roleplay call for "${organizationName}". ` +
        `Score the sales rep rigorously and fairly based ONLY on the transcript provided. Do not inflate scores for short or generic answers. ` +
        `Evaluate across exactly 5 dimensions: "Discovery & Listening", "Value Articulation", "Objection Handling", "Tone & Conciseness", and "Next-Step Close".`,
      input:
        `Call Metadata:\n` +
        `- Prospect: ${prospectName} at ${prospectCompany}\n` +
        `- Deal Size: ${prospectValue || 'Not specified'}\n` +
        `- Scenario: ${scenario}\n` +
        `- Buyer Difficulty: ${difficulty}\n` +
        `- Final Buy-In Level: ${finalBuyIn}/100\n` +
        (goal ? `- Rep Objective: ${goal}\n` : '') +
        `\nFull Call Transcript:\n${formattedTranscript}\n\n` +
        `Return the structured coaching scorecard JSON.`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            overallScore: { type: 'integer', description: 'Weighted overall call score 0-100.' },
            grade: { type: 'string', enum: ['A', 'B', 'C', 'D', 'F'] },
            outcome: {
              type: 'string',
              enum: ['Meeting Booked', 'Follow-Up Agreed', 'Needs Work', 'Lost Interest'],
            },
            summary: {
              type: 'string',
              description: '2-3 crisp executive coaching sentences summarizing call performance.',
            },
            dimensions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  category: { type: 'string' },
                  score: { type: 'integer', description: '0-100 score.' },
                  note: { type: 'string', description: '1 concise evidence-based coaching note.' },
                },
                required: ['category', 'score', 'note'],
              },
            },
            strengths: {
              type: 'array',
              items: { type: 'string' },
              description: '2-3 specific things the rep did well.',
            },
            improvements: {
              type: 'array',
              items: { type: 'string' },
              description: '2-3 concrete, prioritized coaching fixes.',
            },
            rewrittenBestLine: {
              type: 'string',
              description:
                'Take the rep’s weakest or most improvable moment and rewrite it into a crisp, high-converting spoken response.',
            },
            recommendedNextAction: {
              type: 'string',
              description: 'One concrete CRM follow-up step to take with this prospect next.',
            },
          },
          required: [
            'overallScore',
            'grade',
            'outcome',
            'summary',
            'dimensions',
            'strengths',
            'improvements',
            'rewrittenBestLine',
            'recommendedNextAction',
          ],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty coaching scorecard.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    const overallScore =
      typeof parsed.overallScore === 'number' && Number.isFinite(parsed.overallScore)
        ? Math.max(0, Math.min(100, Math.round(parsed.overallScore)))
        : 60;
    const validGrades = ['A', 'B', 'C', 'D', 'F'];
    const inferredGrade =
      overallScore >= 90
        ? 'A'
        : overallScore >= 80
          ? 'B'
          : overallScore >= 70
            ? 'C'
            : overallScore >= 60
              ? 'D'
              : 'F';
    const validOutcomes = ['Meeting Booked', 'Follow-Up Agreed', 'Needs Work', 'Lost Interest'];

    res.json({
      overallScore,
      grade: validGrades.includes(parsed.grade) ? parsed.grade : inferredGrade,
      outcome: validOutcomes.includes(parsed.outcome) ? parsed.outcome : 'Needs Work',
      summary: typeof parsed.summary === 'string' ? parsed.summary : '',
      dimensions: Array.isArray(parsed.dimensions)
        ? parsed.dimensions.slice(0, 5).map((d: Record<string, unknown>) => ({
            category: typeof d.category === 'string' ? d.category : 'Skill',
            score:
              typeof d.score === 'number' && Number.isFinite(d.score)
                ? Math.max(0, Math.min(100, Math.round(d.score)))
                : 60,
            note: typeof d.note === 'string' ? d.note : '',
          }))
        : [],
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 4) : [],
      improvements: Array.isArray(parsed.improvements) ? parsed.improvements.slice(0, 4) : [],
      rewrittenBestLine:
        typeof parsed.rewrittenBestLine === 'string' ? parsed.rewrittenBestLine : '',
      recommendedNextAction:
        typeof parsed.recommendedNextAction === 'string' ? parsed.recommendedNextAction : '',
      generatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      model: INBOX_BRIEFING_MODEL,
    });
  } catch (error) {
    const { status, message } = getFriendlyGeminiError(error, INBOX_BRIEFING_MODEL);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/lead-email-sequence', async (req, res) => {
  try {
    const body = req.body ?? {};
    const organizationName =
      typeof body.organizationName === 'string'
        ? sanitizePlainText(body.organizationName, 120)
        : 'Business Automation Software';
    const sequenceType =
      typeof body.sequenceType === 'string'
        ? sanitizePlainText(body.sequenceType, 60)
        : 'Follow-Up Sequence';
    const tone =
      typeof body.tone === 'string' ? sanitizePlainText(body.tone, 40) : 'Consultative';
    const stepCount =
      typeof body.stepCount === 'number' && (body.stepCount === 3 || body.stepCount === 4)
        ? body.stepCount
        : 3;

    const lead = body.lead && typeof body.lead === 'object' ? (body.lead as Record<string, unknown>) : null;
    if (!lead || !lead.name) {
      res.status(400).json({ error: 'Lead profile data is required to generate an email sequence.' });
      return;
    }

    const leadName = sanitizePlainText(String(lead.name), 100);
    const company = sanitizePlainText(String(lead.company ?? ''), 120);
    const stage = sanitizePlainText(String(lead.stage ?? 'New Lead'), 50);
    const score = sanitizePlainText(String(lead.score ?? 'Warm'), 30);
    const valueLabel = sanitizePlainText(String(lead.valueLabel ?? ''), 40);
    const source = sanitizePlainText(String(lead.source ?? 'Direct'), 50);
    const owner = sanitizePlainText(String(lead.owner ?? 'Our Team'), 80);
    const lastActivity = sanitizePlainText(String(lead.lastActivity ?? ''), 120);
    const notes = sanitizePlainText(String(lead.notes ?? ''), 1200);
    const tags = Array.isArray(lead.tags)
      ? lead.tags.map((t) => sanitizePlainText(String(t), 40)).filter(Boolean).slice(0, 8)
      : [];

    const recentMessages = Array.isArray(body.recentMessages)
      ? body.recentMessages.slice(-10).map((m: Record<string, unknown>) => ({
          sender: sanitizePlainText(String(m.sender ?? 'customer'), 20),
          channel: sanitizePlainText(String(m.channel ?? 'Chat'), 30),
          text: sanitizePlainText(String(m.text ?? ''), 300),
          timestamp: sanitizePlainText(String(m.timestamp ?? ''), 40),
        }))
      : [];

    const invoices = Array.isArray(body.invoices)
      ? body.invoices.slice(0, 5).map((inv: Record<string, unknown>) => ({
          invoiceNumber: sanitizePlainText(String(inv.invoiceNumber ?? ''), 40),
          status: sanitizePlainText(String(inv.status ?? ''), 30),
          dueDate: sanitizePlainText(String(inv.dueDate ?? ''), 30),
          totalLabel: sanitizePlainText(String(inv.totalLabel ?? ''), 40),
        }))
      : [];

    const appointments = Array.isArray(body.appointments)
      ? body.appointments.slice(0, 5).map((apt: Record<string, unknown>) => ({
          title: sanitizePlainText(String(apt.title ?? ''), 100),
          date: sanitizePlainText(String(apt.date ?? ''), 30),
          status: sanitizePlainText(String(apt.status ?? ''), 30),
        }))
      : [];

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: INBOX_BRIEFING_MODEL,
      system_instruction:
        `You are a senior B2B revenue copywriter writing a personalized ${stepCount}-step ${sequenceType} from "${owner}" at "${organizationName}". ` +
        `Tone: ${tone}. Write crisp, human, high-converting emails (60-120 words each) tailored directly to the prospect's real CRM notes, stage, inbox messages, invoices, and meetings. ` +
        `Never invent fake quotes, case studies, or facts not present in the payload. Never use spammy buzzwords like "just checking in" or "circle back". ` +
        `Each step should have a distinct angle advancing the deal from "${stage}" toward the next stage, with realistic day spacing (e.g. Day 1, Day 3, Day 7, Day 12).`,
      input:
        `CRM Lead Profile:\n` +
        `- Name: ${leadName}\n` +
        `- Company: ${company}\n` +
        `- Stage: ${stage}\n` +
        `- Temperature Score: ${score}\n` +
        `- Deal Value: ${valueLabel || 'Not specified'}\n` +
        `- Source: ${source}\n` +
        `- Last Activity: ${lastActivity || 'None'}\n` +
        (tags.length ? `- Tags: ${tags.join(', ')}\n` : '') +
        (notes ? `- CRM Notes:\n${notes}\n` : '') +
        (recentMessages.length
          ? `\nLinked Inbox Conversation History:\n${JSON.stringify(recentMessages)}\n`
          : '') +
        (invoices.length ? `\nLinked Invoices:\n${JSON.stringify(invoices)}\n` : '') +
        (appointments.length ? `\nLinked Meetings:\n${JSON.stringify(appointments)}\n` : '') +
        `\nGenerate a ${stepCount}-step ${sequenceType} JSON tailored precisely to this lead.`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            strategySummary: {
              type: 'string',
              description: '1-2 crisp sentences explaining the sequence arc and why it fits this lead stage and history.',
            },
            steps: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  stepNumber: { type: 'integer' },
                  dayOffset: { type: 'integer', description: 'Send day offset starting at 1.' },
                  timingLabel: { type: 'string', description: 'e.g. Day 1 — Immediate, Day 3 — Morning' },
                  goal: { type: 'string', description: 'Short purpose of this touchpoint (max 8 words).' },
                  subject: { type: 'string', description: 'Concise, curiosity-driven email subject line.' },
                  body: { type: 'string', description: 'Personalized plain-text email body with clean line breaks.' },
                  cta: { type: 'string', description: 'Low-friction single question CTA.' },
                },
                required: [
                  'stepNumber',
                  'dayOffset',
                  'timingLabel',
                  'goal',
                  'subject',
                  'body',
                  'cta',
                ],
              },
            },
          },
          required: ['strategySummary', 'steps'],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty email sequence.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    const steps = Array.isArray(parsed.steps)
      ? parsed.steps.slice(0, stepCount).map((s: Record<string, unknown>, idx: number) => ({
          stepNumber: idx + 1,
          dayOffset:
            typeof s.dayOffset === 'number' && Number.isFinite(s.dayOffset)
              ? Math.max(1, Math.round(s.dayOffset))
              : idx === 0
                ? 1
                : idx * 3 + 1,
          timingLabel:
            typeof s.timingLabel === 'string' && s.timingLabel.trim()
              ? s.timingLabel.trim()
              : `Day ${idx === 0 ? 1 : idx * 3 + 1}`,
          goal: typeof s.goal === 'string' ? s.goal.trim() : 'Advance conversation',
          subject: typeof s.subject === 'string' ? s.subject.trim() : `Quick thought for ${company || leadName}`,
          body: typeof s.body === 'string' ? s.body.trim() : '',
          cta: typeof s.cta === 'string' ? s.cta.trim() : '',
          completed: false,
        }))
      : [];

    if (steps.length === 0) {
      res.status(502).json({ error: 'Gemini did not return any sequence email steps.' });
      return;
    }

    res.json({
      sequenceType,
      tone,
      strategySummary:
        typeof parsed.strategySummary === 'string' ? parsed.strategySummary.trim() : '',
      steps,
      generatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      model: INBOX_BRIEFING_MODEL,
    });
  } catch (error) {
    const { status, message } = getFriendlyGeminiError(error, INBOX_BRIEFING_MODEL);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/invoice-reminder', async (req, res) => {
  try {
    const body = req.body ?? {};
    const organizationName =
      typeof body.organizationName === 'string'
        ? sanitizePlainText(body.organizationName, 120)
        : 'Business Automation Software';
    const tone =
      typeof body.tone === 'string' ? sanitizePlainText(body.tone, 50) : 'Polite & Friendly';
    const invoice =
      body.invoice && typeof body.invoice === 'object'
        ? (body.invoice as Record<string, unknown>)
        : null;

    if (!invoice || !invoice.invoiceNumber) {
      res.status(400).json({ error: 'Invoice details are required to generate a payment reminder.' });
      return;
    }

    const invoiceNumber = sanitizePlainText(String(invoice.invoiceNumber), 40);
    const clientName = sanitizePlainText(String(invoice.clientName ?? 'Client'), 120);
    const clientEmail = sanitizePlainText(String(invoice.clientEmail ?? ''), 120);
    const status = sanitizePlainText(String(invoice.status ?? 'Pending'), 30);
    const dueDate = sanitizePlainText(String(invoice.dueDate ?? ''), 30);
    const totalLabel = sanitizePlainText(String(invoice.totalLabel ?? ''), 40);
    const remindersSent =
      typeof invoice.remindersSent === 'number' && Number.isFinite(invoice.remindersSent)
        ? Math.max(0, Math.round(invoice.remindersSent))
        : 0;
    const daysRelative =
      typeof invoice.daysRelative === 'number' && Number.isFinite(invoice.daysRelative)
        ? Math.round(invoice.daysRelative)
        : 0;
    const lineItems = Array.isArray(invoice.items)
      ? invoice.items.slice(0, 8).map((item: Record<string, unknown>) => ({
          description: sanitizePlainText(String(item.description ?? ''), 120),
          quantity: typeof item.quantity === 'number' ? item.quantity : 1,
          lineTotalLabel: sanitizePlainText(String(item.lineTotalLabel ?? ''), 40),
        }))
      : [];

    const clientHistory =
      body.clientHistory && typeof body.clientHistory === 'object'
        ? (body.clientHistory as Record<string, unknown>)
        : null;
    const customNote =
      typeof body.customNote === 'string' ? sanitizePlainText(body.customNote, 300) : '';

    const paidInvoicesCount =
      clientHistory && typeof clientHistory.paidInvoicesCount === 'number'
        ? Math.max(0, Math.round(clientHistory.paidInvoicesCount))
        : 0;
    const overdueInvoicesCount =
      clientHistory && typeof clientHistory.overdueInvoicesCount === 'number'
        ? Math.max(0, Math.round(clientHistory.overdueInvoicesCount))
        : 0;
    const pendingInvoicesCount =
      clientHistory && typeof clientHistory.pendingInvoicesCount === 'number'
        ? Math.max(0, Math.round(clientHistory.pendingInvoicesCount))
        : 0;
    const totalPaidLabel =
      clientHistory && typeof clientHistory.totalPaidLabel === 'string'
        ? sanitizePlainText(clientHistory.totalPaidLabel, 40)
        : '';
    const openBalanceLabel =
      clientHistory && typeof clientHistory.openBalanceLabel === 'string'
        ? sanitizePlainText(clientHistory.openBalanceLabel, 40)
        : '';
    const relationshipTier =
      clientHistory && typeof clientHistory.relationshipTier === 'string'
        ? sanitizePlainText(clientHistory.relationshipTier, 60)
        : 'Standard Client';
    const recentInvoices =
      clientHistory && Array.isArray(clientHistory.recentInvoices)
        ? clientHistory.recentInvoices.slice(0, 5).map((item: Record<string, unknown>) => ({
            invoiceNumber: sanitizePlainText(String(item.invoiceNumber ?? ''), 40),
            status: sanitizePlainText(String(item.status ?? ''), 24),
            dueDate: sanitizePlainText(String(item.dueDate ?? ''), 24),
            totalLabel: sanitizePlainText(String(item.totalLabel ?? ''), 40),
          }))
        : [];
    const crmContext =
      clientHistory?.crmContext && typeof clientHistory.crmContext === 'object'
        ? (clientHistory.crmContext as Record<string, unknown>)
        : null;
    const recentInboxNote =
      clientHistory && typeof clientHistory.recentInboxNote === 'string'
        ? sanitizePlainText(clientHistory.recentInboxNote, 260)
        : '';
    const upcomingMeeting =
      clientHistory && typeof clientHistory.upcomingMeeting === 'string'
        ? sanitizePlainText(clientHistory.upcomingMeeting, 120)
        : '';

    const timingNote =
      daysRelative > 0
        ? `${daysRelative} day(s) overdue`
        : daysRelative === 0
          ? 'due today'
          : `due in ${Math.abs(daysRelative)} day(s)`;

    const historyLines = [
      `- Relationship Profile: ${relationshipTier}`,
      `- Billing Record: ${paidInvoicesCount} paid${totalPaidLabel ? ` (${totalPaidLabel} collected)` : ''}, ${pendingInvoicesCount} pending, ${overdueInvoicesCount} overdue${openBalanceLabel ? ` (${openBalanceLabel} open balance)` : ''}`,
      ...(recentInvoices.length > 0
        ? [`- Other Invoices: ${recentInvoices.map((r) => `${r.invoiceNumber} ${r.status} ${r.totalLabel} (due ${r.dueDate})`).join('; ')}`]
        : []),
      ...(crmContext
        ? [
            `- CRM Profile: Stage "${sanitizePlainText(String(crmContext.stage ?? ''), 40)}", Score "${sanitizePlainText(String(crmContext.score ?? ''), 20)}"${crmContext.notesSnippet ? `, Notes: "${sanitizePlainText(String(crmContext.notesSnippet), 220)}"` : ''}`,
          ]
        : []),
      ...(recentInboxNote ? [`- Recent Inbox Thread: "${recentInboxNote}"`] : []),
      ...(upcomingMeeting ? [`- Upcoming Meeting: ${upcomingMeeting}`] : []),
    ];

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: INBOX_BRIEFING_MODEL,
      system_instruction:
        `You are an experienced accounts receivable specialist writing on behalf of "${organizationName}". ` +
        `Write a crisp, effective payment follow-up email and short SMS/WhatsApp message in the requested "${tone}" tone. ` +
        `Tailor the email directly to BOTH the exact days overdue/until due AND the client's billing, CRM, and communication history (for example, acknowledging reliable past payments for loyal clients when being polite, or referencing repeat overdue patterns and prior reminders when being firm). ` +
        `Reference only facts present in the input. Never invent payment links, bank account details, late fees, or legal threats. ` +
        `Keep the email between 75 and 140 words with clean paragraph breaks and the SMS under 240 characters.`,
      input:
        `Invoice Follow-Up Details:\n` +
        `- Invoice Number: ${invoiceNumber}\n` +
        `- Client: ${clientName} (${clientEmail || 'no email on file'})\n` +
        `- Status: ${status} (${timingNote}, due date ${dueDate})\n` +
        `- Amount Due: ${totalLabel}\n` +
        `- Prior Reminders Sent: ${remindersSent}\n` +
        (lineItems.length ? `- Line Items: ${JSON.stringify(lineItems)}\n` : '') +
        `\nClient History Context:\n${historyLines.join('\n')}\n` +
        (customNote ? `\nAdditional User Instruction: ${customNote}\n` : '') +
        `\nGenerate a ready-to-send email reminder, a concise SMS/WhatsApp follow-up, a brief internal urgency note, one practical next step, and the recommendedTone ("Polite & Friendly", "Direct & Professional", or "Firm & Final Notice") with a 1-sentence escalationReason.`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            subject: { type: 'string', description: 'Clear email subject referencing the invoice number.' },
            body: { type: 'string', description: 'Ready-to-send plain-text email body with clean paragraph breaks.' },
            smsText: { type: 'string', description: 'Concise SMS or WhatsApp reminder under 240 characters.' },
            urgencyNote: { type: 'string', description: 'Brief 1-sentence internal guidance for the team.' },
            suggestedAction: { type: 'string', description: 'One concrete next step if unpaid after sending.' },
            recommendedTone: {
              type: 'string',
              enum: ['Polite & Friendly', 'Direct & Professional', 'Firm & Final Notice'],
              description: 'Best tone based on days overdue, prior reminders, and client payment history.',
            },
            escalationReason: {
              type: 'string',
              description: '1 concise sentence explaining the tone choice using days overdue and client history.',
            },
          },
          required: ['subject', 'body', 'smsText', 'urgencyNote', 'suggestedAction', 'recommendedTone', 'escalationReason'],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty invoice reminder draft.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    const validTones = ['Polite & Friendly', 'Direct & Professional', 'Firm & Final Notice'];
    res.json({
      subject: typeof parsed.subject === 'string' ? parsed.subject.trim() : `Payment reminder: ${invoiceNumber}`,
      body: typeof parsed.body === 'string' ? parsed.body.trim() : '',
      smsText: typeof parsed.smsText === 'string' ? parsed.smsText.trim() : '',
      urgencyNote: typeof parsed.urgencyNote === 'string' ? parsed.urgencyNote.trim() : '',
      suggestedAction: typeof parsed.suggestedAction === 'string' ? parsed.suggestedAction.trim() : '',
      recommendedTone:
        typeof parsed.recommendedTone === 'string' && validTones.includes(parsed.recommendedTone)
          ? parsed.recommendedTone
          : tone,
      escalationReason: typeof parsed.escalationReason === 'string' ? parsed.escalationReason.trim() : '',
      tone,
      generatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      model: INBOX_BRIEFING_MODEL,
    });
  } catch (error) {
    const { status, message } = getFriendlyGeminiError(error, INBOX_BRIEFING_MODEL);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/social-content', async (req, res) => {
  try {
    const body = req.body ?? {};
    const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 400) : '';
    const platform = typeof body.platform === 'string' ? body.platform.trim().slice(0, 40) : 'LinkedIn';
    const tone = typeof body.tone === 'string' ? body.tone.trim().slice(0, 50) : 'Authoritative & Helpful';
    const organizationName = typeof body.organizationName === 'string' ? body.organizationName.trim().slice(0, 120) : 'Our Company';
    const callToAction = typeof body.callToAction === 'string' ? body.callToAction.trim().slice(0, 140) : 'Book a quick walkthrough';

    if (!topic) {
      res.status(400).json({ error: 'Please enter a topic before generating content.' });
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        `You are a senior social media strategist writing for "${organizationName}". ` +
        `Create a ready-to-publish ${platform} post with a strong hook, crisp body paragraphs tailored to ${platform} conventions, and a clear CTA (${callToAction}). ` +
        `Tone: ${tone}. Avoid cliché hype words like "supercharge", "empower", or "unlock". Return clean JSON.`,
      input: `Topic: ${topic}\nPlatform: ${platform}\nTone: ${tone}\nCall to action: ${callToAction}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string', description: 'Short internal title for the scheduled post.' },
            caption: { type: 'string', description: 'Complete ready-to-post caption text with clean line breaks.' },
            hashtags: {
              type: 'array',
              items: { type: 'string' },
              description: '5 to 7 relevant hashtags starting with #.',
            },
            bestTime: { type: 'string', description: 'Suggested posting window, e.g., Tue 9:30 AM.' },
          },
          required: ['headline', 'caption', 'hashtags', 'bestTime'],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty response.' });
      return;
    }

    let parsed: { headline: string; caption: string; hashtags: string[]; bestTime: string };
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = {
        headline: topic.slice(0, 56),
        caption: rawText,
        hashtags: ['#BusinessAutomation', '#Operations', '#Growth'],
        bestTime: 'Thu 10:00 AM',
      };
    }

    res.json({
      headline: parsed.headline,
      caption: parsed.caption,
      hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags : [],
      bestTime: parsed.bestTime || 'Tue 9:30 AM',
      model: GEMINI_MODEL,
    });
  } catch (error) {
    const { status, message } = getFriendlyGeminiError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/social-campaign', async (req, res) => {
  try {
    const body = req.body ?? {};
    const productDescription =
      typeof body.productDescription === 'string' ? body.productDescription.trim().slice(0, 1200) : '';
    const organizationName =
      typeof body.organizationName === 'string' ? body.organizationName.trim().slice(0, 120) : 'Our Company';
    const tone =
      typeof body.tone === 'string' ? body.tone.trim().slice(0, 60) : 'Authoritative & Helpful';
    const goal =
      typeof body.goal === 'string' ? body.goal.trim().slice(0, 60) : 'Lead Generation';
    const rawPlatforms: unknown[] = Array.isArray(body.platforms) ? body.platforms : [];
    const allowedPlatforms = ['LinkedIn', 'Facebook', 'Instagram'];
    const platforms = rawPlatforms
      .filter((p): p is string => typeof p === 'string' && allowedPlatforms.includes(p));
    const targetPlatforms = platforms.length > 0 ? platforms : allowedPlatforms;

    const requestedDays = Number(body.days);
    const totalDays = Number.isFinite(requestedDays)
      ? Math.min(30, Math.max(7, Math.round(requestedDays)))
      : 30;

    if (!productDescription) {
      res.status(400).json({ error: 'Please describe your product or offer before generating a campaign.' });
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        `You are a senior growth marketing strategist creating a complete ${totalDays}-day multi-platform social media campaign calendar for "${organizationName}". ` +
        `Rotate evenly across ONLY these platforms: ${targetPlatforms.join(', ')}. ` +
        `Primary campaign goal: ${goal}. Tone: ${tone}. ` +
        `Plan a cohesive arc across 4 weeks (Week 1: awareness & pain points, Week 2: education & product proof, Week 3: objections & case examples, Week 4: conversion & urgency). ` +
        `Avoid cliché hype words like "supercharge", "empower", or "unlock". ` +
        `Produce EXACTLY ${totalDays} posts with sequential dayOffset values from 1 to ${totalDays}. ` +
        `Keep each caption concise, natural, and ready to publish (2-3 sharp sentences tailored to that platform), with 3-4 relevant hashtags starting with #. ` +
        `Use realistic posting times formatted like "09:30 AM", "11:00 AM", "01:30 PM", "03:00 PM", or "04:30 PM". Return strict JSON.`,
      input:
        `Product / Offer Description:\n${productDescription}\n\n` +
        `Platforms: ${targetPlatforms.join(', ')}\nGoal: ${goal}\nTone: ${tone}\nDays: ${totalDays}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            campaignTitle: {
              type: 'string',
              description: 'Short, descriptive name for the 30-day campaign.',
            },
            strategySummary: {
              type: 'string',
              description: 'Concise 2-sentence overview of the messaging arc and platform mix.',
            },
            posts: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  dayOffset: {
                    type: 'integer',
                    description: 'Sequential day number starting at 1 up to 30.',
                  },
                  platform: {
                    type: 'string',
                    enum: ['LinkedIn', 'Facebook', 'Instagram'],
                  },
                  pillar: {
                    type: 'string',
                    description: 'Short 2-word content pillar such as Pain Point, How-To, Proof, FAQ, or Offer.',
                  },
                  headline: {
                    type: 'string',
                    description: 'Short internal calendar title (4-8 words).',
                  },
                  caption: {
                    type: 'string',
                    description: 'Concise ready-to-post caption (2-3 crisp sentences).',
                  },
                  hashtags: {
                    type: 'array',
                    items: { type: 'string' },
                    description: '3 to 4 relevant hashtags starting with #.',
                  },
                  scheduledTime: {
                    type: 'string',
                    description: 'Formatted time such as 09:30 AM or 02:15 PM.',
                  },
                },
                required: ['dayOffset', 'platform', 'pillar', 'headline', 'caption', 'hashtags', 'scheduledTime'],
              },
            },
          },
          required: ['campaignTitle', 'strategySummary', 'posts'],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty campaign calendar.' });
      return;
    }

    const parsed = JSON.parse(rawText) as {
      campaignTitle?: string;
      strategySummary?: string;
      posts?: Array<{
        dayOffset?: number;
        platform?: string;
        pillar?: string;
        headline?: string;
        caption?: string;
        hashtags?: string[];
        scheduledTime?: string;
      }>;
    };

    const normalizedPosts = (Array.isArray(parsed.posts) ? parsed.posts : [])
      .slice(0, totalDays)
      .map((item, idx) => {
        const chosenPlatform =
          typeof item.platform === 'string' && targetPlatforms.includes(item.platform)
            ? item.platform
            : targetPlatforms[idx % targetPlatforms.length];
        return {
          dayOffset: Math.min(totalDays, Math.max(1, Number(item.dayOffset) || idx + 1)),
          platform: chosenPlatform,
          pillar: typeof item.pillar === 'string' && item.pillar.trim() ? item.pillar.trim() : 'Campaign',
          headline:
            typeof item.headline === 'string' && item.headline.trim()
              ? item.headline.trim()
              : `Day ${idx + 1} ${chosenPlatform} Post`,
          caption: typeof item.caption === 'string' ? item.caption.trim() : '',
          hashtags: Array.isArray(item.hashtags)
            ? item.hashtags
                .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
                .map((h) => (h.startsWith('#') ? h.trim() : `#${h.trim()}`))
            : [],
          scheduledTime:
            typeof item.scheduledTime === 'string' && item.scheduledTime.trim()
              ? item.scheduledTime.trim()
              : '09:30 AM',
        };
      });

    if (normalizedPosts.length === 0) {
      res.status(502).json({ error: 'Gemini did not return any campaign posts. Please try again.' });
      return;
    }

    res.json({
      campaignTitle:
        typeof parsed.campaignTitle === 'string' && parsed.campaignTitle.trim()
          ? parsed.campaignTitle.trim()
          : `${totalDays}-Day Social Campaign`,
      strategySummary:
        typeof parsed.strategySummary === 'string' && parsed.strategySummary.trim()
          ? parsed.strategySummary.trim()
          : `Multi-platform schedule across ${targetPlatforms.join(', ')}.`,
      posts: normalizedPosts,
      model: GEMINI_MODEL,
    });
  } catch (error) {
    const { status, message } = getFriendlyGeminiError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/generate-workflow', async (req, res) => {
  try {
    const body = req.body ?? {};
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 800) : '';
    const organizationName = typeof body.organizationName === 'string' ? body.organizationName.trim().slice(0, 120) : 'Our Business';
    const includeBranching = typeof body.includeBranching === 'boolean' ? body.includeBranching : true;
    const categoryHint = typeof body.categoryHint === 'string' ? body.categoryHint.trim().slice(0, 60) : '';

    if (!prompt) {
      res.status(400).json({ error: 'Please describe the workflow you want to build.' });
      return;
    }

    const branchingRule = includeBranching
      ? `Include at least one "condition" step with concrete yesBranch and noBranch arrays of 1-2 action steps each so the user gets real Yes/No routing logic.`
      : `Produce a clean sequential trigger-to-action automation without branching condition nodes (leave yesBranch and noBranch omitted).`;

    const categoryRule =
      categoryHint && categoryHint !== 'Auto-detect'
        ? `Set category to "${categoryHint}".`
        : `Choose the most appropriate category (e.g., Lead Capture, Billing, Scheduling, Support, Revenue Recovery).`;

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        `You are an automation architect designing workflows for "${organizationName}". ` +
        `Given a plain-English business automation request, output a structured workflow JSON with: ` +
        `name (concise title), category (${categoryRule}), ` +
        `description (1 sentence), hoursSavedPerRun (number between 0.05 and 1.0), estimatedRevenueImpact (integer USD between 500 and 15000), ` +
        `and steps (3 to 5 sequential steps starting with a "trigger"). ${branchingRule}`,
      input: `Build a business automation workflow for: ${prompt}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            category: { type: 'string' },
            description: { type: 'string' },
            hoursSavedPerRun: { type: 'number' },
            estimatedRevenueImpact: { type: 'number' },
            steps: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  type: { type: 'string', enum: ['trigger', 'condition', 'action'] },
                  category: { type: 'string' },
                  title: { type: 'string' },
                  description: { type: 'string' },
                  configSummary: { type: 'string' },
                  yesBranch: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        type: { type: 'string', enum: ['action', 'condition'] },
                        category: { type: 'string' },
                        title: { type: 'string' },
                        description: { type: 'string' },
                        configSummary: { type: 'string' },
                      },
                      required: ['type', 'category', 'title', 'description', 'configSummary'],
                    },
                  },
                  noBranch: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        type: { type: 'string', enum: ['action', 'condition'] },
                        category: { type: 'string' },
                        title: { type: 'string' },
                        description: { type: 'string' },
                        configSummary: { type: 'string' },
                      },
                      required: ['type', 'category', 'title', 'description', 'configSummary'],
                    },
                  },
                },
                required: ['type', 'category', 'title', 'description', 'configSummary'],
              },
            },
          },
          required: ['name', 'category', 'description', 'hoursSavedPerRun', 'estimatedRevenueImpact', 'steps'],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty workflow response.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    res.json({ workflow: parsed, model: GEMINI_MODEL });
  } catch (error) {
    const { status, message } = getFriendlyGeminiError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/crm-assist', async (req, res) => {
  try {
    const body = req.body ?? {};
    const lead = body.lead ?? {};
    const organizationName = typeof body.organizationName === 'string' ? body.organizationName.trim().slice(0, 120) : 'Our Business';
    const channel = typeof body.channel === 'string' ? body.channel.trim().slice(0, 40) : 'Email';

    if (!lead || typeof lead.name !== 'string' || !lead.name.trim()) {
      res.status(400).json({ error: 'Lead details are required.' });
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        `You are a senior revenue operations advisor for "${organizationName}". ` +
        `Analyze the CRM lead and produce an objective lead temperature score ("Hot", "Warm", or "Cold"), ` +
        `a concise 2-sentence reasoning citing concrete signals from the deal value, stage, source, and notes, ` +
        `a recommended pipeline stage, and a tailored follow-up ${channel} outreach draft (subject line + body, no generic hype words).`,
      input:
        `Lead Name: ${String(lead.name).slice(0, 120)}\n` +
        `Company: ${String(lead.company ?? '').slice(0, 120)}\n` +
        `Stage: ${String(lead.stage ?? '').slice(0, 60)}\n` +
        `Deal Value: $${Number(lead.value) || 0}\n` +
        `Source: ${String(lead.source ?? '').slice(0, 60)}\n` +
        `Last Activity: ${String(lead.lastActivity ?? '').slice(0, 60)}\n` +
        `Notes: ${String(lead.notes ?? 'No notes yet').slice(0, 1200)}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            score: { type: 'string', enum: ['Hot', 'Warm', 'Cold'] },
            reasoning: { type: 'string', description: 'Concise 2-sentence scoring explanation.' },
            recommendedStage: {
              type: 'string',
              enum: ['New Lead', 'Contacted', 'Proposal Sent', 'Closed Won'],
            },
            outreachSubject: { type: 'string', description: 'Short subject line (or opening hook for WhatsApp).' },
            outreachMessage: { type: 'string', description: 'Personalized ready-to-send follow-up draft.' },
          },
          required: ['score', 'reasoning', 'recommendedStage', 'outreachSubject', 'outreachMessage'],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty CRM analysis.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    res.json({ ...parsed, model: GEMINI_MODEL });
  } catch (error) {
    const { status, message } = getFriendlyGeminiError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/email-proposal', async (req, res) => {
  try {
    const body = req.body ?? {};
    const organizationName =
      typeof body.organizationName === 'string' ? body.organizationName.trim().slice(0, 120) : 'Our Business';
    const offerSummary =
      typeof body.offerSummary === 'string' ? body.offerSummary.trim().slice(0, 800) : '';
    const painPoint =
      typeof body.painPoint === 'string' ? body.painPoint.trim().slice(0, 500) : '';
    const targetAudience =
      typeof body.targetAudience === 'string' ? body.targetAudience.trim().slice(0, 200) : 'Growing SMB teams';
    const proposalType =
      typeof body.proposalType === 'string' ? body.proposalType.trim().slice(0, 60) : 'Discovery Call Pitch';
    const tone =
      typeof body.tone === 'string' ? body.tone.trim().slice(0, 60) : 'Consultative';
    const useMergeTags = Boolean(body.useMergeTags);
    const targetLead = body.targetLead && typeof body.targetLead === 'object' ? body.targetLead : null;

    if (!offerSummary) {
      res.status(400).json({ error: 'Please describe your proposal or offer before generating an email.' });
      return;
    }

    const personalizationInstruction = useMergeTags
      ? `Create a REUSABLE cold email outreach template using clean merge tags like {{FirstName}}, {{Company}}, and {{DealValue}} where appropriate.`
      : targetLead
        ? `Personalize the cold proposal directly for this CRM prospect:\n` +
          `Name: ${String(targetLead.name ?? '').slice(0, 120)}\n` +
          `Company: ${String(targetLead.company ?? '').slice(0, 120)}\n` +
          `Deal Value: $${Number(targetLead.value) || 0}\n` +
          `Stage: ${String(targetLead.stage ?? '').slice(0, 60)}\n` +
          `Notes: ${String(targetLead.notes ?? '').slice(0, 600)}`
        : `Write for target audience: ${targetAudience}.`;

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        `You are a senior B2B sales strategist writing cold outreach proposals for "${organizationName}". ` +
        `Proposal format: ${proposalType}. Tone: ${tone}. ` +
        `${personalizationInstruction} ` +
        `Write crisp, credible, non-spammy cold proposal emails under 170 words for the main body with a low-friction CTA. ` +
        `Avoid cliché hype words like "supercharge", "empower", "unlock", "game-changer", or "skyrocket". Return strict JSON.`,
      input:
        `Offer / Proposal Summary:\n${offerSummary}\n\n` +
        `Primary Prospect Pain Point:\n${painPoint || 'Too much manual admin work and slow follow-ups'}\n\n` +
        `Generate 3 subject line options, inbox preview text, the main cold proposal email body, 3 crisp value/ROI bullets, and a short Day-3 follow-up email.`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            subjectLines: {
              type: 'array',
              items: { type: 'string' },
              description: '3 concise, non-clickbait subject lines.',
            },
            previewText: {
              type: 'string',
              description: 'Short 1-sentence email inbox preview snippet.',
            },
            body: {
              type: 'string',
              description: 'Complete ready-to-send cold proposal email body with clean paragraph breaks.',
            },
            valuePoints: {
              type: 'array',
              items: { type: 'string' },
              description: '3 concise outcome/deliverable bullets.',
            },
            followUpSubject: {
              type: 'string',
              description: 'Short subject line for the Day-3 follow-up.',
            },
            followUpBody: {
              type: 'string',
              description: 'Polite 3-4 sentence follow-up email.',
            },
          },
          required: ['subjectLines', 'previewText', 'body', 'valuePoints', 'followUpSubject', 'followUpBody'],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty email proposal.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    res.json({
      subjectLines: Array.isArray(parsed.subjectLines) ? parsed.subjectLines.slice(0, 3) : [],
      previewText: typeof parsed.previewText === 'string' ? parsed.previewText : '',
      body: typeof parsed.body === 'string' ? parsed.body : '',
      valuePoints: Array.isArray(parsed.valuePoints) ? parsed.valuePoints.slice(0, 4) : [],
      followUpSubject: typeof parsed.followUpSubject === 'string' ? parsed.followUpSubject : '',
      followUpBody: typeof parsed.followUpBody === 'string' ? parsed.followUpBody : '',
      model: GEMINI_MODEL,
    });
  } catch (error) {
    const { status, message } = getFriendlyGeminiError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/executive-briefing', async (req, res) => {
  try {
    const body = req.body ?? {};
    const organizationName =
      typeof body.organizationName === 'string'
        ? sanitizePlainText(body.organizationName, 120)
        : 'Our Business';
    const timeframe =
      typeof body.timeframe === 'string'
        ? sanitizePlainText(body.timeframe, 20)
        : '30d';
    const focusNote =
      typeof body.focusNote === 'string'
        ? sanitizePlainText(body.focusNote, 500)
        : '';
    const metrics = body.metrics && typeof body.metrics === 'object' ? body.metrics : {};

    const metricsSummary = JSON.stringify(metrics).slice(0, 3500);
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        `You are an executive operations advisor for "${organizationName}". ` +
        `Analyze the live SaaS workspace metrics for the ${timeframe} window and produce a concise, high-signal executive briefing. ` +
        `Return concrete numbers directly from the provided metrics. Never invent fake clients or amounts not present in the input. ` +
        `Keep every bullet crisp and immediately actionable.`,
      input:
        `Workspace snapshot JSON:\n${metricsSummary}\n` +
        (focusNote ? `\nExecutive focus / dictated note:\n${focusNote}\n` : '') +
        `\nGenerate an executive briefing with headline, 2-sentence summary, up to 3 topWins, up to 3 risks, and 3-4 recommendedActions pointing to targetModule ("overview" | "workflows" | "inbox" | "crm" | "marketing" | "billing" | "settings").`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string', description: 'Short punchy executive headline (max 10 words).' },
            summary: { type: 'string', description: '2 crisp sentences summarizing business momentum and top bottleneck.' },
            topWins: {
              type: 'array',
              items: { type: 'string' },
              description: '2-3 specific wins backed by metrics.',
            },
            risks: {
              type: 'array',
              items: { type: 'string' },
              description: '1-3 bottlenecks, overdue items, or risks.',
            },
            recommendedActions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  detail: { type: 'string' },
                  targetModule: {
                    type: 'string',
                    enum: ['workflows', 'inbox', 'crm', 'marketing', 'billing', 'settings'],
                  },
                  priority: {
                    type: 'string',
                    enum: ['High', 'Medium', 'Normal'],
                  },
                },
                required: ['title', 'detail', 'targetModule', 'priority'],
              },
            },
          },
          required: ['headline', 'summary', 'topWins', 'risks', 'recommendedActions'],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty executive briefing.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    res.json({
      headline: typeof parsed.headline === 'string' ? parsed.headline : 'Workspace Executive Briefing',
      summary: typeof parsed.summary === 'string' ? parsed.summary : '',
      topWins: Array.isArray(parsed.topWins) ? parsed.topWins.slice(0, 3) : [],
      risks: Array.isArray(parsed.risks) ? parsed.risks.slice(0, 3) : [],
      recommendedActions: Array.isArray(parsed.recommendedActions)
        ? parsed.recommendedActions.slice(0, 4)
        : [],
      generatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      model: GEMINI_MODEL,
    });
  } catch (error) {
    const { status, message } = getFriendlyGeminiError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/lead-briefing', async (req, res) => {
  try {
    const body = req.body ?? {};
    const organizationName =
      typeof body.organizationName === 'string'
        ? sanitizePlainText(body.organizationName, 120)
        : 'Our Business';
    const lead = body.lead && typeof body.lead === 'object' ? body.lead : null;

    if (!lead || typeof lead.name !== 'string' || !lead.name.trim()) {
      res.status(400).json({ error: 'Selected lead details are required to generate a briefing.' });
      return;
    }

    const conversations = Array.isArray(body.conversations) ? body.conversations.slice(0, 6) : [];
    const invoices = Array.isArray(body.invoices) ? body.invoices.slice(0, 8) : [];
    const appointments = Array.isArray(body.appointments) ? body.appointments.slice(0, 8) : [];
    const scoringLogs = Array.isArray(body.scoringLogs) ? body.scoringLogs.slice(0, 8) : [];

    const contextJson = JSON.stringify({
      lead: {
        name: sanitizePlainText(String(lead.name ?? ''), 120),
        company: sanitizePlainText(String(lead.company ?? ''), 120),
        email: sanitizePlainText(String(lead.email ?? ''), 120),
        value: Number(lead.value) || 0,
        stage: sanitizePlainText(String(lead.stage ?? 'New Lead'), 40),
        score: sanitizePlainText(String(lead.score ?? 'Warm'), 20),
        source: sanitizePlainText(String(lead.source ?? ''), 60),
        owner: sanitizePlainText(String(lead.owner ?? ''), 80),
        lastActivity: sanitizePlainText(String(lead.lastActivity ?? ''), 60),
        notes: sanitizePlainText(String(lead.notes ?? ''), 1200),
        tags: Array.isArray(lead.tags) ? lead.tags.slice(0, 10) : [],
      },
      conversations,
      invoices,
      appointments,
      scoringLogs,
    }).slice(0, 6000);

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        `You are a senior B2B revenue intelligence analyst preparing a concise executive deal briefing for "${organizationName}". ` +
        `Analyze the CRM lead profile, notes, omnichannel inbox conversations, invoices, appointments, and scoring events. ` +
        `Use ONLY facts present in the provided JSON. Do not invent fake emails, calls, or quotes. ` +
        `If interaction history is sparse, explicitly note that and recommend concrete discovery actions.`,
      input:
        `Lead and interaction data JSON:\n${contextJson}\n\n` +
        `Generate a sharp executive briefing covering deal health, summary, key insights, interaction highlights, risks, next best actions, and recommended pipeline stage.`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            executiveSummary: {
              type: 'string',
              description: '2-3 concise sentences summarizing who this buyer is, deal momentum, and what matters most right now.',
            },
            dealHealth: {
              type: 'string',
              enum: ['Strong', 'Early Stage', 'Needs Attention', 'At Risk'],
            },
            keyInsights: {
              type: 'array',
              items: { type: 'string' },
              description: '2-3 strategic observations about buyer fit, urgency, or budget.',
            },
            interactionHighlights: {
              type: 'array',
              items: { type: 'string' },
              description: '1-4 chronological highlights synthesized from messages, notes, invoices, or calls.',
            },
            risks: {
              type: 'array',
              items: { type: 'string' },
              description: '1-3 blockers, overdue invoices, silence gaps, or missing info.',
            },
            nextBestActions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  detail: { type: 'string' },
                  urgency: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                },
                required: ['title', 'detail', 'urgency'],
              },
              description: '2-3 specific next steps for the account owner.',
            },
            recommendedStage: {
              type: 'string',
              enum: ['New Lead', 'Contacted', 'Proposal Sent', 'Closed Won'],
            },
          },
          required: [
            'executiveSummary',
            'dealHealth',
            'keyInsights',
            'interactionHighlights',
            'risks',
            'nextBestActions',
            'recommendedStage',
          ],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty lead briefing.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    const validHealth = ['Strong', 'Early Stage', 'Needs Attention', 'At Risk'];
    const validStages = ['New Lead', 'Contacted', 'Proposal Sent', 'Closed Won'];

    res.json({
      executiveSummary:
        typeof parsed.executiveSummary === 'string' ? parsed.executiveSummary : '',
      dealHealth: validHealth.includes(parsed.dealHealth)
        ? parsed.dealHealth
        : 'Early Stage',
      keyInsights: Array.isArray(parsed.keyInsights) ? parsed.keyInsights.slice(0, 4) : [],
      interactionHighlights: Array.isArray(parsed.interactionHighlights)
        ? parsed.interactionHighlights.slice(0, 5)
        : [],
      risks: Array.isArray(parsed.risks) ? parsed.risks.slice(0, 3) : [],
      nextBestActions: Array.isArray(parsed.nextBestActions)
        ? parsed.nextBestActions.slice(0, 3)
        : [],
      recommendedStage: validStages.includes(parsed.recommendedStage)
        ? parsed.recommendedStage
        : lead.stage,
      generatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      model: GEMINI_MODEL,
    });
  } catch (error) {
    const { status, message } = getFriendlyGeminiError(error);
    res.status(status).json({ error: message });
  }
});

// =============================================================================
// Public Site Content & Contact Form APIs
// =============================================================================
function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

app.get('/api/public/content', (_req, res) => {
  const store = readStore();
  res.json({
    siteSettings: store.siteSettings,
    faqs: store.faqs.filter((f) => f.published),
    adminEmail: store.adminEmail,
  });
});

app.post('/api/contact', (req, res) => {
  const ip = getClientIp(req);
  if (!getContactRateLimit(ip)) {
    res.status(429).json({ error: 'Too many messages sent recently. Please try again in a few minutes.' });
    return;
  }

  const body = req.body ?? {};
  const name = sanitizePlainText(body.name, 120);
  const email = sanitizePlainText(body.email, 180).toLowerCase();
  const subject = sanitizePlainText(body.subject, 160);
  const message = sanitizePlainText(body.message, 3000);

  if (name.length < 2) {
    res.status(400).json({ error: 'Please enter your full name.' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (subject.length < 3) {
    res.status(400).json({ error: 'Please add a short subject line.' });
    return;
  }
  if (message.length < 10) {
    res.status(400).json({ error: 'Please include at least 10 characters in your message.' });
    return;
  }

  const store = readStore();
  const submission: ContactSubmission = {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    email,
    subject,
    message,
    status: 'unread',
    createdAt: new Date().toISOString(),
  };

  store.messages = [submission, ...store.messages].slice(0, 200);
  writeStore(store);

  res.status(201).json({
    id: submission.id,
    recipientEmail: store.siteSettings.contactEmail,
    receivedAt: submission.createdAt,
  });
});

// =============================================================================
// Admin Authentication & Protected Admin Panel APIs
// =============================================================================
interface AdminAuthedRequest extends express.Request {
  adminSession?: {
    email: string;
    jti: string;
    exp: number;
  };
}

function requireAdminAuth(
  req: AdminAuthedRequest,
  res: express.Response,
  next: express.NextFunction
): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Admin sign-in required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const store = readStore();
  const verified = verifyAdminSessionToken(token, store);
  if (!verified) {
    res.status(401).json({ error: 'Your admin session has expired. Please sign in again.' });
    return;
  }
  req.adminSession = { email: verified.email, jti: verified.jti, exp: verified.exp };
  next();
}

app.get('/api/admin/auth-status', (_req, res) => {
  const store = readStore();
  res.json({
    adminEmail: store.adminEmail,
    needsSetup: needsAdminSetup(store),
    managedByEnv: hasEnvAdminPassword(),
  });
});

app.post('/api/admin/setup', (req, res) => {
  const ip = getClientIp(req);
  if (!getLoginRateLimit(ip)) {
    res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
    return;
  }

  const store = readStore();
  if (!needsAdminSetup(store)) {
    res.status(409).json({ error: 'Admin password is already configured. Please sign in.' });
    return;
  }

  const body = req.body ?? {};
  const email = sanitizePlainText(body.email, 180).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

  if (email !== store.adminEmail.toLowerCase()) {
    res.status(400).json({ error: `Admin setup must use ${store.adminEmail}.` });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  store.adminPasswordHash = hashPassword(password);
  store.tokenVersion += 1;
  writeStore(store);

  const session = createAdminSessionToken(store.adminEmail, store.tokenVersion);
  res.status(201).json({
    token: session.token,
    expiresAt: session.expiresAt,
    adminEmail: store.adminEmail,
  });
});

app.post('/api/admin/login', (req, res) => {
  const ip = getClientIp(req);
  if (!getLoginRateLimit(ip)) {
    res.status(429).json({ error: 'Too many sign-in attempts. Please wait 15 minutes and try again.' });
    return;
  }

  const store = readStore();
  if (needsAdminSetup(store)) {
    res.status(409).json({ error: 'Please create the admin password first using first-run setup.' });
    return;
  }

  const body = req.body ?? {};
  const email = sanitizePlainText(body.email, 180).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Please enter both email and password.' });
    return;
  }

  const emailMatches = email === store.adminEmail.toLowerCase();
  const passwordMatches = emailMatches && verifyAdminPassword(password, store);

  if (!emailMatches || !passwordMatches) {
    res.status(401).json({ error: 'Invalid admin email or password.' });
    return;
  }

  const session = createAdminSessionToken(store.adminEmail, store.tokenVersion);
  res.json({
    token: session.token,
    expiresAt: session.expiresAt,
    adminEmail: store.adminEmail,
  });
});

app.post('/api/admin/logout', requireAdminAuth, (req: AdminAuthedRequest, res) => {
  if (req.adminSession?.jti) {
    revokeToken(req.adminSession.jti);
  }
  res.json({ ok: true });
});

app.get('/api/admin/me', requireAdminAuth, (req: AdminAuthedRequest, res) => {
  const store = readStore();
  res.json({
    adminEmail: req.adminSession?.email ?? store.adminEmail,
    expiresAt: req.adminSession ? new Date(req.adminSession.exp).toISOString() : null,
    managedByEnv: hasEnvAdminPassword(),
  });
});

app.post('/api/admin/change-password', requireAdminAuth, (req: AdminAuthedRequest, res) => {
  if (hasEnvAdminPassword()) {
    res.status(400).json({
      error: 'Password is managed by the server environment (ADMIN_PASSWORD). Update it in Settings > Secrets.',
    });
    return;
  }
  const body = req.body ?? {};
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
  const store = readStore();

  if (!verifyAdminPassword(currentPassword, store)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }

  store.adminPasswordHash = hashPassword(newPassword);
  store.tokenVersion += 1;
  writeStore(store);

  const session = createAdminSessionToken(store.adminEmail, store.tokenVersion);
  res.json({
    token: session.token,
    expiresAt: session.expiresAt,
    adminEmail: store.adminEmail,
  });
});

app.get('/api/admin/dashboard', requireAdminAuth, (req: AdminAuthedRequest, res) => {
  const store = readStore();
  res.json({
    adminEmail: req.adminSession?.email ?? store.adminEmail,
    managedByEnv: hasEnvAdminPassword(),
    siteSettings: store.siteSettings,
    faqs: store.faqs,
    messages: store.messages,
  });
});

app.patch('/api/admin/messages/:id', requireAdminAuth, (req, res) => {
  const id = sanitizePlainText(req.params.id, 80);
  const status = req.body?.status;
  if (status !== 'unread' && status !== 'read' && status !== 'replied') {
    res.status(400).json({ error: 'Invalid message status.' });
    return;
  }
  const store = readStore();
  const idx = store.messages.findIndex((m) => m.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Message not found.' });
    return;
  }
  store.messages[idx] = { ...store.messages[idx], status };
  writeStore(store);
  res.json({ message: store.messages[idx] });
});

app.delete('/api/admin/messages/:id', requireAdminAuth, (req, res) => {
  const id = sanitizePlainText(req.params.id, 80);
  const store = readStore();
  const next = store.messages.filter((m) => m.id !== id);
  if (next.length === store.messages.length) {
    res.status(404).json({ error: 'Message not found.' });
    return;
  }
  store.messages = next;
  writeStore(store);
  res.json({ ok: true });
});

const ALLOWED_FAQ_CATEGORIES: FaqEntry['category'][] = [
  'General',
  'Automation & AI',
  'Billing & Plans',
  'Security & Support',
];

app.post('/api/admin/faqs', requireAdminAuth, (req, res) => {
  const body = req.body ?? {};
  const question = sanitizePlainText(body.question, 260);
  const answer = sanitizePlainText(body.answer, 2000);
  const category = ALLOWED_FAQ_CATEGORIES.includes(body.category) ? body.category : 'General';
  const published = typeof body.published === 'boolean' ? body.published : true;

  if (question.length < 5 || answer.length < 10) {
    res.status(400).json({ error: 'Please provide both a clear question and detailed answer.' });
    return;
  }

  const store = readStore();
  const newFaq: FaqEntry = {
    id: `faq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    category,
    question,
    answer,
    published,
    updatedAt: new Date().toISOString().split('T')[0],
  };
  store.faqs = [newFaq, ...store.faqs];
  writeStore(store);
  res.status(201).json({ faq: newFaq });
});

app.patch('/api/admin/faqs/:id', requireAdminAuth, (req, res) => {
  const id = sanitizePlainText(req.params.id, 80);
  const body = req.body ?? {};
  const store = readStore();
  const idx = store.faqs.findIndex((f) => f.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'FAQ item not found.' });
    return;
  }
  const existing = store.faqs[idx];
  const updated: FaqEntry = {
    ...existing,
    question:
      typeof body.question === 'string' && body.question.trim().length >= 5
        ? sanitizePlainText(body.question, 260)
        : existing.question,
    answer:
      typeof body.answer === 'string' && body.answer.trim().length >= 10
        ? sanitizePlainText(body.answer, 2000)
        : existing.answer,
    category: ALLOWED_FAQ_CATEGORIES.includes(body.category) ? body.category : existing.category,
    published: typeof body.published === 'boolean' ? body.published : existing.published,
    updatedAt: new Date().toISOString().split('T')[0],
  };
  store.faqs[idx] = updated;
  writeStore(store);
  res.json({ faq: updated });
});

app.delete('/api/admin/faqs/:id', requireAdminAuth, (req, res) => {
  const id = sanitizePlainText(req.params.id, 80);
  const store = readStore();
  const next = store.faqs.filter((f) => f.id !== id);
  if (next.length === store.faqs.length) {
    res.status(404).json({ error: 'FAQ item not found.' });
    return;
  }
  store.faqs = next;
  writeStore(store);
  res.json({ ok: true });
});

app.patch('/api/admin/site-settings', requireAdminAuth, (req, res) => {
  const body = req.body ?? {};
  const store = readStore();
  const nextContactEmail = sanitizePlainText(body.contactEmail, 180).toLowerCase();
  if (nextContactEmail && !isValidEmail(nextContactEmail)) {
    res.status(400).json({ error: 'Please provide a valid contact email address.' });
    return;
  }

  store.siteSettings = {
    brandName: sanitizePlainText(body.brandName, 80) || store.siteSettings.brandName,
    contactEmail: nextContactEmail || store.siteSettings.contactEmail,
    heroTitle: sanitizePlainText(body.heroTitle, 140) || store.siteSettings.heroTitle,
    heroSubtitle: sanitizePlainText(body.heroSubtitle, 320) || store.siteSettings.heroSubtitle,
    supportHours: sanitizePlainText(body.supportHours, 120) || store.siteSettings.supportHours,
    responseSla: sanitizePlainText(body.responseSla, 120) || store.siteSettings.responseSla,
    locationLabel: sanitizePlainText(body.locationLabel, 120) || store.siteSettings.locationLabel,
    announcement: sanitizePlainText(body.announcement, 200) || store.siteSettings.announcement,
  };
  writeStore(store);
  res.json({ siteSettings: store.siteSettings });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Business Automation Software server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
