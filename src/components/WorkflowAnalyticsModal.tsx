import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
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
import type {
  Workflow,
  WorkflowAnalyticsTimeframe,
  WorkflowErrorLog,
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

export const WorkflowAnalyticsModal: React.FC<WorkflowAnalyticsModalProps> = ({
  workflow,
  onClose,
  onRetryRun,
}) => {
  const [timeframe, setTimeframe] = useState<WorkflowAnalyticsTimeframe>('30d');
  const [errorFilter, setErrorFilter] = useState<'all' | 'unresolved' | 'resolved'>('all');
  const [errorSearch, setErrorSearch] = useState('');
  const [errorLogs, setErrorLogs] = useState<WorkflowErrorLog[]>(() =>
    buildWorkflowErrorLogs(workflow)
  );
  const [retryToast, setRetryToast] = useState<string | null>(null);

  useEffect(() => {
    setErrorLogs(buildWorkflowErrorLogs(workflow));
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

  const stepMetrics = useMemo(
    () => buildWorkflowStepMetrics(workflow),
    [workflow]
  );

  const summary = useMemo(() => {
    if (history.length === 0 || workflow.runsThisMonth === 0) {
      return {
        avgSuccessRate: 100,
        avgDurationMs: 0,
        totalRuns: 0,
        totalFailed: 0,
      };
    }
    const totalRuns = history.reduce((acc, p) => acc + p.runs, 0);
    const totalFailed = history.reduce((acc, p) => acc + p.failedRuns, 0);
    const weightedSuccess =
      totalRuns > 0
        ? ((totalRuns - totalFailed) / totalRuns) * 100
        : 100;
    const avgDurationMs = Math.round(
      history.reduce((acc, p) => acc + p.avgDurationMs, 0) / history.length
    );
    return {
      avgSuccessRate: Number(weightedSuccess.toFixed(1)),
      avgDurationMs,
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
      const matchesQuery =
        !q ||
        log.stepTitle.toLowerCase().includes(q) ||
        log.errorCode.toLowerCase().includes(q) ||
        log.message.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [errorLogs, errorFilter, errorSearch]);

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
    setRetryToast(`Retried "${log.stepTitle}" and recorded a successful execution.`);
    setTimeout(() => setRetryToast(null), 3200);
  };

  const handleExportCsv = () => {
    const headers = ['Period', 'Runs', 'Failed Runs', 'Success Rate (%)', 'Avg Duration (ms)', 'P95 Duration (ms)'];
    const rows = history.map((pt) => [
      pt.label,
      pt.runs,
      pt.failedRuns,
      pt.successRate,
      pt.avgDurationMs,
      pt.p95DurationMs,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${workflow.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${timeframe}-analytics.csv`;
    link.click();
    URL.revokeObjectURL(url);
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
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 px-6 py-5 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">
              {workflow.category}
              <span aria-hidden="true"> · </span>
              <span className={workflow.active ? 'font-semibold text-emerald-700' : 'font-semibold text-slate-600'}>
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
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setTimeframe(tf.id)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    timeframe === tf.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>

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
          {retryToast && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{retryToast}</span>
            </div>
          )}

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
              <p className="text-xs font-medium text-slate-500">Avg Execution Time</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
                {formatDuration(summary.avgDurationMs)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Across {workflow.steps.length} connected steps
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

          {/* Interactive Charts Row */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Historical Success Rate Chart */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Historical Success Rate (%)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Percentage of workflow runs completing without errors
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                  {summary.avgSuccessRate}% avg
                </span>
              </div>

              <div className="mt-4 h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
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
                        name === 'Success Rate'
                          ? [`${value}%`, name]
                          : [value, name]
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
                </ResponsiveContainer>
              </div>
            </div>

            {/* Execution Time Trend Chart */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Execution Time Trend (ms)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Average and P95 end-to-end runtime per execution
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-blue-700 tabular-nums">
                  <Clock className="h-3.5 w-3.5" />
                  {formatDuration(summary.avgDurationMs)}
                </span>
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
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Execution Error Logs
                </h3>
                <p className="text-xs text-slate-500">
                  Inspect recent warnings or timeouts and retry failed steps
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
                    className="w-40 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>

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
                {filteredErrors.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col justify-between gap-3 px-5 py-4 lg:flex-row lg:items-center"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      {log.severity === 'Error' ? (
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      )}
                      <div className="min-w-0">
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
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">{log.message}</p>
                      </div>
                    </div>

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
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
