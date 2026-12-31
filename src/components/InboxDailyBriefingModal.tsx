import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Globe,
  Loader2,
  MessageCircle,
  MessageSquare,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import type {
  ChannelType,
  InboxConversation,
  InboxDailyBriefing,
} from '../types';

interface InboxDailyBriefingModalProps {
  organizationName: string;
  conversations: InboxConversation[];
  activeChannelFilter: 'All' | ChannelType;
  briefing: InboxDailyBriefing | null;
  autoBriefEnabled: boolean;
  onToggleAutoBrief: (enabled: boolean) => void;
  onSaveBriefing: (briefing: InboxDailyBriefing) => void;
  onOpenConversation: (conversationId: string) => void;
  onLogAiActivity: (title: string, detail: string) => void;
  onClose: () => void;
}

const SCOPE_OPTIONS: ('All' | ChannelType)[] = [
  'All',
  'Website Chat',
  'WhatsApp',
  'Facebook Messenger',
];

function getChannelIcon(channel: ChannelType) {
  switch (channel) {
    case 'WhatsApp':
      return MessageCircle;
    case 'Facebook Messenger':
      return MessageSquare;
    default:
      return Globe;
  }
}

function getSentimentStyle(sentiment: InboxDailyBriefing['overallSentiment']) {
  if (sentiment === 'Positive') return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  if (sentiment === 'Urgent') return 'border-rose-200 bg-rose-50 text-rose-800';
  if (sentiment === 'Mixed') return 'border-amber-200 bg-amber-50 text-amber-800';
  return 'border-slate-200 bg-slate-100 text-slate-700';
}

function getUrgencyStyle(urgency: 'High' | 'Medium' | 'Low') {
  if (urgency === 'High') return 'border-rose-200 bg-rose-50 text-rose-700';
  if (urgency === 'Medium') return 'border-amber-200 bg-amber-50 text-amber-700';
  return 'border-slate-200 bg-slate-50 text-slate-600';
}

export const InboxDailyBriefingModal: React.FC<InboxDailyBriefingModalProps> = ({
  organizationName,
  conversations,
  activeChannelFilter,
  briefing,
  autoBriefEnabled,
  onToggleAutoBrief,
  onSaveBriefing,
  onOpenConversation,
  onLogAiActivity,
  onClose,
}) => {
  const [scope, setScope] = useState<'All' | ChannelType>(activeChannelFilter);
  const [focusNote, setFocusNote] = useState('');
  const [interimNote, setInterimNote] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const scopedConversations = useMemo(
    () =>
      scope === 'All'
        ? conversations
        : conversations.filter((c) => c.channel === scope),
    [conversations, scope]
  );

  const unreadCount = useMemo(
    () => scopedConversations.filter((c) => c.unread).length,
    [scopedConversations]
  );
  const hotCount = useMemo(
    () => scopedConversations.filter((c) => c.leadScore === 'Hot').length,
    [scopedConversations]
  );

  const handleGenerate = async () => {
    if (scopedConversations.length === 0) {
      setError(`No conversations found for "${scope}". Switch to All Channels or send a test message.`);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/ai/inbox-daily-briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationName,
          channelScope: scope,
          focusNote: focusNote.trim(),
          conversations: scopedConversations.map((c) => ({
            id: c.id,
            customerName: c.customerName,
            company: c.company,
            channel: c.channel,
            leadScore: c.leadScore,
            unread: c.unread,
            lastMessageTime: c.lastMessageTime,
            suggestedAction: c.suggestedAction,
            messages: c.messages.slice(-6).map((m) => ({
              sender: m.sender,
              text: m.text,
            })),
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Server error (${response.status})`);
      }

      const generated = data as InboxDailyBriefing;
      onSaveBriefing(generated);
      onLogAiActivity(
        'Generated Inbox Daily Briefing',
        `Synthesized ${generated.conversationCount} ${scope === 'All' ? 'omnichannel' : scope} thread${generated.conversationCount === 1 ? '' : 's'} (${generated.overallSentiment}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate daily inbox briefing.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyDigest = async () => {
    if (!briefing) return;
    const lines = [
      `Daily Omnichannel Inbox Briefing — ${organizationName} (${briefing.generatedDate} · ${briefing.generatedAt})`,
      `Scope: ${briefing.channelScope} · ${briefing.conversationCount} threads · Sentiment: ${briefing.overallSentiment}`,
      '',
      briefing.headline,
      briefing.executiveSummary,
      '',
      ...(briefing.priorityThreads.length > 0
        ? [
            'Priority Threads:',
            ...briefing.priorityThreads.map(
              (p) => `- [${p.urgency}] ${p.customerName} (${p.channel}): ${p.reason} → ${p.suggestedNextStep}`
            ),
            '',
          ]
        : []),
      ...(briefing.keyThemes.length > 0
        ? ['Key Themes:', ...briefing.keyThemes.map((t) => `- ${t}`), '']
        : []),
      ...(briefing.quickWins.length > 0
        ? ['Quick Wins:', ...briefing.quickWins.map((w) => `- ${w}`)]
        : []),
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy digest to clipboard.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-briefing-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
        onClick={isLoading ? undefined : onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <h2
              id="daily-briefing-title"
              className="flex items-center gap-2 font-display text-base font-bold text-slate-900"
            >
              <Sparkles className="h-4 w-4 text-blue-600" />
              Automated Omnichannel Daily Briefing
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Digest priorities, recurring themes, and follow-up actions across Website Chat, WhatsApp, and Messenger.
            </p>
          </div>
          <button
            type="button"
            disabled={isLoading}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
            aria-label="Close daily briefing modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Scope & Focus Controls */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5">
                {SCOPE_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setScope(opt)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      scope === opt
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt === 'All' ? 'All Channels' : opt}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3 text-[11px] text-slate-600">
                <span className="font-mono tabular-nums">
                  <strong className="font-semibold text-slate-900">{scopedConversations.length}</strong> threads
                </span>
                <span className="font-mono tabular-nums">
                  <strong className="font-semibold text-rose-700">{hotCount}</strong> hot
                </span>
                <span className="font-mono tabular-nums">
                  <strong className="font-semibold text-blue-700">{unreadCount}</strong> unread
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex flex-1 items-center gap-2">
                <input
                  type="text"
                  value={focusNote}
                  onChange={(e) => setFocusNote(e.target.value)}
                  placeholder="Optional focus note (e.g. Highlight pricing objections and agency leads)..."
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                />
                <VoiceRecorderButton
                  variant="compact"
                  mode="auto"
                  disabled={isLoading}
                  contextHint="focus note for daily omnichannel inbox briefing"
                  title="Dictate focus note"
                  onInterimTranscript={setInterimNote}
                  onError={(msg) => {
                    if (msg) setError(msg);
                    setInterimNote('');
                  }}
                  onTranscript={(text) => {
                    setFocusNote((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
                    setInterimNote('');
                  }}
                />
              </div>

              <button
                type="button"
                disabled={isLoading || scopedConversations.length === 0}
                onClick={handleGenerate}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Generating...
                  </>
                ) : briefing ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" />
                    Refresh Briefing
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    Generate Briefing
                  </>
                )}
              </button>
            </div>

            {interimNote && (
              <p className="text-[11px] italic text-emerald-700">
                Listening: {interimNote}
              </p>
            )}

            <div className="flex items-center justify-between border-t border-slate-200/80 pt-2.5 text-[11px]">
              <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={autoBriefEnabled}
                  onChange={(e) => onToggleAutoBrief(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="font-medium">
                  Auto-generate daily digest once per day when opening Inbox
                </span>
              </label>
              {briefing && (
                <span className="font-mono text-[10px] text-slate-500">
                  Saved {briefing.generatedDate} · {briefing.generatedAt}
                </span>
              )}
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Briefing Output */}
          {!briefing && !isLoading ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center">
              <Sparkles className="mx-auto mb-2.5 h-6 w-6 text-blue-500" />
              <p className="text-sm font-semibold text-slate-900">Ready for your daily inbox digest</p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                Gemini AI will synthesize all active threads across your selected channels into a prioritized action plan with direct thread links.
              </p>
            </div>
          ) : isLoading && !briefing ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50/40 py-14 text-center">
              <Loader2 className="mb-3 h-6 w-6 animate-spin text-blue-600" />
              <p className="text-xs font-semibold text-slate-800">
                Reading {scopedConversations.length} omnichannel conversations...
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Ranking urgency, recurring themes, and immediate quick wins.
              </p>
            </div>
          ) : briefing ? (
            <div className={`space-y-5 ${isLoading ? 'opacity-60 transition-opacity' : ''}`}>
              {/* Headline Card */}
              <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50/80 via-white to-slate-50 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getSentimentStyle(briefing.overallSentiment)}`}
                      >
                        {briefing.overallSentiment} Sentiment
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {briefing.channelScope} · {briefing.conversationCount} threads
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-base font-bold text-slate-900">
                      {briefing.headline}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyDigest}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {copied ? (
                      <>
                        <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-slate-500" />
                        Copy Digest
                      </>
                    )}
                  </button>
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-slate-700">
                  {briefing.executiveSummary}
                </p>
              </div>

              {/* Channel Breakdown */}
              {briefing.channelBreakdown.length > 0 && (
                <div>
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Channel Breakdown
                  </h4>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {briefing.channelBreakdown.map((ch) => {
                      const Icon = getChannelIcon(ch.channel);
                      return (
                        <div
                          key={ch.channel}
                          className="rounded-xl border border-slate-200 bg-white p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                              <Icon className="h-3.5 w-3.5 text-blue-600" />
                              {ch.channel}
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                              {ch.threadCount}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                            {ch.highlight}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Priority Threads */}
              {briefing.priorityThreads.length > 0 && (
                <div>
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Priority Threads Requiring Attention
                  </h4>
                  <div className="space-y-2">
                    {briefing.priorityThreads.map((item) => (
                      <div
                        key={item.conversationId}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-slate-900">
                              {item.customerName}
                            </span>
                            <span className="text-[11px] text-slate-500">{item.channel}</span>
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getUrgencyStyle(item.urgency)}`}
                            >
                              {item.urgency}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600">{item.reason}</p>
                          <p className="mt-0.5 text-[11px] font-medium text-blue-700">
                            Next: {item.suggestedNextStep}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            onOpenConversation(item.conversationId);
                            onClose();
                          }}
                          className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap"
                        >
                          Open Thread
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Key Themes & Quick Wins */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {briefing.keyThemes.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      Recurring Themes
                    </h4>
                    <ul className="space-y-1.5 text-xs text-slate-700">
                      {briefing.keyThemes.map((theme, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                          <span>{theme}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {briefing.quickWins.length > 0 && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                    <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                      Immediate Quick Wins
                    </h4>
                    <ul className="space-y-1.5 text-xs text-emerald-950">
                      {briefing.quickWins.map((win, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>{win}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
