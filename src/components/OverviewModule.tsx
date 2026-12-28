import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Clock,
  DollarSign,
  GitBranch,
  PlayCircle,
  Users,
} from 'lucide-react';
import {
  DEMO_CHART_SERIES,
  EMPTY_CHART_SERIES,
  computeInvoiceTotal,
  formatCurrency,
} from '../data/demoData';
import type {
  ActivityEvent,
  Appointment,
  CrmLead,
  DashboardModule,
  Invoice,
  SocialPost,
  Workflow,
} from '../types';

interface OverviewModuleProps {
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

export const OverviewModule: React.FC<OverviewModuleProps> = ({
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
  const activeWorkflows = workflows.filter((w) => w.active);
  const totalRunsThisMonth = workflows.reduce((acc, w) => acc + w.runsThisMonth, 0);
  const hoursSavedThisMonth = Math.round(
    workflows.reduce((acc, w) => acc + w.runsThisMonth * w.hoursSavedPerRun, 0)
  );
  const paidInvoiceRevenue = invoices
    .filter((i) => i.status === 'Paid')
    .reduce((acc, i) => acc + computeInvoiceTotal(i), 0);
  const workflowRevenue = workflows
    .filter((w) => w.active)
    .reduce((acc, w) => acc + w.revenueImpact, 0);
  const automatedRevenue = paidInvoiceRevenue + workflowRevenue;

  const hasAnyData =
    workflows.length > 0 || leads.length > 0 || invoices.length > 0 || activities.length > 0;

  const baseSeries = demoMode || hasAnyData ? DEMO_CHART_SERIES : EMPTY_CHART_SERIES;
  const chartData = baseSeries.map((pt, idx) => {
    if (idx === baseSeries.length - 1 && (workflows.length > 0 || invoices.length > 0)) {
      return {
        ...pt,
        runs: Math.max(totalRunsThisMonth, pt.runs),
        hoursSaved: Math.max(hoursSavedThisMonth, pt.hoursSaved),
        costSaved: Math.max(Math.round(hoursSavedThisMonth * 50), pt.costSaved),
      };
    }
    return pt;
  });

  const hotLeadsCount = leads.filter((l) => l.score === 'Hot').length;
  const pendingInvoicesCount = invoices.filter((i) => i.status !== 'Paid').length;
  const scheduledPostsCount = socialPosts.filter((p) => p.status === 'Scheduled').length;
  const upcomingMeetingsCount = appointments.filter((a) => a.status === 'Confirmed').length;

  return (
    <div className="space-y-6">
      {/* Empty workspace prompt */}
      {!hasAnyData && (
        <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-blue-200 bg-blue-50/60 p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Your workspace is ready to automate
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Start creating workflows, leads, and invoices from scratch, or click Try Live Demo to populate realistic business data across every module.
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

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Active Workflows</span>
            <GitBranch className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {activeWorkflows.length}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            <span className="font-medium text-slate-700 tabular-nums">{workflows.length} total</span>
            {' · '}
            <span className="tabular-nums">{totalRunsThisMonth.toLocaleString()} runs this month</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Leads Captured</span>
            <Users className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {leads.length}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            <span className="font-medium text-emerald-700 tabular-nums">{hotLeadsCount} Hot</span>
            {' · '}
            <span>AI-scored pipeline</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Hours Saved This Month</span>
            <Clock className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {hoursSavedThisMonth}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            <span className="font-medium text-emerald-700 tabular-nums">
              Est. {formatCurrency(hoursSavedThisMonth * 50)}
            </span>
            {' · '}
            <span>at $50/hr ops rate</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Automated Revenue</span>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(automatedRevenue)}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            <span className="font-medium text-slate-700 tabular-nums">
              {formatCurrency(paidInvoiceRevenue)}
            </span>
            {' · '}
            <span>settled invoices</span>
          </p>
        </div>
      </div>

      {/* Interactive Charts Row */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Monthly Automation Runs
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Total executed triggers across lead capture, messaging, and billing
              </p>
            </div>
            <span className="font-mono text-xs font-medium text-blue-700 tabular-nums">
              {totalRunsThisMonth.toLocaleString()} current
            </span>
          </div>

          <div className="mt-5 h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="runsGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748b', fontSize: 12 }}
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
                <Area
                  type="monotone"
                  dataKey="runs"
                  name="Automation Runs"
                  stroke="#2563eb"
                  strokeWidth={2.2}
                  fill="url(#runsGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Time & Cost Savings ROI
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Hours reclaimed each month compared to manual processing baseline
              </p>
            </div>
            <span className="font-mono text-xs font-medium text-emerald-700 tabular-nums">
              {hoursSavedThisMonth} hrs saved
            </span>
          </div>

          <div className="mt-5 h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value, name) =>
                    name === 'Cost Saved ($)'
                      ? [`$${Number(value).toLocaleString()}`, name]
                      : [`${value} hrs`, name]
                  }
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 8px 24px -6px rgba(15,23,42,0.12)',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="hoursSaved"
                  name="Hours Saved"
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="manualHours"
                  name="Manual Baseline"
                  fill="#cbd5e1"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Split: Live Activity Log + Quick Module Shortcuts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white xl:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Recent Activity Log
              </h2>
              <p className="text-xs text-slate-500">Live updates from workflows, AI inbox, CRM, and billing</p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {activities.length} events
            </span>
          </div>

          {activities.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-700">No automation events logged yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Toggle a workflow, move a CRM lead, or send an AI inbox reply to see events appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {activities.slice(0, 8).map((act) => (
                <div
                  key={act.id}
                  className="flex flex-col justify-between gap-2 px-6 py-3.5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">{act.title}</p>
                    <p className="mt-0.5 text-xs text-slate-600">{act.detail}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{act.module}</span>
                    <span aria-hidden="true">·</span>
                    <span className={act.outcome === 'AI Reply' ? 'text-blue-700 font-medium' : 'text-emerald-700 font-medium'}>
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

        {/* Workspace Pulse Summary */}
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Action Queue
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">Jump straight to items needing attention</p>

          <div className="mt-5 divide-y divide-slate-100">
            {[
              {
                label: 'Active Workflows',
                meta: `${activeWorkflows.length} running · ${workflows.length - activeWorkflows.length} paused`,
                action: 'Manage',
                module: 'workflows' as DashboardModule,
              },
              {
                label: 'Hot Pipeline Leads',
                meta: `${hotLeadsCount} high-intent deals ready for proposal`,
                action: 'Open CRM',
                module: 'crm' as DashboardModule,
              },
              {
                label: 'Scheduled Social Posts',
                meta: `${scheduledPostsCount} upcoming posts in queue`,
                action: 'Calendar',
                module: 'marketing' as DashboardModule,
              },
              {
                label: 'Open Invoices',
                meta: `${pendingInvoicesCount} awaiting payment`,
                action: 'Collect',
                module: 'billing' as DashboardModule,
              },
              {
                label: 'Upcoming Bookings',
                meta: `${upcomingMeetingsCount} confirmed client calls`,
                action: 'Schedule',
                module: 'billing' as DashboardModule,
              },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-3 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">{item.label}</p>
                  <p className="truncate text-xs text-slate-500">{item.meta}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(item.module)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 whitespace-nowrap shrink-0"
                >
                  {item.action}
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
