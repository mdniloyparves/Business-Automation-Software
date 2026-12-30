import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Download,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  buildWorkflowErrorLogs,
  buildWorkflowHistory,
  buildWorkflowStepMetrics,
} from '../data/workflowAnalytics';
import { MOTION_EASE } from './MotionGraphics';
import type {
  Workflow,
  WorkflowAnalyticsTimeframe,
  WorkflowErrorLog,
  WorkflowHistoryPoint,
} from '../types';

interface WorkflowAnalyticsModalProps {
  workflow: Workflow;
  onClose: () => void;
  onRetryRun: (workflowId: string) => void;
}

const TIMEFRAMES: { id: WorkflowAnalyticsTimeframe; label: string }[] = [
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: '90d', label: '90 Days' },
];

const REMEDIATION_HINTS: Record<string, string> = {
  RATE_LIMIT_429: 'Add a short wait/throttle step or switch to Priority AI Processing to reduce burst throttling.',
  TIMEOUT_504: 'Verify the target webhook endpoint latency or increase the retry backoff window in Settings.',
  INVALID_PHONE: 'Add a condition node before sending SMS/WhatsApp to ensure phone numbers include a country code.',
  TAX_REGION_MISS: 'Configure a fallback workspace tax rule so international invoices never stall during drafting.',
  AUTH_REFRESH: 'Reconnect the integration in Settings & Team → Integrations to refresh the OAuth credential.',
};

function sanitizeCsvCell(value: string | number): string {
  let str = String(value ?? '');
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export const WorkflowAnalyticsModal: React.FC<WorkflowAnalyticsModalProps> = ({
  workflow,
  onClose,
  onRetryRun,
}) => {
  const [timeframe, setTimeframe] = useState<WorkflowAnalyticsTimeframe>('30d');
  const [chartMode, setChartMode] = useState<'rate' | 'volume'>('rate');
  const [visibleSeries, setVisibleSeries] = useState({
    avgDuration: true,
    p95Duration: true,
    successRate: true,
  });
  const [errorFilter, setErrorFilter] = useState<'all' | 'unresolved' | 'resolved'>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'Error' | 'Warning'>('all');
  const [errorSearch, setErrorSearch] = useState('');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [copiedLogId, setCopiedLogId] = useState<string | null>(null);
  const [errorLogs, setErrorLogs] = useState<WorkflowErrorLog[]>(() =>
    buildWorkflowErrorLogs(workflow)
  );
  const [retryToast, setRetryToast] = useState<string | null>(null);

  useEffect(() => {
    setErrorLogs(buildWorkflowErrorLogs(workflow));
    setExpandedLogId(null);
  }, [workflow.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const history = useMemo(
    () => buildWorkflowHistory(workflow, timeframe),
    [workflow, timeframe]
  );

  const successRateFloor = useMemo(() => {
    if (history.length === 0) return 90;
    const minRate = history.reduce((min, p) => Math.min(min, p.successRate), 100);
    return Math.max(0, Math.min(94, Math.floor((minRate - 2) / 2) * 2));
  }, [history]);

  const toggleSeries = (key: 'avgDuration' | 'p95Duration' | 'successRate') => {
    setVisibleSeries((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.avgDuration && !next.p95Duration && !next.successRate) {
        return prev;
      }
      return next;
    });
  };

  const stepMetrics = useMemo(
    () => buildWorkflowStepMetrics(workflow),
    [workflow]
  );

  const summary = useMemo(() => {
    if (history.length === 0 || workflow.runsThisMonth === 0) {
      return {
        avgSuccessRate: 100,
        avgDurationMs: 0,
        peakP95Ms: 0,
        totalRuns: 0,
        totalFailed: 0,
      };
    }
    const totalRuns = history.reduce((acc, p) => acc + p.runs, 0);
    const totalFailed = history.reduce((acc, p) => acc + p.failedRuns, 0);
    const weightedSuccess =
      totalRuns > 0 ? ((totalRuns - totalFailed) / totalRuns) * 100 : 100;
    const avgDurationMs = Math.round(
      history.reduce((acc, p) => acc + p.avgDurationMs, 0) / history.length
    );
    const peakP95Ms = history.reduce((max, p) => Math.max(max, p.p95DurationMs), 0);
    return {
      avgSuccessRate: Number(weightedSuccess.toFixed(1)),
      avgDurationMs,
      peakP95Ms,
      totalRuns,
      totalFailed,
    };
  }, [history, workflow.runsThisMonth]);

  const unresolvedCount = useMemo(
    () => errorLogs.filter((e) => !e.resolved).length,
    [errorLogs]
  );

  const filteredErrors = useMemo(() => {
    const q = errorSearch.trim().toLowerCase();
    return errorLogs.filter((log) => {
      const matchesStatus =
        errorFilter === 'all' ||
        (errorFilter === 'unresolved' ? !log.resolved : log.resolved);
      const matchesSeverity = severityFilter === 'all' || log.severity === severityFilter;
      const matchesQuery =
        !q ||
        log.stepTitle.toLowerCase().includes(q) ||
        log.errorCode.toLowerCase().includes(q) ||
        log.message.toLowerCase().includes(q);
      return matchesStatus && matchesSeverity && matchesQuery;
    });
  }, [errorLogs, errorFilter, severityFilter, errorSearch]);

  const notify = (msg: string) => {
    setRetryToast(msg);
    window.setTimeout(() => {
      setRetryToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const handleToggleResolve = (logId: string) => {
    setErrorLogs((prev) =>
      prev.map((log) =>
        log.id === logId ? { ...log, resolved: !log.resolved } : log
      )
    );
  };

  const handleRetryError = (log: WorkflowErrorLog) => {
    onRetryRun(workflow.id);
    setErrorLogs((prev) =>
      prev.map((item) =>
        item.id === log.id ? { ...item, resolved: true } : item
      )
    );
    notify(`Retried "${log.stepTitle}" and recorded a successful execution.`);
  };

  const handleRunFreshTest = () => {
    onRetryRun(workflow.id);
    notify(`Triggered a fresh test run for "${workflow.name}".`);
  };

  const handleCopyError = async (log: WorkflowErrorLog) => {
    const payload = `[${log.errorCode}] ${log.severity} · ${log.stepTitle} (${log.timestamp})\n${log.message}`;
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedLogId(log.id);
      window.setTimeout(() => setCopiedLogId(null), 1800);
    } catch {
      setCopiedLogId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Period',
      'Runs',
      'Failed Runs',
      'Success Rate (%)',
      'Avg Duration (ms)',
      'P95 Duration (ms)',
    ];
    const rows = history.map((pt) =>
      [pt.label, pt.runs, pt.failedRuns, pt.successRate, pt.avgDurationMs, pt.p95DurationMs]
        .map(sanitizeCsvCell)
        .join(',')
    );
    const csv = [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${workflow.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${timeframe}-analytics.csv`;
    link.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${timeframe} historical metrics to CSV.`);
  };

  const formatDuration = (ms: number) =>
    ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workflow-analytics-title"
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 10 }}
        transition={{ duration: 0.26, ease: MOTION_EASE }}
        className="relative z-10 flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 px-6 py-5 lg:flex-row lg:items-center">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">
              {workflow.category}
              <span aria-hidden="true"> · </span>
              <span
                className={
                  workflow.active
                    ? 'font-semibold text-emerald-700'
                    : 'font-semibold text-slate-600'
                }
              >
                {workflow.active ? 'Active' : 'Paused'}
              </span>
              <span aria-hidden="true"> · </span>
              <span>{workflow.steps.length} steps</span>
            </p>
            <h2
              id="workflow-analytics-title"
              className="mt-1 truncate font-display text-lg font-bold tracking-tight text-slate-900"
            >
              {workflow.name}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {TIMEFRAMES.map((tf) => {
                const active = timeframe === tf.id;
                return (
                  <button
                    key={tf.id}
                    type="button"
                    onClick={() => setTimeframe(tf.id)}
                    className={`relative rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      active ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="wfAnalyticsTimeframe"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                        className="absolute inset-0 rounded-md bg-white shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{tf.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleRunFreshTest}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              Run Test
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              aria-label="Close analytics modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto bg-slate-50/60 p-6 space-y-6">
          <AnimatePresence>
            {retryToast && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{retryToast}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Top 4 KPI Strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Historical Success Rate</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                {summary.avgSuccessRate}%
              </p>
              <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                {summary.totalFailed} failed across {summary.totalRuns.toLocaleString()} runs
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Executions This Month</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {workflow.runsThisMonth.toLocaleString()}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">Last run: {workflow.lastRun}</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Avg / Peak P95 Time</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
                {formatDuration(summary.avgDurationMs)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                Peak P95: {formatDuration(summary.peakP95Ms)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Open Error Logs</p>
              <p
                className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                  unresolvedCount > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {unresolvedCount}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                {errorLogs.length} total recorded events
              </p>
            </div>
          </div>

          {/* Combined Dual-Axis Execution Duration & Success Rate Trend Chart */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Execution Duration &amp; Success Rate Trend
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Correlates Avg/P95 runtime (left axis, ms) against success rate (right axis, %) over {timeframe === '7d' ? 'the last 7 days' : timeframe === '30d' ? 'the last 30 days' : 'the last 90 days'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={visibleSeries.avgDuration}
                  onClick={() => toggleSeries('avgDuration')}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    visibleSeries.avgDuration
                      ? 'border-blue-200 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-400 hover:text-slate-600'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-sm ${
                      visibleSeries.avgDuration ? 'bg-blue-600' : 'bg-slate-300'
                    }`}
                  />
                  Avg Duration
                </button>
                <button
                  type="button"
                  aria-pressed={visibleSeries.p95Duration}
                  onClick={() => toggleSeries('p95Duration')}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    visibleSeries.p95Duration
                      ? 'border-slate-300 bg-slate-100 text-slate-800'
                      : 'border-slate-200 bg-white text-slate-400 hover:text-slate-600'
                  }`}
                >
                  <span
                    className={`h-0.5 w-3 ${
                      visibleSeries.p95Duration ? 'bg-slate-500' : 'bg-slate-300'
                    }`}
                  />
                  P95 Duration
                </button>
                <button
                  type="button"
                  aria-pressed={visibleSeries.successRate}
                  onClick={() => toggleSeries('successRate')}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    visibleSeries.successRate
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-400 hover:text-slate-600'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      visibleSeries.successRate ? 'bg-emerald-500' : 'bg-slate-300'
                    }`}
                  />
                  Success Rate %
                </button>
              </div>
            </div>

            {history.length === 0 ? (
              <div className="mt-4 flex h-[250px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 text-center">
                <Clock className="mb-2 h-6 w-6 text-slate-300" />
                <p className="text-xs font-semibold text-slate-700">No execution history yet</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Run a test execution to populate duration and reliability trend metrics.
                </p>
              </div>
            ) : (
              <div className="mt-4 h-[265px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={history}
                    margin={{ top: 10, right: 8, left: -10, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="wfCombinedDurGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="duration"
                      orientation="left"
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}ms`}
                    />
                    <YAxis
                      yAxisId="rate"
                      orientation="right"
                      domain={[successRateFloor, 100]}
                      tick={{ fill: '#059669', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <Tooltip
                      content={({
                        active,
                        payload,
                        label,
                      }: {
                        active?: boolean;
                        payload?: ReadonlyArray<{ payload?: WorkflowHistoryPoint }>;
                        label?: string | number;
                      }) => {
                        const point = payload?.[0]?.payload;
                        if (!active || !point) return null;
                        return (
                          <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-lg">
                            <p className="mb-2 border-b border-slate-100 pb-1.5 font-display font-semibold text-slate-900">
                              {label}
                            </p>
                            <div className="space-y-1 font-mono text-[11px] tabular-nums">
                              <div className="flex items-center justify-between gap-5">
                                <span className="inline-flex items-center gap-1.5 font-sans text-slate-600">
                                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                  Success Rate
                                </span>
                                <span className="font-semibold text-emerald-700">
                                  {point.successRate}%
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-5">
                                <span className="inline-flex items-center gap-1.5 font-sans text-slate-600">
                                  <span className="h-2 w-2 rounded-sm bg-blue-600" />
                                  Avg Duration
                                </span>
                                <span className="font-semibold text-blue-700">
                                  {formatDuration(point.avgDurationMs)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-5">
                                <span className="inline-flex items-center gap-1.5 font-sans text-slate-600">
                                  <span className="h-0.5 w-2.5 bg-slate-400" />
                                  P95 Duration
                                </span>
                                <span className="text-slate-700">
                                  {formatDuration(point.p95DurationMs)}
                                </span>
                              </div>
                              <div className="mt-1.5 flex items-center justify-between gap-5 border-t border-slate-100 pt-1.5 font-sans text-[11px] text-slate-500">
                                <span>{point.runs} total runs</span>
                                <span className={point.failedRuns > 0 ? 'text-rose-600 font-medium' : 'text-emerald-600'}>
                                  {point.failedRuns} failed
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      }}
                    />
                    {visibleSeries.successRate && (
                      <ReferenceLine
                        yAxisId="rate"
                        y={98}
                        stroke="#10b981"
                        strokeDasharray="3 4"
                        strokeOpacity={0.55}
                        label={{
                          value: '98% SLA',
                          position: 'insideTopRight',
                          fill: '#059669',
                          fontSize: 10,
                        }}
                      />
                    )}
                    {visibleSeries.avgDuration && (
                      <Area
                        yAxisId="duration"
                        type="monotone"
                        dataKey="avgDurationMs"
                        name="Avg Duration"
                        stroke="#2563eb"
                        strokeWidth={2}
                        fill="url(#wfCombinedDurGrad)"
                      />
                    )}
                    {visibleSeries.p95Duration && (
                      <Line
                        yAxisId="duration"
                        type="monotone"
                        dataKey="p95DurationMs"
                        name="P95 Duration"
                        stroke="#64748b"
                        strokeWidth={1.75}
                        strokeDasharray="4 4"
                        dot={false}
                        activeDot={{ r: 4, fill: '#64748b' }}
                      />
                    )}
                    {visibleSeries.successRate && (
                      <Line
                        yAxisId="rate"
                        type="monotone"
                        dataKey="successRate"
                        name="Success Rate"
                        stroke="#10b981"
                        strokeWidth={2.4}
                        dot={{ r: 3, fill: '#10b981', stroke: '#ffffff', strokeWidth: 1.5 }}
                        activeDot={{ r: 5, fill: '#059669', stroke: '#ffffff', strokeWidth: 2 }}
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Interactive Charts Row */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Historical Success Rate / Volume Chart */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    {chartMode === 'rate'
                      ? 'Historical Success Rate (%)'
                      : 'Execution Volume vs Failures'}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {chartMode === 'rate'
                      ? 'Percentage of workflow runs completing without errors'
                      : 'Total executions compared with failed attempts per period'}
                  </p>
                </div>
                <div className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setChartMode('rate')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      chartMode === 'rate'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Rate %
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('volume')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      chartMode === 'volume'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Volume
                  </button>
                </div>
              </div>

              <div className="mt-4 h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {chartMode === 'rate' ? (
                    <AreaChart data={history} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                      <defs>
                        <linearGradient id="wfSuccessGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#64748b', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[85, 100]}
                        tick={{ fill: '#64748b', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => `${v}%`}
                      />
                      <Tooltip
                        formatter={(value, name) =>
                          name === 'Success Rate' ? [`${value}%`, name] : [value, name]
                        }
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          boxShadow: '0 8px 24px -6px rgba(15,23,42,0.12)',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="successRate"
                        name="Success Rate"
                        stroke="#10b981"
                        strokeWidth={2.2}
                        fill="url(#wfSuccessGrad)"
                      />
                    </AreaChart>
                  ) : (
                    <BarChart data={history} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#64748b', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: '#64748b', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          boxShadow: '0 8px 24px -6px rgba(15,23,42,0.12)',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="runs" name="Total Runs" fill="#2563eb" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="failedRuns" name="Failed Runs" fill="#e11d48" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>

            {/* Execution Time Trend Chart */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Execution Time Trend (ms)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Average and P95 end-to-end runtime per execution
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-blue-600" />
                    Avg
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-slate-400" />
                    P95
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-blue-700 tabular-nums">
                    <Clock className="h-3.5 w-3.5" />
                    {formatDuration(summary.avgDurationMs)}
                  </span>
                </div>
              </div>

              <div className="mt-4 h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={history} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}`}
                    />
                    <Tooltip
                      formatter={(value, name) => [`${value} ms`, name]}
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #e2e8f0',
                        boxShadow: '0 8px 24px -6px rgba(15,23,42,0.12)',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="avgDurationMs"
                      name="Avg Duration"
                      stroke="#2563eb"
                      strokeWidth={2.2}
                      dot={{ r: 2.5, fill: '#2563eb' }}
                    />
                    <Line
                      type="monotone"
                      dataKey="p95DurationMs"
                      name="P95 Duration"
                      stroke="#94a3b8"
                      strokeWidth={1.8}
                      strokeDasharray="4 4"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Step-by-Step Reliability Breakdown */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Step Reliability & Latency Breakdown
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {stepMetrics.map((step) => (
                <div
                  key={step.stepId}
                  className="flex flex-col justify-between gap-3 px-5 py-3 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-900">
                      <span className="mr-2 font-mono text-slate-400 tabular-nums">
                        0{step.index}.
                      </span>
                      {step.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {step.type.charAt(0).toUpperCase() + step.type.slice(1)} · {step.category}
                    </p>
                  </div>

                  <div className="flex items-center gap-5 shrink-0">
                    <div className="hidden w-28 sm:block">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${step.successRate}%` }}
                        />
                      </div>
                    </div>
                    <span className="w-14 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                      {step.successRate}%
                    </span>
                    <span className="w-16 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {formatDuration(step.avgDurationMs)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Error Logs Table */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-4 xl:flex-row xl:items-center">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Execution Error Logs
                </h3>
                <p className="text-xs text-slate-500">
                  Click any event to inspect remediation tips, copy details, or retry the step
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={errorSearch}
                    onChange={(e) => setErrorSearch(e.target.value)}
                    placeholder="Filter errors..."
                    className="w-36 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <select
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value as 'all' | 'Error' | 'Warning')}
                  aria-label="Filter by severity"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 focus:border-blue-500 focus:outline-none"
                >
                  <option value="all">All Severities</option>
                  <option value="Error">Errors Only</option>
                  <option value="Warning">Warnings Only</option>
                </select>

                <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                  {(['all', 'unresolved', 'resolved'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setErrorFilter(tab)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors ${
                        errorFilter === tab
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredErrors.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-emerald-500" />
                <p className="text-xs font-semibold text-slate-800">No matching error logs</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {workflow.runsThisMonth === 0
                    ? 'Run a test execution to begin tracking historical reliability.'
                    : 'All executions in this filter completed cleanly.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredErrors.map((log) => {
                  const isExpanded = expandedLogId === log.id;
                  const remediation =
                    REMEDIATION_HINTS[log.errorCode] ??
                    'Inspect upstream connection settings and retry the step once resolved.';
                  return (
                    <div key={log.id} className="transition-colors hover:bg-slate-50/50">
                      <div className="flex flex-col justify-between gap-3 px-5 py-4 lg:flex-row lg:items-center">
                        <button
                          type="button"
                          onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                          aria-expanded={isExpanded}
                          className="flex flex-1 items-start gap-3 min-w-0 text-left"
                        >
                          {log.severity === 'Error' ? (
                            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                          ) : (
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono font-semibold text-slate-900">
                                {log.errorCode}
                              </span>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span className="font-medium text-slate-700">{log.stepTitle}</span>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span className="text-slate-500">{log.timestamp}</span>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span
                                className={
                                  log.resolved
                                    ? 'font-medium text-emerald-700'
                                    : log.severity === 'Error'
                                      ? 'font-medium text-rose-700'
                                      : 'font-medium text-amber-700'
                                }
                              >
                                {log.resolved ? 'Resolved' : log.severity}
                              </span>
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-slate-600">
                              {log.message}
                            </p>
                          </div>
                          <ChevronDown
                            className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        <div className="flex items-center gap-2 shrink-0 pl-7 lg:pl-0">
                          {!log.resolved && (
                            <button
                              type="button"
                              onClick={() => handleRetryError(log)}
                              className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-100 whitespace-nowrap"
                            >
                              <RefreshCw className="h-3 w-3" />
                              Retry Step
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleResolve(log.id)}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                          >
                            {log.resolved ? 'Reopen' : 'Mark Resolved'}
                          </button>
                        </div>
                      </div>

                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.18, ease: MOTION_EASE }}
                            className="border-t border-slate-100 bg-slate-50 px-5 py-3.5 pl-12"
                          >
                            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                              <div className="space-y-1 text-xs">
                                <p className="font-semibold text-slate-800">Recommended Fix</p>
                                <p className="text-slate-600">{remediation}</p>
                                <p className="pt-1 font-mono text-[11px] text-slate-400">
                                  Event ID: {log.id} · Workflow: {workflow.id}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleCopyError(log)}
                                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                              >
                                {copiedLogId === log.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-600" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    Copy Details
                                  </>
                                )}
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
