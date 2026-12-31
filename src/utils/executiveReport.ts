import {
  DEMO_CHART_SERIES,
  EMPTY_CHART_SERIES,
  computeInvoiceTotal,
  convertFromUsd,
  formatCurrency,
  getCurrencyConfig,
} from '../data/demoData';
import { roundCurrencyInput } from './currency';
import {
  buildCsvBlob,
  buildXlsxBlob,
  downloadBlob,
  type ExportSheet,
} from './crmExport';
import type {
  Appointment,
  CrmLead,
  Invoice,
  LeadStage,
  SocialPost,
  Workflow,
} from '../types';

export type OverviewTimeframe = '7d' | '30d' | '90d' | '6m';

export interface OverviewSeriesPoint {
  label: string;
  runs: number;
  hoursSaved: number;
  costSaved: number;
  manualHours: number;
}

export interface RevenueTrendPoint {
  label: string;
  collectedRevenue: number;
  workflowRevenue: number;
  pipelineValue: number;
}

export interface LeadConversionPoint {
  label: string;
  leadsCaptured: number;
  convertedDeals: number;
  conversionRate: number;
}

export interface ExecutiveBriefingAction {
  title: string;
  detail: string;
  targetModule: 'workflows' | 'inbox' | 'crm' | 'marketing' | 'billing' | 'settings';
  priority: 'High' | 'Medium' | 'Normal';
}

export interface ExecutiveBriefing {
  headline: string;
  summary: string;
  topWins: string[];
  risks: string[];
  recommendedActions: ExecutiveBriefingAction[];
  generatedAt: string;
  model?: string;
}

const STAGES: LeadStage[] = ['New Lead', 'Contacted', 'Proposal Sent', 'Closed Won'];

export const TIMEFRAME_META: Record<
  OverviewTimeframe,
  { label: string; shortLabel: string; scale: number; description: string }
> = {
  '7d': { label: 'Last 7 Days', shortLabel: '7D', scale: 0.25, description: 'daily run velocity' },
  '30d': { label: 'Last 30 Days', shortLabel: '30D', scale: 1, description: 'weekly performance' },
  '90d': { label: 'Last 90 Days', shortLabel: '90D', scale: 2.8, description: 'bi-weekly trend' },
  '6m': { label: 'Last 6 Months', shortLabel: '6M', scale: 5.5, description: 'monthly trajectory' },
};

export function buildOverviewTimeSeries(
  timeframe: OverviewTimeframe,
  hasData: boolean,
  currentRunsThisMonth: number,
  currentHoursSaved: number
): OverviewSeriesPoint[] {
  if (!hasData) {
    if (timeframe === '6m') {
      return EMPTY_CHART_SERIES.map((pt) => ({
        label: pt.month,
        runs: 0,
        hoursSaved: 0,
        costSaved: 0,
        manualHours: 0,
      }));
    }
    const count = timeframe === '7d' ? 7 : timeframe === '30d' ? 6 : 6;
    return Array.from({ length: count }, (_, i) => ({
      label: timeframe === '7d' ? `Day ${i + 1}` : timeframe === '30d' ? `W${i + 1}` : `P${i + 1}`,
      runs: 0,
      hoursSaved: 0,
      costSaved: 0,
      manualHours: 0,
    }));
  }

  if (timeframe === '6m') {
    return DEMO_CHART_SERIES.map((pt, idx) => {
      if (idx === DEMO_CHART_SERIES.length - 1) {
        const runs = Math.max(currentRunsThisMonth, pt.runs);
        const hoursSaved = Math.max(currentHoursSaved, pt.hoursSaved);
        return {
          label: pt.month,
          runs,
          hoursSaved,
          costSaved: Math.max(Math.round(hoursSaved * 50), pt.costSaved),
          manualHours: pt.manualHours,
        };
      }
      return {
        label: pt.month,
        runs: pt.runs,
        hoursSaved: pt.hoursSaved,
        costSaved: pt.costSaved,
        manualHours: pt.manualHours,
      };
    });
  }

  if (timeframe === '7d') {
    const baseDaily = Math.max(12, Math.round(currentRunsThisMonth / 30));
    const weights = [0.82, 0.96, 1.12, 1.05, 1.21, 0.78, 0.89];
    const hoursBase = Math.max(1, currentHoursSaved / 30);
    return weights.map((w, idx) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - idx));
      const runs = Math.round(baseDaily * w);
      const hoursSaved = Math.max(1, Math.round(hoursBase * w * 10) / 10);
      return {
        label: d.toLocaleDateString('en-US', { weekday: 'short' }),
        runs,
        hoursSaved,
        costSaved: Math.round(hoursSaved * 50),
        manualHours: Math.round(hoursSaved * 1.45 * 10) / 10,
      };
    });
  }

  if (timeframe === '30d') {
    const weights = [0.76, 0.84, 0.95, 1.02, 1.14, 1.29];
    const baseSlice = Math.max(18, Math.round(currentRunsThisMonth / 6));
    const hoursSlice = Math.max(2, currentHoursSaved / 6);
    return weights.map((w, idx) => {
      const d = new Date();
      d.setDate(d.getDate() - (5 - idx) * 5);
      const runs = Math.round(baseSlice * w);
      const hoursSaved = Math.round(hoursSlice * w);
      return {
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        runs,
        hoursSaved,
        costSaved: Math.round(hoursSaved * 50),
        manualHours: Math.round(hoursSaved * 1.38),
      };
    });
  }

  // 90d
  const weights = [0.68, 0.79, 0.86, 0.94, 1.05, 1.18];
  const basePeriod = Math.max(60, Math.round((currentRunsThisMonth * 2.8) / 6));
  const hoursPeriod = Math.max(6, (currentHoursSaved * 2.8) / 6);
  return weights.map((w, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (5 - idx) * 15);
    const runs = Math.round(basePeriod * w);
    const hoursSaved = Math.round(hoursPeriod * w);
    return {
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      runs,
      hoursSaved,
      costSaved: Math.round(hoursSaved * 50),
      manualHours: Math.round(hoursSaved * 1.42),
    };
  });
}

function getTimeframeLabels(timeframe: OverviewTimeframe): { labels: string[]; weights: number[] } {
  if (timeframe === '6m') {
    return {
      labels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
      weights: [0.58, 0.69, 0.78, 0.88, 0.96, 1.08],
    };
  }
  if (timeframe === '7d') {
    const labels = Array.from({ length: 7 }, (_, idx) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - idx));
      return d.toLocaleDateString('en-US', { weekday: 'short' });
    });
    return {
      labels,
      weights: [0.78, 0.92, 1.04, 0.98, 1.15, 0.84, 1.02],
    };
  }
  if (timeframe === '30d') {
    const labels = Array.from({ length: 6 }, (_, idx) => {
      const d = new Date();
      d.setDate(d.getDate() - (5 - idx) * 5);
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    });
    return {
      labels,
      weights: [0.72, 0.81, 0.9, 0.99, 1.08, 1.19],
    };
  }
  const labels = Array.from({ length: 6 }, (_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (5 - idx) * 15);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  });
  return {
    labels,
    weights: [0.64, 0.74, 0.83, 0.92, 1.02, 1.14],
  };
}

export function buildRevenueTrendSeries(
  timeframe: OverviewTimeframe,
  hasData: boolean,
  paidInvoiceRevenue: number,
  workflowRevenue: number,
  pipelineValue: number
): RevenueTrendPoint[] {
  const { labels, weights } = getTimeframeLabels(timeframe);
  if (!hasData) {
    return labels.map((label) => ({
      label,
      collectedRevenue: 0,
      workflowRevenue: 0,
      pipelineValue: 0,
    }));
  }

  const tfMultiplier =
    timeframe === '7d' ? 0.25 : timeframe === '30d' ? 1 : timeframe === '90d' ? 2.6 : 1;
  const collectedBase = Math.max(0, Math.round((paidInvoiceRevenue * tfMultiplier) / labels.length));
  const workflowBase = Math.max(0, Math.round((workflowRevenue * tfMultiplier) / labels.length));
  const pipelineBase = Math.max(0, Math.round(pipelineValue));

  return labels.map((label, idx) => {
    const w = weights[idx] ?? 1;
    const secondary = 0.94 + ((idx % 3) * 0.05);
    return {
      label,
      collectedRevenue: Math.round(collectedBase * w),
      workflowRevenue: Math.round(workflowBase * (w * 0.96 + 0.04) * secondary),
      pipelineValue: Math.round(pipelineBase * (0.72 + (idx / Math.max(1, labels.length - 1)) * 0.28) * secondary),
    };
  });
}

export function buildLeadConversionSeries(
  timeframe: OverviewTimeframe,
  leads: CrmLead[]
): LeadConversionPoint[] {
  const { labels, weights } = getTimeframeLabels(timeframe);
  if (leads.length === 0) {
    return labels.map((label) => ({
      label,
      leadsCaptured: 0,
      convertedDeals: 0,
      conversionRate: 0,
    }));
  }

  const qualifiedOrWon = leads.filter(
    (l) => l.stage === 'Proposal Sent' || l.stage === 'Closed Won' || l.score === 'Hot'
  ).length;
  const baseConversionRatio = Math.max(0.18, Math.min(0.68, qualifiedOrWon / leads.length));

  const scaleFactor =
    timeframe === '7d' ? 1.4 : timeframe === '30d' ? 4.5 : timeframe === '90d' ? 11 : 16;
  const baseLeads = Math.max(4, Math.round((leads.length * scaleFactor) / labels.length));

  return labels.map((label, idx) => {
    const w = weights[idx] ?? 1;
    const leadsCaptured = Math.max(1, Math.round(baseLeads * w));
    const rateWave = 1 + (idx / Math.max(1, labels.length - 1)) * 0.22 - 0.06;
    const conversionRatio = Math.max(0.12, Math.min(0.85, baseConversionRatio * rateWave));
    const convertedDeals = Math.max(0, Math.min(leadsCaptured, Math.round(leadsCaptured * conversionRatio)));
    const conversionRate = Math.round((convertedDeals / leadsCaptured) * 100);
    return {
      label,
      leadsCaptured,
      convertedDeals,
      conversionRate,
    };
  });
}

export interface ExecutiveExportInput {
  organizationName: string;
  timeframe: OverviewTimeframe;
  workflows: Workflow[];
  leads: CrmLead[];
  invoices: Invoice[];
  appointments: Appointment[];
  socialPosts: SocialPost[];
  briefing: ExecutiveBriefing | null;
}

function buildReportSheets(input: ExecutiveExportInput): ExportSheet[] {
  const { organizationName, timeframe, workflows, leads, invoices, appointments, socialPosts, briefing } = input;
  const activeWf = workflows.filter((w) => w.active).length;
  const totalRuns = workflows.reduce((acc, w) => acc + w.runsThisMonth, 0);
  const hoursSaved = Math.round(
    workflows.reduce((acc, w) => acc + w.runsThisMonth * w.hoursSavedPerRun, 0)
  );
  const paidRev = invoices
    .filter((i) => i.status === 'Paid')
    .reduce((acc, i) => acc + computeInvoiceTotal(i), 0);
  const pendingRev = invoices
    .filter((i) => i.status === 'Pending')
    .reduce((acc, i) => acc + computeInvoiceTotal(i), 0);
  const overdueRev = invoices
    .filter((i) => i.status === 'Overdue')
    .reduce((acc, i) => acc + computeInvoiceTotal(i), 0);
  const currencyMeta = getCurrencyConfig();
  const toLocal = (val: number) => roundCurrencyInput(convertFromUsd(val, currencyMeta.code), 2);
  const pipelineVal = leads.reduce((acc, l) => acc + l.value, 0);
  const hotLeads = leads.filter((l) => l.score === 'Hot').length;

  const summaryRows: (string | number)[][] = [
    ['Organization', organizationName, 'Selected reporting workspace'],
    ['Currency', currencyMeta.code, currencyMeta.name],
    ['Timeframe', TIMEFRAME_META[timeframe].label, 'Reporting period'],
    ['Active Workflows', activeWf, `${workflows.length} total configured`],
    ['Monthly Executions', totalRuns, 'Total runs across all workflows'],
    ['Hours Saved', hoursSaved, `Est. ${formatCurrency(hoursSaved * 50)} at ${formatCurrency(50)}/hr`],
    ['CRM Pipeline Value', Math.round(toLocal(pipelineVal)), `${leads.length} leads (${hotLeads} Hot)`],
    ['Paid Invoice Revenue', Math.round(toLocal(paidRev)), `${invoices.filter((i) => i.status === 'Paid').length} paid invoices`],
    ['Pending Invoices', Math.round(toLocal(pendingRev)), `${invoices.filter((i) => i.status === 'Pending').length} awaiting payment`],
    ['Overdue Invoices', Math.round(toLocal(overdueRev)), `${invoices.filter((i) => i.status === 'Overdue').length} overdue balances`],
    ['Scheduled Social Posts', socialPosts.filter((p) => p.status === 'Scheduled').length, `${socialPosts.length} total posts`],
    ['Confirmed Appointments', appointments.filter((a) => a.status === 'Confirmed').length, `${appointments.length} total bookings`],
  ];

  if (briefing) {
    summaryRows.push(['AI Briefing Headline', briefing.headline, briefing.generatedAt]);
    summaryRows.push(['AI Briefing Summary', briefing.summary, briefing.model ?? 'gemini-2.5-flash']);
  }

  const workflowSheet: ExportSheet = {
    name: 'Workflows',
    headers: ['Name', 'Category', 'Status', 'Runs (Mo)', 'Hours Saved / Run', `Revenue Impact (${currencyMeta.code})`, 'Last Run'],
    rows: workflows.map((w) => [
      w.name,
      w.category,
      w.active ? 'Active' : 'Paused',
      w.runsThisMonth,
      w.hoursSavedPerRun,
      toLocal(w.revenueImpact),
      w.lastRun,
    ]),
    summaryRow: [
      'TOTAL',
      '',
      `${activeWf} active`,
      totalRuns,
      '',
      toLocal(workflows.reduce((acc, w) => acc + w.revenueImpact, 0)),
      '',
    ],
  };

  const pipelineSheet: ExportSheet = {
    name: 'Pipeline by Stage',
    headers: ['Stage', 'Lead Count', `Total Value (${currencyMeta.code})`, 'Hot Leads', 'Share (%)'],
    rows: STAGES.map((stage) => {
      const stageLeads = leads.filter((l) => l.stage === stage);
      const val = stageLeads.reduce((acc, l) => acc + l.value, 0);
      const share = pipelineVal > 0 ? Math.round((val / pipelineVal) * 100) : 0;
      return [
        stage,
        stageLeads.length,
        toLocal(val),
        stageLeads.filter((l) => l.score === 'Hot').length,
        share,
      ];
    }),
    summaryRow: ['TOTAL', leads.length, toLocal(pipelineVal), hotLeads, 100],
  };

  const invoicesSheet: ExportSheet = {
    name: 'Invoices',
    headers: ['Invoice #', 'Client', 'Status', 'Issue Date', 'Due Date', `Total w/ Tax (${currencyMeta.code})`, 'Reminders Sent'],
    rows: invoices.map((inv) => [
      inv.invoiceNumber,
      inv.clientName,
      inv.status,
      inv.issueDate,
      inv.dueDate,
      toLocal(computeInvoiceTotal(inv)),
      inv.remindersSent,
    ]),
    summaryRow: [
      'TOTAL',
      '',
      `${invoices.length} invoices`,
      '',
      '',
      toLocal(paidRev + pendingRev + overdueRev),
      invoices.reduce((acc, i) => acc + i.remindersSent, 0),
    ],
  };

  return [
    {
      name: 'Executive Summary',
      headers: ['Metric', 'Value', 'Context'],
      rows: summaryRows,
    },
    workflowSheet,
    pipelineSheet,
    invoicesSheet,
  ];
}

export function downloadExecutiveExcel(input: ExecutiveExportInput): void {
  const sheets = buildReportSheets(input);
  const blob = buildXlsxBlob(sheets, { sanitizeFormulas: true });
  const dateSlug = new Date().toISOString().split('T')[0];
  downloadBlob(blob, `executive-report-${input.timeframe}-${dateSlug}.xlsx`);
}

export function downloadExecutiveCsv(input: ExecutiveExportInput): void {
  const [summarySheet] = buildReportSheets(input);
  const blob = buildCsvBlob(summarySheet.headers, summarySheet.rows, {
    includeHeader: true,
    sanitizeFormulas: true,
  });
  const dateSlug = new Date().toISOString().split('T')[0];
  downloadBlob(blob, `executive-summary-${input.timeframe}-${dateSlug}.csv`);
}
