import {
  DEMO_CHART_SERIES,
  EMPTY_CHART_SERIES,
  computeInvoiceTotal,
  formatCurrency,
} from '../data/demoData';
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
  const pipelineVal = leads.reduce((acc, l) => acc + l.value, 0);
  const hotLeads = leads.filter((l) => l.score === 'Hot').length;

  const summaryRows: (string | number)[][] = [
    ['Organization', organizationName, 'Selected reporting workspace'],
    ['Timeframe', TIMEFRAME_META[timeframe].label, 'Reporting period'],
    ['Active Workflows', activeWf, `${workflows.length} total configured`],
    ['Monthly Executions', totalRuns, 'Total runs across all workflows'],
    ['Hours Saved', hoursSaved, `Est. ${formatCurrency(hoursSaved * 50)} at $50/hr`],
    ['CRM Pipeline Value', Math.round(pipelineVal), `${leads.length} leads (${hotLeads} Hot)`],
    ['Paid Invoice Revenue', Math.round(paidRev), `${invoices.filter((i) => i.status === 'Paid').length} paid invoices`],
    ['Pending Invoices', Math.round(pendingRev), `${invoices.filter((i) => i.status === 'Pending').length} awaiting payment`],
    ['Overdue Invoices', Math.round(overdueRev), `${invoices.filter((i) => i.status === 'Overdue').length} overdue balances`],
    ['Scheduled Social Posts', socialPosts.filter((p) => p.status === 'Scheduled').length, `${socialPosts.length} total posts`],
    ['Confirmed Appointments', appointments.filter((a) => a.status === 'Confirmed').length, `${appointments.length} total bookings`],
  ];

  if (briefing) {
    summaryRows.push(['AI Briefing Headline', briefing.headline, briefing.generatedAt]);
    summaryRows.push(['AI Briefing Summary', briefing.summary, briefing.model ?? 'gemini-2.5-flash']);
  }

  const workflowSheet: ExportSheet = {
    name: 'Workflows',
    headers: ['Name', 'Category', 'Status', 'Runs (Mo)', 'Hours Saved / Run', 'Revenue Impact ($)', 'Last Run'],
    rows: workflows.map((w) => [
      w.name,
      w.category,
      w.active ? 'Active' : 'Paused',
      w.runsThisMonth,
      w.hoursSavedPerRun,
      w.revenueImpact,
      w.lastRun,
    ]),
    summaryRow: [
      'TOTAL',
      '',
      `${activeWf} active`,
      totalRuns,
      '',
      workflows.reduce((acc, w) => acc + w.revenueImpact, 0),
      '',
    ],
  };

  const pipelineSheet: ExportSheet = {
    name: 'Pipeline by Stage',
    headers: ['Stage', 'Lead Count', 'Total Value ($)', 'Hot Leads', 'Share (%)'],
    rows: STAGES.map((stage) => {
      const stageLeads = leads.filter((l) => l.stage === stage);
      const val = stageLeads.reduce((acc, l) => acc + l.value, 0);
      const share = pipelineVal > 0 ? Math.round((val / pipelineVal) * 100) : 0;
      return [
        stage,
        stageLeads.length,
        val,
        stageLeads.filter((l) => l.score === 'Hot').length,
        share,
      ];
    }),
    summaryRow: ['TOTAL', leads.length, pipelineVal, hotLeads, 100],
  };

  const invoicesSheet: ExportSheet = {
    name: 'Invoices',
    headers: ['Invoice #', 'Client', 'Status', 'Issue Date', 'Due Date', 'Total w/ Tax ($)', 'Reminders Sent'],
    rows: invoices.map((inv) => [
      inv.invoiceNumber,
      inv.clientName,
      inv.status,
      inv.issueDate,
      inv.dueDate,
      Math.round(computeInvoiceTotal(inv) * 100) / 100,
      inv.remindersSent,
    ]),
    summaryRow: [
      'TOTAL',
      '',
      `${invoices.length} invoices`,
      '',
      '',
      Math.round((paidRev + pendingRev + overdueRev) * 100) / 100,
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
