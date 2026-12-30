import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Globe,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type { ChatWidgetConfig, DashboardModule, LeadScore } from '../types';

export interface WidgetLeadSubmission {
  name: string;
  email: string;
  phone: string;
  company: string;
  message: string;
}

export interface WidgetCaptureResult {
  leadId: string;
  conversationId: string;
}

interface ChatWidgetGeneratorProps {
  organizationName: string;
  config: ChatWidgetConfig;
  onChangeConfig: (next: ChatWidgetConfig) => void;
  onCaptureWidgetLead: (submission: WidgetLeadSubmission) => WidgetCaptureResult;
  onAppendWidgetAiReply: (
    result: WidgetCaptureResult,
    reply: string,
    leadScore: LeadScore,
    intent: string,
    suggestedAction: string
  ) => void;
  onNavigateModule: (module: DashboardModule) => void;
}

const ACCENT_SWATCHES = [
  { label: 'Royal Blue', hex: '#2563eb' },
  { label: 'Deep Navy', hex: '#0f172a' },
  { label: 'Emerald', hex: '#10b981' },
  { label: 'Slate', hex: '#334155' },
];

interface PreviewChatMessage {
  id: string;
  sender: 'bot' | 'visitor' | 'ai';
  text: string;
  time: string;
}

function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export const ChatWidgetGenerator: React.FC<ChatWidgetGeneratorProps> = ({
  organizationName,
  config,
  onChangeConfig,
  onCaptureWidgetLead,
  onAppendWidgetAiReply,
  onNavigateModule,
}) => {
  const [widgetOpen, setWidgetOpen] = useState(true);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  // Live preview visitor form state
  const [visitorName, setVisitorName] = useState('');
  const [visitorEmail, setVisitorEmail] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [visitorCompany, setVisitorCompany] = useState('');
  const [visitorMessage, setVisitorMessage] = useState('');

  const [isSending, setIsSending] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [activeCapture, setActiveCapture] = useState<WidgetCaptureResult | null>(null);
  const [capturedSummary, setCapturedSummary] = useState<string | null>(null);
  const [previewThread, setPreviewThread] = useState<PreviewChatMessage[]>([]);

  const safeAccent = isValidHexColor(config.accentColor) ? config.accentColor : '#2563eb';

  const enabledFieldsList = useMemo(() => {
    const keys: string[] = [];
    if (config.captureFields.name) keys.push('name');
    if (config.captureFields.email) keys.push('email');
    if (config.captureFields.phone) keys.push('phone');
    if (config.captureFields.company) keys.push('company');
    return keys;
  }, [config.captureFields]);

  const embedSnippet = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://app.businessautomation.example';
    const escapeAttr = (val: string) =>
      val.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    return [
      `<script`,
      `  src="${origin}/embed/chat-widget.js"`,
      `  data-widget-id="${escapeAttr(config.widgetId)}"`,
      `  data-title="${escapeAttr(config.widgetTitle)}"`,
      `  data-greeting="${escapeAttr(config.greetingMessage)}"`,
      `  data-color="${escapeAttr(safeAccent)}"`,
      `  data-position="${config.position}"`,
      `  data-fields="${enabledFieldsList.join(',')}"`,
      `  data-stage="${escapeAttr(config.defaultStage)}"`,
      `  data-ai-reply="${config.autoAiReply ? 'true' : 'false'}"`,
      `  data-domain="${escapeAttr(config.allowedDomain)}"`,
      `  async`,
      `></script>`,
    ].join('\n');
  }, [config, enabledFieldsList, safeAccent]);

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(embedSnippet);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 2400);
    } catch {
      // Fallback for restricted iframe clipboard permissions
      const area = document.createElement('textarea');
      area.value = embedSnippet;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 2400);
    }
  };

  const handleFieldToggle = (field: keyof ChatWidgetConfig['captureFields']) => {
    const currentlyEnabled = enabledFieldsList.length;
    if (config.captureFields[field] && currentlyEnabled <= 1) {
      return; // Keep at least one capture field enabled
    }
    onChangeConfig({
      ...config,
      captureFields: {
        ...config.captureFields,
        [field]: !config.captureFields[field],
      },
    });
  };

  const handleResetPreviewChat = () => {
    setActiveCapture(null);
    setPreviewThread([]);
    setPreviewError(null);
    setCapturedSummary(null);
    setVisitorMessage('');
  };

  const handlePreviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedMsg = visitorMessage.trim();
    if (!trimmedMsg) return;

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const resolvedName = visitorName.trim() || 'Website Visitor';
    const resolvedEmail = visitorEmail.trim() || 'visitor@example.com';
    const resolvedPhone = visitorPhone.trim();
    const resolvedCompany = visitorCompany.trim() || 'Inbound Website Lead';

    setPreviewError(null);
    setIsSending(true);

    // 1. Capture the lead directly into CRM + AI Inbox on first message
    let captureRef = activeCapture;
    if (!captureRef) {
      captureRef = onCaptureWidgetLead({
        name: resolvedName,
        email: resolvedEmail,
        phone: resolvedPhone,
        company: resolvedCompany,
        message: trimmedMsg,
      });
      setActiveCapture(captureRef);
      setCapturedSummary(
        `Captured "${resolvedName}" into CRM (${config.defaultStage}) and created a Website Chat thread in AI Inbox.`
      );
    }

    const updatedThread: PreviewChatMessage[] = [
      ...previewThread,
      {
        id: `pmsg-v-${Date.now()}`,
        sender: 'visitor',
        text: trimmedMsg,
        time: nowTime,
      },
    ];
    setPreviewThread(updatedThread);
    setVisitorMessage('');

    // 2. If Auto-AI Reply is enabled, invoke the real Gemini server endpoint
    if (config.autoAiReply) {
      try {
        const res = await fetch('/api/ai/inbox-reply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName: resolvedName,
            channel: 'Website Chat',
            organizationName,
            tone: 'Warm & Professional',
            messages: updatedThread.map((m) => ({
              sender: m.sender === 'visitor' ? 'customer' : 'ai',
              text: m.text,
            })),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `AI reply failed (${res.status})`);
        }
        const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const score: LeadScore =
          data.leadScore === 'Hot' || data.leadScore === 'Warm' || data.leadScore === 'Cold'
            ? data.leadScore
            : 'Warm';

        setPreviewThread((prev) => [
          ...prev,
          {
            id: `pmsg-ai-${Date.now()}`,
            sender: 'ai',
            text: data.reply,
            time: replyTime,
          },
        ]);

        onAppendWidgetAiReply(
          captureRef,
          data.reply,
          score,
          data.intent || 'Website inquiry',
          data.suggestedAction || 'Follow up in CRM'
        );
      } catch (err) {
        setPreviewError(
          err instanceof Error
            ? err.message
            : 'Lead was saved, but Gemini AI could not generate a reply.'
        );
      }
    }

    setIsSending(false);
  };

  const displayHost = useMemo(() => {
    try {
      const url = new URL(
        config.allowedDomain.startsWith('http')
          ? config.allowedDomain
          : `https://${config.allowedDomain}`
      );
      return url.hostname;
    } catch {
      return config.allowedDomain || 'yourbusiness.com';
    }
  }, [config.allowedDomain]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Column: Widget Configuration */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-5 space-y-5">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              AI Chat Widget Settings
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Customize your embeddable chat bubble. Every submission creates a CRM lead and AI Inbox thread.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="widget-title" className="mb-1 block text-xs font-medium text-slate-700">
                Widget Header Title
              </label>
              <input
                id="widget-title"
                type="text"
                value={config.widgetTitle}
                onChange={(e) => onChangeConfig({ ...config, widgetTitle: e.target.value })}
                placeholder="Chat with our team"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="widget-greeting" className="mb-1 block text-xs font-medium text-slate-700">
                Welcome Greeting
              </label>
              <textarea
                id="widget-greeting"
                rows={2}
                value={config.greetingMessage}
                onChange={(e) => onChangeConfig({ ...config, greetingMessage: e.target.value })}
                placeholder="Hi! How can we help today?"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>

            {/* Accent Color */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Accent Color
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_SWATCHES.map((swatch) => {
                  const active = safeAccent.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => onChangeConfig({ ...config, accentColor: swatch.hex })}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-slate-900 bg-slate-50 text-slate-900'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-black/10"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      {swatch.label}
                    </button>
                  );
                })}
                <input
                  type="text"
                  aria-label="Custom accent hex color"
                  value={config.accentColor}
                  onChange={(e) => onChangeConfig({ ...config, accentColor: e.target.value })}
                  className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                  placeholder="#2563eb"
                />
              </div>
            </div>

            {/* Launcher Position */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Launcher Position
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'bottom-left', label: 'Bottom Left' },
                    { id: 'bottom-right', label: 'Bottom Right' },
                  ] as const
                ).map((pos) => (
                  <button
                    key={pos.id}
                    type="button"
                    onClick={() => onChangeConfig({ ...config, position: pos.id })}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      config.position === pos.id
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {pos.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Capture Fields */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Visitor Lead Capture Fields
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { key: 'name', label: 'Full Name' },
                    { key: 'email', label: 'Email Address' },
                    { key: 'phone', label: 'Phone Number' },
                    { key: 'company', label: 'Company' },
                  ] as const
                ).map((field) => {
                  const checked = config.captureFields[field.key];
                  return (
                    <label
                      key={field.key}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                        checked
                          ? 'border-blue-200 bg-blue-50/60 text-slate-900'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleFieldToggle(field.key)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      {field.label}
                    </label>
                  );
                })}
              </div>
            </div>

            {/* CRM Routing + Allowed Domain */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="widget-stage" className="mb-1 block text-xs font-medium text-slate-700">
                  Default CRM Stage
                </label>
                <select
                  id="widget-stage"
                  value={config.defaultStage}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      defaultStage: e.target.value as ChatWidgetConfig['defaultStage'],
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                >
                  <option value="New Lead">New Lead</option>
                  <option value="Contacted">Contacted</option>
                </select>
              </div>
              <div>
                <label htmlFor="widget-domain" className="mb-1 block text-xs font-medium text-slate-700">
                  Allowed Domain
                </label>
                <input
                  id="widget-domain"
                  type="text"
                  value={config.allowedDomain}
                  onChange={(e) => onChangeConfig({ ...config, allowedDomain: e.target.value })}
                  placeholder="https://yourdomain.com"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Auto-AI Reply Toggle */}
            <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-3">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                  Auto-Reply with Gemini AI
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Answer incoming website chats immediately and score the lead.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config.autoAiReply}
                aria-label="Toggle Auto-Reply with Gemini AI"
                onClick={() => onChangeConfig({ ...config, autoAiReply: !config.autoAiReply })}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                  config.autoAiReply ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                    config.autoAiReply ? 'translate-x-[18px]' : 'translate-x-[3px]'
                  }`}
                />
              </button>
            </div>
          </div>
        </section>

        {/* Right Column: Live Interactive Website Preview */}
        <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <Globe className="h-3.5 w-3.5 text-slate-400" />
              <span className="font-semibold text-slate-900">Interactive Website Preview</span>
              <span className="font-mono text-[11px] text-slate-400">· {displayHost}</span>
            </div>
            <div className="flex items-center gap-2">
              {activeCapture && (
                <button
                  type="button"
                  onClick={handleResetPreviewChat}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  New Test Visitor
                </button>
              )}
              <button
                type="button"
                onClick={() => setWidgetOpen((v) => !v)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
              >
                {widgetOpen ? 'Minimize Widget' : 'Open Widget'}
              </button>
            </div>
          </div>

          {capturedSummary && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50 px-5 py-2.5 text-xs text-emerald-900">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{capturedSummary}</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigateModule('crm')}
                  className="inline-flex items-center gap-1 font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                >
                  View in CRM
                  <ArrowUpRight className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateModule('inbox')}
                  className="inline-flex items-center gap-1 font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                >
                  Open Inbox
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}

          {/* Simulated External Website Canvas */}
          <div className="relative flex-1 min-h-[460px] bg-slate-100 p-5">
            {/* Fake browser window header + subtle site wireframe */}
            <div className="h-full overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                </div>
                <div className="ml-2 flex-1 max-w-xs truncate rounded bg-white px-2.5 py-0.5 font-mono text-[11px] text-slate-400 border border-slate-200/70">
                  https://{displayHost}/pricing
                </div>
              </div>
              <div className="p-6 space-y-4">
                <div className="h-5 w-44 rounded bg-slate-200/80" />
                <div className="h-3 w-80 max-w-full rounded bg-slate-100" />
                <div className="h-3 w-64 max-w-full rounded bg-slate-100" />
                <div className="grid grid-cols-3 gap-3 pt-4">
                  <div className="h-24 rounded-lg border border-slate-100 bg-slate-50" />
                  <div className="h-24 rounded-lg border border-slate-100 bg-slate-50" />
                  <div className="h-24 rounded-lg border border-slate-100 bg-slate-50" />
                </div>
                <p className="pt-4 text-[11px] text-slate-400">
                  Submit a test message in the chat widget below to verify live CRM lead capture and AI Inbox syncing.
                </p>
              </div>
            </div>

            {/* Embedded Chat Widget Launcher & Panel */}
            <div
              className={`absolute bottom-8 z-10 flex flex-col gap-3 ${
                config.position === 'bottom-left' ? 'left-8 items-start' : 'right-8 items-end'
              }`}
            >
              {widgetOpen && (
                <div className="w-[330px] max-w-[calc(100vw-4rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                  {/* Header */}
                  <div
                    className="flex items-center justify-between px-4 py-3 text-white"
                    style={{ backgroundColor: safeAccent }}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-semibold">
                        {config.widgetTitle || 'Chat with our team'}
                      </p>
                      <p className="truncate text-[11px] text-white/80">
                        {config.autoAiReply ? 'Instant AI replies enabled' : organizationName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWidgetOpen(false)}
                      className="rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white"
                      aria-label="Close chat preview"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Conversation Area */}
                  <div className="max-h-52 space-y-2.5 overflow-y-auto bg-slate-50 p-3.5">
                    <div className="max-w-[88%] rounded-xl rounded-tl-sm border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800">
                      {config.greetingMessage || 'Hi! How can we help today?'}
                    </div>
                    {previewThread.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          msg.sender === 'visitor' ? 'items-end' : 'items-start'
                        }`}
                      >
                        <div
                          className={`max-w-[88%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                            msg.sender === 'visitor'
                              ? 'rounded-tr-sm text-white'
                              : 'rounded-tl-sm border border-slate-200 bg-white text-slate-800'
                          }`}
                          style={msg.sender === 'visitor' ? { backgroundColor: safeAccent } : undefined}
                        >
                          {msg.text}
                        </div>
                        <span className="mt-0.5 text-[10px] text-slate-400">
                          {msg.sender === 'ai' ? 'AI Agent · ' : ''}
                          {msg.time}
                        </span>
                      </div>
                    ))}
                    {isSending && (
                      <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-500">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Gemini AI is typing...
                      </div>
                    )}
                    {previewError && (
                      <div className="flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] text-red-700">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{previewError}</span>
                      </div>
                    )}
                  </div>

                  {/* Capture Form + Message Input */}
                  <form onSubmit={handlePreviewSubmit} className="border-t border-slate-100 bg-white p-3 space-y-2">
                    {!activeCapture && (
                      <div className="grid grid-cols-2 gap-1.5">
                        {config.captureFields.name && (
                          <input
                            type="text"
                            required
                            value={visitorName}
                            onChange={(e) => setVisitorName(e.target.value)}
                            placeholder="Your name"
                            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                          />
                        )}
                        {config.captureFields.email && (
                          <input
                            type="email"
                            required
                            value={visitorEmail}
                            onChange={(e) => setVisitorEmail(e.target.value)}
                            placeholder="Work email"
                            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                          />
                        )}
                        {config.captureFields.phone && (
                          <input
                            type="tel"
                            value={visitorPhone}
                            onChange={(e) => setVisitorPhone(e.target.value)}
                            placeholder="Phone number"
                            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                          />
                        )}
                        {config.captureFields.company && (
                          <input
                            type="text"
                            value={visitorCompany}
                            onChange={(e) => setVisitorCompany(e.target.value)}
                            placeholder="Company"
                            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                          />
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        required
                        value={visitorMessage}
                        onChange={(e) => setVisitorMessage(e.target.value)}
                        placeholder={
                          activeCapture
                            ? 'Send a follow-up question...'
                            : 'Ask a question to start chat...'
                        }
                        className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={isSending || !visitorMessage.trim()}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                        style={{ backgroundColor: safeAccent }}
                        aria-label="Send test widget message"
                      >
                        {isSending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Floating Launcher Button */}
              <button
                type="button"
                onClick={() => setWidgetOpen((v) => !v)}
                className="flex h-12 w-12 items-center justify-center rounded-full text-white shadow-lg transition-transform hover:scale-105"
                style={{ backgroundColor: safeAccent }}
                aria-label="Toggle embedded chat widget preview"
              >
                {widgetOpen ? (
                  <X className="h-5 w-5" />
                ) : (
                  <MessageSquare className="h-5 w-5" />
                )}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Embed Script Snippet Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900">
              <Code2 className="h-4 w-4 text-blue-600" />
              Embed Script Snippet
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Paste this tag right before the closing <code className="font-mono text-slate-700">&lt;/body&gt;</code> tag on any website, Webflow, Shopify, or WordPress page.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopySnippet}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {copiedSnippet ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Copied Snippet
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Embed Code
              </>
            )}
          </button>
        </div>

        <pre className="mt-4 overflow-x-auto rounded-lg bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
          <code>{embedSnippet}</code>
        </pre>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            Widget ID: <span className="font-mono text-slate-700">{config.widgetId}</span> · Allowed origin:{' '}
            <span className="font-mono text-slate-700">{displayHost}</span>
          </span>
          <span>
            Routes leads to <strong className="font-medium text-slate-700">{config.defaultStage}</strong> ·{' '}
            {config.autoAiReply ? 'Gemini AI auto-reply active' : 'Manual agent reply mode'}
          </span>
        </div>
      </section>
    </div>
  );
};
