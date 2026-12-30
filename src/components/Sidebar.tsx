import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Globe,
  LayoutDashboard,
  Megaphone,
  MessageSquareMore,
  ReceiptText,
  Settings,
  ShieldCheck,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import type { DashboardModule, Organization } from '../types';

interface SidebarProps {
  activeModule: DashboardModule;
  collapsed: boolean;
  mobileOpen: boolean;
  organization: Organization;
  counts: {
    activeWorkflows: number;
    unreadInbox: number;
    leads: number;
    pendingInvoices: number;
  };
  onSelectModule: (module: DashboardModule) => void;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onSwitchToLanding: () => void;
  onOpenAdmin: () => void;
}

const NAV_ITEMS: {
  id: DashboardModule;
  label: string;
  icon: React.FC<{ className?: string }>;
  countKey?: 'activeWorkflows' | 'unreadInbox' | 'leads' | 'pendingInvoices';
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'workflows', label: 'Workflow Builder', icon: GitBranch, countKey: 'activeWorkflows' },
  { id: 'inbox', label: 'AI Inbox', icon: MessageSquareMore, countKey: 'unreadInbox' },
  { id: 'crm', label: 'CRM & Pipeline', icon: TrendingUp, countKey: 'leads' },
  { id: 'marketing', label: 'Marketing & Social', icon: Megaphone },
  { id: 'billing', label: 'Invoices & Bookings', icon: ReceiptText, countKey: 'pendingInvoices' },
  { id: 'settings', label: 'Settings & Team', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeModule,
  collapsed,
  mobileOpen,
  organization,
  counts,
  onSelectModule,
  onToggleCollapse,
  onCloseMobile,
  onSwitchToLanding,
  onOpenAdmin,
}) => {
  const sidebarBody = (isMobile: boolean) => {
    const isNarrow = !isMobile && collapsed;
    return (
      <aside
        className={`flex h-full flex-col bg-[#0f172a] text-slate-200 transition-all duration-200 ${
          isNarrow ? 'w-[76px]' : 'w-[256px]'
        }`}
      >
        {/* Brand Row */}
        <div
          className={`flex h-16 shrink-0 items-center border-b border-slate-800/90 ${
            isNarrow ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => onSelectModule('overview')}
            className="flex items-center gap-2.5 text-left min-w-0"
            title="Business Automation Software"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Zap className="h-4 w-4" />
            </div>
            {!isNarrow && (
              <span className="truncate font-display text-sm font-bold tracking-tight text-white">
                Business Automation
              </span>
            )}
          </button>

          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            !isNarrow && (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
                aria-label="Collapse sidebar"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Workspace modules">
          {!isNarrow && (
            <p className="px-3 pb-2 text-[11px] font-medium tracking-wide text-slate-400">
              Modules
            </p>
          )}
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.id;
            const countVal = item.countKey ? counts[item.countKey] : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectModule(item.id);
                  if (isMobile) onCloseMobile();
                }}
                title={isNarrow ? item.label : undefined}
                className={`flex w-full items-center rounded-lg text-sm font-medium transition-colors ${
                  isNarrow ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2.5'
                } ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  {!isNarrow && <span className="truncate">{item.label}</span>}
                </span>
                {!isNarrow && countVal > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      isActive ? 'text-blue-100' : 'text-slate-400'
                    }`}
                  >
                    {countVal}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Switcher & Profile */}
        <div className="shrink-0 space-y-2 border-t border-slate-800/90 p-3">
          {!isMobile && isNarrow && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="flex w-full items-center justify-center rounded-lg py-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
              aria-label="Expand sidebar"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onOpenAdmin();
              if (isMobile) onCloseMobile();
            }}
            title="Open Admin Panel"
            className={`flex w-full items-center rounded-lg border border-slate-700/80 bg-slate-800/50 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 hover:text-white ${
              isNarrow ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2.5'
            }`}
          >
            <ShieldCheck className="h-4 w-4 shrink-0 text-blue-400" />
            {!isNarrow && <span className="truncate">Admin Panel</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              onSwitchToLanding();
              if (isMobile) onCloseMobile();
            }}
            title="Home, Contact & FAQ pages"
            className={`flex w-full items-center rounded-lg border border-slate-700/80 bg-slate-800/50 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 hover:text-white ${
              isNarrow ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2.5'
            }`}
          >
            <Globe className="h-4 w-4 shrink-0 text-emerald-400" />
            {!isNarrow && <span className="truncate">Home · Contact · FAQ</span>}
          </button>

          {!isNarrow && (
            <div className="flex items-center gap-3 rounded-lg px-2 py-2">
              <img
                src={organization.ownerAvatar}
                alt={organization.ownerName}
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-full border border-slate-700 object-cover shrink-0"
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">{organization.ownerName}</p>
                <p className="truncate text-[11px] text-slate-400">{organization.ownerEmail}</p>
              </div>
            </div>
          )}
        </div>
      </aside>
    );
  };

  return (
    <>
      {/* Desktop sidebar */}
      <div className="hidden lg:flex h-screen sticky top-0 shrink-0">{sidebarBody(false)}</div>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarBody(true)}</div>
        </div>
      )}
    </>
  );
};
