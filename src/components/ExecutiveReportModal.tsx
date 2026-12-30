import React, { useEffect } from 'react';
import {
  FileSpreadsheet,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import { computeInvoiceTotal, formatCurrency } from '../data/demoData';
import {
  TIMEFRAME_META,
  downloadExecutiveExcel,
  type ExecutiveBriefing,
  type OverviewTimeframe,
} from '../utils/executiveReport';
import type {
  Appointment,
  CrmLead,
  Invoice,
  LeadStage,
  SocialPost,
  Workflow,
} from '../types';

interface ExecutiveReportModalProps {
  organizationName: string;
  timeframe: OverviewTimeframe;
  workflows: Workflow[];
  leads: CrmLead[];
  invoices: Invoice[];
  appointments: Appointment[];
  socialPosts: SocialPost[];
  briefing: ExecutiveBriefing | null;
  onClose: () => void;
}

const STAGES: LeadStage[] = ['New Lead', 'Contacted', 'Proposal Sent', 'Closed Won'];

export const ExecutiveReportModal: React.FC<ExecutiveReportModalProps> = ({
  organizationName,
  timeframe,
  workflows,
  leads,
  invoices,
  appointments,
  socialPosts,
  briefing,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const activeWorkflows = workflows.filter((w) => w.active);
  const totalRuns = workflows.reduce((acc, w) => acc + w.runsThisMonth, 0);
  const hoursSaved = Math.round(
    workflows.reduce((acc, w) => acc + w.runsThisMonth * w.hoursSavedPerRun, 0)
  );
  const paidRevenue = invoices
    .filter((i) => i.status === 'Paid')
    .reduce((acc, i) => acc + computeInvoiceTotal(i), 0);
  const overdueRevenue = invoices
    .filter((i) => i.status === 'Overdue')
    .reduce((acc, i) => acc + computeInvoiceTotal(i), 0);
  const pipelineValue = leads.reduce((acc, l) => acc + l.value, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-[2px] print:static print:bg-white print:p-0 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="exec-report-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl print:max-h-none print:rounded-none print:border-0 print:shadow-none">
        {/* Action Header (hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-4 print:hidden">
          <div>
            <h2 id="exec-report-title" className="font-display text-base font-bold text-slate-900">
              Printable Executive Report
            </h2>
            <p className="text-xs text-slate-500">
              Snapshot for {organizationName} · {TIMEFRAME_META[timeframe].label}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadExecutiveExcel({
                  organizationName,
                  timeframe,
                  workflows,
                  leads,
                  invoices,
                  appointments,
                  socialPosts,
                  briefing,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close report preview"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="overflow-y-auto p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                Executive Performance Report
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
                {organizationName}
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                Period: {TIMEFRAME_META[timeframe].label} · Generated{' '}
                {new Date().toLocaleDateString('en-US', {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </p>
            </div>
            <div className="text-right text-xs text-slate-500">
              <p className="font-semibold text-slate-800">
                {activeWorkflows.length} Active Workflows
              </p>
              <p>{leads.length} Pipeline Leads · {invoices.length} Invoices</p>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Workflow Runs</p>
              <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {totalRuns.toLocaleString()}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Hours Saved</p>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                {hoursSaved} hrs
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Pipeline Value</p>
              <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {formatCurrency(pipelineValue)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Paid Revenue</p>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                {formatCurrency(paidRevenue)}
              </p>
            </div>
          </div>

          {/* AI Briefing if generated */}
          {briefing && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-800">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Gemini AI Executive Summary</span>
              </div>
              <p className="mt-1.5 font-display text-sm font-bold text-slate-900">
                {briefing.headline}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">{briefing.summary}</p>
              {briefing.topWins.length > 0 && (
                <ul className="mt-2.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
                  {briefing.topWins.map((win, idx) => (
                    <li key={idx}>{win}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Pipeline by Stage Table */}
          <div>
            <h3 className="mb-2.5 font-display text-sm font-bold text-slate-900">
              CRM Pipeline Breakdown
            </h3>
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Stage</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Leads</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Hot</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Stage Value</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {STAGES.map((stage) => {
                    const rows = leads.filter((l) => l.stage === stage);
                    const total = rows.reduce((acc, l) => acc + l.value, 0);
                    const share = pipelineValue > 0 ? Math.round((total / pipelineValue) * 100) : 0;
                    return (
                      <tr key={stage}>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{stage}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                          {rows.length}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-rose-700">
                          {rows.filter((l) => l.score === 'Hot').length}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {formatCurrency(total)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">
                          {share}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Workflow Health Table */}
          <div>
            <h3 className="mb-2.5 font-display text-sm font-bold text-slate-900">
              Automation Portfolio ({workflows.length})
            </h3>
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Workflow</th>
                    <th className="px-4 py-2.5 font-semibold">Category</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Runs</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Impact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {workflows.map((wf) => (
                    <tr key={wf.id}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{wf.name}</td>
                      <td className="px-4 py-2.5 text-slate-600">{wf.category}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`font-semibold ${
                            wf.active ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {wf.active ? 'Active' : 'Paused'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {wf.runsThisMonth.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {formatCurrency(wf.revenueImpact)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 text-[11px] text-slate-500">
            <span>
              Overdue invoice exposure: <strong className="text-rose-700">{formatCurrency(overdueRevenue)}</strong>
            </span>
            <span>
              {appointments.filter((a) => a.status === 'Confirmed').length} confirmed calls ·{' '}
              {socialPosts.filter((p) => p.status === 'Scheduled').length} scheduled posts
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
