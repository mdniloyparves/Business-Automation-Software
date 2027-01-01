import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  Bot,
  CalendarClock,
  Check,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Copy,
  FileText,
  Globe,
  Loader2,
  Mail,
  MailOpen,
  MessageCircle,
  MessageSquare,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  Send,
  Sparkles,
  Square,
  Tag,
  Trash2,
  Undo2,
  User,
  X,
} from 'lucide-react';
import { EmailTemplateManagerModal } from './EmailTemplateManagerModal';
import { InboxDailyBriefingModal } from './InboxDailyBriefingModal';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import type {
  ChannelType,
  ChatMessage,
  CrmLead,
  EmailTemplate,
  InboxConversation,
  InboxDailyBriefing,
  InboxThreadSummary,
  LeadScore,
  LeadTag,
} from '../types';

type InboxFolder = 'active' | 'unread' | 'archived';

interface InboxModuleProps {
  organizationName: string;
  conversations: InboxConversation[];
  leads?: CrmLead[];
  leadTags?: LeadTag[];
  emailTemplates?: EmailTemplate[];
  onSaveEmailTemplate?: (template: EmailTemplate) => void;
  onDeleteEmailTemplate?: (templateId: string) => void;
  onUpdateConversation: (conv: InboxConversation) => void;
  onBulkUpdateConversations?: (ids: string[], patch: Partial<InboxConversation>) => void;
  onBatchTransformConversations?: (
    ids: string[],
    updater: (conv: InboxConversation) => InboxConversation,
    actionSummary: string
  ) => void;
  onDeleteConversations?: (ids: string[]) => void;
  onRestoreConversations?: (snapshots: InboxConversation[]) => void;
  onSyncLeadScore: (leadId: string | undefined, score: LeadScore, note?: string) => void;
  onLogAiActivity: (title: string, detail: string) => void;
}

const CHANNEL_FILTERS: ('All' | ChannelType)[] = [
  'All',
  'Website Chat',
  'WhatsApp',
  'Facebook Messenger',
];

const QUICK_CUSTOMER_PROMPTS = [
  'Can I switch from Monthly to Yearly billing later and keep all my workflows?',
  'Do you integrate WhatsApp reminders for appointments next week?',
  'We have 8 team members—which plan fits our agency best?',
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

function getScoreTextColor(score: LeadScore) {
  if (score === 'Hot') return 'text-rose-700';
  if (score === 'Warm') return 'text-amber-700';
  return 'text-slate-600';
}

function getThreadSentimentStyle(sentiment: InboxThreadSummary['sentiment']) {
  if (sentiment === 'Buying Ready') return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  if (sentiment === 'Positive') return 'border-blue-200 bg-blue-50 text-blue-700';
  if (sentiment === 'Frustrated') return 'border-rose-200 bg-rose-50 text-rose-700';
  return 'border-slate-200 bg-slate-100 text-slate-700';
}

function getBriefingStorageKey(orgName: string) {
  return `bas-inbox-daily-briefing-${orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

function getAutoBriefStorageKey(orgName: string) {
  return `bas-inbox-auto-brief-${orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

export const InboxModule: React.FC<InboxModuleProps> = ({
  organizationName,
  conversations,
  leads = [],
  leadTags = [],
  emailTemplates = [],
  onSaveEmailTemplate,
  onDeleteEmailTemplate,
  onUpdateConversation,
  onBulkUpdateConversations,
  onBatchTransformConversations,
  onDeleteConversations,
  onRestoreConversations,
  onSyncLeadScore,
  onLogAiActivity,
}) => {
  const [channelFilter, setChannelFilter] = useState<'All' | ChannelType>('All');
  const [folderFilter, setFolderFilter] = useState<InboxFolder>('active');
  const [tagFilter, setTagFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(conversations[0]?.id ?? '');
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedConvIds, setSelectedConvIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [showBulkTagMenu, setShowBulkTagMenu] = useState(false);
  const [customTagInput, setCustomTagInput] = useState('');
  const [batchFeedback, setBatchFeedback] = useState<{
    message: string;
    previousSnapshots: InboxConversation[];
  } | null>(null);
  const lastClickedIndexRef = useRef<number | null>(null);
  const bulkTagMenuRef = useRef<HTMLDivElement>(null);
  const batchFeedbackTimerRef = useRef<number | null>(null);
  const [composerText, setComposerText] = useState('');
  const [composerRole, setComposerRole] = useState<'customer' | 'agent'>('customer');
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(true);
  const [tone, setTone] = useState('Warm & Professional');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [summaryNotice, setSummaryNotice] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [showBriefingModal, setShowBriefingModal] = useState(false);
  const [showMobileSummary, setShowMobileSummary] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [dictationMode, setDictationMode] = useState<'auto' | 'gemini'>('auto');
  const [dailyBriefing, setDailyBriefing] = useState<InboxDailyBriefing | null>(() => {
    try {
      const raw = window.localStorage.getItem(getBriefingStorageKey(organizationName));
      return raw ? (JSON.parse(raw) as InboxDailyBriefing) : null;
    } catch {
      return null;
    }
  });
  const [autoBriefEnabled, setAutoBriefEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(getAutoBriefStorageKey(organizationName)) === 'true';
    } catch {
      return false;
    }
  });
  const autoBriefRanRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const todayIso = new Date().toISOString().slice(0, 10);
  const hasTodaysBriefing = Boolean(dailyBriefing && dailyBriefing.generatedDate === todayIso);

  const handleSaveDailyBriefing = useCallback(
    (briefing: InboxDailyBriefing) => {
      setDailyBriefing(briefing);
      try {
        window.localStorage.setItem(
          getBriefingStorageKey(organizationName),
          JSON.stringify(briefing)
        );
      } catch {
        // Ignore storage quota issues
      }
    },
    [organizationName]
  );

  const handleToggleAutoBrief = useCallback(
    (enabled: boolean) => {
      setAutoBriefEnabled(enabled);
      try {
        window.localStorage.setItem(getAutoBriefStorageKey(organizationName), String(enabled));
      } catch {
        // Ignore storage errors
      }
    },
    [organizationName]
  );

  // Optional once-per-day automated daily briefing when Inbox opens
  useEffect(() => {
    if (!autoBriefEnabled || hasTodaysBriefing || autoBriefRanRef.current) return;
    if (conversations.length === 0) return;
    autoBriefRanRef.current = true;

    let cancelled = false;
    const runAutoBrief = async () => {
      try {
        const response = await fetch('/api/ai/inbox-daily-briefing', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organizationName,
            channelScope: 'All',
            focusNote: 'Automated daily morning digest.',
            conversations: conversations.slice(0, 20).map((c) => ({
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
        if (!response.ok || cancelled) return;
        const data = (await response.json()) as InboxDailyBriefing;
        if (cancelled) return;
        handleSaveDailyBriefing(data);
        onLogAiActivity(
          'Auto-generated daily inbox briefing',
          `Digest ready across ${data.conversationCount} omnichannel conversations.`
        );
      } catch {
        // Keep silent on background auto-brief; manual button surfaces any errors clearly.
      }
    };
    void runAutoBrief();
    return () => {
      cancelled = true;
    };
  }, [autoBriefEnabled, hasTodaysBriefing, conversations, organizationName, handleSaveDailyBriefing, onLogAiActivity]);

  const folderCounts = useMemo(() => {
    let active = 0;
    let unread = 0;
    let archived = 0;
    for (const c of conversations) {
      if (c.archived) {
        archived += 1;
      } else {
        active += 1;
        if (c.unread) unread += 1;
      }
    }
    return { active, unread, archived };
  }, [conversations]);

  const availableTagNames = useMemo(() => {
    const names = new Set<string>();
    for (const t of leadTags) {
      if (t.name.trim()) names.add(t.name.trim());
    }
    for (const c of conversations) {
      for (const tag of c.tags ?? []) {
        if (tag.trim()) names.add(tag.trim());
      }
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [leadTags, conversations]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((conv) => {
      const matchesFolder =
        folderFilter === 'archived'
          ? Boolean(conv.archived)
          : folderFilter === 'unread'
            ? !conv.archived && conv.unread
            : !conv.archived;
      const matchesChannel = channelFilter === 'All' || conv.channel === channelFilter;
      const matchesTag = tagFilter === 'All' || (conv.tags ?? []).includes(tagFilter);
      const matchesQuery =
        !q ||
        conv.customerName.toLowerCase().includes(q) ||
        conv.company.toLowerCase().includes(q) ||
        (conv.tags ?? []).some((tag) => tag.toLowerCase().includes(q)) ||
        conv.messages.some((m) => m.text.toLowerCase().includes(q));
      return matchesFolder && matchesChannel && matchesTag && matchesQuery;
    });
  }, [conversations, folderFilter, channelFilter, tagFilter, searchQuery]);

  // Keep selected IDs synced when conversations are deleted or hidden outside current view
  useEffect(() => {
    const existingIds = new Set(conversations.map((c) => c.id));
    setSelectedConvIds((prev) => {
      const next = prev.filter((id) => existingIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [conversations]);

  // Close bulk tag popover on outside click / Escape
  useEffect(() => {
    if (!showBulkTagMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (bulkTagMenuRef.current && !bulkTagMenuRef.current.contains(e.target as Node)) {
        setShowBulkTagMenu(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowBulkTagMenu(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [showBulkTagMenu]);

  useEffect(() => {
    return () => {
      if (batchFeedbackTimerRef.current !== null) {
        window.clearTimeout(batchFeedbackTimerRef.current);
      }
    };
  }, []);

  const showBatchToast = useCallback((message: string, previousSnapshots: InboxConversation[]) => {
    setBatchFeedback({ message, previousSnapshots });
    if (batchFeedbackTimerRef.current !== null) {
      window.clearTimeout(batchFeedbackTimerRef.current);
    }
    batchFeedbackTimerRef.current = window.setTimeout(() => {
      setBatchFeedback(null);
      batchFeedbackTimerRef.current = null;
    }, 6000);
  }, []);

  const selectedSnapshots = useMemo(() => {
    const idSet = new Set(selectedConvIds);
    return conversations.filter((c) => idSet.has(c.id));
  }, [conversations, selectedConvIds]);

  const toggleConversationSelection = useCallback(
    (convId: string, index: number, shiftKey: boolean) => {
      setConfirmBulkDelete(false);
      setShowBulkTagMenu(false);
      if (shiftKey && lastClickedIndexRef.current !== null) {
        const start = Math.min(lastClickedIndexRef.current, index);
        const end = Math.max(lastClickedIndexRef.current, index);
        const rangeIds = filteredConversations.slice(start, end + 1).map((c) => c.id);
        setSelectedConvIds((prev) => Array.from(new Set([...prev, ...rangeIds])));
        return;
      }
      lastClickedIndexRef.current = index;
      setSelectedConvIds((prev) =>
        prev.includes(convId) ? prev.filter((id) => id !== convId) : [...prev, convId]
      );
    },
    [filteredConversations]
  );

  const applyBatchTransform = useCallback(
    (
      ids: string[],
      updater: (conv: InboxConversation) => InboxConversation,
      summary: string,
      clearSelection = true
    ) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const snapshots = conversations.filter((c) => idSet.has(c.id));
      if (onBatchTransformConversations) {
        onBatchTransformConversations(ids, updater, summary);
      } else {
        snapshots.forEach((c) => onUpdateConversation(updater(c)));
      }
      showBatchToast(summary, snapshots);
      setConfirmBulkDelete(false);
      if (clearSelection) {
        setSelectedConvIds([]);
        setShowBulkTagMenu(false);
      }
    },
    [conversations, onBatchTransformConversations, onUpdateConversation, showBatchToast]
  );

  const handleBatchSetTag = useCallback(
    (tagName: string, mode: 'add' | 'remove') => {
      const clean = tagName.trim();
      if (!clean || selectedConvIds.length === 0) return;
      const count = selectedConvIds.length;
      applyBatchTransform(
        selectedConvIds,
        (conv) => {
          const current = conv.tags ?? [];
          if (mode === 'add') {
            if (current.includes(clean)) return conv;
            return { ...conv, tags: [...current, clean] };
          }
          return { ...conv, tags: current.filter((t) => t !== clean) };
        },
        mode === 'add'
          ? `Tagged ${count} thread${count === 1 ? '' : 's'} with "${clean}"`
          : `Removed "${clean}" from ${count} thread${count === 1 ? '' : 's'}`,
        false
      );
    },
    [applyBatchTransform, selectedConvIds]
  );

  const handleBatchDelete = useCallback(() => {
    if (!onDeleteConversations || selectedConvIds.length === 0) return;
    const snapshots = selectedSnapshots;
    const count = snapshots.length;
    onDeleteConversations(selectedConvIds);
    showBatchToast(`Deleted ${count} thread${count === 1 ? '' : 's'}`, snapshots);
    setSelectedConvIds([]);
    setConfirmBulkDelete(false);
    setShowBulkTagMenu(false);
  }, [onDeleteConversations, selectedConvIds, selectedSnapshots, showBatchToast]);

  const handleUndoBatch = useCallback(() => {
    if (!batchFeedback) return;
    if (onRestoreConversations) {
      onRestoreConversations(batchFeedback.previousSnapshots);
    } else {
      batchFeedback.previousSnapshots.forEach((snap) => onUpdateConversation(snap));
    }
    setBatchFeedback(null);
    if (batchFeedbackTimerRef.current !== null) {
      window.clearTimeout(batchFeedbackTimerRef.current);
      batchFeedbackTimerRef.current = null;
    }
  }, [batchFeedback, onRestoreConversations, onUpdateConversation]);

  const activeConversation = useMemo(
    () =>
      filteredConversations.find((c) => c.id === selectedId) ??
      conversations.find((c) => c.id === selectedId) ??
      filteredConversations[0] ??
      null,
    [conversations, filteredConversations, selectedId]
  );

  const linkedLead = useMemo(() => {
    if (!activeConversation) return undefined;
    if (activeConversation.linkedLeadId) {
      return leads.find((l) => l.id === activeConversation.linkedLeadId);
    }
    const email = activeConversation.email.toLowerCase();
    return leads.find((l) => l.email.toLowerCase() === email);
  }, [activeConversation, leads]);

  const templateContext = useMemo(
    () => ({
      name: activeConversation?.customerName ?? linkedLead?.name,
      company: activeConversation?.company ?? linkedLead?.company,
      email: activeConversation?.email ?? linkedLead?.email,
      phone: linkedLead?.phone,
      value: linkedLead?.value,
      stage: linkedLead?.stage,
      score: activeConversation?.leadScore ?? linkedLead?.score,
      owner: linkedLead?.owner,
      source: activeConversation?.channel ?? linkedLead?.source,
      senderOrg: organizationName,
    }),
    [activeConversation, linkedLead, organizationName]
  );

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 60);
  };

  const requestGeminiReply = async (conv: InboxConversation, messagesToSend: ChatMessage[]) => {
    setIsGenerating(true);
    setApiError(null);
    try {
      const response = await fetch('/api/ai/inbox-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: conv.customerName,
          channel: conv.channel,
          organizationName,
          tone,
          messages: messagesToSend.map((m) => ({
            sender: m.sender,
            text: m.text,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Server error (${response.status})`);
      }

      const aiMsg: ChatMessage = {
        id: `msg-${Date.now()}-ai`,
        sender: 'ai',
        text: data.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        leadScoreHint: data.leadScore as LeadScore,
        intentHint: data.intent,
      };

      const nextScore = (['Hot', 'Warm', 'Cold'].includes(data.leadScore)
        ? data.leadScore
        : conv.leadScore) as LeadScore;

      onUpdateConversation({
        ...conv,
        unread: false,
        lastMessageTime: 'Just now',
        leadScore: nextScore,
        suggestedAction: data.suggestedAction || conv.suggestedAction,
        messages: [...messagesToSend, aiMsg],
      });

      onSyncLeadScore(
        conv.linkedLeadId,
        nextScore,
        data.intent ? `AI Inbox detected: ${data.intent}` : undefined
      );
      onLogAiActivity(
        `Gemini AI replied on ${conv.channel}`,
        `Generated response for ${conv.customerName} (${nextScore} lead · ${data.intent || 'Inquiry'}).`
      );
      scrollToBottom();
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to generate Gemini AI reply.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSendMessage = async (textOverride?: string) => {
    if (!activeConversation) return;
    const text = (textOverride ?? composerText).trim();
    if (!text) return;

    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender: composerRole,
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextMessages = [...activeConversation.messages, newMsg];
    const updatedConv: InboxConversation = {
      ...activeConversation,
      unread: false,
      lastMessageTime: 'Just now',
      messages: nextMessages,
    };

    onUpdateConversation(updatedConv);
    if (!textOverride) setComposerText('');
    setApiError(null);
    scrollToBottom();

    if (composerRole === 'customer' && autoReplyEnabled) {
      await requestGeminiReply(updatedConv, nextMessages);
    }
  };

  const handleManualAiDraft = async () => {
    if (!activeConversation) return;
    await requestGeminiReply(activeConversation, activeConversation.messages);
  };

  const handleSummarizeConversation = async () => {
    if (!activeConversation || activeConversation.messages.length === 0) return;
    setIsSummarizing(true);
    setApiError(null);
    setSummaryNotice(null);
    try {
      const response = await fetch('/api/ai/inbox-thread-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationName,
          conversation: {
            customerName: activeConversation.customerName,
            company: activeConversation.company,
            channel: activeConversation.channel,
            leadScore: activeConversation.leadScore,
            messages: activeConversation.messages.map((m) => ({
              sender: m.sender,
              text: m.text,
              timestamp: m.timestamp,
            })),
          },
          linkedLead: linkedLead
            ? {
                name: linkedLead.name,
                stage: linkedLead.stage,
                value: linkedLead.value,
                score: linkedLead.score,
              }
            : null,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Server error (${response.status})`);
      }

      const aiSummary = data as InboxThreadSummary;
      onUpdateConversation({
        ...activeConversation,
        aiSummary,
      });
      setShowMobileSummary(true);
      setSummaryNotice('Interaction summary updated.');
      window.setTimeout(() => setSummaryNotice(null), 2600);
      onLogAiActivity(
        `Gemini AI summarized ${activeConversation.channel} thread`,
        `Created handoff brief for ${activeConversation.customerName} (${aiSummary.sentiment} · ${aiSummary.intent}).`
      );
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to summarize conversation.');
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleToggleSummaryAction = (actionIndex: number) => {
    if (!activeConversation?.aiSummary) return;
    const updatedSteps = activeConversation.aiSummary.nextSteps.map((step, idx) =>
      idx === actionIndex ? { ...step, completed: !step.completed } : step
    );
    onUpdateConversation({
      ...activeConversation,
      aiSummary: {
        ...activeConversation.aiSummary,
        nextSteps: updatedSteps,
      },
    });
  };

  const handleCopyThreadSummary = async () => {
    if (!activeConversation?.aiSummary) return;
    const s = activeConversation.aiSummary;
    const lines = [
      `Interaction Summary — ${activeConversation.customerName} (${activeConversation.company})`,
      `Channel: ${activeConversation.channel} · Sentiment: ${s.sentiment} · Intent: ${s.intent}`,
      `Recommended Lead Score: ${s.recommendedLeadScore}`,
      '',
      s.summary,
      ...(s.keyPoints.length > 0
        ? ['', 'Key Points:', ...s.keyPoints.map((k) => `- ${k}`)]
        : []),
      ...(s.openQuestions.length > 0
        ? ['', 'Open Questions:', ...s.openQuestions.map((q) => `- ${q}`)]
        : []),
      ...(s.nextSteps.length > 0
        ? [
            '',
            'Next Steps:',
            ...s.nextSteps.map(
              (n) => `- [${n.completed ? 'x' : ' '}] (${n.priority}) ${n.title}: ${n.detail}`
            ),
          ]
        : []),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      setApiError('Could not copy summary to clipboard.');
    }
  };

  const handleInsertReplyOpener = () => {
    if (!activeConversation?.aiSummary?.suggestedReplyOpener) return;
    setComposerRole('agent');
    setComposerText(activeConversation.aiSummary.suggestedReplyOpener);
    setSummaryNotice('Inserted opener into reply box.');
    window.setTimeout(() => setSummaryNotice(null), 2200);
  };

  const handleApplyRecommendedScore = () => {
    if (!activeConversation?.aiSummary) return;
    const nextScore = activeConversation.aiSummary.recommendedLeadScore;
    onUpdateConversation({
      ...activeConversation,
      leadScore: nextScore,
    });
    onSyncLeadScore(
      activeConversation.linkedLeadId,
      nextScore,
      `Synced from AI thread summary (${activeConversation.aiSummary.intent})`
    );
    setSummaryNotice(`Updated lead score to ${nextScore}.`);
    window.setTimeout(() => setSummaryNotice(null), 2200);
  };

  const activeSummary = activeConversation?.aiSummary ?? null;
  const completedStepsCount = activeSummary
    ? activeSummary.nextSteps.filter((s) => s.completed).length
    : 0;

  return (
    <div className="space-y-4">
      {/* Top Bar Controls */}
      <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {CHANNEL_FILTERS.map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setChannelFilter(ch)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                channelFilter === ch
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {ch}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <label htmlFor="ai-tone" className="font-medium">
              Tone
            </label>
            <select
              id="ai-tone"
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
            >
              <option>Warm & Professional</option>
              <option>Concise & Direct</option>
              <option>Friendly Sales</option>
            </select>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={autoReplyEnabled}
            onClick={() => setAutoReplyEnabled((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              autoReplyEnabled
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            Auto-Reply: {autoReplyEnabled ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            onClick={() => setShowBriefingModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
          >
            <CalendarClock className="h-3.5 w-3.5 text-emerald-400" />
            Daily Briefing
            {hasTodaysBriefing && (
              <span
                className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                title={`Today's briefing ready (${dailyBriefing?.generatedAt})`}
              />
            )}
          </button>
        </div>
      </div>

      {/* Compact Daily Briefing Banner when today's digest is ready */}
      {hasTodaysBriefing && dailyBriefing && (
        <div className="flex flex-col items-start justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/60 px-4 py-2.5 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-center gap-2.5">
            <Sparkles className="h-4 w-4 shrink-0 text-blue-600" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900">
                Today’s Briefing: {dailyBriefing.headline}
              </p>
              <p className="truncate text-[11px] text-slate-600">
                {dailyBriefing.overallSentiment} sentiment · {dailyBriefing.priorityThreads.length} priority thread{dailyBriefing.priorityThreads.length === 1 ? '' : 's'} · Saved at {dailyBriefing.generatedAt}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowBriefingModal(true)}
            className="shrink-0 rounded-lg border border-blue-200 bg-white px-3 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-50 whitespace-nowrap"
          >
            Open Digest
          </button>
        </div>
      )}

      {/* Main 3-Pane Inbox Workspace */}
      <div className="grid min-h-[600px] grid-cols-1 overflow-hidden rounded-xl border border-slate-200 bg-white lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900">
        {/* Conversation List */}
        <div className="flex flex-col border-b border-slate-200 lg:col-span-4 xl:col-span-3 lg:border-b-0 lg:border-r dark:border-slate-800">
          <div className="space-y-2.5 border-b border-slate-100 p-3 dark:border-slate-800">
            {/* Folder Tabs: Active / Unread / Archived */}
            <div
              className="grid grid-cols-3 rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold dark:bg-slate-800"
              role="tablist"
              aria-label="Conversation folders"
            >
              {(
                [
                  { id: 'active', label: 'Active', count: folderCounts.active },
                  { id: 'unread', label: 'Unread', count: folderCounts.unread },
                  { id: 'archived', label: 'Archived', count: folderCounts.archived },
                ] as { id: InboxFolder; label: string; count: number }[]
              ).map((tab) => {
                const isActive = folderFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setFolderFilter(tab.id);
                      setSelectedConvIds([]);
                      setConfirmBulkDelete(false);
                      setShowBulkTagMenu(false);
                      lastClickedIndexRef.current = null;
                    }}
                    className={`inline-flex items-center justify-center gap-1 rounded-md px-1.5 py-1 transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.count > 0 && (
                      <span
                        className={`font-mono text-[10px] tabular-nums ${
                          isActive
                            ? tab.id === 'unread'
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-500 dark:text-slate-300'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search messages or tags..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setBulkMode((v) => !v);
                  setSelectedConvIds([]);
                  setConfirmBulkDelete(false);
                  setShowBulkTagMenu(false);
                  lastClickedIndexRef.current = null;
                }}
                className={`shrink-0 rounded-lg border px-2.5 py-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  bulkMode || selectedConvIds.length > 0
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {bulkMode || selectedConvIds.length > 0 ? 'Done' : 'Select'}
              </button>
            </div>

            {/* Compact tag filter when tags are present */}
            {availableTagNames.length > 0 && (
              <div className="flex items-center gap-2 text-[11px]">
                <Tag className="h-3 w-3 shrink-0 text-slate-400" />
                <select
                  aria-label="Filter conversations by tag"
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  className="min-w-0 flex-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="All">All tags</option>
                  {availableTagNames.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                {tagFilter !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setTagFilter('All')}
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    aria-label="Clear tag filter"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Undo Feedback Banner */}
            {batchFeedback && (
              <div
                role="status"
                className="flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-2 text-[11px] text-blue-900 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-200"
              >
                <span className="truncate font-medium">{batchFeedback.message}</span>
                <button
                  type="button"
                  onClick={handleUndoBatch}
                  className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-semibold text-blue-700 hover:bg-blue-100 dark:text-blue-300 dark:hover:bg-blue-900/60"
                >
                  <Undo2 className="h-3 w-3" />
                  Undo
                </button>
              </div>
            )}

            {/* Bulk Selection & Batch Actions Toolbar */}
            {(bulkMode || selectedConvIds.length > 0) && (
              <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50/50 p-2.5 text-[11px] dark:border-blue-900/70 dark:bg-slate-800/90">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        const visibleIds = filteredConversations.map((c) => c.id);
                        const allSelected =
                          visibleIds.length > 0 && visibleIds.every((id) => selectedConvIds.includes(id));
                        setSelectedConvIds(allSelected ? [] : visibleIds);
                        setConfirmBulkDelete(false);
                      }}
                      className="inline-flex items-center gap-1.5 font-semibold text-slate-800 hover:text-blue-700 dark:text-slate-100 dark:hover:text-blue-300"
                    >
                      {filteredConversations.length > 0 &&
                      filteredConversations.every((c) => selectedConvIds.includes(c.id)) ? (
                        <CheckSquare className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                      ) : (
                        <Square className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      {selectedConvIds.length > 0
                        ? `${selectedConvIds.length} selected`
                        : 'Select all'}
                    </button>

                    {folderFilter !== 'archived' && filteredConversations.some((c) => c.unread) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedConvIds(
                            filteredConversations.filter((c) => c.unread).map((c) => c.id)
                          );
                          setConfirmBulkDelete(false);
                        }}
                        className="font-medium text-blue-700 hover:underline dark:text-blue-400"
                      >
                        Unread
                      </button>
                    )}
                  </div>

                  {selectedConvIds.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedConvIds([]);
                        setConfirmBulkDelete(false);
                        setShowBulkTagMenu(false);
                      }}
                      className="font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      Clear
                    </button>
                  ) : (
                    <span className="text-[10px] text-slate-400">Shift-click for range</span>
                  )}
                </div>

                {selectedConvIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-blue-200/70 pt-2 dark:border-slate-700">
                    {/* Mark Read */}
                    <button
                      type="button"
                      onClick={() =>
                        applyBatchTransform(
                          selectedConvIds,
                          (c) => ({ ...c, unread: false }),
                          `Marked ${selectedConvIds.length} thread${selectedConvIds.length === 1 ? '' : 's'} as read`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:text-blue-300"
                    >
                      <MailOpen className="h-3 w-3" />
                      Read
                    </button>

                    {/* Mark Unread */}
                    <button
                      type="button"
                      onClick={() =>
                        applyBatchTransform(
                          selectedConvIds,
                          (c) => ({ ...c, unread: true }),
                          `Marked ${selectedConvIds.length} thread${selectedConvIds.length === 1 ? '' : 's'} unread`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:text-blue-300"
                    >
                      <Mail className="h-3 w-3" />
                      Unread
                    </button>

                    {/* Tag Popover */}
                    <div className="relative" ref={bulkTagMenuRef}>
                      <button
                        type="button"
                        aria-expanded={showBulkTagMenu}
                        onClick={() => {
                          setShowBulkTagMenu((v) => !v);
                          setConfirmBulkDelete(false);
                        }}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors ${
                          showBulkTagMenu
                            ? 'border-blue-500 bg-blue-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:text-blue-300'
                        }`}
                      >
                        <Tag className="h-3 w-3" />
                        Tag
                      </button>

                      {showBulkTagMenu && (
                        <div className="absolute left-0 z-30 mt-1.5 w-56 rounded-xl border border-slate-200 bg-white p-2.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                          <div className="mb-2 flex items-center justify-between">
                            <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                              Tag {selectedConvIds.length} selected
                            </p>
                            <button
                              type="button"
                              onClick={() => setShowBulkTagMenu(false)}
                              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                              aria-label="Close tag menu"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (!customTagInput.trim()) return;
                              handleBatchSetTag(customTagInput, 'add');
                              setCustomTagInput('');
                            }}
                            className="mb-2 flex items-center gap-1.5"
                          >
                            <input
                              type="text"
                              value={customTagInput}
                              onChange={(e) => setCustomTagInput(e.target.value)}
                              placeholder="New tag name..."
                              className="min-w-0 flex-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                            />
                            <button
                              type="submit"
                              disabled={!customTagInput.trim()}
                              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40"
                              aria-label="Create and apply tag"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </form>

                          <div className="max-h-40 space-y-0.5 overflow-y-auto">
                            {availableTagNames.length === 0 ? (
                              <p className="py-2 text-center text-[10px] text-slate-400">
                                Type a name above to create a tag.
                              </p>
                            ) : (
                              availableTagNames.map((tagName) => {
                                const appliedCount = selectedSnapshots.filter((c) =>
                                  (c.tags ?? []).includes(tagName)
                                ).length;
                                const allHave =
                                  selectedSnapshots.length > 0 &&
                                  appliedCount === selectedSnapshots.length;
                                return (
                                  <button
                                    key={tagName}
                                    type="button"
                                    onClick={() =>
                                      handleBatchSetTag(tagName, allHave ? 'remove' : 'add')
                                    }
                                    className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[11px] transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                                  >
                                    <span className="flex min-w-0 items-center gap-1.5 text-slate-800 dark:text-slate-200">
                                      {allHave ? (
                                        <CheckSquare className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                                      ) : (
                                        <Square className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                      )}
                                      <span className="truncate">{tagName}</span>
                                    </span>
                                    {appliedCount > 0 && (
                                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                                        {appliedCount}/{selectedSnapshots.length}
                                      </span>
                                    )}
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Archive / Restore */}
                    <button
                      type="button"
                      onClick={() => {
                        const restore = folderFilter === 'archived';
                        applyBatchTransform(
                          selectedConvIds,
                          (c) => ({ ...c, archived: !restore, unread: restore ? c.unread : false }),
                          restore
                            ? `Restored ${selectedConvIds.length} thread${selectedConvIds.length === 1 ? '' : 's'} to Active`
                            : `Archived ${selectedConvIds.length} thread${selectedConvIds.length === 1 ? '' : 's'}`
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:text-blue-300"
                    >
                      {folderFilter === 'archived' ? (
                        <>
                          <ArchiveRestore className="h-3 w-3" />
                          Restore
                        </>
                      ) : (
                        <>
                          <Archive className="h-3 w-3" />
                          Archive
                        </>
                      )}
                    </button>

                    {/* Lead Score */}
                    <select
                      aria-label="Bulk set lead score"
                      defaultValue=""
                      onChange={(e) => {
                        const val = e.target.value as LeadScore;
                        if (!val) return;
                        applyBatchTransform(
                          selectedConvIds,
                          (c) => ({ ...c, leadScore: val }),
                          `Set ${selectedConvIds.length} thread${selectedConvIds.length === 1 ? '' : 's'} to ${val}`
                        );
                        e.target.value = '';
                      }}
                      className="rounded-md border border-slate-200 bg-white px-1.5 py-1 text-[10px] font-semibold text-slate-700 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <option value="">Score...</option>
                      <option value="Hot">Hot</option>
                      <option value="Warm">Warm</option>
                      <option value="Cold">Cold</option>
                    </select>

                    {/* Inline Confirmed Delete */}
                    {onDeleteConversations && (
                      confirmBulkDelete ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={handleBatchDelete}
                            className="rounded-md bg-rose-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-rose-700"
                          >
                            Confirm ({selectedConvIds.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmBulkDelete(false)}
                            className="rounded-md px-1.5 py-1 text-[10px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmBulkDelete(true);
                            setShowBulkTagMenu(false);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="max-h-[320px] flex-1 divide-y divide-slate-100 overflow-y-auto lg:max-h-[560px] dark:divide-slate-800">
            {filteredConversations.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                {folderFilter === 'archived'
                  ? 'No archived conversations yet.'
                  : folderFilter === 'unread'
                    ? 'All caught up — no unread messages.'
                    : 'No conversations match the current filters.'}
              </div>
            ) : (
              filteredConversations.map((conv, index) => {
                const ChannelIcon = getChannelIcon(conv.channel);
                const lastMsg = conv.messages[conv.messages.length - 1];
                const isSelected = activeConversation?.id === conv.id;
                const isChecked = selectedConvIds.includes(conv.id);
                const showCheckbox = bulkMode || selectedConvIds.length > 0;
                const convTags = conv.tags ?? [];
                return (
                  <div
                    key={conv.id}
                    className={`group flex items-start gap-2.5 p-4 transition-colors ${
                      isChecked
                        ? 'bg-blue-50 dark:bg-blue-950/40'
                        : isSelected
                          ? 'bg-blue-50/75 dark:bg-slate-800/80'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <button
                      type="button"
                      aria-label={isChecked ? `Deselect ${conv.customerName}` : `Select ${conv.customerName}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleConversationSelection(conv.id, index, e.shiftKey);
                      }}
                      className={`mt-1 shrink-0 text-slate-400 transition-opacity hover:text-blue-600 ${
                        showCheckbox ? 'opacity-100' : 'opacity-40 group-hover:opacity-100 focus:opacity-100'
                      }`}
                    >
                      {isChecked ? (
                        <CheckSquare className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        if (bulkMode || e.shiftKey) {
                          toggleConversationSelection(conv.id, index, e.shiftKey);
                          return;
                        }
                        setSelectedId(conv.id);
                        setApiError(null);
                        if (conv.unread) {
                          onUpdateConversation({ ...conv, unread: false });
                        }
                      }}
                      className="block min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 font-display text-xs font-semibold text-white dark:bg-blue-600">
                            {conv.initials}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {conv.customerName}
                              {conv.unread && (
                                <span className="ml-1.5 font-sans text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                                  New
                                </span>
                              )}
                            </p>
                            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{conv.company}</p>
                          </div>
                        </div>
                        <span className="shrink-0 text-[11px] text-slate-400">
                          {conv.lastMessageTime}
                        </span>
                      </div>

                      <p className="mt-2 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                        {lastMsg?.text ?? 'No messages yet'}
                      </p>

                      <div className="mt-2 flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                          <ChannelIcon className="h-3 w-3" />
                          {conv.channel}
                        </span>
                        <span className={`font-semibold ${getScoreTextColor(conv.leadScore)}`}>
                          {conv.leadScore}
                        </span>
                      </div>

                      {convTags.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          <Tag className="h-2.5 w-2.5 shrink-0 text-slate-400" />
                          <span className="truncate">{convTags.slice(0, 3).join(' · ')}{convTags.length > 3 ? ` +${convTags.length - 3}` : ''}</span>
                        </div>
                      )}

                      {conv.aiSummary && (
                        <div className="mt-1.5 flex items-center gap-1 text-[10px] font-medium text-blue-700 dark:text-blue-400">
                          <ScrollText className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            Brief: {conv.aiSummary.sentiment} · {conv.aiSummary.nextSteps.filter((s) => s.completed).length}/{conv.aiSummary.nextSteps.length} steps
                          </span>
                        </div>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Active Chat Thread */}
        <div className="flex flex-col lg:col-span-8 xl:col-span-6">
          {!activeConversation ? (
            <div className="flex flex-1 flex-col items-center justify-center p-12 text-center">
              <MessageSquare className="mb-3 h-8 w-8 text-slate-300" />
              <p className="text-sm font-medium text-slate-700">No conversation selected</p>
              <p className="mt-1 text-xs text-slate-500">
                Load sample demo data to test Website Chat, WhatsApp, and Facebook Messenger with Gemini AI.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="truncate font-display text-sm font-semibold text-slate-900">
                    {activeConversation.customerName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {activeConversation.channel} · {activeConversation.company}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const nextArchived = !activeConversation.archived;
                      applyBatchTransform(
                        [activeConversation.id],
                        (c) => ({ ...c, archived: nextArchived, unread: nextArchived ? false : c.unread }),
                        nextArchived
                          ? `Archived ${activeConversation.customerName}`
                          : `Restored ${activeConversation.customerName} to Active`,
                        false
                      );
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    title={activeConversation.archived ? 'Restore to Active Inbox' : 'Archive conversation'}
                  >
                    {activeConversation.archived ? (
                      <>
                        <ArchiveRestore className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                        Restore
                      </>
                    ) : (
                      <>
                        <Archive className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                        Archive
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={isSummarizing}
                    onClick={handleSummarizeConversation}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-60 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-600 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
                  >
                    {isSummarizing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                    ) : (
                      <ScrollText className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    )}
                    {activeSummary ? 'Refresh Summary' : 'Summarize'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowTemplateModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <FileText className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                    Templates
                  </button>
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={handleManualAiDraft}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-60 whitespace-nowrap dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
                  >
                    {isGenerating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Generate AI Reply
                  </button>
                </div>
              </div>

              {/* Compact Summary Drawer Toggle for < xl screens */}
              {activeSummary && (
                <div className="border-b border-blue-100 bg-blue-50/45 px-5 py-2.5 xl:hidden">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                      <ScrollText className="h-3.5 w-3.5 text-blue-600" />
                      AI Summary · {activeSummary.sentiment}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowMobileSummary((v) => !v)}
                      className="text-[11px] font-semibold text-blue-700 hover:underline"
                    >
                      {showMobileSummary ? 'Hide' : 'View Brief'}
                    </button>
                  </div>
                  {showMobileSummary && (
                    <div className="mt-2 space-y-2 text-xs text-slate-700">
                      <p className="leading-relaxed">{activeSummary.summary}</p>
                      {activeSummary.suggestedReplyOpener && (
                        <button
                          type="button"
                          onClick={handleInsertReplyOpener}
                          className="rounded-md border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-700"
                        >
                          Insert Suggested Opener
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Message Stream */}
              <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50/70 p-5 max-h-[410px]">
                {activeConversation.messages.map((msg) => {
                  const isCustomer = msg.sender === 'customer';
                  const isAi = msg.sender === 'ai';
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isCustomer ? 'justify-start' : 'justify-end'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                          isCustomer
                            ? 'border border-slate-200 bg-white text-slate-800'
                            : isAi
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-900 text-white'
                        }`}
                      >
                        <div
                          className={`mb-1 flex items-center gap-1.5 text-[11px] font-medium ${
                            isCustomer ? 'text-slate-500' : 'text-blue-100'
                          }`}
                        >
                          {isCustomer ? (
                            <User className="h-3 w-3" />
                          ) : isAi ? (
                            <Bot className="h-3 w-3" />
                          ) : (
                            <User className="h-3 w-3" />
                          )}
                          <span>
                            {isCustomer
                              ? activeConversation.customerName
                              : isAi
                                ? 'Gemini AI Agent'
                                : 'Team Agent'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{msg.timestamp}</span>
                        </div>
                        <p className="whitespace-pre-wrap">{msg.text}</p>
                        {isAi && msg.intentHint && (
                          <p className="mt-2 border-t border-white/20 pt-1.5 text-[11px] text-blue-100">
                            Intent: {msg.intentHint} · Lead Score: {msg.leadScoreHint}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}

                {isGenerating && (
                  <div className="flex justify-end">
                    <div className="inline-flex items-center gap-2 rounded-xl bg-blue-50 px-4 py-2.5 text-xs font-medium text-blue-700 border border-blue-200">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Gemini AI is drafting a context-aware reply...
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Error Banner */}
              {apiError && (
                <div className="flex items-start gap-2 border-t border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <p>{apiError}</p>
                </div>
              )}

              {/* Composer */}
              <div className="border-t border-slate-200 bg-white p-4">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-md bg-slate-100 p-0.5">
                    <button
                      type="button"
                      onClick={() => setComposerRole('customer')}
                      className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        composerRole === 'customer'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Simulate Customer
                    </button>
                    <button
                      type="button"
                      onClick={() => setComposerRole('agent')}
                      className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        composerRole === 'agent'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Reply as Agent
                    </button>
                  </div>

                  {composerRole === 'customer' ? (
                    <span className="text-[11px] text-slate-500">
                      {autoReplyEnabled
                        ? 'AI Agent will respond automatically'
                        : 'Auto-reply paused'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowTemplateModal(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-900"
                    >
                      <FileText className="h-3 w-3" />
                      Insert Email Template ({emailTemplates.length})
                    </button>
                  )}
                </div>

                {composerRole === 'customer' && (
                  <div className="mb-2.5 flex flex-wrap gap-1.5">
                    {QUICK_CUSTOMER_PROMPTS.map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        disabled={isGenerating}
                        onClick={() => handleSendMessage(sample)}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-left text-[11px] text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
                      >
                        Test: “{sample.slice(0, 44)}...”
                      </button>
                    ))}
                  </div>
                )}

                {interimTranscript && (
                  <div className="mb-2 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs text-emerald-900">
                    <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-600" aria-hidden="true" />
                    <span className="font-semibold text-emerald-700 whitespace-nowrap">Listening:</span>
                    <span className="truncate italic">{interimTranscript}</span>
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setInterimTranscript('');
                    void handleSendMessage();
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={composerText}
                    onChange={(e) => setComposerText(e.target.value)}
                    placeholder={
                      composerRole === 'customer'
                        ? 'Type or dictate a test customer message...'
                        : 'Write or dictate a reply to the customer...'
                    }
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                  <VoiceRecorderButton
                    variant="compact"
                    mode={dictationMode}
                    disabled={isGenerating}
                    contextHint={
                      composerRole === 'customer'
                        ? `customer chat message from ${activeConversation.customerName} on ${activeConversation.channel}`
                        : `agent reply to ${activeConversation.customerName} on ${activeConversation.channel}`
                    }
                    title="Hands-free voice dictation"
                    onInterimTranscript={(text) => setInterimTranscript(text)}
                    onError={(msg) => {
                      setApiError(msg);
                      if (msg) setInterimTranscript('');
                    }}
                    onTranscript={(transcript) => {
                      setComposerText((prev) =>
                        prev.trim() ? `${prev.trim()} ${transcript}` : transcript
                      );
                      setInterimTranscript('');
                      onLogAiActivity(
                        dictationMode === 'gemini'
                          ? 'Gemini AI transcribed voice message'
                          : 'Dictated inbox message via voice',
                        `Converted speech to text in ${activeConversation.channel} thread with ${activeConversation.customerName}.`
                      );
                    }}
                  />
                  <button
                    type="submit"
                    disabled={isGenerating || !composerText.trim()}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send
                  </button>
                </form>

                <div className="mt-2 flex items-center justify-end gap-2 text-[11px] text-slate-500">
                  <span>Voice engine:</span>
                  <button
                    type="button"
                    onClick={() => setDictationMode((m) => (m === 'auto' ? 'gemini' : 'auto'))}
                    className="font-semibold text-slate-700 underline decoration-slate-300 underline-offset-2 hover:text-blue-700"
                  >
                    {dictationMode === 'auto' ? 'Live Web Speech (auto fallback)' : 'Gemini AI Audio'}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right Context Sidebar */}
        <div className="hidden max-h-[640px] overflow-y-auto border-l border-slate-200 bg-slate-50/40 p-5 xl:col-span-3 xl:block">
          {activeConversation ? (
            <div className="space-y-5">
              <div>
                <p className="text-[11px] font-medium text-slate-500">Contact Profile</p>
                <h3 className="mt-1 font-display text-sm font-bold text-slate-900">
                  {activeConversation.customerName}
                </h3>
                <p className="text-xs text-slate-600">{activeConversation.company}</p>
                <p className="mt-1 text-xs text-slate-500">{activeConversation.email}</p>
              </div>

              {/* AI Interaction Summary Card */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-900">
                    <ScrollText className="h-3.5 w-3.5 text-blue-600" />
                    Interaction Summary
                  </span>
                  <div className="flex items-center gap-1">
                    {activeSummary && (
                      <button
                        type="button"
                        onClick={handleCopyThreadSummary}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        title="Copy interaction summary"
                        aria-label="Copy interaction summary"
                      >
                        {copiedSummary ? (
                          <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isSummarizing}
                      onClick={handleSummarizeConversation}
                      className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-40"
                      title={activeSummary ? 'Refresh summary' : 'Generate summary'}
                      aria-label={activeSummary ? 'Refresh summary' : 'Generate summary'}
                    >
                      {isSummarizing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {summaryNotice && (
                  <p className="rounded-md bg-emerald-50 px-2 py-1 text-[10px] font-medium text-emerald-800">
                    {summaryNotice}
                  </p>
                )}

                {!activeSummary ? (
                  <div className="space-y-2.5 text-center py-2">
                    <p className="text-[11px] text-slate-500">
                      Summarize this thread into key points, open questions, and a handoff checklist.
                    </p>
                    <button
                      type="button"
                      disabled={isSummarizing}
                      onClick={handleSummarizeConversation}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {isSummarizing ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3" />
                      )}
                      {isSummarizing ? 'Summarizing...' : 'Summarize Thread'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getThreadSentimentStyle(activeSummary.sentiment)}`}
                      >
                        {activeSummary.sentiment}
                      </span>
                      <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                        {activeSummary.intent}
                      </span>
                    </div>

                    <p className="text-[11px] leading-relaxed text-slate-700">
                      {activeSummary.summary}
                    </p>

                    {activeSummary.keyPoints.length > 0 && (
                      <div>
                        <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                          Key Takeaways
                        </p>
                        <ul className="space-y-1 text-[11px] text-slate-700">
                          {activeSummary.keyPoints.map((pt, idx) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-blue-500" />
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {activeSummary.openQuestions.length > 0 && (
                      <div>
                        <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-amber-700">
                          Open Questions
                        </p>
                        <ul className="space-y-1 text-[11px] text-slate-700">
                          {activeSummary.openQuestions.map((q, idx) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
                              <span>{q}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {activeSummary.nextSteps.length > 0 && (
                      <div>
                        <div className="mb-1.5 flex items-center justify-between">
                          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                            Next Steps
                          </p>
                          <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                            {completedStepsCount}/{activeSummary.nextSteps.length} done
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {activeSummary.nextSteps.map((step, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleToggleSummaryAction(idx)}
                              className={`flex w-full items-start gap-2 rounded-lg border p-2 text-left transition-colors ${
                                step.completed
                                  ? 'border-emerald-200 bg-emerald-50/45'
                                  : 'border-slate-200 bg-slate-50/60 hover:border-blue-300'
                              }`}
                            >
                              <span
                                className={`mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                                  step.completed
                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                    : 'border-slate-300 bg-white'
                                }`}
                              >
                                {step.completed && <Check className="h-2.5 w-2.5" />}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span
                                  className={`block text-[11px] font-semibold leading-tight ${
                                    step.completed ? 'line-through text-slate-400' : 'text-slate-900'
                                  }`}
                                >
                                  {step.title}
                                </span>
                                {step.detail && (
                                  <span className="mt-0.5 block text-[10px] leading-snug text-slate-500">
                                    {step.detail}
                                  </span>
                                )}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5">
                      {activeSummary.suggestedReplyOpener && (
                        <button
                          type="button"
                          onClick={handleInsertReplyOpener}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap"
                        >
                          <Sparkles className="h-3 w-3" />
                          Insert Opener
                        </button>
                      )}
                      {activeSummary.recommendedLeadScore !== activeConversation.leadScore && (
                        <button
                          type="button"
                          onClick={handleApplyRecommendedScore}
                          className="inline-flex items-center justify-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-100 whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Set {activeSummary.recommendedLeadScore}
                        </button>
                      )}
                    </div>

                    <p className="text-[10px] text-slate-400">
                      Updated at {activeSummary.generatedAt}
                    </p>
                  </div>
                )}
              </div>

              <div className="border-t border-slate-200 pt-4">
                <p className="text-[11px] font-medium text-slate-500">AI Lead Score</p>
                <p className={`mt-1 font-display text-base font-bold ${getScoreTextColor(activeConversation.leadScore)}`}>
                  {activeConversation.leadScore} Lead
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Updates automatically when Gemini analyzes a new customer turn.
                </p>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <p className="text-[11px] font-medium text-slate-500">Recommended Next Step</p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                  {activeConversation.suggestedAction ||
                    'Send a test customer message to generate a tailored next action.'}
                </p>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <p className="text-[11px] font-medium text-slate-500">Channel Metadata</p>
                <dl className="mt-2 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Source</dt>
                    <dd className="font-medium text-slate-800">{activeConversation.channel}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Messages</dt>
                    <dd className="font-mono font-medium text-slate-800 tabular-nums">
                      {activeConversation.messages.length}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Select a conversation to view CRM details.</p>
          )}
        </div>
      </div>

      {showBriefingModal && (
        <InboxDailyBriefingModal
          organizationName={organizationName}
          conversations={conversations}
          activeChannelFilter={channelFilter}
          briefing={dailyBriefing}
          autoBriefEnabled={autoBriefEnabled}
          onToggleAutoBrief={handleToggleAutoBrief}
          onSaveBriefing={handleSaveDailyBriefing}
          onOpenConversation={(convId) => {
            const target = conversations.find((c) => c.id === convId);
            setSelectedId(convId);
            setChannelFilter('All');
            setApiError(null);
            if (target?.unread) {
              onUpdateConversation({ ...target, unread: false });
            }
          }}
          onLogAiActivity={onLogAiActivity}
          onClose={() => setShowBriefingModal(false)}
        />
      )}

      {showTemplateModal && onSaveEmailTemplate && onDeleteEmailTemplate && (
        <EmailTemplateManagerModal
          templates={emailTemplates}
          context={templateContext}
          modeLabel="Inbox Reply"
          onInsert={({ body, templateName }) => {
            setComposerRole('agent');
            setComposerText(body);
            onLogAiActivity(
              `Inserted template "${templateName}"`,
              `Prepared reply for ${activeConversation?.customerName ?? 'contact'}.`
            );
          }}
          onSaveTemplate={onSaveEmailTemplate}
          onDeleteTemplate={onDeleteEmailTemplate}
          onClose={() => setShowTemplateModal(false)}
        />
      )}
    </div>
  );
};
