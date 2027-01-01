import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  Clock,
  DollarSign,
  Download,
  FileSpreadsheet,
  FileText,
  GitBranch,
  GripVertical,
  Loader2,
  PlayCircle,
  Printer,
  RotateCcw,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { computeInvoiceTotal, formatCurrency } from '../data/demoData';
import { formatCompactCurrency } from '../utils/currency';
import {
  TIMEFRAME_META,
  buildLeadConversionSeries,
  buildOverviewTimeSeries,
  buildRevenueTrendSeries,
  downloadExecutiveCsv,
  downloadExecutiveExcel,
  type ExecutiveBriefing,
  type OverviewTimeframe,
} from '../utils/executiveReport';
import { ExecutiveReportModal } from './ExecutiveReportModal';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import type {
  ActivityEvent,
  Appointment,
  CrmLead,
  CurrencyCode,
  DashboardModule,
  Invoice,
  LeadStage,
  SocialPost,
  Workflow,
} from '../types';

interface OverviewModuleProps {
  organizationName?: string;
  currency?: CurrencyCode;
  demoMode: boolean;
  workflows: Workflow[];
  leads: CrmLead[];
  invoices: Invoice[];
  appointments: Appointment[];
  socialPosts: SocialPost[];
  activities: ActivityEvent[];
  onLoadDemo: () => void;
  onNavigate: (module: DashboardModule) => void;
}

type QueueItemId = 'workflows' | 'leads' | 'invoices' | 'marketing' | 'bookings';

const DEFAULT_QUEUE_ORDER: QueueItemId[] = [
  'leads',
  'invoices',
  'workflows',
  'bookings',
  'marketing',
];

const QUEUE_STORAGE_KEY = 'bas_overview_queue_order_v1';
const NOTES_STORAGE_KEY = 'bas_overview_exec_notes_v1';

const STAGES: LeadStage[] = ['New Lead', 'Contacted', 'Proposal Sent', 'Closed Won'];
const STAGE_COLORS: Record<LeadStage, string> = {
  'New Lead': '#64748b',
  Contacted: '#3b82f6',
  'Proposal Sent': '#f59e0b',
  'Closed Won': '#10b981',
};

const ACTIVITY_FILTERS: ('All' | ActivityEvent['module'])[] = [
  'All',
  'Workflow',
  'AI Inbox',
  'CRM',
  'Invoicing',
  'Bookings',
];

function loadSavedQueueOrder(): QueueItemId[] {
  try {
    const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) return DEFAULT_QUEUE_ORDER;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_QUEUE_ORDER;
    const valid = parsed.filter((id): id is QueueItemId =>
      DEFAULT_QUEUE_ORDER.includes(id as QueueItemId)
    );
    const missing = DEFAULT_QUEUE_ORDER.filter((id) => !valid.includes(id));
    return [...valid, ...missing];
  } catch {
    return DEFAULT_QUEUE_ORDER;
  }
}

export const OverviewModule: React.FC<OverviewModuleProps> = ({
  organizationName = 'Business Automation Software',
  currency = 'USD',
  demoMode,
  workflows,
  leads,
  invoices,
  appointments,
  socialPosts,
  activities,
  onLoadDemo,
  onNavigate,
}) => {
  const [timeframe, setTimeframe] = useState<OverviewTimeframe>('30d');
  const [showRunsSeries, setShowRunsSeries] = useState(true);
  const [showHoursSeries, setShowHoursSeries] = useState(true);
  const [showCollectedSeries, setShowCollectedSeries] = useState(true);
  const [showWorkflowRevSeries, setShowWorkflowRevSeries] = useState(true);
  const [showPipelineTrendSeries, setShowPipelineTrendSeries] = useState(false);
  const [conversionView, setConversionView] = useState<'trend' | 'sources'>('trend');
  const [breakdownView, setBreakdownView] = useState<'pipeline' | 'invoices'>('pipeline');
  const [activityFilter, setActivityFilter] = useState<'All' | ActivityEvent['module']>('All');

  // Export menu & printable modal
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  // AI Executive Briefing state
  const [briefing, setBriefing] = useState<ExecutiveBriefing | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);
  const [focusNote, setFocusNote] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Draggable priority queue order
  const [queueOrder, setQueueOrder] = useState<QueueItemId[]>(loadSavedQueueOrder);
  const [draggedQueueId, setDraggedQueueId] = useState<QueueItemId | null>(null);
  const [dragOverQueueId, setDragOverQueueId] = useState<QueueItemId | null>(null);

  // Executive scratchpad notes (persisted locally)
  const [execNotes, setExecNotes] = useState<string>(() => {
    try {
      return localStorage.getItem(NOTES_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [noteVoiceError, setNoteVoiceError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queueOrder));
    } catch {
      // Ignore storage quota errors
    }
  }, [queueOrder]);

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, execNotes);
    } catch {
      // Ignore storage quota errors
    }
  }, [execNotes]);

  useEffect(() => {
    if (!showExportMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setShowExportMenu(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowExportMenu(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [showExportMenu]);

  const activeWorkflows = workflows.filter((w) => w.active);
  const totalRunsThisMonth = workflows.reduce((acc, w) => acc + w.runsThisMonth, 0);
  const hoursSavedThisMonth = Math.round(
    workflows.reduce((acc, w) => acc + w.runsThisMonth * w.hoursSavedPerRun, 0)
  );
  const paidInvoiceRevenue = invoices
    .filter((i) => i.status === 'Paid')
    .reduce((acc, i) => acc + computeInvoiceTotal(i), 0);
  const pendingInvoiceRevenue = invoices
    .filter((i) => i.status === 'Pending')
    .reduce((acc, i) => acc + computeInvoiceTotal(i), 0);
  const overdueInvoiceRevenue = invoices
    .filter((i) => i.status === 'Overdue')
    .reduce((acc, i) => acc + computeInvoiceTotal(i), 0);
  const workflowRevenue = activeWorkflows.reduce((acc, w) => acc + w.revenueImpact, 0);
  const automatedRevenue = paidInvoiceRevenue + workflowRevenue;
  const totalPipelineValue = leads.reduce((acc, l) => acc + l.value, 0);

  const hasAnyData =
    workflows.length > 0 || leads.length > 0 || invoices.length > 0 || activities.length > 0;

  const chartData = useMemo(
    () =>
      buildOverviewTimeSeries(
        timeframe,
        demoMode || hasAnyData,
        totalRunsThisMonth,
        hoursSavedThisMonth
      ),
    [timeframe, demoMode, hasAnyData, totalRunsThisMonth, hoursSavedThisMonth]
  );

  const revenueTrendData = useMemo(
    () =>
      buildRevenueTrendSeries(
        timeframe,
        demoMode || hasAnyData,
        paidInvoiceRevenue,
        workflowRevenue,
        totalPipelineValue
      ),
    [timeframe, demoMode, hasAnyData, paidInvoiceRevenue, workflowRevenue, totalPipelineValue]
  );

  const leadConversionData = useMemo(
    () => buildLeadConversionSeries(timeframe, leads),
    [timeframe, leads]
  );

  const leadSourceData = useMemo(() => {
    const map = new Map<string, { name: string; count: number; value: number }>();
    leads.forEach((lead) => {
      const existing = map.get(lead.source) ?? { name: lead.source, count: 0, value: 0 };
      existing.count += 1;
      existing.value += lead.value;
      map.set(lead.source, existing);
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count || b.value - a.value);
  }, [leads]);

  const revenueTrendGrowthPct = useMemo(() => {
    if (revenueTrendData.length < 2) return 0;
    const first = revenueTrendData[0].collectedRevenue + revenueTrendData[0].workflowRevenue;
    const last =
      revenueTrendData[revenueTrendData.length - 1].collectedRevenue +
      revenueTrendData[revenueTrendData.length - 1].workflowRevenue;
    if (first <= 0) return 0;
    return Math.round(((last - first) / first) * 100);
  }, [revenueTrendData]);

  const avgConversionRate = useMemo(() => {
    if (leadConversionData.length === 0) return 0;
    const totalCaptured = leadConversionData.reduce((acc, p) => acc + p.leadsCaptured, 0);
    const totalConverted = leadConversionData.reduce((acc, p) => acc + p.convertedDeals, 0);
    return totalCaptured > 0 ? Math.round((totalConverted / totalCaptured) * 100) : 0;
  }, [leadConversionData]);

  const pipelineChartData = useMemo(
    () =>
      STAGES.map((stage) => {
        const stageLeads = leads.filter((l) => l.stage === stage);
        return {
          name: stage,
          value: stageLeads.reduce((acc, l) => acc + l.value, 0),
          count: stageLeads.length,
          fill: STAGE_COLORS[stage],
        };
      }),
    [leads]
  );

  const invoiceChartData = useMemo(
    () => [
      {
        name: 'Paid',
        value: Math.round(paidInvoiceRevenue),
        count: invoices.filter((i) => i.status === 'Paid').length,
        fill: '#10b981',
      },
      {
        name: 'Pending',
        value: Math.round(pendingInvoiceRevenue),
        count: invoices.filter((i) => i.status === 'Pending').length,
        fill: '#f59e0b',
      },
      {
        name: 'Overdue',
        value: Math.round(overdueInvoiceRevenue),
        count: invoices.filter((i) => i.status === 'Overdue').length,
        fill: '#e11d48',
      },
    ],
    [invoices, paidInvoiceRevenue, pendingInvoiceRevenue, overdueInvoiceRevenue]
  );

  const hotLeadsCount = leads.filter((l) => l.score === 'Hot').length;
  const pendingInvoicesCount = invoices.filter((i) => i.status !== 'Paid').length;
  const overdueInvoicesCount = invoices.filter((i) => i.status === 'Overdue').length;
  const scheduledPostsCount = socialPosts.filter((p) => p.status === 'Scheduled').length;
  const upcomingMeetingsCount = appointments.filter((a) => a.status === 'Confirmed').length;

  const filteredActivities = useMemo(() => {
    if (activityFilter === 'All') return activities;
    return activities.filter((act) => act.module === activityFilter);
  }, [activities, activityFilter]);

  const queueItemsMap: Record<
    QueueItemId,
    { id: QueueItemId; label: string; meta: string; action: string; module: DashboardModule; urgent?: boolean }
  > = {
    workflows: {
      id: 'workflows',
      label: 'Active Workflows',
      meta: `${activeWorkflows.length} running · ${workflows.length - activeWorkflows.length} paused`,
      action: 'Manage',
      module: 'workflows',
    },
    leads: {
      id: 'leads',
      label: 'Hot Pipeline Leads',
      meta: `${hotLeadsCount} high-intent deals (${formatCurrency(totalPipelineValue)} total)`,
      action: 'Open CRM',
      module: 'crm',
      urgent: hotLeadsCount > 0,
    },
    invoices: {
      id: 'invoices',
      label: 'Open Invoices',
      meta:
        overdueInvoicesCount > 0
          ? `${overdueInvoicesCount} overdue · ${pendingInvoicesCount} total unpaid`
          : `${pendingInvoicesCount} awaiting payment`,
      action: 'Collect',
      module: 'billing',
      urgent: overdueInvoicesCount > 0,
    },
    marketing: {
      id: 'marketing',
      label: 'Scheduled Social Posts',
      meta: `${scheduledPostsCount} upcoming posts in queue`,
      action: 'Calendar',
      module: 'marketing',
    },
    bookings: {
      id: 'bookings',
      label: 'Upcoming Bookings',
      meta: `${upcomingMeetingsCount} confirmed client calls`,
      action: 'Schedule',
      module: 'billing',
    },
  };

  const reorderQueue = (fromId: QueueItemId, toId: QueueItemId) => {
    if (fromId === toId) return;
    setQueueOrder((prev) => {
      const next = [...prev];
      const fromIdx = next.indexOf(fromId);
      const toIdx = next.indexOf(toId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const moveQueueByOffset = (id: QueueItemId, offset: -1 | 1) => {
    setQueueOrder((prev) => {
      const idx = prev.indexOf(id);
      const targetIdx = idx + offset;
      if (idx === -1 || targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
      return next;
    });
  };

  const handleGenerateBriefing = async () => {
    setBriefingLoading(true);
    setBriefingError(null);
    setVoiceError(null);
    try {
      const response = await fetch('/api/ai/executive-briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationName,
          timeframe: TIMEFRAME_META[timeframe].label,
          focusNote: focusNote.trim() || execNotes.trim().slice(0, 300),
          metrics: {
            activeWorkflows: activeWorkflows.length,
            totalWorkflows: workflows.length,
            totalRunsThisMonth,
            hoursSavedThisMonth,
            estimatedCostSaved: hoursSavedThisMonth * 50,
            totalLeads: leads.length,
            hotLeadsCount,
            totalPipelineValue,
            pipelineByStage: pipelineChartData.map((s) => ({
              stage: s.name,
              count: s.count,
              value: s.value,
            })),
            paidInvoiceRevenue: Math.round(paidInvoiceRevenue),
            pendingInvoiceRevenue: Math.round(pendingInvoiceRevenue),
            overdueInvoiceRevenue: Math.round(overdueInvoiceRevenue),
            overdueInvoicesCount,
            upcomingMeetingsCount,
            scheduledPostsCount,
            recentEvents: activities.slice(0, 5).map((a) => `${a.module}: ${a.title}`),
          },
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Server error (${response.status})`);
      }

      setBriefing({
        headline: data.headline,
        summary: data.summary,
        topWins: data.topWins ?? [],
        risks: data.risks ?? [],
        recommendedActions: data.recommendedActions ?? [],
        generatedAt: data.generatedAt ?? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        model: data.model,
      });
    } catch (err) {
      setBriefingError(
        err instanceof Error ? err.message : 'Unable to generate AI executive briefing.'
      );
    } finally {
      setBriefingLoading(false);
    }
  };

  const exportPayload = {
    organizationName,
    timeframe,
    workflows,
    leads,
    invoices,
    appointments,
    socialPosts,
    briefing,
  };

  const totalRunsPeriod = chartData.reduce((acc, p) => acc + p.runs, 0);
  const totalHoursPeriod = Math.round(chartData.reduce((acc, p) => acc + p.hoursSaved, 0));
  const totalInvoiced = paidInvoiceRevenue + pendingInvoiceRevenue + overdueInvoiceRevenue;
  const collectionRate = totalInvoiced > 0 ? Math.round((paidInvoiceRevenue / totalInvoiced) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Executive Command Bar */}
      <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800" role="tablist" aria-label="Timeframe filter">
            {(['7d', '30d', '90d', '6m'] as OverviewTimeframe[]).map((tf) => (
              <button
                key={tf}
                type="button"
                role="tab"
                aria-selected={timeframe === tf}
                onClick={() => setTimeframe(tf)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  timeframe === tf
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {TIMEFRAME_META[tf].shortLabel}
              </button>
            ))}
          </div>
          <span className="hidden text-xs text-slate-500 dark:text-slate-400 md:inline">
            Showing {TIMEFRAME_META[timeframe].label.toLowerCase()} ({TIMEFRAME_META[timeframe].description})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Export Report Dropdown */}
          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              onClick={() => setShowExportMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              Export Report
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>
            {showExportMenu && (
              <div className="absolute right-0 z-30 mt-1.5 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => {
                    downloadExecutiveExcel(exportPayload);
                    setShowExportMenu(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0" />
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">Excel Workbook (.xlsx)</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">4 sheets: Summary, Flows, CRM, Bills</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadExecutiveCsv(exportPayload);
                    setShowExportMenu(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <FileText className="h-4 w-4 text-blue-600 shrink-0" />
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">CSV Summary (.csv)</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">UTF-8 spreadsheet snapshot</p>
                  </div>
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenu(false);
                    setShowReportModal(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Printer className="h-4 w-4 text-slate-700 dark:text-slate-300 shrink-0" />
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">Print / Save PDF</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">Board-ready formatted report</p>
                  </div>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={briefingLoading}
            onClick={() => void handleGenerateBriefing()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {briefingLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            )}
            {briefing ? 'Refresh AI Briefing' : 'AI Executive Briefing'}
          </button>
        </div>
      </div>

      {/* Empty workspace prompt */}
      {!hasAnyData && (
        <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-blue-200 bg-blue-50/60 p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Your workspace is ready to automate
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Start creating workflows, leads, and invoices from scratch, or populate realistic sample data across every module.
            </p>
          </div>
          <button
            type="button"
            onClick={onLoadDemo}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            <PlayCircle className="h-4 w-4" />
            Populate Sample Data
          </button>
        </div>
      )}

      {/* AI Executive Briefing Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Gemini AI Executive Briefing
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ask about a priority or dictate a focus note before generating your live business summary.
              </p>
            </div>
          </div>

          <div className="flex flex-1 items-center gap-2 lg:max-w-lg">
            <input
              type="text"
              value={focusNote}
              onChange={(e) => setFocusNote(e.target.value)}
              placeholder="Optional focus (e.g. overdue invoices & closing hot deals)..."
              className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
            />
            <VoiceRecorderButton
              variant="compact"
              contextHint="executive dashboard focus note for AI briefing"
              title="Dictate focus note for AI briefing"
              onError={(msg) => setVoiceError(msg)}
              onTranscript={(text) =>
                setFocusNote((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))
              }
            />
          </div>
        </div>

        {(briefingError || voiceError) && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
            <p className="flex-1">{briefingError || voiceError}</p>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => {
                setBriefingError(null);
                setVoiceError(null);
              }}
              className="text-red-500 hover:text-red-800"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {briefing && (
          <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="max-w-3xl">
                <h3 className="font-display text-base font-bold text-slate-900">
                  {briefing.headline}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{briefing.summary}</p>
              </div>
              <span className="text-[11px] text-slate-400 whitespace-nowrap">
                Generated at {briefing.generatedAt}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Top Wins
                </p>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                  {briefing.topWins.map((win, idx) => (
                    <li key={idx} className="leading-relaxed">
                      • {win}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-amber-800">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Risks & Bottlenecks
                </p>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                  {briefing.risks.map((risk, idx) => (
                    <li key={idx} className="leading-relaxed">
                      • {risk}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {briefing.recommendedActions.length > 0 && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {briefing.recommendedActions.map((act, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onNavigate(act.targetModule)}
                    className="group flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/40"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            act.priority === 'High'
                              ? 'border-rose-200 bg-rose-50 text-rose-700'
                              : act.priority === 'Medium'
                                ? 'border-amber-200 bg-amber-50 text-amber-700'
                                : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {act.priority}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600" />
                      </div>
                      <p className="mt-2 font-display text-xs font-semibold text-slate-900">
                        {act.title}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                        {act.detail}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Active Workflows</span>
            <GitBranch className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {activeWorkflows.length}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 tabular-nums dark:text-slate-300">{workflows.length} total</span>
            {' · '}
            <span className="tabular-nums">{totalRunsThisMonth.toLocaleString()} runs / mo</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Pipeline Value</span>
            <Users className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {formatCurrency(totalPipelineValue)}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-rose-700 tabular-nums dark:text-rose-400">{hotLeadsCount} Hot</span>
            {' · '}
            <span className="tabular-nums">{leads.length} total leads</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Hours Saved ({TIMEFRAME_META[timeframe].shortLabel})</span>
            <Clock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {totalHoursPeriod}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
              Est. {formatCurrency(totalHoursPeriod * 50)}
            </span>
            {' · '}
            <span>at {formatCurrency(50, currency)}/hr ops rate</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Automated Revenue</span>
            <DollarSign className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {formatCurrency(automatedRevenue)}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
              {collectionRate}% collected
            </span>
            {' · '}
            <span className="tabular-nums">{formatCurrency(paidInvoiceRevenue)} paid</span>
          </p>
        </div>
      </div>

      {/* Interactive Charts Row */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Automation Velocity & Hours Saved ComposedChart */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Automation Velocity & Hours Saved
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {totalRunsPeriod.toLocaleString()} executions · {totalHoursPeriod} hrs reclaimed ({TIMEFRAME_META[timeframe].label})
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-pressed={showRunsSeries}
                onClick={() => setShowRunsSeries((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                  showRunsSeries
                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-400'
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-blue-600" />
                Runs
              </button>
              <button
                type="button"
                aria-pressed={showHoursSeries}
                onClick={() => setShowHoursSeries((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                  showHoursSeries
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-white text-slate-400'
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                Hours
              </button>
            </div>
          </div>

          <div className="mt-5 h-[265px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="overviewRunsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fill: '#059669', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  unit="h"
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 8px 24px -6px rgba(15,23,42,0.12)',
                    fontSize: '12px',
                  }}
                />
                {showRunsSeries && (
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="runs"
                    name="Automation Runs"
                    stroke="#2563eb"
                    strokeWidth={2.2}
                    fill="url(#overviewRunsGrad)"
                  />
                )}
                {showHoursSeries && (
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="hoursSaved"
                    name="Hours Saved"
                    stroke="#10b981"
                    strokeWidth={2.4}
                    dot={{ r: 3.5, fill: '#10b981', strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Revenue & Pipeline Breakdown BarChart */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {breakdownView === 'pipeline' ? 'CRM Pipeline by Stage' : 'Invoice Cashflow Status'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {breakdownView === 'pipeline'
                  ? `${leads.length} active deals totaling ${formatCurrency(totalPipelineValue)}`
                  : `${invoices.length} invoices totaling ${formatCurrency(totalInvoiced)} (${collectionRate}% collected)`}
              </p>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setBreakdownView('pipeline')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  breakdownView === 'pipeline'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                Pipeline
              </button>
              <button
                type="button"
                onClick={() => setBreakdownView('invoices')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  breakdownView === 'invoices'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                Invoices
              </button>
            </div>
          </div>

          <div className="mt-5 h-[265px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={breakdownView === 'pipeline' ? pipelineChartData : invoiceChartData}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatCompactCurrency(Number(v), currency)}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value, _name, item) => [
                    `${formatCurrency(Number(value), currency)} (${item.payload?.count ?? 0} ${
                      breakdownView === 'pipeline' ? 'leads' : 'invoices'
                    })`,
                    breakdownView === 'pipeline' ? 'Stage Value' : 'Amount',
                  ]}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 8px 24px -6px rgba(15,23,42,0.12)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={68}>
                  {(breakdownView === 'pipeline' ? pipelineChartData : invoiceChartData).map(
                    (entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    )
                  )}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Revenue & Lead Conversion Trends Row */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Revenue Trend ComposedChart */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Revenue Trend
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {formatCurrency(
                  revenueTrendData.reduce(
                    (acc, p) => acc + p.collectedRevenue + p.workflowRevenue,
                    0
                  )
                )}{' '}
                total impact ({TIMEFRAME_META[timeframe].label})
                {revenueTrendGrowthPct !== 0 && (
                  <span
                    className={`ml-1.5 font-mono font-semibold ${
                      revenueTrendGrowthPct > 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {revenueTrendGrowthPct > 0 ? `+${revenueTrendGrowthPct}%` : `${revenueTrendGrowthPct}%`}
                  </span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-pressed={showCollectedSeries}
                onClick={() => setShowCollectedSeries((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                  showCollectedSeries
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-white text-slate-400'
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                Paid
              </button>
              <button
                type="button"
                aria-pressed={showWorkflowRevSeries}
                onClick={() => setShowWorkflowRevSeries((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                  showWorkflowRevSeries
                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-400'
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-blue-600" />
                Automation
              </button>
              <button
                type="button"
                aria-pressed={showPipelineTrendSeries}
                onClick={() => setShowPipelineTrendSeries((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                  showPipelineTrendSeries
                    ? 'border-slate-300 bg-slate-100 text-slate-800'
                    : 'border-slate-200 bg-white text-slate-400'
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-slate-500" />
                Pipeline
              </button>
            </div>
          </div>

          <div className="mt-5 h-[265px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={revenueTrendData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revenueCollectedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatCompactCurrency(Number(v), currency)}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value, name) => [formatCurrency(Number(value), currency), name]}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 8px 24px -6px rgba(15,23,42,0.12)',
                    fontSize: '12px',
                  }}
                />
                {showCollectedSeries && (
                  <Area
                    type="monotone"
                    dataKey="collectedRevenue"
                    name="Paid Invoices"
                    stroke="#10b981"
                    strokeWidth={2.2}
                    fill="url(#revenueCollectedGrad)"
                  />
                )}
                {showWorkflowRevSeries && (
                  <Line
                    type="monotone"
                    dataKey="workflowRevenue"
                    name="Automation Impact"
                    stroke="#2563eb"
                    strokeWidth={2.2}
                    dot={{ r: 3.5, fill: '#2563eb', strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                  />
                )}
                {showPipelineTrendSeries && (
                  <Line
                    type="monotone"
                    dataKey="pipelineValue"
                    name="Active Pipeline"
                    stroke="#64748b"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={false}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Lead Conversion Trend & Source Breakdown */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {conversionView === 'trend' ? 'Lead Conversion Trend' : 'Leads by Source'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {conversionView === 'trend'
                  ? `Avg ${avgConversionRate}% conversion rate (${TIMEFRAME_META[timeframe].label})`
                  : `${leads.length} leads across ${leadSourceData.length} acquisition channels`}
              </p>
            </div>

            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setConversionView('trend')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  conversionView === 'trend'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                Conversion
              </button>
              <button
                type="button"
                onClick={() => setConversionView('sources')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  conversionView === 'sources'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                Sources
              </button>
            </div>
          </div>

          <div className="mt-5 h-[265px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {conversionView === 'trend' ? (
                <ComposedChart data={leadConversionData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#64748b', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fill: '#d97706', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value, name) =>
                      name === 'Conversion Rate' ? [`${value}%`, name] : [value, name]
                    }
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 8px 24px -6px rgba(15,23,42,0.12)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="leadsCaptured"
                    name="Leads Captured"
                    fill="#93c5fd"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="convertedDeals"
                    name="Qualified / Won"
                    fill="#10b981"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={28}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="conversionRate"
                    name="Conversion Rate"
                    stroke="#f59e0b"
                    strokeWidth={2.4}
                    dot={{ r: 3.5, fill: '#f59e0b', strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                  />
                </ComposedChart>
              ) : (
                <BarChart data={leadSourceData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value, _name, item) => [
                      `${value} leads (${formatCurrency(item.payload?.value ?? 0)})`,
                      'Channel',
                    ]}
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 8px 24px -6px rgba(15,23,42,0.12)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Leads" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={56} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Split: Filterable Activity Log + Draggable Action Queue & Executive Voice Notes */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 xl:col-span-2">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-6 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Recent Activity Log
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Live updates across workflows, inbox, CRM, and billing</p>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {ACTIVITY_FILTERS.map((mod) => (
                <button
                  key={mod}
                  type="button"
                  onClick={() => setActivityFilter(mod)}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    activityFilter === mod
                      ? 'bg-slate-900 text-white dark:bg-blue-600'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {mod}
                </button>
              ))}
            </div>
          </div>

          {filteredActivities.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No matching events logged</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Switch module filters or take an action inside workflows, CRM, or billing.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredActivities.slice(0, 8).map((act) => (
                <div
                  key={act.id}
                  className="flex flex-col justify-between gap-2 px-6 py-3.5 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/50 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{act.title}</p>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{act.detail}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{act.module}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        act.outcome === 'AI Reply'
                          ? 'font-medium text-blue-700 dark:text-blue-400'
                          : 'font-medium text-emerald-700 dark:text-emerald-400'
                      }
                    >
                      {act.outcome}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="whitespace-nowrap">{act.timestamp}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Draggable Priority Action Queue + Voice Scratchpad */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Priority Action Queue
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Drag handles to reorder your daily focus
                </p>
              </div>
              <button
                type="button"
                title="Reset default priority order"
                onClick={() => setQueueOrder(DEFAULT_QUEUE_ORDER)}
                className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {queueOrder.map((id, index) => {
                const item = queueItemsMap[id];
                const isDragging = draggedQueueId === id;
                const isDragOver = dragOverQueueId === id && draggedQueueId !== id;
                return (
                  <div
                    key={id}
                    draggable
                    onDragStart={(e) => {
                      setDraggedQueueId(id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', id);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      setDragOverQueueId(id);
                    }}
                    onDragLeave={() => {
                      if (dragOverQueueId === id) setDragOverQueueId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const sourceId = (e.dataTransfer.getData('text/plain') || draggedQueueId) as QueueItemId;
                      if (sourceId && DEFAULT_QUEUE_ORDER.includes(sourceId)) {
                        reorderQueue(sourceId, id);
                      }
                      setDraggedQueueId(null);
                      setDragOverQueueId(null);
                    }}
                    onDragEnd={() => {
                      setDraggedQueueId(null);
                      setDragOverQueueId(null);
                    }}
                    className={`group flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2.5 transition-all ${
                      isDragging
                        ? 'opacity-45 border-blue-300 bg-blue-50 dark:border-blue-700 dark:bg-blue-950/50'
                        : isDragOver
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
                          : 'border-slate-200 bg-slate-50/40 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="cursor-grab text-slate-400 hover:text-slate-700 active:cursor-grabbing dark:hover:text-slate-200"
                        aria-hidden="true"
                      >
                        <GripVertical className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {item.label}
                          </p>
                          {item.urgent && (
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                          )}
                        </div>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{item.meta}</p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <div className="hidden flex-col sm:flex">
                        <button
                          type="button"
                          disabled={index === 0}
                          aria-label={`Move ${item.label} up`}
                          onClick={() => moveQueueByOffset(id, -1)}
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                        >
                          <ArrowUp className="h-2.5 w-2.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === queueOrder.length - 1}
                          aria-label={`Move ${item.label} down`}
                          onClick={() => moveQueueByOffset(id, 1)}
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                        >
                          <ArrowDown className="h-2.5 w-2.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate(item.module)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-600 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
                      >
                        {item.action}
                        <ArrowRight className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Executive Voice Scratchpad */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Executive Scratchpad
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Dictate or jot priorities (auto-saved)</p>
              </div>
              <VoiceRecorderButton
                variant="inline"
                label="Dictate"
                contextHint="executive priorities and workspace reminders"
                title="Dictate executive notes with Gemini AI"
                onError={(msg) => setNoteVoiceError(msg)}
                onTranscript={(text) => {
                  setExecNotes((prev) => (prev.trim() ? `${prev.trim()}\n• ${text}` : `• ${text}`));
                  setNoteVoiceError(null);
                }}
              />
            </div>

            {noteVoiceError && (
              <div className="mb-2 flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
                <span>{noteVoiceError}</span>
              </div>
            )}

            <textarea
              rows={3}
              value={execNotes}
              onChange={(e) => setExecNotes(e.target.value)}
              placeholder="Capture quick voice reminders or quarterly priorities..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
            />
          </div>
        </div>
      </div>

      {showReportModal && (
        <ExecutiveReportModal
          organizationName={organizationName}
          timeframe={timeframe}
          workflows={workflows}
          leads={leads}
          invoices={invoices}
          appointments={appointments}
          socialPosts={socialPosts}
          briefing={briefing}
          onClose={() => setShowReportModal(false)}
        />
      )}
    </div>
  );
};
