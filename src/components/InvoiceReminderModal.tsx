import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  Check,
  Clock,
  Copy,
  ExternalLink,
  History,
  Loader2,
  Mail,
  MessageSquare,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { computeInvoiceTotal, formatCurrency } from '../data/demoData';
import type {
  Appointment,
  CrmLead,
  CurrencyCode,
  InboxConversation,
  Invoice,
} from '../types';

interface InvoiceReminderModalProps {
  invoice: Invoice;
  allInvoices?: Invoice[];
  leads?: CrmLead[];
  conversations?: InboxConversation[];
  appointments?: Appointment[];
  organizationName: string;
  currency: CurrencyCode;
  onSelectInvoice?: (invoice: Invoice) => void;
  onClose: () => void;
  onMarkReminderSent: (invoiceId: string, channel: 'Email' | 'SMS') => void;
}

type ReminderTone = 'Polite & Friendly' | 'Direct & Professional' | 'Firm & Final Notice';

interface ReminderDraft {
  subject: string;
  body: string;
  smsText: string;
  urgencyNote: string;
  suggestedAction: string;
  recommendedTone?: ReminderTone;
  escalationReason?: string;
  tone: string;
  generatedAt: string;
}

const TONE_OPTIONS: { id: ReminderTone; shortLabel: string; hint: string }[] = [
  { id: 'Polite & Friendly', shortLabel: 'Polite', hint: 'Gentle nudge for loyal or newly due accounts' },
  { id: 'Direct & Professional', shortLabel: 'Direct', hint: 'Clear status check with firm due expectation' },
  { id: 'Firm & Final Notice', shortLabel: 'Firm', hint: 'Escalated notice for heavily overdue accounts' },
];

export function computeDaysRelative(dueDate: string): number {
  const due = new Date(`${dueDate}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (Number.isNaN(due.getTime())) return 0;
  return Math.round((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
}

function getSuggestedTone(inv: Invoice, daysRelative: number, overdueCount: number): ReminderTone {
  if (inv.status === 'Overdue' && (daysRelative >= 14 || inv.remindersSent >= 2 || overdueCount >= 2)) {
    return 'Firm & Final Notice';
  }
  if (inv.status === 'Overdue' || daysRelative > 0 || inv.remindersSent >= 1) {
    return 'Direct & Professional';
  }
  return 'Polite & Friendly';
}

export const InvoiceReminderModal: React.FC<InvoiceReminderModalProps> = ({
  invoice,
  allInvoices = [],
  leads = [],
  conversations = [],
  appointments = [],
  organizationName,
  currency,
  onSelectInvoice,
  onClose,
  onMarkReminderSent,
}) => {
  const daysRelative = computeDaysRelative(invoice.dueDate);

  const clientHistory = useMemo(() => {
    const emailKey = invoice.clientEmail.trim().toLowerCase();
    const nameKey = invoice.clientName.trim().toLowerCase();

    const matchesClient = (email?: string, name?: string, company?: string) => {
      const e = (email ?? '').trim().toLowerCase();
      const n = (name ?? '').trim().toLowerCase();
      const c = (company ?? '').trim().toLowerCase();
      if (emailKey && e && e === emailKey) return true;
      if (nameKey && (n === nameKey || c === nameKey)) return true;
      return false;
    };

    const sourceInvoices = allInvoices.length > 0 ? allInvoices : [invoice];
    const clientInvoices = sourceInvoices.filter((inv) =>
      matchesClient(inv.clientEmail, inv.clientName)
    );
    const otherInvoices = clientInvoices.filter((inv) => inv.id !== invoice.id);

    const paidInvoices = clientInvoices.filter((inv) => inv.status === 'Paid');
    const overdueInvoices = clientInvoices.filter((inv) => inv.status === 'Overdue');
    const pendingInvoices = clientInvoices.filter((inv) => inv.status === 'Pending');

    const totalPaidUsd = paidInvoices.reduce((acc, inv) => acc + computeInvoiceTotal(inv), 0);
    const openBalanceUsd = [...overdueInvoices, ...pendingInvoices].reduce(
      (acc, inv) => acc + computeInvoiceTotal(inv),
      0
    );

    const matchedLead = leads.find((l) => matchesClient(l.email, l.name, l.company)) ?? null;
    const matchedConv =
      conversations.find((c) => matchesClient(c.email, c.customerName, c.company)) ?? null;
    const latestMsg = matchedConv?.messages[matchedConv.messages.length - 1];
    const matchedAppt =
      appointments.find(
        (a) =>
          a.status !== 'Cancelled' &&
          a.status !== 'Completed' &&
          matchesClient(a.clientEmail, a.clientName, a.company)
      ) ?? null;

    let relationshipTier = 'New Client';
    if (overdueInvoices.length >= 2 || (overdueInvoices.length >= 1 && invoice.remindersSent >= 2)) {
      relationshipTier = 'At-Risk Account';
    } else if (paidInvoices.length >= 2 && overdueInvoices.length <= 1) {
      relationshipTier = 'Reliable Repeat Client';
    } else if (paidInvoices.length >= 1 && overdueInvoices.length >= 1) {
      relationshipTier = 'Mixed Payment History';
    } else if (paidInvoices.length >= 1) {
      relationshipTier = 'Existing Paid Client';
    }

    return {
      totalInvoices: clientInvoices.length,
      paidInvoicesCount: paidInvoices.length,
      overdueInvoicesCount: overdueInvoices.length,
      pendingInvoicesCount: pendingInvoices.length,
      totalPaidLabel: formatCurrency(totalPaidUsd, currency),
      openBalanceLabel: formatCurrency(openBalanceUsd, currency),
      relationshipTier,
      recentInvoices: otherInvoices.slice(0, 5).map((inv) => ({
        invoiceNumber: inv.invoiceNumber,
        status: inv.status,
        dueDate: inv.dueDate,
        totalLabel: formatCurrency(computeInvoiceTotal(inv), currency),
      })),
      crmContext: matchedLead
        ? {
            stage: matchedLead.stage,
            score: matchedLead.score,
            valueLabel: formatCurrency(matchedLead.value, currency),
            notesSnippet: matchedLead.notes.slice(0, 200),
          }
        : null,
      recentInboxNote: latestMsg
        ? `${latestMsg.sender === 'customer' ? 'Client' : 'Team'} on ${matchedConv?.channel}: ${latestMsg.text.slice(0, 180)}`
        : '',
      upcomingMeeting: matchedAppt
        ? `${matchedAppt.title} on ${matchedAppt.date} at ${matchedAppt.time}`
        : '',
    };
  }, [allInvoices, appointments, conversations, currency, invoice, leads]);

  const unpaidInvoices = useMemo(() => {
    return allInvoices
      .filter((inv) => inv.status !== 'Paid')
      .sort((a, b) => computeDaysRelative(b.dueDate) - computeDaysRelative(a.dueDate));
  }, [allInvoices]);

  const recommendedTone = useMemo(
    () => getSuggestedTone(invoice, daysRelative, clientHistory.overdueInvoicesCount),
    [clientHistory.overdueInvoicesCount, daysRelative, invoice]
  );

  const [tone, setTone] = useState<ReminderTone>(recommendedTone);
  const [customNote, setCustomNote] = useState('');
  const [channel, setChannel] = useState<'email' | 'sms'>('email');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<ReminderDraft | null>(null);
  const [editedSubject, setEditedSubject] = useState('');
  const [editedBody, setEditedBody] = useState('');
  const [copiedKey, setCopiedKey] = useState<'email' | 'sms' | null>(null);
  const autoGeneratedForRef = useRef<string>('');

  // Keep tone aligned when switching between invoices
  useEffect(() => {
    setTone(recommendedTone);
    setDraft(null);
    setError(null);
    setCustomNote('');
  }, [invoice.id, recommendedTone]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const totalLabel = formatCurrency(computeInvoiceTotal(invoice), currency);
  const timingLabel =
    daysRelative > 0
      ? `${daysRelative} day${daysRelative === 1 ? '' : 's'} overdue`
      : daysRelative === 0
        ? 'Due today'
        : `Due in ${Math.abs(daysRelative)} day${Math.abs(daysRelative) === 1 ? '' : 's'}`;

  const handleGenerate = useCallback(
    async (toneOverride?: ReminderTone) => {
      const activeTone = toneOverride ?? tone;
      setLoading(true);
      setError(null);
      try {
        const response = await fetch('/api/ai/invoice-reminder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organizationName,
            tone: activeTone,
            customNote: customNote.trim() || undefined,
            invoice: {
              invoiceNumber: invoice.invoiceNumber,
              clientName: invoice.clientName,
              clientEmail: invoice.clientEmail,
              status: invoice.status,
              dueDate: invoice.dueDate,
              totalLabel,
              remindersSent: invoice.remindersSent,
              daysRelative,
              items: invoice.items.map((item) => ({
                description: item.description,
                quantity: item.quantity,
                lineTotalLabel: formatCurrency(item.quantity * item.unitPrice, currency),
              })),
            },
            clientHistory,
          }),
        });

        const data = (await response.json()) as Partial<ReminderDraft> & { error?: string };
        if (!response.ok || !data.body) {
          throw new Error(data.error || 'Unable to generate invoice follow-up draft right now.');
        }

        const nextDraft: ReminderDraft = {
          subject: data.subject ?? `Payment reminder: ${invoice.invoiceNumber}`,
          body: data.body,
          smsText: data.smsText ?? '',
          urgencyNote: data.urgencyNote ?? '',
          suggestedAction: data.suggestedAction ?? '',
          recommendedTone: data.recommendedTone,
          escalationReason: data.escalationReason ?? '',
          tone: data.tone ?? activeTone,
          generatedAt:
            data.generatedAt ??
            new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setDraft(nextDraft);
        setEditedSubject(nextDraft.subject);
        setEditedBody(nextDraft.body);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to reach Gemini AI follow-up drafter.'
        );
      } finally {
        setLoading(false);
      }
    },
    [clientHistory, currency, customNote, daysRelative, invoice, organizationName, tone, totalLabel]
  );

  // Instantly draft when opening modal or switching selected invoice
  useEffect(() => {
    if (autoGeneratedForRef.current === invoice.id) return;
    autoGeneratedForRef.current = invoice.id;
    void handleGenerate(recommendedTone);
  }, [handleGenerate, invoice.id, recommendedTone]);

  const handleCopy = async (kind: 'email' | 'sms') => {
    if (!draft) return;
    const text =
      kind === 'email'
        ? `Subject: ${editedSubject}\n\n${editedBody}`
        : draft.smsText;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(kind);
      window.setTimeout(() => setCopiedKey((prev) => (prev === kind ? null : prev)), 1800);
    } catch {
      setError('Clipboard access was blocked by the browser.');
    }
  };

  const mailtoHref = draft
    ? `mailto:${encodeURIComponent(invoice.clientEmail)}?subject=${encodeURIComponent(editedSubject)}&body=${encodeURIComponent(editedBody)}`
    : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-invoice-reminder-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2
                id="ai-invoice-reminder-title"
                className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Gemini AI Payment Follow-Up
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {invoice.invoiceNumber} · {invoice.clientName} · {totalLabel} ·{' '}
              <span
                className={
                  daysRelative > 0
                    ? 'font-semibold text-rose-600 dark:text-rose-400'
                    : 'font-medium text-amber-700 dark:text-amber-400'
                }
              >
                {timingLabel}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI follow-up drafter"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {/* Switch invoice when multiple unpaid invoices exist */}
          {onSelectInvoice && unpaidInvoices.length > 1 && (
            <div className="flex items-center gap-2.5">
              <label
                htmlFor="ai-reminder-invoice-picker"
                className="shrink-0 text-[11px] font-medium text-slate-500 dark:text-slate-400"
              >
                Invoice
              </label>
              <select
                id="ai-reminder-invoice-picker"
                value={invoice.id}
                onChange={(e) => {
                  const found = unpaidInvoices.find((inv) => inv.id === e.target.value);
                  if (found) onSelectInvoice(found);
                }}
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {unpaidInvoices.map((inv) => {
                  const rel = computeDaysRelative(inv.dueDate);
                  const relText =
                    rel > 0 ? `${rel}d overdue` : rel === 0 ? 'due today' : `due in ${Math.abs(rel)}d`;
                  return (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} — {inv.clientName} ({formatCurrency(computeInvoiceTotal(inv), currency)} · {relText})
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {/* Client History Context Strip */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/75 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                <History className="h-3.5 w-3.5 text-slate-400" />
                Client history: {clientHistory.relationshipTier}
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                <Clock className="h-3 w-3" />
                {invoice.remindersSent} prior reminder{invoice.remindersSent === 1 ? '' : 's'}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 tabular-nums dark:text-slate-300">
              {clientHistory.paidInvoicesCount} paid ({clientHistory.totalPaidLabel}) ·{' '}
              {clientHistory.overdueInvoicesCount} overdue · {clientHistory.pendingInvoicesCount} pending
              {clientHistory.crmContext
                ? ` · CRM: ${clientHistory.crmContext.stage} (${clientHistory.crmContext.score})`
                : ''}
              {clientHistory.upcomingMeeting ? ` · Next meeting: ${clientHistory.upcomingMeeting}` : ''}
            </p>
            {clientHistory.recentInboxNote && (
              <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                Latest message: {clientHistory.recentInboxNote}
              </p>
            )}
          </div>

          {/* Tone Segmented Buttons + Generate */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Tone (suggested:{' '}
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {recommendedTone.split(' ')[0]}
                </strong>
                )
              </span>
              <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                {TONE_OPTIONS.map((opt) => {
                  const active = tone === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.hint}
                      disabled={loading}
                      onClick={() => {
                        setTone(opt.id);
                        void handleGenerate(opt.id);
                      }}
                      className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-60 ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !loading) {
                    void handleGenerate();
                  }
                }}
                placeholder="Optional note (e.g. offer a 2-part payment plan or mention Friday deadline)..."
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleGenerate()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Drafting...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" />
                    {draft ? 'Regenerate' : 'Draft'}
                  </>
                )}
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading && !draft && (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50/60 py-10 text-center dark:border-slate-800 dark:bg-slate-800/40">
              <Loader2 className="mb-2 h-5 w-5 animate-spin text-blue-600 dark:text-blue-400" />
              <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Drafting a {tone.toLowerCase()} follow-up using {timingLabel} and client history...
              </p>
            </div>
          )}

          {draft && (
            <div className="space-y-3.5 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setChannel('email')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                      channel === 'email'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Email
                  </button>
                  <button
                    type="button"
                    onClick={() => setChannel('sms')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                      channel === 'sms'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    SMS / WhatsApp
                  </button>
                </div>

                <span className="text-[11px] text-slate-400">
                  {draft.tone} · {draft.generatedAt}
                </span>
              </div>

              {channel === 'email' ? (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-700 dark:bg-slate-800/60">
                  <div>
                    <label
                      htmlFor="ai-reminder-subject"
                      className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400"
                    >
                      Subject (to {invoice.clientEmail})
                    </label>
                    <input
                      id="ai-reminder-subject"
                      type="text"
                      value={editedSubject}
                      onChange={(e) => setEditedSubject(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="ai-reminder-body"
                      className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400"
                    >
                      Message
                    </label>
                    <textarea
                      id="ai-reminder-body"
                      rows={7}
                      value={editedBody}
                      onChange={(e) => setEditedBody(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-700 dark:bg-slate-800/60">
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                    {draft.smsText}
                  </p>
                  <p className="mt-2 font-mono text-[10px] text-slate-400 tabular-nums">
                    {draft.smsText.length} characters
                  </p>
                </div>
              )}

              {(draft.escalationReason || draft.urgencyNote || draft.suggestedAction) && (
                <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {draft.escalationReason && (
                    <p>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        Why this tone:{' '}
                      </span>
                      {draft.escalationReason}
                    </p>
                  )}
                  {draft.urgencyNote && (
                    <p>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        Guidance:{' '}
                      </span>
                      {draft.urgencyNote}
                    </p>
                  )}
                  {draft.suggestedAction && (
                    <p>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        Next step:{' '}
                      </span>
                      {draft.suggestedAction}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-6 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Close
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {draft && channel === 'email' && mailtoHref && (
              <a
                href={mailtoHref}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Mail
              </a>
            )}
            {draft && (
              <button
                type="button"
                onClick={() => void handleCopy(channel)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {copiedKey === channel ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedKey === channel ? 'Copied' : channel === 'email' ? 'Copy Email' : 'Copy SMS'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onMarkReminderSent(invoice.id, channel === 'email' ? 'Email' : 'SMS');
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <BellRing className="h-3.5 w-3.5" />
              Mark Reminder Sent
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
