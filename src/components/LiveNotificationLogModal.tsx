import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Bell,
  CheckCheck,
  Download,
  GitBranch,
  MessageSquareMore,
  Pause,
  Play,
  ReceiptText,
  Search,
  Settings,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { buildCsvBlob } from '../utils/crmExport';
import type {
  ActivityEvent,
  DashboardModule,
  NotificationItem,
  Workflow,
} from '../types';

type LogFilterCategory = 'all' | 'workflow' | 'crm' | 'inbox' | 'billing';

interface UnifiedLogEntry {
  id: string;
  notificationId?: string;
  category: Exclude<LogFilterCategory, 'all'> | 'system';
  source: 'notification' | 'activity';
  moduleLabel: string;
  targetModule: DashboardModule;
  title: string;
  detail: string;
  outcome: 'Success' | 'Updated' | 'AI Reply' | 'Trigger';
  timestamp: string;
  clockLabel: string;
  read: boolean;
  sortTs: number;
}

interface LiveNotificationLogModalProps {
  open: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  activities: ActivityEvent[];
  workflows: Workflow[];
  onMarkNotificationRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClearLog: () => void;
  onNavigateModule: (module: DashboardModule) => void;
}

const FILTER_TABS: { id: LogFilterCategory; label: string }[] = [
  { id: 'all', label: 'All Events' },
  { id: 'workflow', label: 'Workflow Triggers' },
  { id: 'crm', label: 'CRM Events' },
  { id: 'inbox', label: 'AI Inbox' },
  { id: 'billing', label: 'Billing & Bookings' },
];

function inferNotificationCategory(n: NotificationItem): UnifiedLogEntry['category'] {
  if (n.category) return n.category;
  const hay = `${n.title} ${n.body}`.toLowerCase();
  if (n.module === 'workflows' || hay.includes('workflow ran') || hay.includes('trigger')) {
    return 'workflow';
  }
  if (n.module === 'crm') return 'crm';
  if (n.module === 'inbox') return 'inbox';
  if (n.module === 'billing') return 'billing';
  return 'system';
}

function mapActivityCategory(mod: ActivityEvent['module']): {
  category: UnifiedLogEntry['category'];
  targetModule: DashboardModule;
} {
  switch (mod) {
    case 'Workflow':
      return { category: 'workflow', targetModule: 'workflows' };
    case 'CRM':
      return { category: 'crm', targetModule: 'crm' };
    case 'AI Inbox':
      return { category: 'inbox', targetModule: 'inbox' };
    case 'Invoicing':
    case 'Bookings':
      return { category: 'billing', targetModule: 'billing' };
    case 'Marketing':
      return { category: 'system', targetModule: 'marketing' };
    default:
      return { category: 'system', targetModule: 'settings' };
  }
}

function formatClock(iso?: string, fallback?: string): string {
  if (!iso) return fallback ?? 'Earlier';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return fallback ?? 'Earlier';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function getCategoryIcon(category: UnifiedLogEntry['category']) {
  switch (category) {
    case 'workflow':
      return GitBranch;
    case 'crm':
      return TrendingUp;
    case 'inbox':
      return MessageSquareMore;
    case 'billing':
      return ReceiptText;
    default:
      return Settings;
  }
}

function getCategoryAccent(category: UnifiedLogEntry['category']): string {
  switch (category) {
    case 'workflow':
      return 'bg-blue-50 text-blue-700 border-blue-200 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300';
    case 'crm':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300';
    case 'inbox':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300';
    case 'billing':
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
  }
}

function getOutcomeClass(outcome: UnifiedLogEntry['outcome']): string {
  if (outcome === 'Trigger' || outcome === 'Success') {
    return 'text-emerald-700 dark:text-emerald-400';
  }
  if (outcome === 'AI Reply') {
    return 'text-blue-700 dark:text-blue-400';
  }
  return 'text-slate-500 dark:text-slate-400';
}

export const LiveNotificationLogModal: React.FC<LiveNotificationLogModalProps> = ({
  open,
  onClose,
  notifications,
  activities,
  workflows,
  onMarkNotificationRead,
  onMarkAllRead,
  onClearLog,
  onNavigateModule,
}) => {
  const [filter, setFilter] = useState<LogFilterCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [paused, setPaused] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [frozenEntries, setFrozenEntries] = useState<UnifiedLogEntry[] | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const liveEntries = useMemo<UnifiedLogEntry[]>(() => {
    const merged: UnifiedLogEntry[] = [];
    const seenKeys = new Set<string>();

    // Add notifications first (preserve read/unread status and explicit module links)
    notifications.forEach((n, idx) => {
      const cat = inferNotificationCategory(n);
      const sortTs = n.createdAtIso
        ? new Date(n.createdAtIso).getTime()
        : Date.now() - idx * 1000;
      const dedupeKey = `${n.body.toLowerCase().slice(0, 60)}|${n.timestamp}`;
      seenKeys.add(dedupeKey);
      merged.push({
        id: `n-${n.id}`,
        notificationId: n.id,
        category: cat,
        source: 'notification',
        moduleLabel:
          cat === 'workflow'
            ? 'Workflow'
            : cat === 'crm'
              ? 'CRM'
              : cat === 'inbox'
                ? 'AI Inbox'
                : cat === 'billing'
                  ? 'Billing'
                  : 'Workspace',
        targetModule: n.module,
        title: n.title,
        detail: n.body,
        outcome: cat === 'workflow' ? 'Trigger' : 'Success',
        timestamp: n.timestamp,
        clockLabel: formatClock(n.createdAtIso, n.timestamp),
        read: n.read,
        sortTs: Number.isNaN(sortTs) ? 0 : sortTs,
      });
    });

    // Add activity log events (skipping exact workflow trigger duplicates already shown as notification)
    activities.forEach((a, idx) => {
      const dedupeKey = `${a.detail.toLowerCase().slice(0, 60)}|${a.timestamp}`;
      if (a.module === 'Workflow' && seenKeys.has(dedupeKey)) {
        return;
      }
      const mapped = mapActivityCategory(a.module);
      const sortTs = a.createdAtIso
        ? new Date(a.createdAtIso).getTime()
        : Date.now() - (notifications.length + idx) * 1000;
      merged.push({
        id: `a-${a.id}`,
        category: mapped.category,
        source: 'activity',
        moduleLabel: a.module,
        targetModule: mapped.targetModule,
        title: a.title,
        detail: a.detail,
        outcome: a.outcome,
        timestamp: a.timestamp,
        clockLabel: formatClock(a.createdAtIso, a.timestamp),
        read: true,
        sortTs: Number.isNaN(sortTs) ? 0 : sortTs,
      });
    });

    return merged.sort((a, b) => b.sortTs - a.sortTs);
  }, [activities, notifications]);

  const activeEntries = paused && frozenEntries ? frozenEntries : liveEntries;
  const queuedCount = paused && frozenEntries ? Math.max(0, liveEntries.length - frozenEntries.length) : 0;

  useEffect(() => {
    if (!open) {
      setConfirmClear(false);
      setPaused(false);
      setFrozenEntries(null);
      return;
    }
    const timer = window.setTimeout(() => closeBtnRef.current?.focus(), 20);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const counts = useMemo(() => {
    let workflow = 0;
    let crm = 0;
    let unread = 0;
    for (const e of activeEntries) {
      if (e.category === 'workflow') workflow += 1;
      if (e.category === 'crm') crm += 1;
      if (!e.read) unread += 1;
    }
    return { total: activeEntries.length, workflow, crm, unread };
  }, [activeEntries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeEntries.filter((entry) => {
      if (unreadOnly && entry.read) return false;
      if (filter !== 'all' && entry.category !== filter) return false;
      if (
        q &&
        !entry.title.toLowerCase().includes(q) &&
        !entry.detail.toLowerCase().includes(q) &&
        !entry.moduleLabel.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [activeEntries, filter, searchQuery, unreadOnly]);

  const activeWorkflowsCount = useMemo(
    () => workflows.filter((w) => w.active).length,
    [workflows]
  );

  const handleTogglePause = () => {
    if (!paused) {
      setFrozenEntries(liveEntries);
      setPaused(true);
    } else {
      setFrozenEntries(null);
      setPaused(false);
    }
  };

  const handleExportCsv = () => {
    const headers = ['Time', 'Category', 'Module', 'Title', 'Detail', 'Outcome', 'Status'];
    const rows = filteredEntries.map((entry) => [
      entry.clockLabel,
      entry.category,
      entry.moduleLabel,
      entry.title,
      entry.detail,
      entry.outcome,
      entry.read ? 'Read' : 'Unread',
    ]);
    const blob = buildCsvBlob(headers, rows);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `live-notification-log-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-notification-log-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300">
                <Activity className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2
                    id="live-notification-log-title"
                    className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
                  >
                    Live Notification Log
                  </h2>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        paused
                          ? 'bg-amber-500'
                          : 'bg-emerald-500 animate-pulse'
                      }`}
                      aria-hidden="true"
                    />
                    {paused ? 'Paused' : 'Streaming'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real-time workflow trigger activations and automated CRM events
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePause}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                paused
                  ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {paused ? (
                <>
                  <Play className="h-3.5 w-3.5" />
                  Resume{queuedCount > 0 ? ` (${queuedCount})` : ''}
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  Pause
                </>
              )}
            </button>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close live notification log"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-200 bg-slate-50/70 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="px-5 py-3">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Events in stream</p>
            <p className="mt-0.5 font-mono text-lg font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {counts.total}
            </p>
          </div>
          <div className="px-5 py-3">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Workflow triggers</p>
            <p className="mt-0.5 font-mono text-lg font-semibold text-blue-700 tabular-nums dark:text-blue-400">
              {counts.workflow}
            </p>
          </div>
          <div className="px-5 py-3">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">CRM events</p>
            <p className="mt-0.5 font-mono text-lg font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
              {counts.crm}
            </p>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="space-y-3 border-b border-slate-200 px-6 py-3.5 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
              role="tablist"
              aria-label="Filter notification log"
            >
              {FILTER_TABS.map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setUnreadOnly((v) => !v)}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                unreadOnly
                  ? 'border-blue-500 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              Unread only{counts.unread > 0 ? ` (${counts.unread})` : ''}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search workflow names, leads, invoices, or events..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            {counts.unread > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}

            <button
              type="button"
              disabled={filteredEntries.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>

            {notifications.length > 0 && (
              confirmClear ? (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClearLog();
                      setConfirmClear(false);
                      setFrozenEntries(null);
                      setPaused(false);
                    }}
                    className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 whitespace-nowrap"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear Alerts
                </button>
              )
            )}
          </div>
        </div>

        {/* Queued notice while paused */}
        {paused && queuedCount > 0 && (
          <div className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-6 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <span>
              {queuedCount} new event{queuedCount === 1 ? '' : 's'} received while paused.
            </span>
            <button
              type="button"
              onClick={handleTogglePause}
              className="font-semibold underline hover:no-underline"
            >
              Show latest
            </button>
          </div>
        )}

        {/* Event Stream List */}
        <div className="flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
          {filteredEntries.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <Bell className="mb-2.5 h-7 w-7 text-slate-300 dark:text-slate-600" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No matching events yet
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                Create a lead, move a deal to Closed Won, send an invoice reminder, or run a workflow to see events stream here live.
              </p>
            </div>
          ) : (
            filteredEntries.map((entry) => {
              const Icon = getCategoryIcon(entry.category);
              return (
                <div
                  key={entry.id}
                  className={`flex items-start justify-between gap-3 px-6 py-3.5 transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50 ${
                    !entry.read ? 'bg-blue-50/45 dark:bg-blue-950/25' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${getCategoryAccent(
                        entry.category
                      )}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {!entry.read && (
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400"
                            aria-label="Unread"
                          />
                        )}
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {entry.title}
                        </p>
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {entry.detail}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {entry.moduleLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-medium ${getOutcomeClass(entry.outcome)}`}>
                          {entry.outcome}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[10px] tabular-nums">
                          {entry.clockLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (entry.notificationId && !entry.read) {
                        onMarkNotificationRead(entry.notificationId);
                      }
                      onNavigateModule(entry.targetModule);
                      onClose();
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-600 dark:hover:text-blue-300"
                  >
                    Open
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-6 py-3 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            {activeWorkflowsCount} active workflow{activeWorkflowsCount === 1 ? '' : 's'} listening for CRM, inbox, and billing triggers
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
