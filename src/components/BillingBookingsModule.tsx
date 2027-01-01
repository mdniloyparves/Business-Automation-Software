import React, { useMemo, useState } from 'react';
import {
  BellRing,
  CalendarClock,
  CheckCircle2,
  Eye,
  Plus,
  Printer,
  ReceiptText,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { computeInvoiceTotal, formatCurrency } from '../data/demoData';
import { computeDaysRelative, InvoiceReminderModal } from './InvoiceReminderModal';
import {
  convertFromUsd,
  convertToUsd,
  getCurrencyConfig,
  roundCurrencyInput,
} from '../utils/currency';
import type {
  Appointment,
  AppointmentStatus,
  CrmLead,
  CurrencyCode,
  InboxConversation,
  Invoice,
  InvoiceLineItem,
  InvoiceStatus,
} from '../types';

interface BillingBookingsModuleProps {
  organizationName?: string;
  organizationEmail?: string;
  currency?: CurrencyCode;
  invoices: Invoice[];
  appointments: Appointment[];
  leads?: CrmLead[];
  conversations?: InboxConversation[];
  onAddInvoice: (invoice: Invoice) => void;
  onUpdateInvoiceStatus: (id: string, status: InvoiceStatus) => void;
  onSendPaymentReminder: (id: string) => void;
  onDeleteInvoice: (id: string) => void;
  onAddAppointment: (appointment: Appointment) => void;
  onSendBookingReminder: (id: string) => void;
  onUpdateAppointmentStatus: (id: string, status: AppointmentStatus) => void;
}

function getInvoiceStatusClass(status: InvoiceStatus) {
  if (status === 'Paid') return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300';
  if (status === 'Overdue') return 'bg-rose-50 text-rose-700 border-rose-200 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300';
  return 'bg-amber-50 text-amber-800 border-amber-200 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300';
}

export const BillingBookingsModule: React.FC<BillingBookingsModuleProps> = ({
  organizationName = 'Business Automation Software',
  organizationEmail = 'billing@apexgrowth.co',
  currency = 'USD',
  invoices,
  appointments,
  leads = [],
  conversations = [],
  onAddInvoice,
  onUpdateInvoiceStatus,
  onSendPaymentReminder,
  onDeleteInvoice,
  onAddAppointment,
  onSendBookingReminder,
  onUpdateAppointmentStatus,
}) => {
  const currencyMeta = getCurrencyConfig(currency);
  const [activeTab, setActiveTab] = useState<'invoices' | 'appointments'>('invoices');
  const [statusFilter, setStatusFilter] = useState<'All' | InvoiceStatus>('All');
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [aiReminderInvoice, setAiReminderInvoice] = useState<Invoice | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Invoice Generator state
  const [invClientName, setInvClientName] = useState('');
  const [invClientEmail, setInvClientEmail] = useState('');
  const [invDueDate, setInvDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().split('T')[0];
  });
  const [invTaxRate, setInvTaxRate] = useState(8);
  const [invItems, setInvItems] = useState<InvoiceLineItem[]>([
    { id: 'new-1', description: 'Business Automation Monthly Plan', quantity: 1, unitPrice: 79 },
  ]);

  // Booking modal state
  const [bkName, setBkName] = useState('');
  const [bkCompany, setBkCompany] = useState('');
  const [bkEmail, setBkEmail] = useState('');
  const [bkTitle, setBkTitle] = useState('Automation Walkthrough Call');
  const [bkDate, setBkDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().split('T')[0];
  });
  const [bkTime, setBkTime] = useState('10:30 AM');

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const totals = useMemo(() => {
    return invoices.reduce(
      (acc, inv) => {
        const val = computeInvoiceTotal(inv);
        if (inv.status === 'Paid') acc.paid += val;
        else if (inv.status === 'Overdue') acc.overdue += val;
        else acc.pending += val;
        return acc;
      },
      { paid: 0, pending: 0, overdue: 0 }
    );
  }, [invoices]);

  const filteredInvoices = useMemo(
    () => invoices.filter((inv) => statusFilter === 'All' || inv.status === statusFilter),
    [invoices, statusFilter]
  );

  const overdueInvoicesCount = useMemo(
    () => invoices.filter((inv) => inv.status === 'Overdue').length,
    [invoices]
  );

  const mostUrgentUnpaidInvoice = useMemo(() => {
    const unpaid = invoices.filter((inv) => inv.status !== 'Paid');
    if (unpaid.length === 0) return null;
    return [...unpaid].sort((a, b) => {
      if (a.status === 'Overdue' && b.status !== 'Overdue') return -1;
      if (b.status === 'Overdue' && a.status !== 'Overdue') return 1;
      return computeDaysRelative(b.dueDate) - computeDaysRelative(a.dueDate);
    })[0];
  }, [invoices]);

  const modalSubtotal = invItems.reduce((acc, item) => acc + item.quantity * item.unitPrice, 0);
  const modalTotal = modalSubtotal * (1 + invTaxRate / 100);

  const handleAddLineItem = () => {
    setInvItems((prev) => [
      ...prev,
      { id: `li-${Date.now()}`, description: '', quantity: 1, unitPrice: 150 },
    ]);
  };

  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!invClientName.trim()) return;
    const nextNum = 2044 + invoices.length;
    const newInvoice: Invoice = {
      id: `inv-${Date.now()}`,
      invoiceNumber: `INV-${nextNum}`,
      clientName: invClientName.trim(),
      clientEmail: invClientEmail.trim() || 'billing@client.com',
      issueDate: new Date().toISOString().split('T')[0],
      dueDate: invDueDate,
      taxRate: Math.max(0, Number(invTaxRate) || 0),
      items: invItems.filter((i) => i.description.trim() !== ''),
      status: 'Pending',
      remindersSent: 0,
    };
    if (newInvoice.items.length === 0) return;
    onAddInvoice(newInvoice);
    setInvClientName('');
    setInvClientEmail('');
    setInvItems([{ id: `new-${Date.now()}`, description: 'Automation Services', quantity: 1, unitPrice: 500 }]);
    setShowInvoiceModal(false);
    showNotice(`Created invoice ${newInvoice.invoiceNumber} for ${newInvoice.clientName}.`);
  };

  const handleCreateAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bkName.trim()) return;
    const newAppt: Appointment = {
      id: `apt-${Date.now()}`,
      clientName: bkName.trim(),
      clientEmail: bkEmail.trim() || 'client@company.com',
      company: bkCompany.trim() || bkName.trim(),
      title: bkTitle.trim() || 'Discovery Call',
      date: bkDate,
      time: bkTime,
      durationMinutes: 30,
      meetingLink: `https://zoom.us/j/8${Math.floor(100000000 + Math.random() * 899999999)}`,
      reminderStatus: 'Scheduled',
      status: 'Confirmed',
    };
    onAddAppointment(newAppt);
    setBkName('');
    setBkCompany('');
    setBkEmail('');
    setShowBookingModal(false);
    showNotice(`Booked meeting with ${newAppt.clientName} and queued automated SMS reminder.`);
  };

  return (
    <div className="space-y-6">
      {/* Segmented Switcher & Action Button */}
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('invoices')}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'invoices'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ReceiptText className="h-3.5 w-3.5" />
            Auto-Invoicing ({invoices.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('appointments')}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'appointments'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarClock className="h-3.5 w-3.5" />
            Appointment Bookings ({appointments.length})
          </button>
        </div>

        {activeTab === 'invoices' ? (
          <div className="flex flex-wrap items-center gap-2">
            {mostUrgentUnpaidInvoice && (
              <button
                type="button"
                onClick={() => setAiReminderInvoice(mostUrgentUnpaidInvoice)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 whitespace-nowrap dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {overdueInvoicesCount > 0
                  ? `AI Overdue Assistant (${overdueInvoicesCount})`
                  : 'AI Follow-Up Assistant'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowInvoiceModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Quick Invoice Generator
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowBookingModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Schedule Appointment
          </button>
        )}
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{toast}</span>
        </div>
      )}

      {activeTab === 'invoices' ? (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Collected (Paid)</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                {formatCurrency(totals.paid, currency)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Awaiting Payment (Pending)</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                {formatCurrency(totals.pending, currency)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Past Due (Overdue)</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-rose-700 tabular-nums dark:text-rose-400">
                {formatCurrency(totals.overdue, currency)}
              </p>
            </div>
          </div>

          {/* Invoice Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">Invoices</h2>
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                {(['All', 'Paid', 'Pending', 'Overdue'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                      statusFilter === st
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {filteredInvoices.length === 0 ? (
              <div className="px-6 py-12 text-center text-xs text-slate-500">
                No invoices match this filter. Click Quick Invoice Generator to draft one.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                      <th className="px-6 py-3 font-medium">Invoice</th>
                      <th className="px-4 py-3 font-medium">Client</th>
                      <th className="px-4 py-3 font-medium">Due Date</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 text-right font-medium">Total ({currencyMeta.code})</th>
                      <th className="px-6 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                        <td className="px-6 py-3.5 font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                          {inv.invoiceNumber}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-slate-900 dark:text-slate-100">{inv.clientName}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">{inv.clientEmail}</p>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-slate-600 tabular-nums dark:text-slate-300">
                          {inv.dueDate}
                          {inv.status !== 'Paid' && (() => {
                            const rel = computeDaysRelative(inv.dueDate);
                            if (rel > 0) {
                              return (
                                <p className="font-sans text-[11px] font-medium text-rose-600 dark:text-rose-400">
                                  {rel} day{rel === 1 ? '' : 's'} overdue
                                </p>
                              );
                            }
                            if (rel === 0) {
                              return (
                                <p className="font-sans text-[11px] font-medium text-amber-700 dark:text-amber-400">
                                  Due today
                                </p>
                              );
                            }
                            return (
                              <p className="font-sans text-[11px] text-slate-400">
                                Due in {Math.abs(rel)} day{Math.abs(rel) === 1 ? '' : 's'}
                              </p>
                            );
                          })()}
                          {inv.remindersSent > 0 && (
                            <p className="font-sans text-[11px] text-slate-400">
                              {inv.remindersSent} reminder{inv.remindersSent > 1 ? 's' : ''} sent
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${getInvoiceStatusClass(
                              inv.status
                            )}`}
                          >
                            {inv.status}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                          {formatCurrency(computeInvoiceTotal(inv), currency)}
                        </td>
                        <td className="px-6 py-3.5">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewInvoice(inv)}
                              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                              title="Preview invoice"
                              aria-label={`Preview ${inv.invoiceNumber}`}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>

                            {inv.status !== 'Paid' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setAiReminderInvoice(inv)}
                                  className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 whitespace-nowrap dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
                                >
                                  <Sparkles className="h-3 w-3" />
                                  AI Follow-Up
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSendPaymentReminder(inv.id);
                                    showNotice(
                                      `Payment reminder sent to ${inv.clientEmail} for ${inv.invoiceNumber}.`
                                    );
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
                                >
                                  <BellRing className="h-3 w-3" />
                                  Send Reminder
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onUpdateInvoiceStatus(inv.id, 'Paid');
                                    showNotice(`${inv.invoiceNumber} marked Paid.`);
                                  }}
                                  className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                                >
                                  Mark Paid
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteInvoice(inv.id)}
                              className="rounded-md border border-slate-200 p-1.5 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                              aria-label={`Delete ${inv.invoiceNumber}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Appointment Bookings Calendar List */
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Upcoming Client Meetings
            </h2>
            <p className="text-xs text-slate-500">
              Automated Zoom links and SMS/email reminder tracking
            </p>
          </div>

          {appointments.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-slate-500">
              No appointments booked yet. Click Schedule Appointment to add one.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {appointments.map((apt) => (
                <div
                  key={apt.id}
                  className="flex flex-col justify-between gap-4 px-6 py-4 lg:flex-row lg:items-center hover:bg-slate-50/60"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="flex h-12 w-14 shrink-0 flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50 font-mono">
                      <span className="text-[10px] text-slate-500">
                        {apt.date.slice(5)}
                      </span>
                      <span className="text-xs font-semibold text-slate-900 tabular-nums">
                        {apt.time.replace(' AM', '').replace(' PM', '')}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-semibold text-slate-900">
                        {apt.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {apt.clientName} · {apt.company} · {apt.durationMinutes} min ({apt.time})
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
                          <Video className="h-3 w-3" />
                          {apt.meetingLink.replace('https://', '')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            apt.reminderStatus === 'SMS + Email Sent' ||
                            apt.reminderStatus === 'Follow-up Sent'
                              ? 'text-emerald-700 font-medium'
                              : 'text-amber-700 font-medium'
                          }
                        >
                          Reminder: {apt.reminderStatus}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-700">{apt.status}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {apt.status === 'Confirmed' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onSendBookingReminder(apt.id);
                            showNotice(`SMS + Email reminder dispatched to ${apt.clientName}.`);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap"
                        >
                          <BellRing className="h-3.5 w-3.5" />
                          Send Reminder
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateAppointmentStatus(apt.id, 'Completed');
                            showNotice(`Marked call with ${apt.clientName} Completed.`);
                          }}
                          className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                        >
                          Complete
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateAppointmentStatus(apt.id, 'Cancelled')}
                          className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Quick Invoice Generator Modal */}
      {showInvoiceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setShowInvoiceModal(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleCreateInvoice}
            className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2 className="font-display text-base font-bold text-slate-900">
                Quick Invoice Generator
              </h2>
              <button
                type="button"
                onClick={() => setShowInvoiceModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Client Name</label>
                <input
                  required
                  type="text"
                  value={invClientName}
                  onChange={(e) => setInvClientName(e.target.value)}
                  placeholder="Acme Studio"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Client Email</label>
                <input
                  type="email"
                  value={invClientEmail}
                  onChange={(e) => setInvClientEmail(e.target.value)}
                  placeholder="ap@acmestudio.com"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Due Date</label>
                <input
                  type="date"
                  value={invDueDate}
                  onChange={(e) => setInvDueDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-800">Line Items</span>
                <button
                  type="button"
                  onClick={handleAddLineItem}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Row
                </button>
              </div>
              <div className="space-y-2">
                <div className="grid grid-cols-12 gap-2 px-1 text-[11px] font-medium text-slate-500">
                  <span className="col-span-6">Description</span>
                  <span className="col-span-2">Qty</span>
                  <span className="col-span-3">Rate ({currencyMeta.code})</span>
                  <span className="col-span-1" />
                </div>
                {invItems.map((item, idx) => (
                  <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Description"
                      value={item.description}
                      onChange={(e) =>
                        setInvItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, description: e.target.value } : row
                          )
                        )
                      }
                      className="col-span-6 rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                    />
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) =>
                        setInvItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, quantity: Math.max(1, Number(e.target.value) || 1) } : row
                          )
                        )
                      }
                      className="col-span-2 rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-xs tabular-nums focus:border-blue-500 focus:outline-none"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={roundCurrencyInput(convertFromUsd(item.unitPrice, currency))}
                      onChange={(e) => {
                        const localVal = Math.max(0, Number(e.target.value) || 0);
                        const usdVal = convertToUsd(localVal, currency);
                        setInvItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, unitPrice: usdVal } : row
                          )
                        );
                      }}
                      className="col-span-3 rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-xs tabular-nums focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={invItems.length <= 1}
                      onClick={() => setInvItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 flex justify-center text-slate-400 hover:text-red-600 disabled:opacity-30"
                      aria-label="Remove line item"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5 flex flex-col justify-between gap-4 border-t border-slate-100 pt-4 sm:flex-row sm:items-end">
              <div className="w-32">
                <label className="mb-1 block text-xs font-medium text-slate-700">Tax Rate (%)</label>
                <input
                  type="number"
                  min={0}
                  max={40}
                  step="0.5"
                  value={invTaxRate}
                  onChange={(e) => setInvTaxRate(Number(e.target.value) || 0)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs tabular-nums focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="text-right text-xs space-y-1">
                <p className="text-slate-500">
                  Subtotal:{' '}
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {formatCurrency(modalSubtotal, currency)}
                  </span>
                </p>
                <p className="text-slate-500">
                  Tax ({invTaxRate}%):{' '}
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {formatCurrency(modalTotal - modalSubtotal, currency)}
                  </span>
                </p>
                <p className="text-sm font-bold text-slate-900">
                  Total ({currencyMeta.code}):{' '}
                  <span className="font-mono text-blue-700 tabular-nums">
                    {formatCurrency(modalTotal, currency)}
                  </span>
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowInvoiceModal(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Create & Send Invoice
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Schedule Appointment Modal */}
      {showBookingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setShowBookingModal(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleCreateAppointment}
            className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-display text-base font-bold text-slate-900">
                Schedule Appointment
              </h2>
              <button
                type="button"
                onClick={() => setShowBookingModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Client Name</label>
                <input
                  required
                  type="text"
                  value={bkName}
                  onChange={(e) => setBkName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                  placeholder="Alex Rivera"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Company</label>
                  <input
                    type="text"
                    value={bkCompany}
                    onChange={(e) => setBkCompany(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                    placeholder="Rivera Design"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
                  <input
                    type="email"
                    value={bkEmail}
                    onChange={(e) => setBkEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                    placeholder="alex@rivera.co"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Meeting Title</label>
                <input
                  type="text"
                  value={bkTitle}
                  onChange={(e) => setBkTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Date</label>
                  <input
                    type="date"
                    value={bkDate}
                    onChange={(e) => setBkDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Time</label>
                  <select
                    value={bkTime}
                    onChange={(e) => setBkTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                  >
                    <option>09:30 AM</option>
                    <option>10:30 AM</option>
                    <option>01:00 PM</option>
                    <option>02:30 PM</option>
                    <option>04:00 PM</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowBookingModal(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Book Meeting
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Invoice Preview Modal (Print-Ready PDF Layout) */}
      {previewInvoice && (() => {
        const subtotal = previewInvoice.items.reduce(
          (acc, item) => acc + item.quantity * item.unitPrice,
          0
        );
        const taxAmount = subtotal * (previewInvoice.taxRate / 100);
        const total = subtotal + taxAmount;
        const daysRel = computeDaysRelative(previewInvoice.dueDate);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="no-print fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
              onClick={() => setPreviewInvoice(null)}
              aria-hidden="true"
            />
            <div
              id="invoice-print-area"
              className="relative z-10 w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-2xl dark:border-slate-700 dark:bg-slate-900 print:border-0 print:bg-white print:shadow-none"
            >
              <div className="flex items-start justify-between border-b border-slate-200 pb-6 dark:border-slate-800">
                <div>
                  <p className="font-display text-sm font-bold text-blue-700 dark:text-blue-400">
                    {organizationName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{organizationEmail}</p>
                  <h2 className="mt-4 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    Invoice {previewInvoice.invoiceNumber}
                  </h2>
                </div>
                <div className="text-right">
                  <button
                    type="button"
                    onClick={() => setPreviewInvoice(null)}
                    className="no-print mb-3 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    aria-label="Close invoice preview"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <div className="block">
                    <span
                      className={`inline-flex rounded border px-2.5 py-1 text-xs font-semibold ${getInvoiceStatusClass(
                        previewInvoice.status
                      )}`}
                    >
                      {previewInvoice.status}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-6 text-xs">
                <div>
                  <p className="font-medium text-slate-500 dark:text-slate-400">Billed To</p>
                  <p className="mt-1 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {previewInvoice.clientName}
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">{previewInvoice.clientEmail}</p>
                </div>
                <div className="text-right space-y-1">
                  <p className="text-slate-500 dark:text-slate-400">
                    Issue Date:{' '}
                    <span className="font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                      {previewInvoice.issueDate}
                    </span>
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Due Date:{' '}
                    <span className="font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                      {previewInvoice.dueDate}
                    </span>
                  </p>
                  {previewInvoice.status !== 'Paid' && (
                    <p
                      className={`no-print text-[11px] font-medium tabular-nums ${
                        daysRel > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {daysRel > 0
                        ? `${daysRel} day${daysRel === 1 ? '' : 's'} overdue`
                        : daysRel === 0
                          ? 'Due today'
                          : `Due in ${Math.abs(daysRel)} day${Math.abs(daysRel) === 1 ? '' : 's'}`}
                      {previewInvoice.remindersSent > 0
                        ? ` · ${previewInvoice.remindersSent} reminder${previewInvoice.remindersSent === 1 ? '' : 's'} sent`
                        : ''}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-6 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400">
                      <th className="px-4 py-2.5 font-medium">Description</th>
                      <th className="px-3 py-2.5 text-right font-medium">Qty</th>
                      <th className="px-3 py-2.5 text-right font-medium">Rate</th>
                      <th className="px-4 py-2.5 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {previewInvoice.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                          {item.description}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-slate-600 tabular-nums dark:text-slate-300">
                          {item.quantity}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-slate-600 tabular-nums dark:text-slate-300">
                          {formatCurrency(item.unitPrice, currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                          {formatCurrency(item.quantity * item.unitPrice, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-5 flex justify-end">
                <div className="w-60 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">{formatCurrency(subtotal, currency)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Tax ({previewInvoice.taxRate}%)</span>
                    <span className="font-mono tabular-nums">{formatCurrency(taxAmount, currency)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900 dark:border-slate-700 dark:text-slate-100">
                    <span>Total Due ({currencyMeta.code})</span>
                    <span className="font-mono text-blue-700 tabular-nums dark:text-blue-400">
                      {formatCurrency(total, currency)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="no-print mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {previewInvoice.status !== 'Paid'
                    ? 'Draft a personalized follow-up email with Gemini AI or save a PDF copy.'
                    : 'Use Print / Save PDF to download a clean client copy.'}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {previewInvoice.status !== 'Paid' && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = previewInvoice;
                        setPreviewInvoice(null);
                        setAiReminderInvoice(target);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 whitespace-nowrap dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {previewInvoice.status === 'Overdue'
                        ? 'Draft Overdue Follow-Up'
                        : 'Draft AI Follow-Up'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Download / Print PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewInvoice(null)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {aiReminderInvoice && (
        <InvoiceReminderModal
          invoice={aiReminderInvoice}
          allInvoices={invoices}
          leads={leads}
          conversations={conversations}
          appointments={appointments}
          organizationName={organizationName}
          currency={currency}
          onSelectInvoice={(next) => setAiReminderInvoice(next)}
          onClose={() => setAiReminderInvoice(null)}
          onMarkReminderSent={(invoiceId, channel) => {
            onSendPaymentReminder(invoiceId);
            showNotice(
              `${channel} follow-up logged for ${aiReminderInvoice.invoiceNumber} (${aiReminderInvoice.clientEmail}).`
            );
          }}
        />
      )}
    </div>
  );
};
