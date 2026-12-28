import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-2.5-flash';

app.use(express.json({ limit: '1mb' }));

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

function getFriendlyGeminiError(error: unknown): { status: number; message: string } {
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
      message: `Model "${GEMINI_MODEL}" was not found or is unavailable for this API key.`,
    };
  }
  return {
    status: statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    message: rawMessage || 'Failed to generate AI response.',
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', model: GEMINI_MODEL });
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

app.post('/api/ai/generate-workflow', async (req, res) => {
  try {
    const body = req.body ?? {};
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 800) : '';
    const organizationName = typeof body.organizationName === 'string' ? body.organizationName.trim().slice(0, 120) : 'Our Business';

    if (!prompt) {
      res.status(400).json({ error: 'Please describe the workflow you want to build.' });
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        `You are an automation architect designing workflows for "${organizationName}". ` +
        `Given a plain-English business automation request, output a structured workflow JSON with: ` +
        `name (concise title), category (e.g., Lead Capture, Billing, Scheduling, Support, Revenue Recovery), ` +
        `description (1 sentence), hoursSavedPerRun (number between 0.05 and 1.0), estimatedRevenueImpact (integer USD between 500 and 15000), ` +
        `and steps (3 to 5 sequential steps starting with a "trigger", including at least one "condition" step with yesBranch and noBranch arrays of 1-2 concrete action steps when branching makes sense).`,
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
