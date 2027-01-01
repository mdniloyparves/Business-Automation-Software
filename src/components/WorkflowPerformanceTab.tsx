import React, { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Clock,
  Download,
  GitBranch,
  Layers,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  buildAggregatedWorkflowHistory,
  buildNodePerformanceMetrics,
  buildWorkflowHistory,
  type NodePerformanceMetric,
} from '../data/workflowAnalytics';
import type {
  Workflow,
  WorkflowAnalyticsTimeframe,
  WorkflowNodeType,
} from '../types';

interface WorkflowPerformanceTabProps {
  workflows: Workflow[];
  selectedWorkflowId?: string;
  onJumpToNode: (workflowId: string, stepId: string) => void;
  onBrowseTemplates: () => void;
}

type SortKey =
  | 'title'
  | 'type'
  | 'executions'
  | 'successRate'
  | 'avgDurationMs'
  | 'p95DurationMs'
  | 'failedCount';

const TIMEFRAMES: { id: WorkflowAnalyticsTimeframe; label: string }[] = [
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: '90d', label: '90 Days' },
];

const NODE_TYPES: { id: 'all' | WorkflowNodeType; label: string }[] = [
  { id: 'all', label: 'All nodes' },
  { id: 'trigger', label: 'Trigger' },
  { id: 'condition', label: 'Condition' },
  { id: 'action', label: 'Action' },
];

const NODE_TYPE_LABEL: Record<WorkflowNodeType, string> = {
  trigger: 'Trigger',
  condition: 'Condition',
  action: 'Action',
};

const NODE_HEALTH_TEXT: Record<NodePerformanceMetric['healthStatus'], string> = {
  Healthy: 'text-emerald-700',
  Watch: 'text-amber-700',
  'Needs Attention': 'text-rose-700',
};

function sanitizeCsvCell(value: string | number): string {
  let str = String(value ?? '');
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function truncateLabel(text: string, max = 18): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function getSuccessBarColor(rate: number): string {
  if (rate >= 98) return '#059669';
  if (rate >= 95.5) return '#d97706';
  return '#dc2626';
}

export const WorkflowPerformanceTab: React.FC<WorkflowPerformanceTabProps> = ({
  workflows,
  selectedWorkflowId,
  onJumpToNode,
  onBrowseTemplates,
}) => {
  const [scope, setScope] = useState<string>(
    selectedWorkflowId && workflows.some((w) => w.id === selectedWorkflowId)
      ? 'all'
      : 'all'
  );
  const [timeframe, setTimeframe] = useState<WorkflowAnalyticsTimeframe>('30d');
  const [nodeTypeFilter, setNodeTypeFilter] = useState<'all' | WorkflowNodeType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('avgDurationMs');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const scopedWorkflows = useMemo(() => {
    if (scope === 'all') return workflows;
    return workflows.filter((wf) => wf.id === scope);
  }, [workflows, scope]);

  const allNodeMetrics = useMemo(() => {
    return scopedWorkflows.flatMap((wf) => buildNodePerformanceMetrics(wf, timeframe));
  }, [scopedWorkflows, timeframe]);

  const filteredMetrics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allNodeMetrics.filter((node) => {
      if (nodeTypeFilter !== 'all' && node.type !== nodeTypeFilter) return false;
      if (
        q &&
        !node.title.toLowerCase().includes(q) &&
        !node.workflowName.toLowerCase().includes(q) &&
        !node.category.toLowerCase().includes(q) &&
        !node.branchLabel.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allNodeMetrics, nodeTypeFilter, searchQuery]);

  const sortedMetrics = useMemo(() => {
    const copy = [...filteredMetrics];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'title') cmp = a.title.localeCompare(b.title);
      else if (sortKey === 'type') cmp = a.type.localeCompare(b.type);
      else cmp = a[sortKey] - b[sortKey];
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [filteredMetrics, sortKey, sortDir]);

  const chartNodes = useMemo(() => {
    // Show top 10 slowest nodes for readability in charts when viewing All Workflows
    return [...filteredMetrics]
      .sort((a, b) => b.avgDurationMs - a.avgDurationMs)
      .slice(0, 10)
      .map((node) => ({
        ...node,
        shortLabel: truncateLabel(node.title, 17),
      }));
  }, [filteredMetrics]);

  const history = useMemo(() => {
    if (scope === 'all') {
      return buildAggregatedWorkflowHistory(workflows, timeframe);
    }
    const target = workflows.find((w) => w.id === scope);
    return target ? buildWorkflowHistory(target, timeframe) : [];
  }, [workflows, scope, timeframe]);

  const kpis = useMemo(() => {
    if (filteredMetrics.length === 0) {
      return {
        totalExecutions: 0,
        totalFailures: 0,
        weightedSuccessRate: 100,
        avgLatencyMs: 0,
        maxP95Ms: 0,
        slowestNode: null as NodePerformanceMetric | null,
      };
    }

    const totalExecutions = filteredMetrics.reduce((acc, n) => acc + n.executions, 0);
    const totalFailures = filteredMetrics.reduce((acc, n) => acc + n.failedCount, 0);
    const weightedSuccess =
      totalExecutions > 0
        ? ((totalExecutions - totalFailures) / totalExecutions) * 100
        : 100;
    const weightedLatencySum = filteredMetrics.reduce(
      (acc, n) => acc + n.avgDurationMs * Math.max(1, n.executions),
      0
    );
    const weightDenom = filteredMetrics.reduce((acc, n) => acc + Math.max(1, n.executions), 0);
    const avgLatencyMs = Math.round(weightedLatencySum / Math.max(1, weightDenom));
    const maxP95Ms = filteredMetrics.reduce((max, n) => Math.max(max, n.p95DurationMs), 0);
    const slowestNode = filteredMetrics.reduce(
      (worst, cur) => (cur.avgDurationMs > worst.avgDurationMs ? cur : worst),
      filteredMetrics[0]
    );

    return {
      totalExecutions,
      totalFailures,
      weightedSuccessRate: Number(weightedSuccess.toFixed(1)),
      avgLatencyMs,
      maxP95Ms,
      slowestNode,
    };
  }, [filteredMetrics]);

  const maxAvgLatency = useMemo(
    () => sortedMetrics.reduce((max, n) => Math.max(max, n.avgDurationMs), 1),
    [sortedMetrics]
  );

  const successFloor = useMemo(() => {
    if (chartNodes.length === 0) return 90;
    const minVal = chartNodes.reduce((min, n) => Math.min(min, n.successRate), 100);
    return Math.max(0, Math.min(92, Math.floor((minVal - 2) / 2) * 2));
  }, [chartNodes]);

  const trendSuccessFloor = useMemo(() => {
    if (history.length === 0) return 90;
    const minVal = history.reduce((min, p) => Math.min(min, p.successRate), 100);
    return Math.max(0, Math.min(94, Math.floor((minVal - 2) / 2) * 2));
  }, [history]);

  const selectedNode = useMemo(
    () => filteredMetrics.find((n) => n.id === selectedNodeId) ?? null,
    [filteredMetrics, selectedNodeId]
  );

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'title' || key === 'type' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="h-3 w-3 text-slate-400" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-blue-600" />
    ) : (
      <ArrowDown className="h-3 w-3 text-blue-600" />
    );
  };

  const handleExportCsv = () => {
    if (sortedMetrics.length === 0) return;
    const headers = [
      'Workflow',
      'Node Title',
      'Type',
      'Branch',
      'Category',
      'Executions',
      'Failures',
      'Auto Retries',
      'Success Rate (%)',
      'Avg Latency (ms)',
      'P95 Latency (ms)',
      'Min Latency (ms)',
      'Max Latency (ms)',
      'Health Status',
    ];
    const rows = sortedMetrics.map((n) => [
      n.workflowName,
      n.title,
      NODE_TYPE_LABEL[n.type],
      n.branchLabel,
      n.category,
      n.executions,
      n.failedCount,
      n.retryCount,
      n.successRate,
      n.avgDurationMs,
      n.p95DurationMs,
      n.minDurationMs,
      n.maxDurationMs,
      n.healthStatus,
    ]);
    const csv = [headers, ...rows].map((row) => row.map(sanitizeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `workflow-node-performance-${scope}-${timeframe}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (workflows.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 px-6 py-16 text-center">
        <GitBranch className="mx-auto mb-3 h-8 w-8 text-slate-300" />
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          No workflows available for node analytics
        </h3>
        <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
          Create or import a workflow to inspect per-node execution latency, P95 tails, and success rates.
        </p>
        <button
          type="button"
          onClick={onBrowseTemplates}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
        >
          <Layers className="h-3.5 w-3.5" />
          Browse Templates
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Filters & Scope Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="perf-workflow-scope" className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
              Workflow
            </label>
            <select
              id="perf-workflow-scope"
              value={scope}
              onChange={(e) => {
                setScope(e.target.value);
                setSelectedNodeId(null);
              }}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-900 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
            >
              <option value="all">All Workflows ({workflows.length})</option>
              {workflows.map((wf) => (
                <option key={wf.id} value={wf.id}>
                  {wf.name}
                </option>
              ))}
            </select>
          </div>

          <div
            className="inline-flex items-center rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
            role="tablist"
            aria-label="Filter by node type"
          >
            {NODE_TYPES.map((nt) => (
              <button
                key={nt.id}
                type="button"
                role="tab"
                aria-selected={nodeTypeFilter === nt.id}
                onClick={() => setNodeTypeFilter(nt.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  nodeTypeFilter === nt.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {nt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="inline-flex items-center rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
            role="tablist"
            aria-label="Analytics timeframe"
          >
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                role="tab"
                aria-selected={timeframe === tf.id}
                onClick={() => setTimeframe(tf.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  timeframe === tf.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={sortedMetrics.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* 4-Column KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-4">
          <p className="text-xs font-medium text-slate-500">Total node executions</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {kpis.totalExecutions.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {filteredMetrics.length} nodes · {kpis.totalFailures.toLocaleString()} failed
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Weighted success rate</p>
            <ShieldCheck
              className={`h-4 w-4 ${
                kpis.weightedSuccessRate >= 98
                  ? 'text-emerald-600'
                  : kpis.weightedSuccessRate >= 95.5
                    ? 'text-amber-600'
                    : 'text-rose-600'
              }`}
            />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {kpis.weightedSuccessRate.toFixed(1)}%
          </p>
          <p
            className={`mt-1 text-xs font-medium ${
              kpis.weightedSuccessRate >= 98
                ? 'text-emerald-700'
                : kpis.weightedSuccessRate >= 95.5
                  ? 'text-amber-700'
                  : 'text-rose-700'
            }`}
          >
            {kpis.weightedSuccessRate >= 98
              ? 'Above 98% SLA target'
              : kpis.weightedSuccessRate >= 95.5
                ? 'Monitor retry spikes'
                : 'Below reliability target'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Average node latency</p>
            <Clock className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {kpis.avgLatencyMs}
            <span className="ml-0.5 text-sm font-normal text-slate-500">ms</span>
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
            Peak P95: {kpis.maxP95Ms}ms
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Slowest bottleneck node</p>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          {kpis.slowestNode ? (
            <>
              <button
                type="button"
                onClick={() => onJumpToNode(kpis.slowestNode!.workflowId, kpis.slowestNode!.stepId)}
                className="mt-2 block w-full truncate text-left font-display text-sm font-semibold text-slate-900 dark:text-slate-100 transition-colors hover:text-blue-700"
                title={kpis.slowestNode.title}
              >
                {kpis.slowestNode.title}
              </button>
              <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                {kpis.slowestNode.avgDurationMs}ms avg · {kpis.slowestNode.p95DurationMs}ms P95
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-slate-400">No matching nodes</p>
          )}
        </div>
      </div>

      {/* Selected Node Spotlight Strip */}
      {selectedNode && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/45 px-4 py-3 dark:border-blue-900/60 dark:bg-blue-950/35 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {selectedNode.title}
              <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
              <span className="font-normal text-slate-600 dark:text-slate-300">{selectedNode.workflowName}</span>
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
              {NODE_TYPE_LABEL[selectedNode.type]} · {selectedNode.branchLabel} · Min{' '}
              {selectedNode.minDurationMs}ms / Avg {selectedNode.avgDurationMs}ms / P95{' '}
              {selectedNode.p95DurationMs}ms / Max {selectedNode.maxDurationMs}ms ·{' '}
              {selectedNode.retryCount} auto-retries
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => onJumpToNode(selectedNode.workflowId, selectedNode.stepId)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              Inspect in Builder
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedNodeId(null)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-slate-100"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Dual Node Charts: Latency (Avg vs P95) & Success Rate */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Chart 1: Execution Latency per Node */}
        <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Execution latency per node
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Average vs P95 duration (ms) · Top {chartNodes.length} slowest nodes
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" aria-hidden="true" />
                Avg
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-slate-300" aria-hidden="true" />
                P95
              </span>
            </div>
          </div>

          <div className="h-72 w-full">
            {chartNodes.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No nodes match the current filter.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartNodes}
                  margin={{ top: 8, right: 12, left: -12, bottom: 24 }}
                  barGap={3}
                  onClick={(state) => {
                    const idx = typeof state?.activeTooltipIndex === 'number' ? state.activeTooltipIndex : -1;
                    if (idx >= 0 && chartNodes[idx]) {
                      setSelectedNodeId(chartNodes[idx].id);
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    angle={-22}
                    textAnchor="end"
                    height={52}
                    interval={0}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    unit="ms"
                  />
                  <Tooltip
                    cursor={{ fill: '#f1f5f9' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const node = payload[0].payload as NodePerformanceMetric;
                      return (
                        <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 px-3 py-2.5 text-xs shadow-lg">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">{node.title}</p>
                          <p className="text-[11px] text-slate-500">
                            {node.workflowName} · {NODE_TYPE_LABEL[node.type]} ({node.branchLabel})
                          </p>
                          <div className="mt-2 space-y-1 font-mono text-[11px] tabular-nums">
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-slate-600 dark:text-slate-400">Avg latency</span>
                              <span className="font-semibold text-blue-700 dark:text-blue-400">
                                {node.avgDurationMs}ms
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-slate-600 dark:text-slate-400">P95 latency</span>
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {node.p95DurationMs}ms
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-slate-600 dark:text-slate-400">Range</span>
                              <span className="text-slate-700 dark:text-slate-300">
                                {node.minDurationMs}–{node.maxDurationMs}ms
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="avgDurationMs"
                    name="Avg latency"
                    fill="#2563eb"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                  />
                  <Bar
                    dataKey="p95DurationMs"
                    name="P95 latency"
                    fill="#cbd5e1"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Chart 2: Success Rate per Node */}
        <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Success rate per node
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Reliability percentage vs 98% target · Click any bar to inspect
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" aria-hidden="true" />
                &ge;98%
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-amber-600" aria-hidden="true" />
                95.5–97.9%
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-rose-600" aria-hidden="true" />
                &lt;95.5%
              </span>
            </div>
          </div>

          <div className="h-72 w-full">
            {chartNodes.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No nodes match the current filter.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartNodes}
                  margin={{ top: 8, right: 12, left: -12, bottom: 24 }}
                  onClick={(state) => {
                    const idx = typeof state?.activeTooltipIndex === 'number' ? state.activeTooltipIndex : -1;
                    if (idx >= 0 && chartNodes[idx]) {
                      setSelectedNodeId(chartNodes[idx].id);
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    angle={-22}
                    textAnchor="end"
                    height={52}
                    interval={0}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[successFloor, 100]}
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    unit="%"
                  />
                  <ReferenceLine
                    y={98}
                    stroke="#0f172a"
                    strokeDasharray="4 4"
                    strokeOpacity={0.45}
                  />
                  <Tooltip
                    cursor={{ fill: '#f1f5f9' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const node = payload[0].payload as NodePerformanceMetric;
                      return (
                        <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 px-3 py-2.5 text-xs shadow-lg">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">{node.title}</p>
                          <p className="text-[11px] text-slate-500">
                            {node.workflowName} · {node.executions.toLocaleString()} executions
                          </p>
                          <div className="mt-2 space-y-1 font-mono text-[11px] tabular-nums">
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-slate-600 dark:text-slate-400">Success rate</span>
                              <span className={`font-semibold ${NODE_HEALTH_TEXT[node.healthStatus]}`}>
                                {node.successRate.toFixed(1)}%
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-slate-600 dark:text-slate-400">Failed runs</span>
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {node.failedCount.toLocaleString()}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-slate-600 dark:text-slate-400">Auto-retries</span>
                              <span className="text-slate-700 dark:text-slate-300">
                                {node.retryCount.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="successRate" name="Success rate" radius={[4, 4, 0, 0]} maxBarSize={28}>
                    {chartNodes.map((entry) => (
                      <Cell key={entry.id} fill={getSuccessBarColor(entry.successRate)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      {/* Execution Latency & Reliability Over Time */}
      <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Latency & reliability trend
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {scope === 'all' ? 'All workflows combined' : scopedWorkflows[0]?.name} ·{' '}
              {TIMEFRAMES.find((t) => t.id === timeframe)?.label}
            </p>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-blue-500/30 border border-blue-500" aria-hidden="true" />
              Avg latency (ms)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-3 bg-emerald-600" aria-hidden="true" />
              Success rate (%)
            </span>
          </div>
        </div>

        <div className="h-56 w-full">
          {history.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">
              No execution history recorded yet for this selection.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={history} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="ms"
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  unit="ms"
                />
                <YAxis
                  yAxisId="pct"
                  orientation="right"
                  domain={[trendSuccessFloor, 100]}
                  tick={{ fontSize: 10, fill: '#059669' }}
                  axisLine={false}
                  tickLine={false}
                  unit="%"
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    const point = payload[0].payload as {
                      runs: number;
                      failedRuns: number;
                      avgDurationMs: number;
                      p95DurationMs: number;
                      successRate: number;
                    };
                    return (
                      <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 px-3 py-2 text-xs shadow-lg">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{label}</p>
                        <div className="mt-1.5 space-y-1 font-mono text-[11px] tabular-nums">
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-600 dark:text-slate-400">Executions</span>
                            <span className="font-medium text-slate-900 dark:text-slate-100">
                              {point.runs.toLocaleString()}
                            </span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-600 dark:text-slate-400">Avg / P95</span>
                            <span className="font-medium text-blue-700 dark:text-blue-400">
                              {point.avgDurationMs}ms / {point.p95DurationMs}ms
                            </span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-600 dark:text-slate-400">Success rate</span>
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              {point.successRate.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Area
                  yAxisId="ms"
                  type="monotone"
                  dataKey="avgDurationMs"
                  fill="#dbeafe"
                  stroke="#2563eb"
                  strokeWidth={2}
                  fillOpacity={0.65}
                />
                <Line
                  yAxisId="pct"
                  type="monotone"
                  dataKey="successRate"
                  stroke="#059669"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#059669' }}
                  activeDot={{ r: 4 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Per-Node Metrics Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Node breakdown
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {sortedMetrics.length} {sortedMetrics.length === 1 ? 'node' : 'nodes'} shown
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search node, workflow, or branch..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <th className="px-5 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleSort('title')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                  >
                    Node {renderSortIcon('title')}
                  </button>
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleSort('type')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                  >
                    Type {renderSortIcon('type')}
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('executions')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                  >
                    Runs {renderSortIcon('executions')}
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('successRate')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                  >
                    Success rate {renderSortIcon('successRate')}
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('avgDurationMs')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                  >
                    Avg latency {renderSortIcon('avgDurationMs')}
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('p95DurationMs')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                  >
                    P95 {renderSortIcon('p95DurationMs')}
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('failedCount')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                  >
                    Failed {renderSortIcon('failedCount')}
                  </button>
                </th>
                <th className="px-3 py-2.5">Health</th>
                <th className="px-5 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sortedMetrics.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-10 text-center text-xs text-slate-400">
                    No nodes match your search or filters.
                  </td>
                </tr>
              ) : (
                sortedMetrics.map((node) => {
                  const isHighlighted = selectedNodeId === node.id;
                  const latencyBarPct = Math.max(
                    6,
                    Math.round((node.avgDurationMs / maxAvgLatency) * 100)
                  );
                  return (
                    <tr
                      key={node.id}
                      onClick={() => setSelectedNodeId(node.id)}
                      className={`h-11 cursor-pointer transition-colors ${
                        isHighlighted
                          ? 'bg-blue-50/60 dark:bg-blue-950/35'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <td className="px-5 py-2.5">
                        <p className="font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">{node.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {node.workflowName} · {node.branchLabel}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {NODE_TYPE_LABEL[node.type]}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                        {node.executions.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                        <span className={NODE_HEALTH_TEXT[node.healthStatus]}>
                          {node.successRate.toFixed(1)}%
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 sm:block">
                            <div
                              className="h-full rounded-full bg-blue-600"
                              style={{ width: `${latencyBarPct}%` }}
                            />
                          </div>
                          <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                            {node.avgDurationMs}ms
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {node.p95DurationMs}ms
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {node.failedCount.toLocaleString()}
                      </td>
                      <td className={`px-3 py-2.5 font-medium whitespace-nowrap ${NODE_HEALTH_TEXT[node.healthStatus]}`}>
                        {node.healthStatus}
                      </td>
                      <td className="px-5 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onJumpToNode(node.workflowId, node.stepId);
                          }}
                          className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300 whitespace-nowrap"
                        >
                          Open
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
