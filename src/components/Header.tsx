import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  Check,
  ChevronDown,
  Menu,
  PlayCircle,
  Search,
  Sparkles,
} from 'lucide-react';
import { PRICING_PLANS } from '../data/demoData';
import type {
  DashboardModule,
  NotificationItem,
  Organization,
  SubscriptionPlanId,
} from '../types';

interface HeaderProps {
  activeModule: DashboardModule;
  organizations: Organization[];
  currentOrg: Organization;
  selectedPlanId: SubscriptionPlanId;
  demoMode: boolean;
  notifications: NotificationItem[];
  onOpenMobileMenu: () => void;
  onSelectOrg: (orgId: string) => void;
  onToggleDemoMode: () => void;
  onSelectPlan: (planId: SubscriptionPlanId) => void;
  onNotificationClick: (item: NotificationItem) => void;
  onMarkAllRead: () => void;
  onOpenSearch: () => void;
}

const MODULE_TITLES: Record<DashboardModule, { title: string; subtitle: string }> = {
  overview: {
    title: 'Unified Overview',
    subtitle: 'Real-time automation runs, captured leads, and revenue impact',
  },
  workflows: {
    title: 'Visual Workflow Builder',
    subtitle: 'Design Trigger → Condition → Action automations and activate templates',
  },
  inbox: {
    title: 'Omnichannel AI Inbox',
    subtitle: 'Website Chat, WhatsApp & Messenger powered by Gemini AI auto-replies',
  },
  crm: {
    title: 'CRM & Lead Pipeline',
    subtitle: 'Kanban deal stages with AI lead scoring and contact drawers',
  },
  marketing: {
    title: 'Social Media & Marketing',
    subtitle: 'Generate platform-ready captions with Gemini AI and schedule posts',
  },
  billing: {
    title: 'Auto-Invoicing & Bookings',
    subtitle: 'Itemized invoices, payment reminders, and client appointment calendar',
  },
  settings: {
    title: 'Settings & Team',
    subtitle: 'Workspace storage, plan limits, team roles, integrations, and webhooks',
  },
};

export const Header: React.FC<HeaderProps> = ({
  activeModule,
  organizations,
  currentOrg,
  selectedPlanId,
  demoMode,
  notifications,
  onOpenMobileMenu,
  onSelectOrg,
  onToggleDemoMode,
  onSelectPlan,
  onNotificationClick,
  onMarkAllRead,
  onOpenSearch,
}) => {
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const headerRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const currentPlan = PRICING_PLANS.find((p) => p.id === selectedPlanId) ?? PRICING_PLANS[1];
  const meta = MODULE_TITLES[activeModule];

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setOrgMenuOpen(false);
        setNotifOpen(false);
        setPlanOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:px-6"
    >
      {/* Left: Mobile Menu + Module Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate font-display text-base font-bold tracking-tight text-slate-900">
            {meta.title}
          </h1>
          <p className="hidden truncate text-xs text-slate-500 sm:block">{meta.subtitle}</p>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Global Command Palette Search */}
        <button
          type="button"
          onClick={onOpenSearch}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-900 whitespace-nowrap shrink-0"
          aria-label="Open global search"
        >
          <Search className="h-3.5 w-3.5 text-slate-400" />
          <span className="hidden lg:inline">Search</span>
          <kbd className="hidden rounded border border-slate-200 bg-white px-1 font-mono text-[10px] text-slate-400 lg:inline">
            ⌘K
          </kbd>
        </button>

        {/* Organization Switcher */}
        <div className="relative hidden md:block">
          <button
            type="button"
            onClick={() => {
              setOrgMenuOpen((v) => !v);
              setNotifOpen(false);
              setPlanOpen(false);
            }}
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-white whitespace-nowrap shrink-0"
          >
            <Building2 className="h-3.5 w-3.5 text-slate-500" />
            <span className="max-w-[140px] truncate">{currentOrg.name}</span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          </button>

          {orgMenuOpen && (
            <div className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
              <p className="px-2.5 py-1.5 text-[11px] font-medium text-slate-500">
                Switch workspace
              </p>
              {organizations.map((org) => {
                const active = org.id === currentOrg.id;
                return (
                  <button
                    key={org.id}
                    type="button"
                    onClick={() => {
                      onSelectOrg(org.id);
                      setOrgMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors ${
                      active ? 'bg-blue-50 text-blue-900' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{org.name}</p>
                      <p className="truncate text-[11px] text-slate-500">{org.industry}</p>
                    </div>
                    {active && <Check className="h-3.5 w-3.5 shrink-0 text-blue-600" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Subscription Status Badge (interactive plan switcher) */}
        <div className="relative hidden xl:block">
          <button
            type="button"
            onClick={() => {
              setPlanOpen((v) => !v);
              setOrgMenuOpen(false);
              setNotifOpen(false);
            }}
            className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap shrink-0"
          >
            <span>{currentPlan.name} Plan</span>
            <span className="text-emerald-600 font-normal">· Active</span>
          </button>

          {planOpen && (
            <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
              <p className="px-2.5 py-1.5 text-[11px] font-medium text-slate-500">
                All features unlocked across every plan
              </p>
              {PRICING_PLANS.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => {
                    onSelectPlan(plan.id);
                    setPlanOpen(false);
                  }}
                  className={`flex w-full items-start justify-between rounded-lg px-2.5 py-2 text-left transition-colors ${
                    plan.id === selectedPlanId ? 'bg-blue-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      {plan.name}{' '}
                      <span className="font-mono font-normal text-slate-500 tabular-nums">
                        (${plan.monthlyPrice}/mo)
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{plan.contactsLimit} · {plan.runsLimit}</p>
                  </div>
                  {plan.id === selectedPlanId && <Check className="mt-0.5 h-3.5 w-3.5 text-blue-600" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Notifications Bell */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setOrgMenuOpen(false);
              setPlanOpen(false);
            }}
            className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-blue-600 px-1 font-mono text-[10px] font-semibold text-white tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-lg">
              <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
                <span className="text-xs font-semibold text-slate-900">Notifications</span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="text-[11px] font-medium text-blue-600 hover:text-blue-800"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-500">
                    No notifications yet.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        onNotificationClick(n);
                        setNotifOpen(false);
                      }}
                      className={`block w-full px-3.5 py-3 text-left transition-colors hover:bg-slate-50 ${
                        !n.read ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                        <span className="text-[11px] text-slate-400 shrink-0">{n.timestamp}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{n.body}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Prominent "Try Live Demo" Toggle Button */}
        <button
          type="button"
          onClick={onToggleDemoMode}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            demoMode
              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
              : 'bg-blue-600 text-white hover:bg-blue-700'
          }`}
          title={demoMode ? 'Click to reset to an empty workspace' : 'Click to populate realistic sample business data across all modules'}
        >
          {demoMode ? (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              <span>Live Demo On</span>
            </>
          ) : (
            <>
              <PlayCircle className="h-3.5 w-3.5" />
              <span>Try Live Demo</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
};
