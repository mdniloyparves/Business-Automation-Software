import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import { computeInvoiceTotal, formatCurrency } from '../data/demoData';
import type {
  Appointment,
  CrmLead,
  CurrencyCode,
  EmailTemplate,
  EmailTemplateCategory,
  InboxConversation,
  Invoice,
  LeadEmailSequence,
  LeadSequenceStep,
  LeadSequenceType,
  LeadStage,
} from '../types';

interface LeadEmailSequenceCardProps {
  organizationName: string;
  currency: CurrencyCode;
  lead: CrmLead;
  leadTagNames: string[];
  relatedConversations: InboxConversation[];
  relatedInvoices: Invoice[];
  relatedAppointments: Appointment[];
  onUpdateLead: (lead: CrmLead) => void;
  onSaveEmailTemplate?: (template: EmailTemplate) => void;
  onLogAiActivity?: (title: string, detail: string) => void;
}

const SEQUENCE_TYPES: LeadSequenceType[] = [
  'Cold Email Sequence',
  'Follow-Up Sequence',
  'Proposal Nudge',
  'Re-Engagement',
];

const TONE_OPTIONS = [
  'Consultative',
  'Direct & Crisp',
  'Warm & Friendly',
  'Executive',
] as const;

function getDefaultSequenceForStage(stage: LeadStage): LeadSequenceType {
  switch (stage) {
    case 'New Lead':
      return 'Cold Email Sequence';
    case 'Contacted':
      return 'Follow-Up Sequence';
    case 'Proposal Sent':
      return 'Proposal Nudge';
    case 'Closed Won':
      return 'Follow-Up Sequence';
  }
}

function mapSequenceToTemplateCategory(sequenceType: LeadSequenceType): EmailTemplateCategory {
  if (sequenceType === 'Proposal Nudge') return 'Proposal';
  if (sequenceType === 'Follow-Up Sequence') return 'Follow-Up';
  return 'Custom';
}

export const LeadEmailSequenceCard: React.FC<LeadEmailSequenceCardProps> = ({
  organizationName,
  currency,
  lead,
  leadTagNames,
  relatedConversations,
  relatedInvoices,
  relatedAppointments,
  onUpdateLead,
  onSaveEmailTemplate,
  onLogAiActivity,
}) => {
  const [sequenceType, setSequenceType] = useState<LeadSequenceType>(
    lead.aiEmailSequence?.sequenceType ?? getDefaultSequenceForStage(lead.stage)
  );
  const [tone, setTone] = useState<string>(lead.aiEmailSequence?.tone ?? 'Consultative');
  const [stepCount, setStepCount] = useState<3 | 4>(
    lead.aiEmailSequence?.steps.length === 4 ? 4 : 3
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedStep, setExpandedStep] = useState<number>(1);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [draftedStep, setDraftedStep] = useState<number | null>(null);
  const [savedTemplateStep, setSavedTemplateStep] = useState<number | null>(null);
  const [loggedToNotes, setLoggedToNotes] = useState(false);

  // Sync defaults cleanly when switching to a different lead in the drawer.
  useEffect(() => {
    setSequenceType(lead.aiEmailSequence?.sequenceType ?? getDefaultSequenceForStage(lead.stage));
    setTone(lead.aiEmailSequence?.tone ?? 'Consultative');
    setStepCount(lead.aiEmailSequence?.steps.length === 4 ? 4 : 3);
    setError(null);
    setExpandedStep(1);
    setCopiedKey(null);
    setDraftedStep(null);
    setSavedTemplateStep(null);
    setLoggedToNotes(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead.id]);

  const flattenedMessages = relatedConversations
    .flatMap((conv) =>
      conv.messages.map((m) => ({
        sender: m.sender,
        channel: conv.channel,
        text: m.text,
        timestamp: m.timestamp,
      }))
    )
    .slice(-10);

  const totalMessagesCount = relatedConversations.reduce(
    (sum, conv) => sum + conv.messages.length,
    0
  );

  const sequence = lead.aiEmailSequence;
  const completedCount = sequence
    ? sequence.steps.filter((s) => s.completed).length
    : 0;

  const markCopied = (key: string) => {
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const handleGenerateSequence = async () => {
    setLoading(true);
    setError(null);
    setDraftedStep(null);
    setSavedTemplateStep(null);
    setLoggedToNotes(false);

    try {
      const response = await fetch('/api/ai/lead-email-sequence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationName,
          sequenceType,
          tone,
          stepCount,
          lead: {
            name: lead.name,
            company: lead.company,
            stage: lead.stage,
            score: lead.score,
            valueLabel: formatCurrency(lead.value, currency),
            source: lead.source,
            owner: lead.owner,
            lastActivity: lead.lastActivity,
            notes: lead.notes,
            tags: leadTagNames,
          },
          recentMessages: flattenedMessages,
          invoices: relatedInvoices.slice(0, 5).map((inv) => ({
            invoiceNumber: inv.invoiceNumber,
            status: inv.status,
            dueDate: inv.dueDate,
            totalLabel: formatCurrency(computeInvoiceTotal(inv), currency),
          })),
          appointments: relatedAppointments.slice(0, 5).map((apt) => ({
            title: apt.title,
            date: apt.date,
            status: apt.status,
          })),
        }),
      });

      const data = (await response.json()) as Partial<LeadEmailSequence> & { error?: string };
      if (!response.ok || !Array.isArray(data.steps) || data.steps.length === 0) {
        throw new Error(data.error || 'Could not generate email sequence right now.');
      }

      const generated: LeadEmailSequence = {
        sequenceType,
        tone,
        strategySummary: data.strategySummary ?? '',
        steps: data.steps,
        generatedAt:
          data.generatedAt ??
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        model: data.model,
      };

      onUpdateLead({
        ...lead,
        aiEmailSequence: generated,
        lastActivity: 'AI email sequence generated',
      });
      setExpandedStep(1);
      onLogAiActivity?.(
        `AI ${sequenceType} generated for ${lead.name}`,
        `${lead.company} (${lead.stage}) · ${generated.steps.length} ${tone.toLowerCase()} emails grounded in ${totalMessagesCount} msgs, ${relatedInvoices.length} invoices, and ${relatedAppointments.length} meetings.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to reach Gemini AI sequence generator.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStepCompleted = (stepNumber: number) => {
    if (!sequence) return;
    const nextSteps = sequence.steps.map((s) =>
      s.stepNumber === stepNumber ? { ...s, completed: !s.completed } : s
    );
    onUpdateLead({
      ...lead,
      aiEmailSequence: {
        ...sequence,
        steps: nextSteps,
      },
    });
  };

  const handleCopyStep = async (step: LeadSequenceStep) => {
    const content = `Subject: ${step.subject}\n\n${step.body}`;
    try {
      await navigator.clipboard.writeText(content);
      markCopied(`step-${step.stepNumber}`);
    } catch {
      setError('Clipboard access was blocked by the browser.');
    }
  };

  const handleCopyAll = async () => {
    if (!sequence) return;
    const content = [
      `${sequence.sequenceType} — ${lead.name} (${lead.company})`,
      sequence.strategySummary ? `Strategy: ${sequence.strategySummary}` : '',
      '',
      ...sequence.steps.map(
        (step) =>
          `--- Step ${step.stepNumber} (${step.timingLabel}) · ${step.goal} ---\n` +
          `Subject: ${step.subject}\n\n${step.body}\n`
      ),
    ]
      .filter((line) => line !== '')
      .join('\n');

    try {
      await navigator.clipboard.writeText(content);
      markCopied('all');
    } catch {
      setError('Clipboard access was blocked by the browser.');
    }
  };

  const handleUseInDraft = (step: LeadSequenceStep) => {
    onUpdateLead({
      ...lead,
      aiOutreachSubject: step.subject,
      aiOutreachMessage: step.body,
      lastActivity: `Drafted Step ${step.stepNumber} email`,
    });
    setDraftedStep(step.stepNumber);
    window.setTimeout(() => {
      setDraftedStep((prev) => (prev === step.stepNumber ? null : prev));
    }, 2200);
    onLogAiActivity?.(
      `Loaded sequence Step ${step.stepNumber} into outreach draft`,
      `${lead.name} · Subject: "${step.subject}"`
    );
  };

  const handleSaveAsTemplate = (step: LeadSequenceStep) => {
    if (!onSaveEmailTemplate || !sequence) return;
    const template: EmailTemplate = {
      id: `tpl-seq-${Date.now()}-${step.stepNumber}`,
      name: `${sequence.sequenceType} · Step ${step.stepNumber} (${lead.stage})`,
      category: mapSequenceToTemplateCategory(sequence.sequenceType),
      subject: step.subject,
      body: step.body,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    onSaveEmailTemplate(template);
    setSavedTemplateStep(step.stepNumber);
    window.setTimeout(() => {
      setSavedTemplateStep((prev) => (prev === step.stepNumber ? null : prev));
    }, 2200);
    onLogAiActivity?.(
      'Saved AI sequence email as template',
      `${template.name}`
    );
  };

  const handleLogSequenceToNotes = () => {
    if (!sequence) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    const noteBlock = [
      `[${dateStamp}] AI ${sequence.sequenceType} (${sequence.tone})`,
      sequence.strategySummary ? `Strategy: ${sequence.strategySummary}` : '',
      ...sequence.steps.map(
        (s) =>
          `${s.completed ? '[x]' : '[ ]'} Step ${s.stepNumber} (${s.timingLabel}): ${s.subject}`
      ),
    ]
      .filter(Boolean)
      .join('\n');

    onUpdateLead({
      ...lead,
      notes: lead.notes.trim() ? `${lead.notes.trim()}\n\n${noteBlock}` : noteBlock,
      lastActivity: 'Logged email sequence plan',
    });
    setLoggedToNotes(true);
    window.setTimeout(() => setLoggedToNotes(false), 2200);
  };

  return (
    <div className="rounded-xl border border-indigo-200 bg-indigo-50/35 p-4 space-y-3">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Mail className="h-4 w-4 text-indigo-600" />
          <h3 className="font-display text-xs font-bold text-slate-900">
            AI Email Sequence Generator
          </h3>
        </div>
        <span className="rounded border border-indigo-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
          {lead.stage}
        </span>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Sequence Type
          </label>
          <select
            value={sequenceType}
            onChange={(e) => setSequenceType(e.target.value as LeadSequenceType)}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            {SEQUENCE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Tone
          </label>
          <select
            value={tone}
            onChange={(e) => setTone(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            {TONE_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-500">
          Grounded in notes ·{' '}
          <span className="font-mono font-medium text-slate-700">{totalMessagesCount}</span> msgs ·{' '}
          <span className="font-mono font-medium text-slate-700">{relatedInvoices.length}</span>{' '}
          inv ·{' '}
          <span className="font-mono font-medium text-slate-700">
            {relatedAppointments.length}
          </span>{' '}
          calls
        </span>
        <div className="inline-flex shrink-0 rounded-md border border-slate-200 bg-white p-0.5">
          {([3, 4] as const).map((count) => (
            <button
              key={count}
              type="button"
              onClick={() => setStepCount(count)}
              className={`rounded px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                stepCount === count
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {count} steps
            </button>
          ))}
        </div>
      </div>

      {/* Primary Action */}
      <button
        type="button"
        disabled={loading}
        onClick={() => void handleGenerateSequence()}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
      >
        {loading ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Crafting {stepCount}-step {sequenceType.toLowerCase()}...
          </>
        ) : sequence ? (
          <>
            <RefreshCw className="h-3.5 w-3.5" />
            Regenerate {sequenceType}
          </>
        ) : (
          <>
            <Sparkles className="h-3.5 w-3.5" />
            Generate AI Email Sequence
          </>
        )}
      </button>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Generated Sequence */}
      {sequence && sequence.steps.length > 0 && (
        <div className="space-y-3 border-t border-indigo-200/70 pt-3">
          {/* Meta & Bulk Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-800">
                {completedCount}/{sequence.steps.length} sent
              </span>
              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-indigo-100">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{
                    width: `${Math.round((completedCount / sequence.steps.length) * 100)}%`,
                  }}
                />
              </div>
              <span className="text-[10px] text-slate-400">{sequence.generatedAt}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleLogSequenceToNotes}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                {loggedToNotes ? (
                  <Check className="h-3 w-3 text-emerald-600" />
                ) : (
                  <FileText className="h-3 w-3 text-indigo-600" />
                )}
                {loggedToNotes ? 'Logged' : 'Log Plan'}
              </button>
              <button
                type="button"
                onClick={() => void handleCopyAll()}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                {copiedKey === 'all' ? (
                  <Check className="h-3 w-3 text-emerald-600" />
                ) : (
                  <Copy className="h-3 w-3 text-slate-500" />
                )}
                {copiedKey === 'all' ? 'Copied' : 'Copy All'}
              </button>
            </div>
          </div>

          {sequence.strategySummary && (
            <div className="rounded-lg border border-indigo-100 bg-white p-2.5 text-[11px] leading-relaxed text-slate-700">
              <span className="font-semibold text-indigo-900">Strategy: </span>
              {sequence.strategySummary}
            </div>
          )}

          {/* Step Timeline */}
          <div className="space-y-2">
            {sequence.steps.map((step) => {
              const isExpanded = expandedStep === step.stepNumber;
              return (
                <div
                  key={step.stepNumber}
                  className={`rounded-lg border bg-white transition-colors ${
                    step.completed
                      ? 'border-emerald-200 bg-emerald-50/25'
                      : isExpanded
                        ? 'border-indigo-300 shadow-xs'
                        : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start gap-2.5 p-2.5">
                    <button
                      type="button"
                      onClick={() => handleToggleStepCompleted(step.stepNumber)}
                      title={step.completed ? 'Mark step unsent' : 'Mark step sent'}
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        step.completed
                          ? 'border-emerald-500 bg-emerald-500 text-white'
                          : 'border-slate-300 bg-white hover:border-indigo-500'
                      }`}
                    >
                      {step.completed && <Check className="h-3 w-3" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedStep(isExpanded ? -1 : step.stepNumber)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                          <CalendarClock className="h-2.5 w-2.5 text-slate-500" />
                          {step.timingLabel}
                        </span>
                        <span className="text-[10px] font-medium text-indigo-700">
                          {step.goal}
                        </span>
                      </div>
                      <p
                        className={`mt-1 truncate text-xs font-semibold ${
                          step.completed ? 'text-slate-400 line-through' : 'text-slate-900'
                        }`}
                      >
                        {step.subject}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedStep(isExpanded ? -1 : step.stepNumber)}
                      className="mt-0.5 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      aria-label={isExpanded ? 'Collapse email step' : 'Expand email step'}
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="space-y-2.5 border-t border-slate-100 px-3 pb-3 pt-2.5">
                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                        {step.body}
                      </p>

                      {step.cta && (
                        <div className="rounded-md border border-indigo-100 bg-indigo-50/50 px-2.5 py-1.5 text-[11px] text-indigo-900">
                          <span className="font-semibold">CTA: </span>
                          {step.cta}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyStep(step)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
                        >
                          {copiedKey === `step-${step.stepNumber}` ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          {copiedKey === `step-${step.stepNumber}` ? 'Copied' : 'Copy Email'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleUseInDraft(step)}
                          className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          {draftedStep === step.stepNumber ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Send className="h-3 w-3" />
                          )}
                          {draftedStep === step.stepNumber ? 'Sent to Draft' : 'Use in Draft'}
                        </button>

                        {onSaveEmailTemplate && (
                          <button
                            type="button"
                            onClick={() => handleSaveAsTemplate(step)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-emerald-300 hover:text-emerald-700"
                          >
                            {savedTemplateStep === step.stepNumber ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <BookmarkPlus className="h-3 w-3" />
                            )}
                            {savedTemplateStep === step.stepNumber ? 'Saved' : 'Save Template'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
