import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  FileText,
  Globe,
  Loader2,
  MessageCircle,
  MessageSquare,
  Search,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import { EmailTemplateManagerModal } from './EmailTemplateManagerModal';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import type {
  ChannelType,
  ChatMessage,
  CrmLead,
  EmailTemplate,
  InboxConversation,
  LeadScore,
} from '../types';

interface InboxModuleProps {
  organizationName: string;
  conversations: InboxConversation[];
  leads?: CrmLead[];
  emailTemplates?: EmailTemplate[];
  onSaveEmailTemplate?: (template: EmailTemplate) => void;
  onDeleteEmailTemplate?: (templateId: string) => void;
  onUpdateConversation: (conv: InboxConversation) => void;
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

export const InboxModule: React.FC<InboxModuleProps> = ({
  organizationName,
  conversations,
  leads = [],
  emailTemplates = [],
  onSaveEmailTemplate,
  onDeleteEmailTemplate,
  onUpdateConversation,
  onSyncLeadScore,
  onLogAiActivity,
}) => {
  const [channelFilter, setChannelFilter] = useState<'All' | ChannelType>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(conversations[0]?.id ?? '');
  const [composerText, setComposerText] = useState('');
  const [composerRole, setComposerRole] = useState<'customer' | 'agent'>('customer');
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(true);
  const [tone, setTone] = useState('Warm & Professional');
  const [isGenerating, setIsGenerating] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((conv) => {
      const matchesChannel = channelFilter === 'All' || conv.channel === channelFilter;
      const matchesQuery =
        !q ||
        conv.customerName.toLowerCase().includes(q) ||
        conv.company.toLowerCase().includes(q) ||
        conv.messages.some((m) => m.text.toLowerCase().includes(q));
      return matchesChannel && matchesQuery;
    });
  }, [conversations, channelFilter, searchQuery]);

  const activeConversation = useMemo(
    () =>
      conversations.find((c) => c.id === selectedId) ??
      filteredConversations[0] ??
      conversations[0] ??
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
        </div>
      </div>

      {/* Main 3-Pane Inbox Workspace */}
      <div className="grid min-h-[600px] grid-cols-1 overflow-hidden rounded-xl border border-slate-200 bg-white lg:grid-cols-12">
        {/* Conversation List */}
        <div className="flex flex-col border-b border-slate-200 lg:col-span-4 xl:col-span-3 lg:border-b-0 lg:border-r">
          <div className="border-b border-slate-100 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search messages..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-[320px] flex-1 divide-y divide-slate-100 overflow-y-auto lg:max-h-[560px]">
            {filteredConversations.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500">
                No conversations match this channel filter.
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const ChannelIcon = getChannelIcon(conv.channel);
                const lastMsg = conv.messages[conv.messages.length - 1];
                const isSelected = activeConversation?.id === conv.id;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(conv.id);
                      setApiError(null);
                      if (conv.unread) {
                        onUpdateConversation({ ...conv, unread: false });
                      }
                    }}
                    className={`block w-full p-4 text-left transition-colors ${
                      isSelected ? 'bg-blue-50/75' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 font-display text-xs font-semibold text-white">
                          {conv.initials}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-display text-xs font-semibold text-slate-900">
                            {conv.customerName}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">{conv.company}</p>
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {conv.lastMessageTime}
                      </span>
                    </div>

                    <p className="mt-2 line-clamp-2 text-xs text-slate-600">
                      {lastMsg?.text ?? 'No messages yet'}
                    </p>

                    <div className="mt-2 flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <ChannelIcon className="h-3 w-3" />
                        {conv.channel}
                      </span>
                      <span className={`font-semibold ${getScoreTextColor(conv.leadScore)}`}>
                        {conv.leadScore}
                      </span>
                    </div>
                  </button>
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

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowTemplateModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                  >
                    <FileText className="h-3.5 w-3.5 text-slate-500" />
                    Templates
                  </button>
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={handleManualAiDraft}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-60 whitespace-nowrap"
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

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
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
                    disabled={isGenerating}
                    contextHint={
                      composerRole === 'customer'
                        ? `customer chat message from ${activeConversation.customerName} on ${activeConversation.channel}`
                        : `agent reply to ${activeConversation.customerName} on ${activeConversation.channel}`
                    }
                    title="Record voice message and transcribe with Gemini AI"
                    onError={(msg) => setApiError(msg)}
                    onTranscript={(transcript) => {
                      setComposerText((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
                      onLogAiActivity(
                        'Gemini AI transcribed voice message',
                        `Converted voice clip to text in ${activeConversation.channel} thread with ${activeConversation.customerName}.`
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
              </div>
            </>
          )}
        </div>

        {/* Right Context Sidebar */}
        <div className="hidden border-l border-slate-200 bg-slate-50/40 p-5 xl:col-span-3 xl:block">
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
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Engine</dt>
                    <dd className="font-mono text-blue-700">gemini-2.5-flash</dd>
                  </div>
                </dl>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Select a conversation to view CRM details.</p>
          )}
        </div>
      </div>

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
