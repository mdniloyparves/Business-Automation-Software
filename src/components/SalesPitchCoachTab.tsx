import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  History,
  Loader2,
  MessageSquareQuote,
  Phone,
  PhoneOff,
  RotateCcw,
  Send,
  Sparkles,
  Target,
  TrendingUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatCurrency } from '../data/demoData';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import type {
  CrmLead,
  CurrencyCode,
  PitchCoachMessage,
  PitchDifficulty,
  PitchOutcome,
  PitchProspectMood,
  PitchScenario,
  PitchScorecard,
  PitchSessionRecord,
  PitchTurnFeedback,
} from '../types';

interface SalesPitchCoachTabProps {
  organizationName: string;
  currency: CurrencyCode;
  leads: CrmLead[];
  initialLeadId?: string | null;
  onSaveSessionToLeadNotes?: (leadId: string, noteBlock: string) => void;
  onLogAiActivity?: (title: string, detail: string) => void;
}

const SCENARIOS: { value: PitchScenario; hint: string }[] = [
  { value: 'Discovery Call', hint: 'Uncover pain points and qualify fit' },
  { value: 'Cold Call Opener', hint: 'Earn 2 minutes and book a walkthrough' },
  { value: 'Pricing Objection', hint: 'Defend ROI when budget gets challenged' },
  { value: 'Closing Call', hint: 'Resolve final doubts and lock next steps' },
];

const DIFFICULTIES: PitchDifficulty[] = [
  'Warm & Curious',
  'Skeptical Buyer',
  'Tough Procurement',
];

const MAX_SAVED_SESSIONS = 12;

function getHistoryStorageKey(orgName: string): string {
  const slug = orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'default';
  return `bas_pitch_coach_history_v1_${slug}`;
}

function loadHistory(orgName: string): PitchSessionRecord[] {
  try {
    const raw = window.localStorage.getItem(getHistoryStorageKey(orgName));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_SAVED_SESSIONS) : [];
  } catch {
    return [];
  }
}

function saveHistory(orgName: string, records: PitchSessionRecord[]): void {
  try {
    window.localStorage.setItem(
      getHistoryStorageKey(orgName),
      JSON.stringify(records.slice(0, MAX_SAVED_SESSIONS))
    );
  } catch {
    // Ignore storage quota errors
  }
}

function getMoodStyle(mood: PitchProspectMood) {
  switch (mood) {
    case 'Convinced':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Interested':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'Skeptical':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Guarded':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'Neutral':
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

function getOutcomeStyle(outcome: PitchOutcome) {
  switch (outcome) {
    case 'Meeting Booked':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Follow-Up Agreed':
      return 'bg-blue-50 text-blue-800 border-blue-200';
    case 'Lost Interest':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    case 'Needs Work':
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
}

function getScoreTone(score: number): string {
  if (score >= 85) return 'text-emerald-700';
  if (score >= 70) return 'text-blue-700';
  if (score >= 55) return 'text-amber-700';
  return 'text-rose-700';
}

function getBarColor(score: number): string {
  if (score >= 85) return 'bg-emerald-500';
  if (score >= 70) return 'bg-blue-600';
  if (score >= 55) return 'bg-amber-500';
  return 'bg-rose-500';
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const SalesPitchCoachTab: React.FC<SalesPitchCoachTabProps> = ({
  organizationName,
  currency,
  leads,
  initialLeadId = null,
  onSaveSessionToLeadNotes,
  onLogAiActivity,
}) => {
  const [selectedLeadId, setSelectedLeadId] = useState<string>(
    () => initialLeadId ?? leads[0]?.id ?? 'custom'
  );
  const [scenario, setScenario] = useState<PitchScenario>('Discovery Call');
  const [difficulty, setDifficulty] = useState<PitchDifficulty>('Skeptical Buyer');
  const [callGoal, setCallGoal] = useState('Uncover manual bottlenecks and book a 15-min demo');

  // Call simulation state
  const [callActive, setCallActive] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [messages, setMessages] = useState<PitchCoachMessage[]>([]);
  const [mood, setMood] = useState<PitchProspectMood>('Neutral');
  const [buyInLevel, setBuyInLevel] = useState(45);
  const [objectionTag, setObjectionTag] = useState('Ready to start');
  const [suggestedAngles, setSuggestedAngles] = useState<string[]>([]);
  const [latestFeedback, setLatestFeedback] = useState<PitchTurnFeedback | null>(null);

  // Composer state
  const [draft, setDraft] = useState('');
  const [interimText, setInterimText] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Loading & error states
  const [turnLoading, setTurnLoading] = useState(false);
  const [scoreLoading, setScoreLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Scorecard & history
  const [scorecard, setScorecard] = useState<PitchScorecard | null>(null);
  const [viewingHistoryRecord, setViewingHistoryRecord] = useState<PitchSessionRecord | null>(null);
  const [history, setHistory] = useState<PitchSessionRecord[]>(() => loadHistory(organizationName));
  const [copiedScorecard, setCopiedScorecard] = useState(false);
  const [copiedRewrite, setCopiedRewrite] = useState(false);
  const [savedToNotes, setSavedToNotes] = useState(false);

  // Optional browser TTS voice output
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState(false);
  const ttsSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // Sync if user launches Pitch Coach directly from a specific CRM Lead card/drawer
  useEffect(() => {
    if (initialLeadId && leads.some((l) => l.id === initialLeadId)) {
      setSelectedLeadId(initialLeadId);
    }
  }, [initialLeadId, leads]);

  // Reload session history when switching organizations
  useEffect(() => {
    setHistory(loadHistory(organizationName));
  }, [organizationName]);

  // Active call timer
  useEffect(() => {
    if (!callActive) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [callActive]);

  // Auto-scroll transcript cleanly on new messages
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, turnLoading]);

  // Stop any active speech synthesis on unmount
  useEffect(() => {
    return () => {
      if (ttsSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [ttsSupported]);

  const selectedLead = useMemo(
    () => (selectedLeadId !== 'custom' ? leads.find((l) => l.id === selectedLeadId) ?? null : null),
    [leads, selectedLeadId]
  );

  const prospectName = selectedLead?.name ?? 'Jordan Patel';
  const prospectCompany = selectedLead?.company ?? 'Northstar Logistics';
  const prospectInitials = prospectName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const repTurnCount = useMemo(
    () => messages.filter((m) => m.role === 'rep').length,
    [messages]
  );

  const speakLine = (text: string) => {
    if (!voiceOutputEnabled || !ttsSupported || !text.trim()) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.03;
      utterance.pitch = 0.98;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore speech synthesis errors on restricted browsers
    }
  };

  const buildLeadPayload = () =>
    selectedLead
      ? {
          name: selectedLead.name,
          company: selectedLead.company,
          stage: selectedLead.stage,
          score: selectedLead.score,
          value: formatCurrency(selectedLead.value, currency),
          source: selectedLead.source,
          notes: selectedLead.notes,
        }
      : {
          name: 'Jordan Patel',
          company: 'Northstar Logistics',
          stage: 'Discovery',
          score: 'Warm',
          value: formatCurrency(3500, currency),
          source: 'Outbound',
          notes: 'Operations director managing 18 staff with manual spreadsheets and missed follow-ups.',
        };

  const handleStartCall = async () => {
    if (ttsSupported) window.speechSynthesis.cancel();
    setError(null);
    setScorecard(null);
    setViewingHistoryRecord(null);
    setSavedToNotes(false);
    setCopiedScorecard(false);
    setCopiedRewrite(false);
    setMessages([]);
    setLatestFeedback(null);
    setSuggestedAngles([]);
    setDraft('');
    setInterimText('');
    setVoiceError(null);
    setElapsedSeconds(0);
    setBuyInLevel(difficulty === 'Warm & Curious' ? 58 : difficulty === 'Tough Procurement' ? 32 : 45);
    setMood('Neutral');
    setObjectionTag('Connecting...');
    setCallActive(true);
    setTurnLoading(true);

    const startBuyIn =
      difficulty === 'Warm & Curious' ? 58 : difficulty === 'Tough Procurement' ? 32 : 45;

    try {
      const response = await fetch('/api/ai/pitch-coach/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationName,
          scenario,
          difficulty,
          goal: callGoal,
          currentBuyIn: startBuyIn,
          lead: buildLeadPayload(),
          transcript: [],
          repMessage: '',
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Server error (${response.status})`);
      }

      const firstMsg: PitchCoachMessage = {
        id: `pc-p-${Date.now()}`,
        role: 'prospect',
        text: data.prospectReply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        mood: data.mood,
        objectionTag: data.objectionTag,
      };
      setMessages([firstMsg]);
      setMood(data.mood);
      setBuyInLevel(data.buyInLevel);
      setObjectionTag(data.objectionTag);
      setSuggestedAngles(Array.isArray(data.suggestedAngles) ? data.suggestedAngles : []);
      speakLine(data.prospectReply);
      onLogAiActivity?.(
        `Started Sales Pitch Coach call with ${prospectName}`,
        `${scenario} · ${difficulty} at ${prospectCompany}.`
      );
    } catch (err) {
      setCallActive(false);
      setObjectionTag('Ready to start');
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to start the simulated prospect call. Please try again.'
      );
    } finally {
      setTurnLoading(false);
    }
  };

  const handleSendPitch = async (overrideText?: string) => {
    const content = (overrideText ?? draft).trim();
    if (!content || turnLoading || scoreLoading || !callActive) return;

    setError(null);
    setDraft('');
    setInterimText('');
    setVoiceError(null);

    const repMsg: PitchCoachMessage = {
      id: `pc-r-${Date.now()}`,
      role: 'rep',
      text: content,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextTranscript = [...messages, repMsg];
    setMessages(nextTranscript);
    setTurnLoading(true);

    try {
      const response = await fetch('/api/ai/pitch-coach/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationName,
          scenario,
          difficulty,
          goal: callGoal,
          currentBuyIn: buyInLevel,
          lead: buildLeadPayload(),
          transcript: nextTranscript.map((m) => ({ role: m.role, text: m.text })),
          repMessage: content,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Server error (${response.status})`);
      }

      const feedback: PitchTurnFeedback | null = data.liveFeedback ?? null;
      const prospectMsg: PitchCoachMessage = {
        id: `pc-p-${Date.now()}`,
        role: 'prospect',
        text: data.prospectReply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        mood: data.mood,
        objectionTag: data.objectionTag,
      };

      setMessages((prev) =>
        prev
          .map((m) => (m.id === repMsg.id && feedback ? { ...m, liveFeedback: feedback } : m))
          .concat(prospectMsg)
      );
      setMood(data.mood);
      setBuyInLevel(data.buyInLevel);
      setObjectionTag(data.objectionTag);
      if (feedback) setLatestFeedback(feedback);
      setSuggestedAngles(Array.isArray(data.suggestedAngles) ? data.suggestedAngles : []);
      speakLine(data.prospectReply);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to generate prospect response. Please try again.'
      );
    } finally {
      setTurnLoading(false);
    }
  };

  const handleEndAndScoreCall = async () => {
    if (repTurnCount === 0 || scoreLoading) return;
    if (ttsSupported) window.speechSynthesis.cancel();
    setError(null);
    setScoreLoading(true);

    try {
      const response = await fetch('/api/ai/pitch-coach/scorecard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationName,
          scenario,
          difficulty,
          goal: callGoal,
          buyInLevel,
          lead: buildLeadPayload(),
          transcript: messages.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Server error (${response.status})`);
      }

      const card = data as PitchScorecard;
      setScorecard(card);
      setViewingHistoryRecord(null);
      setCallActive(false);
      setSavedToNotes(false);

      const newRecord: PitchSessionRecord = {
        id: `ps-${Date.now()}`,
        leadId: selectedLead?.id,
        leadName: prospectName,
        company: prospectCompany,
        scenario,
        difficulty,
        overallScore: card.overallScore,
        grade: card.grade,
        outcome: card.outcome,
        turnCount: repTurnCount,
        createdAt: new Date().toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        }),
        scorecard: card,
      };
      setHistory((prev) => {
        const next = [newRecord, ...prev].slice(0, MAX_SAVED_SESSIONS);
        saveHistory(organizationName, next);
        return next;
      });
      onLogAiActivity?.(
        `Scored pitch call with ${prospectName} (${card.overallScore}/100 · ${card.grade})`,
        `${scenario} · Outcome: ${card.outcome}.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not generate call scorecard. Please try again.'
      );
    } finally {
      setScoreLoading(false);
    }
  };

  const activeScorecard = viewingHistoryRecord?.scorecard ?? scorecard;
  const activeScorecardLead = viewingHistoryRecord
    ? `${viewingHistoryRecord.leadName} · ${viewingHistoryRecord.company}`
    : `${prospectName} · ${prospectCompany}`;

  const handleCopyScorecard = async () => {
    if (!activeScorecard) return;
    const text = [
      `Sales Pitch Coach Scorecard — ${activeScorecardLead}`,
      `Score: ${activeScorecard.overallScore}/100 (Grade ${activeScorecard.grade}) | Outcome: ${activeScorecard.outcome}`,
      `Scenario: ${viewingHistoryRecord?.scenario ?? scenario} (${viewingHistoryRecord?.difficulty ?? difficulty})`,
      '',
      `Summary: ${activeScorecard.summary}`,
      '',
      'Rubric Breakdown:',
      ...activeScorecard.dimensions.map((d) => `- ${d.category}: ${d.score}/100 — ${d.note}`),
      '',
      'Strengths:',
      ...activeScorecard.strengths.map((s) => `- ${s}`),
      '',
      'Improvements:',
      ...activeScorecard.improvements.map((i) => `- ${i}`),
      '',
      `Stronger Phrasing:\n"${activeScorecard.rewrittenBestLine}"`,
      '',
      `Next Action: ${activeScorecard.recommendedNextAction}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedScorecard(true);
      setTimeout(() => setCopiedScorecard(false), 2000);
    } catch {
      setCopiedScorecard(false);
    }
  };

  const handleSaveToCrmNotes = () => {
    if (!selectedLead || !activeScorecard || !onSaveSessionToLeadNotes) return;
    const block = [
      `[AI Sales Pitch Coach — ${new Date().toLocaleDateString()} · ${activeScorecard.overallScore}/100 (${activeScorecard.grade})]`,
      `Scenario: ${viewingHistoryRecord?.scenario ?? scenario} (${viewingHistoryRecord?.difficulty ?? difficulty}) · Outcome: ${activeScorecard.outcome}`,
      `Summary: ${activeScorecard.summary}`,
      activeScorecard.recommendedNextAction
        ? `Recommended Next Step: ${activeScorecard.recommendedNextAction}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');
    onSaveSessionToLeadNotes(selectedLead.id, block);
    setSavedToNotes(true);
  };

  const avgHistoryScore = useMemo(() => {
    if (history.length === 0) return null;
    return Math.round(history.reduce((sum, r) => sum + r.overallScore, 0) / history.length);
  }, [history]);

  return (
    <div className="space-y-5">
      {/* Compact Call Setup Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="pitch-coach-lead"
                className="mb-1 block text-[11px] font-semibold text-slate-600"
              >
                Prospect / CRM Lead
              </label>
              <select
                id="pitch-coach-lead"
                value={selectedLeadId}
                disabled={callActive}
                onChange={(e) => setSelectedLeadId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none disabled:opacity-60"
              >
                {leads.map((lead) => (
                  <option key={lead.id} value={lead.id}>
                    {lead.name} — {lead.company} ({formatCurrency(lead.value, currency)})
                  </option>
                ))}
                <option value="custom">Custom Buyer — Northstar Logistics</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="pitch-coach-scenario"
                className="mb-1 block text-[11px] font-semibold text-slate-600"
              >
                Call Scenario
              </label>
              <select
                id="pitch-coach-scenario"
                value={scenario}
                disabled={callActive}
                onChange={(e) => setScenario(e.target.value as PitchScenario)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none disabled:opacity-60"
              >
                {SCENARIOS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.value}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="pitch-coach-difficulty"
                className="mb-1 block text-[11px] font-semibold text-slate-600"
              >
                Buyer Difficulty
              </label>
              <select
                id="pitch-coach-difficulty"
                value={difficulty}
                disabled={callActive}
                onChange={(e) => setDifficulty(e.target.value as PitchDifficulty)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none disabled:opacity-60"
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="pitch-coach-goal"
                className="mb-1 block text-[11px] font-semibold text-slate-600"
              >
                Call Objective
              </label>
              <input
                id="pitch-coach-goal"
                type="text"
                disabled={callActive}
                value={callGoal}
                onChange={(e) => setCallGoal(e.target.value)}
                placeholder="Book a 15-min demo..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none disabled:opacity-60"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {ttsSupported && (
              <button
                type="button"
                onClick={() => {
                  const next = !voiceOutputEnabled;
                  setVoiceOutputEnabled(next);
                  if (!next) window.speechSynthesis.cancel();
                }}
                title={voiceOutputEnabled ? 'Mute prospect voice readback' : 'Speak prospect replies aloud'}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  voiceOutputEnabled
                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {voiceOutputEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
                <span>Voice {voiceOutputEnabled ? 'On' : 'Off'}</span>
              </button>
            )}

            {!callActive ? (
              <button
                type="button"
                disabled={turnLoading || scoreLoading}
                onClick={handleStartCall}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
              >
                {turnLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Phone className="h-3.5 w-3.5" />
                )}
                {messages.length > 0 ? 'Practice Again' : 'Start Simulated Call'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={turnLoading || scoreLoading}
                  onClick={handleStartCall}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restart
                </button>
                <button
                  type="button"
                  disabled={repTurnCount === 0 || turnLoading || scoreLoading}
                  onClick={handleEndAndScoreCall}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                >
                  {scoreLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <PhoneOff className="h-3.5 w-3.5" />
                  )}
                  End &amp; Score Call
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Main 2-Column Coaching Stage */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* LEFT COLUMN: Live Call Simulator */}
        <section className="flex min-h-[560px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white xl:col-span-7">
          {/* Active Call Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              {selectedLead?.avatar ? (
                <img
                  src={selectedLead.avatar}
                  alt={prospectName}
                  referrerPolicy="no-referrer"
                  className="h-10 w-10 rounded-full border border-slate-200 object-cover shrink-0"
                />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-900 font-display text-xs font-bold text-white">
                  {prospectInitials || 'PR'}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate font-display text-sm font-bold text-slate-900">
                    {prospectName}
                  </h2>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getMoodStyle(mood)}`}
                  >
                    {mood}
                  </span>
                </div>
                <p className="truncate text-xs text-slate-500">
                  {prospectCompany} · {scenario} · Focus: <span className="font-medium text-slate-700">{objectionTag}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <div className="flex items-center gap-1.5 font-mono text-xs text-slate-600 tabular-nums">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span>{formatTimer(elapsedSeconds)}</span>
              </div>
              <div className="w-28">
                <div className="flex items-center justify-between text-[10px] font-semibold">
                  <span className="text-slate-500">Buy-In</span>
                  <span className={`font-mono tabular-nums ${getScoreTone(buyInLevel)}`}>
                    {buyInLevel}%
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${getBarColor(buyInLevel)}`}
                    style={{ width: `${buyInLevel}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Call Transcript */}
          <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50/60 p-5">
            {messages.length === 0 && !turnLoading ? (
              <div className="flex h-full min-h-[320px] flex-col items-center justify-center px-6 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50 text-blue-600">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h3 className="mt-4 font-display text-base font-bold text-slate-900">
                  Simulate a live call with {prospectName}
                </h3>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                  Practice your {scenario.toLowerCase()} against a realistic {difficulty.toLowerCase()} buyer
                  grounded in CRM context. Type or dictate your pitch with the microphone, get
                  live coaching on every turn, and end the call for a full 5-dimension scorecard.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2 text-[11px] text-slate-600">
                  <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium">
                    Deal value: {selectedLead ? formatCurrency(selectedLead.value, currency) : formatCurrency(3500, currency)}
                  </span>
                  <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium">
                    {SCENARIOS.find((s) => s.value === scenario)?.hint}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleStartCall}
                  className="mt-6 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                >
                  <Phone className="h-4 w-4" />
                  Start Simulated Call
                </button>
              </div>
            ) : (
              <>
                {messages.map((msg) => {
                  const isRep = msg.role === 'rep';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isRep ? 'items-end' : 'items-start'}`}
                    >
                      <div className="mb-1 flex items-center gap-2 text-[11px] text-slate-400">
                        <span className="font-semibold text-slate-600">
                          {isRep ? 'You (Sales Rep)' : `${prospectName}`}
                        </span>
                        <span className="font-mono tabular-nums">{msg.timestamp}</span>
                        {!isRep && ttsSupported && (
                          <button
                            type="button"
                            onClick={() => {
                              try {
                                window.speechSynthesis.cancel();
                                window.speechSynthesis.speak(new SpeechSynthesisUtterance(msg.text));
                              } catch {
                                // Ignore
                              }
                            }}
                            className="text-slate-400 hover:text-blue-600"
                            title="Play line aloud"
                            aria-label="Play prospect line aloud"
                          >
                            <Volume2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>

                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                          isRep
                            ? 'rounded-tr-sm bg-blue-600 text-white'
                            : 'rounded-tl-sm border border-slate-200 bg-white text-slate-800 shadow-xs'
                        }`}
                      >
                        {msg.text}
                      </div>

                      {isRep && msg.liveFeedback && (
                        <div className="mt-1.5 flex max-w-[88%] flex-wrap items-center justify-end gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px]">
                          <span
                            className={`font-mono font-bold tabular-nums ${getScoreTone(
                              msg.liveFeedback.score * 10
                            )}`}
                          >
                            {msg.liveFeedback.score}/10
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="font-semibold text-slate-700">
                            {msg.liveFeedback.tone}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-600">{msg.liveFeedback.tip}</span>
                        </div>
                      )}
                    </div>
                  );
                })}

                {turnLoading && (
                  <div className="flex items-start gap-2">
                    <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-500">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                      <span>
                        {messages.length === 0
                          ? `Dialing ${prospectName}...`
                          : `${prospectName} is responding...`}
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}
            <div ref={transcriptEndRef} />
          </div>

          {/* Suggested Response Angles */}
          {callActive && suggestedAngles.length > 0 && !turnLoading && (
            <div className="border-t border-slate-100 bg-slate-50/80 px-4 py-2.5">
              <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                <Sparkles className="h-3 w-3 text-blue-600" />
                Coaching cues — click to insert
              </p>
              <div className="flex flex-wrap gap-1.5">
                {suggestedAngles.map((angle, idx) => (
                  <button
                    key={`${idx}-${angle.slice(0, 12)}`}
                    type="button"
                    onClick={() => setDraft(angle)}
                    className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-left text-[11px] font-medium text-blue-800 transition-colors hover:bg-blue-50"
                  >
                    {angle}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Voice / Text Pitch Composer */}
          <div className="border-t border-slate-200 bg-white p-4">
            {interimText && (
              <div className="mb-2 flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-[11px] text-emerald-900">
                <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-emerald-600" />
                <span className="font-semibold text-emerald-700">Listening:</span>
                <span className="truncate italic">{interimText}</span>
              </div>
            )}
            {voiceError && (
              <div className="mb-2 flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{voiceError}</span>
              </div>
            )}
            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                disabled={!callActive || turnLoading || scoreLoading}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendPitch();
                  }
                }}
                placeholder={
                  callActive
                    ? `Speak or type your reply to ${prospectName}... (Enter to send)`
                    : 'Click "Start Simulated Call" to begin your practice session.'
                }
                className="flex-1 resize-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none disabled:opacity-60"
              />
              <VoiceRecorderButton
                variant="compact"
                disabled={!callActive || turnLoading || scoreLoading}
                contextHint={`live sales pitch call with ${prospectName} at ${prospectCompany}`}
                title="Dictate your pitch line hands-free"
                onInterimTranscript={(text) => setInterimText(text)}
                onError={(msg) => {
                  setVoiceError(msg);
                  if (msg) setInterimText('');
                }}
                onTranscript={(transcript) => {
                  setDraft((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
                  setInterimText('');
                  setVoiceError(null);
                }}
              />
              <button
                type="button"
                disabled={!callActive || !draft.trim() || turnLoading || scoreLoading}
                onClick={() => handleSendPitch()}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                Send
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: Live Coaching Panel / Full Scorecard / History */}
        <aside className="space-y-4 xl:col-span-5">
          {scoreLoading ? (
            <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
              <h3 className="mt-3 font-display text-sm font-bold text-slate-900">
                Scoring your sales call...
              </h3>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Evaluating discovery depth, value framing, objection handling, tone, and closing
                strength across {repTurnCount} turn{repTurnCount === 1 ? '' : 's'}.
              </p>
            </div>
          ) : activeScorecard ? (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Award className="h-4 w-4 text-emerald-600" />
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      {viewingHistoryRecord ? 'Past Call Scorecard' : 'Call Scorecard'}
                    </h3>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {activeScorecardLead} · {activeScorecard.generatedAt}
                  </p>
                </div>
                <span
                  className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${getOutcomeStyle(
                    activeScorecard.outcome
                  )}`}
                >
                  {activeScorecard.outcome}
                </span>
              </div>

              <div className="space-y-5 p-5">
                {/* Headline Score */}
                <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Overall Score
                    </p>
                    <p className="mt-1 font-mono text-3xl font-bold text-slate-900 tabular-nums">
                      {activeScorecard.overallScore}
                      <span className="text-base font-medium text-slate-400"> / 100</span>
                    </p>
                  </div>
                  <div
                    className={`flex h-14 w-14 items-center justify-center rounded-2xl border-2 font-display text-2xl font-bold ${
                      activeScorecard.overallScore >= 85
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                        : activeScorecard.overallScore >= 70
                          ? 'border-blue-300 bg-blue-50 text-blue-700'
                          : activeScorecard.overallScore >= 55
                            ? 'border-amber-300 bg-amber-50 text-amber-700'
                            : 'border-rose-300 bg-rose-50 text-rose-700'
                    }`}
                  >
                    {activeScorecard.grade}
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-700">{activeScorecard.summary}</p>

                {/* 5-Dimension Rubric Breakdown */}
                <div className="space-y-3">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Rubric Breakdown
                  </h4>
                  {activeScorecard.dimensions.map((dim) => (
                    <div key={dim.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">{dim.category}</span>
                        <span className={`font-mono font-bold tabular-nums ${getScoreTone(dim.score)}`}>
                          {dim.score}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${getBarColor(dim.score)}`}
                          style={{ width: `${dim.score}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-500">{dim.note}</p>
                    </div>
                  ))}
                </div>

                {/* Strengths & Improvements */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
                    <h4 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Strengths
                    </h4>
                    <ul className="space-y-1 text-[11px] text-emerald-950">
                      {activeScorecard.strengths.map((s, idx) => (
                        <li key={idx}>• {s}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                    <h4 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-amber-800">
                      <TrendingUp className="h-3.5 w-3.5" />
                      Improvements
                    </h4>
                    <ul className="space-y-1 text-[11px] text-amber-950">
                      {activeScorecard.improvements.map((s, idx) => (
                        <li key={idx}>• {s}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Stronger Phrasing Rewrite */}
                {activeScorecard.rewrittenBestLine && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3.5">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <h4 className="flex items-center gap-1.5 text-[11px] font-bold text-blue-900">
                        <MessageSquareQuote className="h-3.5 w-3.5 text-blue-600" />
                        Stronger Way to Say It
                      </h4>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(activeScorecard.rewrittenBestLine);
                            setCopiedRewrite(true);
                            setTimeout(() => setCopiedRewrite(false), 1800);
                          } catch {
                            // Ignore
                          }
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-700 hover:text-blue-900"
                      >
                        {copiedRewrite ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedRewrite ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <p className="text-xs italic leading-relaxed text-blue-950">
                      “{activeScorecard.rewrittenBestLine}”
                    </p>
                  </div>
                )}

                {/* Next Step & Actions */}
                {activeScorecard.recommendedNextAction && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-slate-800">Recommended Next Step: </span>
                    <span className="text-slate-600">{activeScorecard.recommendedNextAction}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={handleCopyScorecard}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {copiedScorecard ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedScorecard ? 'Copied' : 'Copy Scorecard'}
                  </button>
                  {selectedLead && onSaveSessionToLeadNotes && !viewingHistoryRecord && (
                    <button
                      type="button"
                      disabled={savedToNotes}
                      onClick={handleSaveToCrmNotes}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-70"
                    >
                      {savedToNotes ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Saved to CRM Notes
                        </>
                      ) : (
                        <>
                          <Target className="h-3.5 w-3.5" />
                          Log to {selectedLead.name.split(' ')[0]}&apos;s Notes
                        </>
                      )}
                    </button>
                  )}
                  {viewingHistoryRecord && (
                    <button
                      type="button"
                      onClick={() => setViewingHistoryRecord(null)}
                      className="ml-auto text-xs font-semibold text-slate-500 hover:text-slate-800"
                    >
                      Close Review
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* Live Coaching Context Card while call is active or before starting */
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-slate-900">
                  <Target className="h-4 w-4 text-blue-600" />
                  Live Coaching Briefing
                </h3>
                <span className="font-mono text-[11px] font-medium text-slate-500 tabular-nums">
                  {repTurnCount} turn{repTurnCount === 1 ? '' : 's'}
                </span>
              </div>

              {latestFeedback ? (
                <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-blue-900">Last Turn Coach Note</span>
                    <span
                      className={`font-mono font-bold tabular-nums ${getScoreTone(
                        latestFeedback.score * 10
                      )}`}
                    >
                      {latestFeedback.score}/10 · {latestFeedback.tone}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-blue-950">{latestFeedback.tip}</p>
                  <p className="text-[11px] text-blue-700">
                    Objection status: <strong>{latestFeedback.objectionStatus}</strong>
                  </p>
                </div>
              ) : (
                <p className="text-xs leading-relaxed text-slate-600">
                  Every time you send or dictate a pitch line, you&apos;ll get an instant 1–10 turn
                  score, tone readout, and one crisp coaching adjustment right here.
                </p>
              )}

              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
                <p className="font-semibold text-slate-800">Active Prospect Dossier</p>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-400">Company</span>
                    <p className="font-medium text-slate-800">{prospectCompany}</p>
                  </div>
                  <div>
                    <span className="text-slate-400">Deal Value</span>
                    <p className="font-mono font-semibold text-slate-900 tabular-nums">
                      {selectedLead
                        ? formatCurrency(selectedLead.value, currency)
                        : formatCurrency(3500, currency)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400">Stage</span>
                    <p className="font-medium text-slate-800">
                      {selectedLead?.stage ?? 'Discovery'}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400">Lead Score</span>
                    <p className="font-medium text-slate-800">
                      {selectedLead?.score ?? 'Warm'}
                    </p>
                  </div>
                </div>
                {selectedLead?.notes && (
                  <p className="line-clamp-3 border-t border-slate-200 pt-2 text-[11px] leading-relaxed text-slate-600">
                    {selectedLead.notes}
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3 text-[11px] text-slate-600">
                <p className="font-semibold text-slate-800">Call Rubric (5 Dimensions)</p>
                <p className="mt-1 leading-relaxed">
                  Discovery &amp; Listening · Value Articulation · Objection Handling · Tone &amp;
                  Conciseness · Next-Step Close.
                </p>
              </div>
            </div>
          )}

          {/* Practice Session History */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <h3 className="flex items-center gap-2 font-display text-sm font-bold text-slate-900">
                <History className="h-4 w-4 text-slate-500" />
                Recent Sessions ({history.length})
              </h3>
              {avgHistoryScore !== null && (
                <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                  Avg {avgHistoryScore}/100
                </span>
              )}
            </div>

            {history.length === 0 ? (
              <p className="px-5 py-6 text-center text-xs text-slate-500">
                Finished calls appear here so you can track coaching scores over time.
              </p>
            ) : (
              <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
                {history.map((rec) => {
                  const isActive = viewingHistoryRecord?.id === rec.id;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => setViewingHistoryRecord(isActive ? null : rec)}
                      className={`flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors ${
                        isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900">
                          {rec.leadName} · {rec.company}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          {rec.scenario} · {rec.difficulty} · {rec.createdAt}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-mono text-xs font-bold tabular-nums ${getScoreTone(
                            rec.overallScore
                          )}`}
                        >
                          {rec.overallScore}
                        </span>
                        <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                          {rec.grade}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
