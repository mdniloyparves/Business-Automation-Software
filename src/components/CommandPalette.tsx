import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  GitBranch,
  Globe,
  Keyboard,
  LayoutDashboard,
  Megaphone,
  MessageSquareMore,
  Moon,
  ReceiptText,
  Search,
  Settings,
  Sparkles,
  Sun,
  TrendingUp,
} from 'lucide-react';
import { computeInvoiceTotal, formatCurrency } from '../data/demoData';
import type { CrmLead, CurrencyCode, DashboardModule, InboxConversation, Invoice, Workflow } from '../types';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  currency?: CurrencyCode;
  workflows: Workflow[];
  leads: CrmLead[];
  conversations: InboxConversation[];
  invoices: Invoice[];
  onNavigateModule: (module: DashboardModule) => void;
  onOpenAiWorkflowBuilder: () => void;
  onSwitchToLanding: () => void;
  onOpenShortcuts?: () => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  onToggleDemoMode: () => void;
  demoMode: boolean;
}

interface PaletteItem {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
  action: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  currency = 'USD',
  workflows,
  leads,
  conversations,
  invoices,
  onNavigateModule,
  onOpenAiWorkflowBuilder,
  onSwitchToLanding,
  onOpenShortcuts,
  theme = 'light',
  onToggleTheme,
  onToggleDemoMode,
  demoMode,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const base: PaletteItem[] = [
      {
        id: 'act-ai-wf',
        group: 'Quick Actions',
        title: 'Build Workflow with Gemini AI',
        subtitle: 'Describe an automation in plain English',
        icon: Sparkles,
        action: onOpenAiWorkflowBuilder,
      },
      {
        id: 'act-demo',
        group: 'Quick Actions',
        title: demoMode ? 'Clear Live Demo Data' : 'Load Live Demo Sample Data',
        subtitle: 'Toggle sample records across all modules',
        icon: LayoutDashboard,
        action: onToggleDemoMode,
      },
      ...(onOpenShortcuts
        ? [
            {
              id: 'act-shortcuts',
              group: 'Quick Actions',
              title: 'Keyboard Shortcuts',
              subtitle: 'View all workspace shortcuts (press ?)',
              icon: Keyboard,
              action: onOpenShortcuts,
            },
          ]
        : []),
      ...(onToggleTheme
        ? [
            {
              id: 'act-theme',
              group: 'Quick Actions',
              title: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
              subtitle: 'Toggle workspace appearance across all modules',
              icon: theme === 'dark' ? Sun : Moon,
              action: onToggleTheme,
            },
          ]
        : []),
      {
        id: 'act-landing',
        group: 'Quick Actions',
        title: 'Switch to Landing Page View',
        subtitle: 'Preview public SaaS showcase and pricing',
        icon: Globe,
        action: onSwitchToLanding,
      },
      { id: 'nav-overview', group: 'Modules', title: 'Unified Overview', subtitle: 'KPIs, ROI charts & activity log', icon: LayoutDashboard, action: () => onNavigateModule('overview') },
      { id: 'nav-workflows', group: 'Modules', title: 'Visual Workflow Builder', subtitle: 'Triggers, Yes/No branches & analytics', icon: GitBranch, action: () => onNavigateModule('workflows') },
      { id: 'nav-inbox', group: 'Modules', title: 'Omnichannel AI Inbox', subtitle: 'Web, WhatsApp & Messenger replies', icon: MessageSquareMore, action: () => onNavigateModule('inbox') },
      { id: 'nav-crm', group: 'Modules', title: 'CRM & Lead Pipeline', subtitle: 'Kanban board, AI scoring & CSV import', icon: TrendingUp, action: () => onNavigateModule('crm') },
      { id: 'nav-marketing', group: 'Modules', title: 'Social Media & Marketing', subtitle: 'AI post generator & calendar queue', icon: Megaphone, action: () => onNavigateModule('marketing') },
      { id: 'nav-billing', group: 'Modules', title: 'Auto-Invoicing & Bookings', subtitle: 'PDF invoices, reminders & calendar', icon: ReceiptText, action: () => onNavigateModule('billing') },
      { id: 'nav-settings', group: 'Modules', title: 'Settings & Team', subtitle: 'Storage reset, seats, integrations & webhooks', icon: Settings, action: () => onNavigateModule('settings') },
    ];

    workflows.slice(0, 6).forEach((wf) => {
      base.push({
        id: `wf-${wf.id}`,
        group: 'Workflows',
        title: wf.name,
        subtitle: `${wf.category} · ${wf.active ? 'Active' : 'Paused'} · ${wf.runsThisMonth} runs`,
        icon: GitBranch,
        action: () => onNavigateModule('workflows'),
      });
    });

    leads.slice(0, 8).forEach((lead) => {
      base.push({
        id: `lead-${lead.id}`,
        group: 'CRM Leads',
        title: `${lead.name} — ${lead.company}`,
        subtitle: `${lead.stage} · ${lead.score} lead · ${formatCurrency(lead.value, currency)}`,
        icon: TrendingUp,
        action: () => onNavigateModule('crm'),
      });
    });

    conversations.slice(0, 5).forEach((conv) => {
      base.push({
        id: `conv-${conv.id}`,
        group: 'Conversations',
        title: `${conv.customerName} (${conv.channel})`,
        subtitle: conv.company,
        icon: MessageSquareMore,
        action: () => onNavigateModule('inbox'),
      });
    });

    invoices.slice(0, 5).forEach((inv) => {
      base.push({
        id: `inv-${inv.id}`,
        group: 'Invoices',
        title: `${inv.invoiceNumber} — ${inv.clientName}`,
        subtitle: `${inv.status} · ${formatCurrency(computeInvoiceTotal(inv), currency)} · Due ${inv.dueDate}`,
        icon: ReceiptText,
        action: () => onNavigateModule('billing'),
      });
    });

    return base;
  }, [
    currency,
    workflows,
    leads,
    conversations,
    invoices,
    demoMode,
    onNavigateModule,
    onOpenAiWorkflowBuilder,
    onSwitchToLanding,
    onOpenShortcuts,
    theme,
    onToggleTheme,
    onToggleDemoMode,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => Math.min(filtered.length - 1, prev + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].action();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Global search and quick actions">
      <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search workflows, leads, invoices, modules, or actions..."
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
          />
          <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            ESC
          </kbd>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              No matching records or quick actions found.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.action();
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                    isSelected ? 'bg-blue-50 text-blue-900' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className={`h-4 w-4 shrink-0 ${isSelected ? 'text-blue-600' : 'text-slate-400'}`} />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900">{item.title}</p>
                      <p className="truncate text-[11px] text-slate-500">
                        {item.group} · {item.subtitle}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'text-blue-600 opacity-100' : 'opacity-0'}`} />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
