import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { AdminPortal } from './components/AdminPortal';
import { BillingBookingsModule } from './components/BillingBookingsModule';
import { CommandPalette } from './components/CommandPalette';
import { CrmModule } from './components/CrmModule';
import { Header } from './components/Header';
import { InboxModule } from './components/InboxModule';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { LiveNotificationLogModal } from './components/LiveNotificationLogModal';
import { LandingPage } from './components/LandingPage';
import { MarketingModule } from './components/MarketingModule';
import { OverviewModule } from './components/OverviewModule';
import { SettingsModule } from './components/SettingsModule';
import { Sidebar } from './components/Sidebar';
import { WorkflowBuilderModule } from './components/WorkflowBuilderModule';
import {
  DEFAULT_EMAIL_TEMPLATES,
  DEFAULT_LEAD_TAGS,
  DEFAULT_SCORING_RULES,
  DEFAULT_WIDGET_CONFIG,
  DEMO_ACTIVITIES,
  DEMO_APPOINTMENTS,
  DEMO_CONVERSATIONS,
  DEMO_INTEGRATIONS,
  DEMO_INVOICES,
  DEMO_LEADS,
  DEMO_NOTIFICATIONS,
  DEMO_SCORING_LOGS,
  DEMO_SOCIAL_POSTS,
  DEMO_TEAM_MEMBERS,
  DEMO_WEBHOOKS,
  DEMO_WORKFLOWS,
  ORGANIZATIONS,
  computeInvoiceTotal,
  formatCurrency,
} from './data/demoData';
import {
  CURRENCY_MAP,
  DEFAULT_CURRENCY,
  isSupportedCurrency,
  setActiveCurrency,
} from './utils/currency';
import {
  applyScoreAction,
  ruleMatchesPayload,
} from './components/CrmScoringRulesModal';
import type {
  WidgetCaptureResult,
  WidgetLeadSubmission,
} from './components/ChatWidgetGenerator';
import type {
  ActivityEvent,
  AppViewMode,
  Appointment,
  AppointmentStatus,
  ChatWidgetConfig,
  CrmLead,
  CurrencyCode,
  DashboardModule,
  EmailTemplate,
  FaqItem,
  InboxConversation,
  IntegrationItem,
  Invoice,
  InvoiceStatus,
  LeadScore,
  LeadScoringRule,
  LeadStage,
  LeadTag,
  NotificationItem,
  PublicPage,
  PublicSiteSettings,
  ScoringEventLog,
  SocialPost,
  SubscriptionPlanId,
  TeamMember,
  WebhookEndpoint,
  Workflow,
} from './types';

const DEFAULT_PUBLIC_SETTINGS: PublicSiteSettings = {
  brandName: 'Business Automation Software',
  contactEmail: 'mdniloyparves76@gmail.com',
  heroTitle: 'Automate Your Entire Business in One Motion-Driven Platform',
  heroSubtitle:
    'Connect visual workflows, an AI-powered omnichannel inbox, CRM pipeline, social scheduler, auto-invoicing, and appointment reminders in one crisp workspace.',
  supportHours: 'Sun – Fri · 9:00 AM – 7:00 PM (GMT+6)',
  responseSla: 'Replies within 4 business hours',
  locationLabel: 'Remote-first · Global support',
  announcement: 'All 6 automation modules are included on every plan with zero hidden add-ons.',
};

const STORAGE_KEY = 'bas_workspace_v2';

interface PersistedWorkspace {
  currentOrgId: string;
  selectedPlanId: SubscriptionPlanId;
  demoMode: boolean;
  workflows: Workflow[];
  conversations: InboxConversation[];
  leads: CrmLead[];
  socialPosts: SocialPost[];
  invoices: Invoice[];
  appointments: Appointment[];
  activities: ActivityEvent[];
  notifications: NotificationItem[];
  teamMembers: TeamMember[];
  integrations: IntegrationItem[];
  webhooks: WebhookEndpoint[];
  widgetConfig: ChatWidgetConfig;
  scoringRules: LeadScoringRule[];
  scoringLogs: ScoringEventLog[];
  leadTags?: LeadTag[];
  emailTemplates?: EmailTemplate[];
  currency?: CurrencyCode;
}

function loadPersistedState(): PersistedWorkspace | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspace>;
    if (!parsed || !Array.isArray(parsed.workflows) || !Array.isArray(parsed.leads)) {
      return null;
    }
    return {
      currentOrgId: parsed.currentOrgId || ORGANIZATIONS[0].id,
      selectedPlanId: parsed.selectedPlanId || ORGANIZATIONS[0].planId,
      demoMode: typeof parsed.demoMode === 'boolean' ? parsed.demoMode : true,
      workflows: parsed.workflows,
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : DEMO_CONVERSATIONS,
      leads: parsed.leads,
      socialPosts: Array.isArray(parsed.socialPosts) ? parsed.socialPosts : DEMO_SOCIAL_POSTS,
      invoices: Array.isArray(parsed.invoices) ? parsed.invoices : DEMO_INVOICES,
      appointments: Array.isArray(parsed.appointments) ? parsed.appointments : DEMO_APPOINTMENTS,
      activities: Array.isArray(parsed.activities) ? parsed.activities : DEMO_ACTIVITIES,
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : DEMO_NOTIFICATIONS,
      teamMembers: Array.isArray(parsed.teamMembers) ? parsed.teamMembers : DEMO_TEAM_MEMBERS,
      integrations: Array.isArray(parsed.integrations) ? parsed.integrations : DEMO_INTEGRATIONS,
      webhooks: Array.isArray(parsed.webhooks) ? parsed.webhooks : DEMO_WEBHOOKS,
      widgetConfig: parsed.widgetConfig
        ? {
            ...DEFAULT_WIDGET_CONFIG,
            ...parsed.widgetConfig,
            captureFields: {
              ...DEFAULT_WIDGET_CONFIG.captureFields,
              ...(parsed.widgetConfig.captureFields ?? {}),
            },
          }
        : DEFAULT_WIDGET_CONFIG,
      scoringRules: Array.isArray(parsed.scoringRules)
        ? parsed.scoringRules
        : DEFAULT_SCORING_RULES,
      scoringLogs: Array.isArray(parsed.scoringLogs)
        ? parsed.scoringLogs
        : DEMO_SCORING_LOGS,
      currency: isSupportedCurrency(parsed.currency) ? parsed.currency : DEFAULT_CURRENCY,
    };
  } catch {
    return null;
  }
}

export default function App() {
  const initialPersisted = useMemo(() => loadPersistedState(), []);

  const [viewMode, setViewMode] = useState<AppViewMode>('landing');
  const [publicPage, setPublicPage] = useState<PublicPage>('home');
  const [activeModule, setActiveModule] = useState<DashboardModule>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [liveLogOpen, setLiveLogOpen] = useState(false);
  const [openAiWorkflowModal, setOpenAiWorkflowModal] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return window.localStorage.getItem('bas-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [goChordActive, setGoChordActive] = useState(false);
  const goChordTimerRef = useRef<number | null>(null);

  // Admin auth token held strictly in memory (never stored in localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);

  // Public site settings & FAQs loaded from server
  const [publicSettings, setPublicSettings] = useState<PublicSiteSettings>(DEFAULT_PUBLIC_SETTINGS);
  const [publicFaqs, setPublicFaqs] = useState<FaqItem[]>([]);
  const [publicFaqsLoading, setPublicFaqsLoading] = useState(false);

  const [currentOrgId, setCurrentOrgId] = useState<string>(
    initialPersisted?.currentOrgId ?? ORGANIZATIONS[0].id
  );
  const [selectedPlanId, setSelectedPlanId] = useState<SubscriptionPlanId>(
    initialPersisted?.selectedPlanId ?? ORGANIZATIONS[0].planId
  );
  const [demoMode, setDemoMode] = useState<boolean>(initialPersisted?.demoMode ?? true);
  const [currency, setCurrency] = useState<CurrencyCode>(
    () => initialPersisted?.currency ?? DEFAULT_CURRENCY
  );

  // Sync global currency formatter synchronously before rendering children
  setActiveCurrency(currency);

  const [workflows, setWorkflows] = useState<Workflow[]>(
    () => initialPersisted?.workflows ?? DEMO_WORKFLOWS
  );
  const [conversations, setConversations] = useState<InboxConversation[]>(
    () => initialPersisted?.conversations ?? DEMO_CONVERSATIONS
  );
  const [leads, setLeads] = useState<CrmLead[]>(() => initialPersisted?.leads ?? DEMO_LEADS);
  const [leadTags, setLeadTags] = useState<LeadTag[]>(
    () => initialPersisted?.leadTags ?? DEFAULT_LEAD_TAGS
  );
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplate[]>(
    () => initialPersisted?.emailTemplates ?? DEFAULT_EMAIL_TEMPLATES
  );
  const [socialPosts, setSocialPosts] = useState<SocialPost[]>(
    () => initialPersisted?.socialPosts ?? DEMO_SOCIAL_POSTS
  );
  const [invoices, setInvoices] = useState<Invoice[]>(
    () => initialPersisted?.invoices ?? DEMO_INVOICES
  );
  const [appointments, setAppointments] = useState<Appointment[]>(
    () => initialPersisted?.appointments ?? DEMO_APPOINTMENTS
  );
  const [activities, setActivities] = useState<ActivityEvent[]>(
    () => initialPersisted?.activities ?? DEMO_ACTIVITIES
  );
  const [notifications, setNotifications] = useState<NotificationItem[]>(
    () => initialPersisted?.notifications ?? DEMO_NOTIFICATIONS
  );
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(
    () => initialPersisted?.teamMembers ?? DEMO_TEAM_MEMBERS
  );
  const [integrations, setIntegrations] = useState<IntegrationItem[]>(
    () => initialPersisted?.integrations ?? DEMO_INTEGRATIONS
  );
  const [webhooks, setWebhooks] = useState<WebhookEndpoint[]>(
    () => initialPersisted?.webhooks ?? DEMO_WEBHOOKS
  );
  const [widgetConfig, setWidgetConfig] = useState<ChatWidgetConfig>(
    () => initialPersisted?.widgetConfig ?? DEFAULT_WIDGET_CONFIG
  );
  const [scoringRules, setScoringRules] = useState<LeadScoringRule[]>(
    () => initialPersisted?.scoringRules ?? DEFAULT_SCORING_RULES
  );
  const [scoringLogs, setScoringLogs] = useState<ScoringEventLog[]>(
    () => initialPersisted?.scoringLogs ?? DEMO_SCORING_LOGS
  );

  // Persist workspace state to localStorage automatically
  useEffect(() => {
    try {
      const payload: PersistedWorkspace = {
        currentOrgId,
        selectedPlanId,
        demoMode,
        workflows,
        conversations,
        leads,
        socialPosts,
        invoices,
        appointments,
        activities,
        notifications,
        teamMembers,
        integrations,
        webhooks,
        widgetConfig,
        scoringRules,
        scoringLogs,
        leadTags,
        emailTemplates,
        currency,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors in restricted sandboxes
    }
  }, [
    currentOrgId,
    selectedPlanId,
    demoMode,
    workflows,
    conversations,
    leads,
    socialPosts,
    invoices,
    appointments,
    activities,
    notifications,
    teamMembers,
    integrations,
    webhooks,
    widgetConfig,
    scoringRules,
    scoringLogs,
    leadTags,
    emailTemplates,
    currency,
  ]);

  // Apply Light/Dark theme class to <html> and persist preference
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
    try {
      window.localStorage.setItem('bas-theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Global keyboard shortcuts: Command Palette (Cmd+K / Ctrl+K), Shortcuts Help (?), and Go-To chords (g + key)
  useEffect(() => {
    const isEditableTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target.isContentEditable
      );
    };

    const GO_ROUTES: Record<string, DashboardModule> = {
      o: 'overview',
      w: 'workflows',
      i: 'inbox',
      c: 'crm',
      m: 'marketing',
      b: 'billing',
      s: 'settings',
    };

    const clearGoChord = () => {
      setGoChordActive(false);
      if (goChordTimerRef.current !== null) {
        window.clearTimeout(goChordTimerRef.current);
        goChordTimerRef.current = null;
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        clearGoChord();
        setShortcutsModalOpen(false);
        setCommandPaletteOpen((v) => !v);
        return;
      }

      if (viewMode !== 'dashboard' || e.metaKey || e.ctrlKey || e.altKey || isEditableTarget(e.target)) {
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        clearGoChord();
        setCommandPaletteOpen(false);
        setShortcutsModalOpen((v) => !v);
        return;
      }

      const lower = e.key.toLowerCase();
      if (goChordTimerRef.current !== null) {
        if (lower in GO_ROUTES && !commandPaletteOpen && !shortcutsModalOpen) {
          e.preventDefault();
          setActiveModule(GO_ROUTES[lower]);
        }
        clearGoChord();
        return;
      }

      if (lower === 'g' && !e.shiftKey && !commandPaletteOpen && !shortcutsModalOpen) {
        setGoChordActive(true);
        goChordTimerRef.current = window.setTimeout(clearGoChord, 1400);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (goChordTimerRef.current !== null) {
        window.clearTimeout(goChordTimerRef.current);
        goChordTimerRef.current = null;
      }
    };
  }, [viewMode, commandPaletteOpen, shortcutsModalOpen]);

  const currentOrg = useMemo(
    () => ORGANIZATIONS.find((o) => o.id === currentOrgId) ?? ORGANIZATIONS[0],
    [currentOrgId]
  );

  useEffect(() => {
    let active = true;
    const loadPublicContent = async () => {
      setPublicFaqsLoading(true);
      try {
        const res = await fetch('/api/public/content');
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;
        if (data.siteSettings) setPublicSettings(data.siteSettings);
        if (Array.isArray(data.faqs)) setPublicFaqs(data.faqs);
      } catch {
        // Keep defaults if offline
      } finally {
        if (active) setPublicFaqsLoading(false);
      }
    };
    loadPublicContent();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (viewMode === 'admin') {
      document.title = 'Admin Panel — Business Automation Software';
      return;
    }
    if (viewMode === 'landing') {
      const pageLabel =
        publicPage === 'contact' ? 'Contact' : publicPage === 'faq' ? 'FAQ' : 'Home';
      document.title = `${pageLabel} — Business Automation Software`;
      return;
    }
    document.title = 'Business Automation Software';
  }, [publicPage, viewMode]);

  const appendActivity = useCallback(
    (
      module: ActivityEvent['module'],
      title: string,
      detail: string,
      outcome: ActivityEvent['outcome'] = 'Success'
    ) => {
      const event: ActivityEvent = {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        module,
        title,
        detail,
        timestamp: 'Just now',
        createdAtIso: new Date().toISOString(),
        outcome,
      };
      setActivities((prev) => [event, ...prev].slice(0, 60));
    },
    []
  );

  const loadDemoData = useCallback(() => {
    setWorkflows(DEMO_WORKFLOWS);
    setConversations(DEMO_CONVERSATIONS);
    setLeads(DEMO_LEADS);
    setSocialPosts(DEMO_SOCIAL_POSTS);
    setInvoices(DEMO_INVOICES);
    setAppointments(DEMO_APPOINTMENTS);
    setActivities(DEMO_ACTIVITIES);
    setNotifications(DEMO_NOTIFICATIONS);
    setTeamMembers(DEMO_TEAM_MEMBERS);
    setIntegrations(DEMO_INTEGRATIONS);
    setWebhooks(DEMO_WEBHOOKS);
    setWidgetConfig(DEFAULT_WIDGET_CONFIG);
    setScoringRules(DEFAULT_SCORING_RULES);
    setScoringLogs(DEMO_SCORING_LOGS);
    setLeadTags(DEFAULT_LEAD_TAGS);
    setEmailTemplates(DEFAULT_EMAIL_TEMPLATES);
    setDemoMode(true);
  }, []);

  const clearToEmptyWorkspace = useCallback(() => {
    setWorkflows([]);
    setConversations([]);
    setLeads([]);
    setSocialPosts([]);
    setInvoices([]);
    setAppointments([]);
    setActivities([]);
    setNotifications([]);
    setWebhooks([]);
    setDemoMode(false);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const handleToggleDemoMode = () => {
    if (demoMode) {
      clearToEmptyWorkspace();
    } else {
      loadDemoData();
    }
  };

  const handleExportBackup = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      organization: currentOrg.name,
      selectedPlanId,
      currency,
      workflows,
      leads,
      conversations,
      socialPosts,
      invoices,
      appointments,
      teamMembers,
      integrations,
      webhooks,
      widgetConfig,
      scoringRules,
      scoringLogs,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `business-automation-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSelectOrg = (orgId: string) => {
    const nextOrg = ORGANIZATIONS.find((o) => o.id === orgId);
    if (!nextOrg) return;
    setCurrentOrgId(nextOrg.id);
    setSelectedPlanId(nextOrg.planId);
    appendActivity('Settings', `Switched organization to ${nextOrg.name}`, nextOrg.industry, 'Updated');
  };

  // --- Workflow Handlers ---
  const handleToggleWorkflow = (id: string) => {
    setWorkflows((prev) =>
      prev.map((w) => {
        if (w.id !== id) return w;
        const nextActive = !w.active;
        appendActivity(
          'Workflow',
          `${nextActive ? 'Activated' : 'Paused'} "${w.name}"`,
          nextActive
            ? 'Workflow is now monitoring triggers in real time.'
            : 'Paused by workspace admin.',
          'Updated'
        );
        return { ...w, active: nextActive, lastRun: nextActive ? 'Listening' : 'Paused just now' };
      })
    );
  };

  const handleAddWorkflow = (workflow: Workflow) => {
    setWorkflows((prev) => [workflow, ...prev]);
    appendActivity(
      'Workflow',
      `Created workflow "${workflow.name}"`,
      `${workflow.steps.length} primary nodes configured (${workflow.category}).`,
      'Success'
    );
  };

  const handleUpdateWorkflow = (updated: Workflow) => {
    setWorkflows((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
  };

  const handleDeleteWorkflow = (id: string) => {
    const target = workflows.find((w) => w.id === id);
    setWorkflows((prev) => prev.filter((w) => w.id !== id));
    if (target) {
      appendActivity('Workflow', `Deleted "${target.name}"`, 'Removed from automation list.', 'Updated');
    }
  };

  const handleRunTestWorkflow = (id: string) => {
    setWorkflows((prev) =>
      prev.map((w) => {
        if (w.id !== id) return w;
        appendActivity(
          'Workflow',
          `Test run completed: ${w.name}`,
          `Executed workflow steps with zero errors.`,
          'Success'
        );
        return { ...w, runsThisMonth: w.runsThisMonth + 1, lastRun: 'Just now' };
      })
    );
  };

  // --- Live Cross-Module Workflow Trigger Runner ---
  const fireWorkflowTrigger = useCallback(
    (
      triggerType:
        | 'new_lead'
        | 'deal_closed'
        | 'invoice_created'
        | 'invoice_paid'
        | 'invoice_reminder'
        | 'booking_created',
      contextDetail: string,
      targetModule: DashboardModule
    ) => {
      const keywordsByTrigger: Record<typeof triggerType, string[]> = {
        new_lead: ['lead', 'crm', 'capture', 'inbound', 'qualif'],
        deal_closed: ['deal', 'closed', 'invoice', 'onboard', 'won'],
        invoice_created: ['invoice', 'billing', 'payment'],
        invoice_paid: ['invoice', 'paid', 'receipt', 'onboard', 'payment'],
        invoice_reminder: ['invoice', 'reminder', 'overdue', 'payment'],
        booking_created: ['book', 'appointment', 'calendar', 'meeting', 'remind'],
      };
      const keywords = keywordsByTrigger[triggerType];

      const matched = workflows.filter((wf) => {
        if (!wf.active) return false;
        const haystack = `${wf.name} ${wf.category} ${wf.description}`.toLowerCase();
        return keywords.some((kw) => haystack.includes(kw));
      });

      if (matched.length === 0) return;

      const matchedIds = new Set(matched.map((w) => w.id));
      setWorkflows((prev) =>
        prev.map((w) =>
          matchedIds.has(w.id)
            ? { ...w, runsThisMonth: w.runsThisMonth + 1, lastRun: 'Just now' }
            : w
        )
      );

      const primaryWf = matched[0];
      const extraLabel = matched.length > 1 ? ` (+${matched.length - 1} more)` : '';
      const notif: NotificationItem = {
        id: `notif-wf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: `Workflow ran: ${primaryWf.name}${extraLabel}`,
        body: contextDetail,
        timestamp: 'Just now',
        createdAtIso: new Date().toISOString(),
        read: false,
        module: targetModule,
        category: 'workflow',
      };
      setNotifications((prev) => [notif, ...prev].slice(0, 60));
      appendActivity(
        'Workflow',
        `Auto-triggered "${primaryWf.name}"${extraLabel}`,
        contextDetail,
        'Success'
      );
    },
    [appendActivity, workflows]
  );

  // --- Inbox Handlers ---
  const handleUpdateConversation = (updated: InboxConversation) => {
    setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const handleBulkUpdateConversations = (ids: string[], patch: Partial<InboxConversation>) => {
    const idSet = new Set(ids);
    setConversations((prev) =>
      prev.map((c) => (idSet.has(c.id) ? { ...c, ...patch } : c))
    );
    appendActivity(
      'AI Inbox',
      `Updated ${ids.length} conversation${ids.length === 1 ? '' : 's'}`,
      'Applied bulk action in Omnichannel AI Inbox.',
      'Updated'
    );
  };

  const handleBatchTransformConversations = (
    ids: string[],
    updater: (conv: InboxConversation) => InboxConversation,
    actionSummary: string
  ) => {
    const idSet = new Set(ids);
    setConversations((prev) =>
      prev.map((c) => (idSet.has(c.id) ? updater(c) : c))
    );
    appendActivity('AI Inbox', actionSummary, 'Applied batch action in Omnichannel AI Inbox.', 'Updated');
  };

  const handleDeleteConversations = (ids: string[]) => {
    const idSet = new Set(ids);
    setConversations((prev) => prev.filter((c) => !idSet.has(c.id)));
    appendActivity(
      'AI Inbox',
      `Removed ${ids.length} conversation${ids.length === 1 ? '' : 's'}`,
      'Deleted selected threads from Inbox.',
      'Updated'
    );
  };

  const handleRestoreConversations = (snapshots: InboxConversation[]) => {
    if (snapshots.length === 0) return;
    const snapMap = new Map(snapshots.map((c) => [c.id, c]));
    setConversations((prev) => {
      const existingIds = new Set(prev.map((c) => c.id));
      const updated = prev.map((c) => snapMap.get(c.id) ?? c);
      const restoredMissing = snapshots.filter((c) => !existingIds.has(c.id));
      return restoredMissing.length > 0 ? [...restoredMissing, ...updated] : updated;
    });
    appendActivity(
      'AI Inbox',
      `Undid batch action (${snapshots.length} thread${snapshots.length === 1 ? '' : 's'})`,
      'Restored previous conversation states in Omnichannel AI Inbox.',
      'Updated'
    );
  };

  const handleSyncLeadScore = (leadId: string | undefined, score: LeadScore, note?: string) => {
    if (!leadId) return;
    setLeads((prev) =>
      prev.map((lead) =>
        lead.id === leadId
          ? {
              ...lead,
              score,
              lastActivity: 'Just now',
              notes: note ? `${lead.notes}\n${note}`.trim() : lead.notes,
            }
          : lead
      )
    );
  };

  // --- Embedded AI Chat Widget Lead Capture Handlers ---
  const handleCaptureWidgetLead = useCallback(
    (submission: WidgetLeadSubmission): WidgetCaptureResult => {
      const ts = Date.now();
      const leadId = `lead-wgt-${ts}`;
      const conversationId = `conv-wgt-${ts}`;
      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const initials = submission.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || '')
        .join('') || 'WV';

      const newLead: CrmLead = {
        id: leadId,
        name: submission.name,
        company: submission.company,
        email: submission.email,
        phone: submission.phone || 'Not provided',
        value: 948,
        stage: widgetConfig.defaultStage,
        score: 'Warm',
        source: 'Website Chat',
        owner: currentOrg.ownerName,
        createdAt: new Date().toISOString().split('T')[0],
        lastActivity: 'Just now',
        notes: `Captured via embedded AI Chat Widget (${widgetConfig.widgetId}): "${submission.message}"`,
      };

      const newConv: InboxConversation = {
        id: conversationId,
        customerName: submission.name,
        company: submission.company,
        email: submission.email,
        channel: 'Website Chat',
        initials,
        leadScore: 'Warm',
        unread: true,
        lastMessageTime: 'Just now',
        linkedLeadId: leadId,
        suggestedAction: 'Review embedded chat widget inquiry',
        messages: [
          {
            id: `msg-wgt-${ts}`,
            sender: 'customer',
            text: submission.message,
            timestamp: nowTime,
          },
        ],
      };

      setLeads((prev) => [newLead, ...prev]);
      setConversations((prev) => [newConv, ...prev]);
      setNotifications((prev) => [
        {
          id: `notif-wgt-${ts}`,
          title: `New chat widget lead: ${submission.name}`,
          body: `${submission.company} sent a Website Chat message.`,
          timestamp: 'Just now',
          read: false,
          module: 'inbox',
        },
        ...prev,
      ]);
      appendActivity(
        'CRM',
        `Widget captured lead: ${submission.name}`,
        `Added to ${widgetConfig.defaultStage} and opened Website Chat thread in AI Inbox.`,
        'Success'
      );

      return { leadId, conversationId };
    },
    [appendActivity, currentOrg.ownerName, widgetConfig.defaultStage, widgetConfig.widgetId]
  );

  const handleAppendWidgetAiReply = useCallback(
    (
      result: WidgetCaptureResult,
      reply: string,
      leadScore: LeadScore,
      intent: string,
      suggestedAction: string
    ) => {
      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setConversations((prev) =>
        prev.map((c) =>
          c.id === result.conversationId
            ? {
                ...c,
                leadScore,
                suggestedAction,
                lastMessageTime: 'Just now',
                messages: [
                  ...c.messages,
                  {
                    id: `msg-wgt-ai-${Date.now()}`,
                    sender: 'ai',
                    text: reply,
                    timestamp: nowTime,
                    leadScoreHint: leadScore,
                    intentHint: intent,
                  },
                ],
              }
            : c
        )
      );
      setLeads((prev) =>
        prev.map((l) =>
          l.id === result.leadId
            ? {
                ...l,
                score: leadScore,
                lastActivity: 'Just now',
                notes: `${l.notes}\nAI Widget Intent: ${intent}. Suggested next step: ${suggestedAction}.`,
              }
            : l
        )
      );
      appendActivity(
        'AI Inbox',
        `Gemini AI replied to widget visitor`,
        `Scored lead ${leadScore} · Intent: ${intent}`,
        'AI Reply'
      );
    },
    [appendActivity]
  );

  // --- CRM Handlers ---
  const handleAddLead = (lead: CrmLead) => {
    setLeads((prev) => [lead, ...prev]);
    appendActivity(
      'CRM',
      `Captured new lead: ${lead.name}`,
      `${lead.company} · ${formatCurrency(lead.value)} · ${lead.score} score.`,
      'Success'
    );
    fireWorkflowTrigger(
      'new_lead',
      `Triggered by new lead ${lead.name} (${lead.company}).`,
      'crm'
    );
  };

  const handleBulkAddLeads = (newLeads: CrmLead[]) => {
    setLeads((prev) => [...newLeads, ...prev]);
    appendActivity(
      'CRM',
      `Imported ${newLeads.length} leads from CSV`,
      `Added to CRM pipeline with automatic tracking.`,
      'Success'
    );
  };

  const handleUpdateLead = (updated: CrmLead) => {
    setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
  };

  const handleMoveLeadStage = (leadId: string, nextStage: LeadStage) => {
    const existing = leads.find((l) => l.id === leadId);
    if (!existing || existing.stage === nextStage) return;

    setLeads((prev) =>
      prev.map((l) => (l.id === leadId ? { ...l, stage: nextStage, lastActivity: 'Just now' } : l))
    );

    appendActivity(
      'CRM',
      `${existing.name} moved to ${nextStage}`,
      `${existing.company} (${formatCurrency(existing.value)}).`,
      'Updated'
    );

    if (nextStage === 'Closed Won') {
      const alreadyHasInvoice = invoices.some((inv) => inv.linkedLeadId === leadId);
      if (!alreadyHasInvoice) {
        const nextNum = 2044 + invoices.length;
        const dueDate = new Date();
        dueDate.setDate(dueDate.getDate() + 14);
        const autoInv: Invoice = {
          id: `inv-auto-${Date.now()}`,
          invoiceNumber: `INV-${nextNum}`,
          clientName: existing.company,
          clientEmail: existing.email,
          issueDate: new Date().toISOString().split('T')[0],
          dueDate: dueDate.toISOString().split('T')[0],
          taxRate: 8,
          items: [
            {
              id: `li-auto-${Date.now()}`,
              description: `Closed Deal Package — ${existing.company}`,
              quantity: 1,
              unitPrice: existing.value,
            },
          ],
          status: 'Pending',
          remindersSent: 0,
          linkedLeadId: leadId,
        };
        setInvoices((prev) => [autoInv, ...prev]);
        appendActivity(
          'Invoicing',
          `Auto-drafted ${autoInv.invoiceNumber} from Closed Won`,
          `Created invoice for ${existing.company} (${formatCurrency(computeInvoiceTotal(autoInv))}).`,
          'Success'
        );
      }
      fireWorkflowTrigger(
        'deal_closed',
        `Closed Won deal ${existing.company} (${formatCurrency(existing.value)}).`,
        'billing'
      );
    }
  };

  const handleDeleteLead = (leadId: string) => {
    const target = leads.find((l) => l.id === leadId);
    setLeads((prev) => prev.filter((l) => l.id !== leadId));
    if (target) {
      appendActivity('CRM', `Removed lead ${target.name}`, target.company, 'Updated');
    }
  };

  const handleBulkMoveLeadStage = (leadIds: string[], nextStage: LeadStage) => {
    const idSet = new Set(leadIds);
    setLeads((prev) =>
      prev.map((l) => (idSet.has(l.id) ? { ...l, stage: nextStage, lastActivity: 'Just now' } : l))
    );
    appendActivity(
      'CRM',
      `Moved ${leadIds.length} lead${leadIds.length === 1 ? '' : 's'} to ${nextStage}`,
      'Applied bulk stage update in CRM pipeline.',
      'Updated'
    );
    if (nextStage === 'Closed Won') {
      fireWorkflowTrigger(
        'deal_closed',
        `Bulk moved ${leadIds.length} lead${leadIds.length === 1 ? '' : 's'} to Closed Won.`,
        'crm'
      );
    }
  };

  const handleBulkUpdateLeadScore = (leadIds: string[], nextScore: LeadScore) => {
    const idSet = new Set(leadIds);
    setLeads((prev) =>
      prev.map((l) => (idSet.has(l.id) ? { ...l, score: nextScore, lastActivity: 'Just now' } : l))
    );
    appendActivity(
      'CRM',
      `Scored ${leadIds.length} lead${leadIds.length === 1 ? '' : 's'} as ${nextScore}`,
      'Applied bulk temperature update in CRM pipeline.',
      'Updated'
    );
  };

  const handleBulkDeleteLeads = (leadIds: string[]) => {
    const idSet = new Set(leadIds);
    setLeads((prev) => prev.filter((l) => !idSet.has(l.id)));
    appendActivity(
      'CRM',
      `Deleted ${leadIds.length} lead${leadIds.length === 1 ? '' : 's'}`,
      'Removed selected records from CRM pipeline.',
      'Updated'
    );
  };

  // --- Automated Lead Scoring Rule Engine Handlers ---
  const handleAddScoringRule = (rule: LeadScoringRule) => {
    setScoringRules((prev) => [rule, ...prev]);
    appendActivity('CRM', `Added scoring rule "${rule.name}"`, `Listening for ${rule.eventType}`, 'Updated');
  };

  const handleToggleScoringRule = (id: string) => {
    setScoringRules((prev) => prev.map((r) => (r.id === id ? { ...r, active: !r.active } : r)));
  };

  const handleDeleteScoringRule = (id: string) => {
    setScoringRules((prev) => prev.filter((r) => r.id !== id));
  };

  const handleDispatchScoringWebhook = useCallback(
    (leadId: string, eventType: string, payload: Record<string, unknown>) => {
      const target = leads.find((l) => l.id === leadId);
      if (!target) return null;

      let workingScore = target.score;
      let workingValue = target.value;
      const matched: LeadScoringRule[] = [];

      for (const rule of scoringRules) {
        if (ruleMatchesPayload(rule, eventType, payload)) {
          matched.push(rule);
          workingScore = applyScoreAction(workingScore, rule.scoreAction);
          workingValue = Math.max(0, workingValue + rule.valueDelta);
        }
      }

      if (matched.length === 0) {
        return {
          matchedRules: [],
          previousScore: target.score,
          nextScore: target.score,
          previousValue: target.value,
          nextValue: target.value,
        };
      }

      const matchedIds = new Set(matched.map((r) => r.id));
      setScoringRules((prev) =>
        prev.map((r) =>
          matchedIds.has(r.id)
            ? { ...r, matchesCount: r.matchesCount + 1, lastTriggered: 'Just now' }
            : r
        )
      );

      setLeads((prev) =>
        prev.map((l) =>
          l.id === leadId
            ? {
                ...l,
                score: workingScore,
                value: workingValue,
                lastActivity: `Webhook: ${eventType}`,
                notes: `${l.notes}\n[${eventType}] Matched: ${matched.map((r) => r.name).join(', ')} (${target.score} → ${workingScore}, ${formatCurrency(target.value)} → ${formatCurrency(workingValue)}).`.trim(),
              }
            : l
        )
      );

      const newLogEntries: ScoringEventLog[] = matched.map((rule, idx) => ({
        id: `slog-${Date.now()}-${idx}`,
        timestamp: 'Just now',
        eventType,
        leadId: target.id,
        leadName: target.name,
        leadCompany: target.company,
        ruleName: rule.name,
        previousScore: target.score,
        nextScore: workingScore,
        previousValue: target.value,
        nextValue: workingValue,
      }));
      setScoringLogs((prev) => [...newLogEntries, ...prev].slice(0, 40));

      appendActivity(
        'CRM',
        `Scoring rule adjusted ${target.name}`,
        `${eventType} → ${target.score} to ${workingScore} · ${formatCurrency(target.value)} to ${formatCurrency(workingValue)}`,
        'Success'
      );

      return {
        matchedRules: matched.map((r) => r.name),
        previousScore: target.score,
        nextScore: workingScore,
        previousValue: target.value,
        nextValue: workingValue,
      };
    },
    [appendActivity, leads, scoringRules]
  );

  const handleCreateInvoiceFromLead = (lead: CrmLead) => {
    const nextNum = 2044 + invoices.length;
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 14);
    const inv: Invoice = {
      id: `inv-crm-${Date.now()}`,
      invoiceNumber: `INV-${nextNum}`,
      clientName: lead.company,
      clientEmail: lead.email,
      issueDate: new Date().toISOString().split('T')[0],
      dueDate: dueDate.toISOString().split('T')[0],
      taxRate: 8,
      items: [
        {
          id: `li-crm-${Date.now()}`,
          description: `Proposal Package — ${lead.company}`,
          quantity: 1,
          unitPrice: lead.value,
        },
      ],
      status: 'Pending',
      remindersSent: 0,
      linkedLeadId: lead.id,
    };
    setInvoices((prev) => [inv, ...prev]);
    appendActivity(
      'Invoicing',
      `Drafted ${inv.invoiceNumber} for ${lead.company}`,
      `Total ${formatCurrency(computeInvoiceTotal(inv))} including 8% tax.`,
      'Success'
    );
    setActiveModule('billing');
  };

  // --- Marketing Handlers ---
  const handleAddSocialPost = (post: SocialPost) => {
    setSocialPosts((prev) => [post, ...prev]);
    appendActivity(
      'Marketing',
      `Scheduled ${post.platform} post`,
      `"${post.headline}" queued for ${post.scheduledDate} at ${post.scheduledTime}.`,
      post.aiGenerated ? 'AI Reply' : 'Success'
    );
  };

  const handleBulkAddSocialPosts = (newPosts: SocialPost[], campaignTitle?: string) => {
    if (newPosts.length === 0) return;
    setSocialPosts((prev) => [...newPosts, ...prev]);
    appendActivity(
      'Marketing',
      `Scheduled ${newPosts.length}-post AI campaign`,
      campaignTitle
        ? `"${campaignTitle}" added across connected social channels.`
        : `Queued ${newPosts.length} multi-platform posts with Gemini AI.`,
      'AI Reply'
    );
  };

  const handleUpdateSocialPostStatus = (id: string, status: SocialPost['status']) => {
    setSocialPosts((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        appendActivity('Marketing', `${status} ${p.platform} post`, p.headline, 'Success');
        return { ...p, status };
      })
    );
  };

  const handleDeleteSocialPost = (id: string) => {
    setSocialPosts((prev) => prev.filter((p) => p.id !== id));
  };

  // --- Billing & Bookings Handlers ---
  const handleAddInvoice = (invoice: Invoice) => {
    setInvoices((prev) => [invoice, ...prev]);
    appendActivity(
      'Invoicing',
      `Created invoice ${invoice.invoiceNumber}`,
      `${invoice.clientName} · ${formatCurrency(computeInvoiceTotal(invoice))} due ${invoice.dueDate}.`,
      'Success'
    );
    fireWorkflowTrigger(
      'invoice_created',
      `Issued ${invoice.invoiceNumber} for ${invoice.clientName}.`,
      'billing'
    );
  };

  const handleUpdateInvoiceStatus = (id: string, status: InvoiceStatus) => {
    const target = invoices.find((i) => i.id === id);
    setInvoices((prev) =>
      prev.map((inv) => {
        if (inv.id !== id) return inv;
        appendActivity(
          'Invoicing',
          `Invoice ${inv.invoiceNumber} marked ${status}`,
          `${inv.clientName} (${formatCurrency(computeInvoiceTotal(inv))}).`,
          'Success'
        );
        return { ...inv, status };
      })
    );
    if (target && status === 'Paid') {
      fireWorkflowTrigger(
        'invoice_paid',
        `Payment received for ${target.invoiceNumber} (${target.clientName}).`,
        'billing'
      );
    }
  };

  const handleSendPaymentReminder = (id: string) => {
    const target = invoices.find((i) => i.id === id);
    setInvoices((prev) =>
      prev.map((inv) => {
        if (inv.id !== id) return inv;
        appendActivity(
          'Invoicing',
          `Payment reminder sent for ${inv.invoiceNumber}`,
          `Polite reminder dispatched to ${inv.clientEmail}.`,
          'Success'
        );
        return {
          ...inv,
          remindersSent: inv.remindersSent + 1,
          lastReminderAt: 'Just now',
        };
      })
    );
    if (target) {
      fireWorkflowTrigger(
        'invoice_reminder',
        `Reminder dispatched for ${target.invoiceNumber} (${target.clientEmail}).`,
        'billing'
      );
    }
  };

  const handleDeleteInvoice = (id: string) => {
    setInvoices((prev) => prev.filter((inv) => inv.id !== id));
  };

  const handleAddAppointment = (appointment: Appointment) => {
    setAppointments((prev) => [appointment, ...prev]);
    appendActivity(
      'Bookings',
      `Scheduled meeting with ${appointment.clientName}`,
      `${appointment.title} on ${appointment.date} at ${appointment.time}.`,
      'Success'
    );
    fireWorkflowTrigger(
      'booking_created',
      `Queued SMS reminder for ${appointment.clientName} (${appointment.date}).`,
      'billing'
    );
  };

  const handleSendBookingReminder = (id: string) => {
    setAppointments((prev) =>
      prev.map((apt) => {
        if (apt.id !== id) return apt;
        appendActivity(
          'Bookings',
          `SMS + Email reminder sent`,
          `Notified ${apt.clientName} (${apt.company}) with Zoom link.`,
          'Success'
        );
        return { ...apt, reminderStatus: 'SMS + Email Sent' };
      })
    );
  };

  const handleUpdateAppointmentStatus = (id: string, status: AppointmentStatus) => {
    setAppointments((prev) =>
      prev.map((apt) => {
        if (apt.id !== id) return apt;
        appendActivity('Bookings', `Meeting marked ${status}`, `${apt.title} · ${apt.clientName}.`, 'Updated');
        return { ...apt, status };
      })
    );
  };

  const sidebarCounts = useMemo(
    () => ({
      activeWorkflows: workflows.filter((w) => w.active).length,
      unreadInbox: conversations.filter((c) => c.unread).length,
      leads: leads.length,
      pendingInvoices: invoices.filter((i) => i.status !== 'Paid').length,
    }),
    [workflows, conversations, leads, invoices]
  );

  const totalRunsThisMonth = useMemo(
    () => workflows.reduce((acc, w) => acc + w.runsThisMonth, 0),
    [workflows]
  );

  const handleContactLeadCaptured = useCallback(
    (payload: { name: string; email: string; subject: string; message: string }) => {
      const ts = Date.now();
      const lead: CrmLead = {
        id: `lead-contact-${ts}`,
        name: payload.name,
        company: 'Contact Form Inquiry',
        email: payload.email,
        phone: 'Not provided',
        value: 1200,
        stage: 'New Lead',
        score: 'Warm',
        source: 'Website Form',
        owner: currentOrg.ownerName,
        createdAt: new Date().toISOString().split('T')[0],
        lastActivity: 'Just now',
        notes: `[Contact Page · ${payload.subject}] ${payload.message}`,
      };
      setLeads((prev) => [lead, ...prev]);
      appendActivity(
        'CRM',
        `Contact form inquiry from ${payload.name}`,
        payload.subject,
        'Success'
      );
    },
    [appendActivity, currentOrg.ownerName]
  );

  if (viewMode === 'admin') {
    return (
      <MotionConfig reducedMotion="user">
        <AdminPortal
          adminToken={adminToken}
          adminEmail={adminEmail}
          onAuthChange={(token, email) => {
            setAdminToken(token);
            setAdminEmail(email);
          }}
          onPublicContentUpdated={(faqs, settings) => {
            setPublicFaqs(faqs);
            setPublicSettings(settings);
          }}
          onBackToSite={(page = 'home') => {
            setPublicPage(page);
            setViewMode('landing');
          }}
          onOpenWorkspace={() => {
            setViewMode('dashboard');
            setActiveModule('overview');
          }}
        />
      </MotionConfig>
    );
  }

  if (viewMode === 'landing') {
    return (
      <MotionConfig reducedMotion="user">
        <LandingPage
          activePage={publicPage}
          onChangePage={setPublicPage}
          selectedPlanId={selectedPlanId}
          siteSettings={publicSettings}
          faqs={publicFaqs}
          faqsLoading={publicFaqsLoading}
          isAdminSignedIn={Boolean(adminToken)}
          onOpenAdmin={() => setViewMode('admin')}
          onStartTrial={(planId) => {
            setSelectedPlanId(planId);
            setViewMode('dashboard');
            setActiveModule('overview');
          }}
          onLaunchDemo={() => {
            loadDemoData();
            setViewMode('dashboard');
            setActiveModule('overview');
          }}
          onOpenModule={(module) => {
            setViewMode('dashboard');
            setActiveModule(module);
          }}
          onContactLeadCaptured={handleContactLeadCaptured}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <Sidebar
        activeModule={activeModule}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        organization={currentOrg}
        counts={sidebarCounts}
        onSelectModule={setActiveModule}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSwitchToLanding={() => {
          setPublicPage('home');
          setViewMode('landing');
        }}
        onOpenAdmin={() => setViewMode('admin')}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          activeModule={activeModule}
          organizations={ORGANIZATIONS}
          currentOrg={currentOrg}
          selectedPlanId={selectedPlanId}
          demoMode={demoMode}
          notifications={notifications}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onSelectOrg={handleSelectOrg}
          onToggleDemoMode={handleToggleDemoMode}
          onSelectPlan={setSelectedPlanId}
          onNotificationClick={(item) => {
            setNotifications((prev) =>
              prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
            );
            setActiveModule(item.module);
          }}
          onMarkAllRead={() =>
            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
          }
          onOpenSearch={() => setCommandPaletteOpen(true)}
          onOpenShortcuts={() => setShortcutsModalOpen(true)}
          onOpenLiveLog={() => setLiveLogOpen(true)}
          theme={theme}
          onToggleTheme={handleToggleTheme}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6">
          {activeModule === 'overview' && (
            <OverviewModule
              organizationName={currentOrg.name}
              currency={currency}
              demoMode={demoMode}
              workflows={workflows}
              leads={leads}
              invoices={invoices}
              appointments={appointments}
              socialPosts={socialPosts}
              activities={activities}
              onLoadDemo={loadDemoData}
              onNavigate={setActiveModule}
            />
          )}

          {activeModule === 'workflows' && (
            <WorkflowBuilderModule
              organizationName={currentOrg.name}
              workflows={workflows}
              initialOpenAiModal={openAiWorkflowModal}
              onResetAiModal={() => setOpenAiWorkflowModal(false)}
              onToggleWorkflow={handleToggleWorkflow}
              onAddWorkflow={handleAddWorkflow}
              onUpdateWorkflow={handleUpdateWorkflow}
              onDeleteWorkflow={handleDeleteWorkflow}
              onRunTestWorkflow={handleRunTestWorkflow}
            />
          )}

          {activeModule === 'inbox' && (
            <InboxModule
              organizationName={currentOrg.name}
              conversations={conversations}
              leads={leads}
              leadTags={leadTags}
              emailTemplates={emailTemplates}
              onSaveEmailTemplate={(template) => {
                setEmailTemplates((prev) => {
                  const exists = prev.some((t) => t.id === template.id);
                  return exists
                    ? prev.map((t) => (t.id === template.id ? template : t))
                    : [template, ...prev];
                });
                appendActivity('AI Inbox', 'Saved email template', `Template "${template.name}" ready for quick insert.`, 'Updated');
              }}
              onDeleteEmailTemplate={(templateId) => {
                setEmailTemplates((prev) => prev.filter((t) => t.id !== templateId));
              }}
              onUpdateConversation={handleUpdateConversation}
              onBulkUpdateConversations={handleBulkUpdateConversations}
              onBatchTransformConversations={handleBatchTransformConversations}
              onDeleteConversations={handleDeleteConversations}
              onRestoreConversations={handleRestoreConversations}
              onSyncLeadScore={handleSyncLeadScore}
              onLogAiActivity={(title, detail) =>
                appendActivity('AI Inbox', title, detail, 'AI Reply')
              }
            />
          )}

          {activeModule === 'crm' && (
            <CrmModule
              organizationName={currentOrg.name}
              currency={currency}
              leads={leads}
              conversations={conversations}
              invoices={invoices}
              appointments={appointments}
              leadTags={leadTags}
              emailTemplates={emailTemplates}
              onSaveEmailTemplate={(template) => {
                setEmailTemplates((prev) => {
                  const exists = prev.some((t) => t.id === template.id);
                  return exists
                    ? prev.map((t) => (t.id === template.id ? template : t))
                    : [template, ...prev];
                });
                appendActivity('CRM', 'Saved email template', `Template "${template.name}" ready for quick insert.`, 'Updated');
              }}
              onDeleteEmailTemplate={(templateId) => {
                setEmailTemplates((prev) => prev.filter((t) => t.id !== templateId));
              }}
              onCreateTag={(tag) => {
                setLeadTags((prev) => [...prev, tag]);
                appendActivity('CRM', 'Created lead tag', `Added badge "${tag.name}" (${tag.color}).`, 'Updated');
              }}
              onUpdateTag={(updated) => {
                setLeadTags((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
                appendActivity('CRM', 'Updated lead tag', `Updated badge "${updated.name}".`, 'Updated');
              }}
              onDeleteTag={(tagId) => {
                const removed = leadTags.find((t) => t.id === tagId);
                setLeadTags((prev) => prev.filter((t) => t.id !== tagId));
                setLeads((prev) =>
                  prev.map((l) =>
                    l.tags?.includes(tagId)
                      ? { ...l, tags: l.tags.filter((id) => id !== tagId) }
                      : l
                  )
                );
                if (removed) {
                  appendActivity('CRM', 'Removed lead tag', `Deleted badge "${removed.name}" from workspace.`, 'Updated');
                }
              }}
              scoringRules={scoringRules}
              scoringLogs={scoringLogs}
              onAddScoringRule={handleAddScoringRule}
              onToggleScoringRule={handleToggleScoringRule}
              onDeleteScoringRule={handleDeleteScoringRule}
              onDispatchScoringWebhook={handleDispatchScoringWebhook}
              onAddLead={handleAddLead}
              onBulkAddLeads={handleBulkAddLeads}
              onUpdateLead={handleUpdateLead}
              onMoveLeadStage={handleMoveLeadStage}
              onDeleteLead={handleDeleteLead}
              onBulkMoveLeadStage={handleBulkMoveLeadStage}
              onBulkUpdateLeadScore={handleBulkUpdateLeadScore}
              onBulkDeleteLeads={handleBulkDeleteLeads}
              onCreateInvoiceFromLead={handleCreateInvoiceFromLead}
              onOpenInbox={() => setActiveModule('inbox')}
              onLogAiActivity={(title, detail) =>
                appendActivity('CRM', title, detail, 'AI Reply')
              }
            />
          )}

          {activeModule === 'marketing' && (
            <MarketingModule
              organizationName={currentOrg.name}
              posts={socialPosts}
              onAddPost={handleAddSocialPost}
              onBulkAddPosts={handleBulkAddSocialPosts}
              onUpdatePostStatus={handleUpdateSocialPostStatus}
              onDeletePost={handleDeleteSocialPost}
            />
          )}

          {activeModule === 'billing' && (
            <BillingBookingsModule
              organizationName={currentOrg.name}
              organizationEmail={currentOrg.ownerEmail}
              currency={currency}
              invoices={invoices}
              appointments={appointments}
              leads={leads}
              conversations={conversations}
              onAddInvoice={handleAddInvoice}
              onUpdateInvoiceStatus={handleUpdateInvoiceStatus}
              onSendPaymentReminder={handleSendPaymentReminder}
              onDeleteInvoice={handleDeleteInvoice}
              onAddAppointment={handleAddAppointment}
              onSendBookingReminder={handleSendBookingReminder}
              onUpdateAppointmentStatus={handleUpdateAppointmentStatus}
            />
          )}

          {activeModule === 'settings' && (
            <SettingsModule
              organization={currentOrg}
              selectedPlanId={selectedPlanId}
              currency={currency}
              onChangeCurrency={(nextCurrency) => {
                setActiveCurrency(nextCurrency);
                setCurrency(nextCurrency);
                const meta = CURRENCY_MAP[nextCurrency];
                appendActivity(
                  'Settings',
                  `Display currency set to ${meta.code}`,
                  `All CRM deals and invoices now display in ${meta.name} (${meta.symbol}).`,
                  'Updated'
                );
              }}
              usageCounts={{
                contacts: leads.length,
                runsThisMonth: totalRunsThisMonth,
                teamSeats: teamMembers.length,
              }}
              teamMembers={teamMembers}
              integrations={integrations}
              webhooks={webhooks}
              onSelectPlan={(planId) => {
                setSelectedPlanId(planId);
                appendActivity('Settings', `Updated plan to ${planId}`, 'Capacity limits adjusted immediately.', 'Updated');
              }}
              onAddTeamMember={(member) => {
                setTeamMembers((prev) => [...prev, member]);
                appendActivity('Settings', `Invited ${member.name}`, `${member.email} · Role: ${member.role}`, 'Success');
              }}
              onUpdateTeamRole={(id, role) =>
                setTeamMembers((prev) => prev.map((m) => (m.id === id ? { ...m, role } : m)))
              }
              onRemoveTeamMember={(id) =>
                setTeamMembers((prev) => prev.filter((m) => m.id !== id))
              }
              onToggleIntegration={(id) =>
                setIntegrations((prev) =>
                  prev.map((item) =>
                    item.id === id
                      ? {
                          ...item,
                          connected: !item.connected,
                          lastSynced: !item.connected ? 'Just now' : 'Disconnected',
                        }
                      : item
                  )
                )
              }
              onAddWebhook={(wh) => {
                setWebhooks((prev) => [wh, ...prev]);
                appendActivity('Settings', `Added webhook "${wh.name}"`, wh.event, 'Success');
              }}
              onToggleWebhook={(id) =>
                setWebhooks((prev) =>
                  prev.map((wh) => (wh.id === id ? { ...wh, active: !wh.active } : wh))
                )
              }
              onTestWebhook={(id) => {
                setWebhooks((prev) =>
                  prev.map((wh) =>
                    wh.id === id ? { ...wh, lastPing: '200 OK · Just now' } : wh
                  )
                );
                const target = webhooks.find((w) => w.id === id);
                if (target) {
                  appendActivity('Settings', `Webhook test ping OK`, target.name, 'Success');
                }
              }}
              onDeleteWebhook={(id) =>
                setWebhooks((prev) => prev.filter((wh) => wh.id !== id))
              }
              onExportBackup={handleExportBackup}
              onRestoreDemoData={loadDemoData}
              onClearAllData={clearToEmptyWorkspace}
              widgetConfig={widgetConfig}
              onUpdateWidgetConfig={setWidgetConfig}
              onCaptureWidgetLead={handleCaptureWidgetLead}
              onAppendWidgetAiReply={handleAppendWidgetAiReply}
              onNavigateModule={setActiveModule}
            />
          )}
        </main>
      </div>

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        currency={currency}
        workflows={workflows}
        leads={leads}
        conversations={conversations}
        invoices={invoices}
        onNavigateModule={setActiveModule}
        onOpenAiWorkflowBuilder={() => {
          setActiveModule('workflows');
          setOpenAiWorkflowModal(true);
        }}
        onSwitchToLanding={() => {
          setPublicPage('home');
          setViewMode('landing');
        }}
        onOpenShortcuts={() => setShortcutsModalOpen(true)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onToggleDemoMode={handleToggleDemoMode}
        demoMode={demoMode}
      />

      <KeyboardShortcutsModal
        open={shortcutsModalOpen}
        onClose={() => setShortcutsModalOpen(false)}
      />

      <LiveNotificationLogModal
        open={liveLogOpen}
        onClose={() => setLiveLogOpen(false)}
        notifications={notifications}
        activities={activities}
        workflows={workflows}
        onMarkNotificationRead={(id) =>
          setNotifications((prev) =>
            prev.map((n) => (n.id === id ? { ...n, read: true } : n))
          )
        }
        onMarkAllRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
        onClearLog={() => setNotifications([])}
        onNavigateModule={setActiveModule}
      />

      {goChordActive && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-[11px] text-slate-200 shadow-xl"
        >
          <span className="font-semibold text-white">Go to:</span>{' '}
          <span className="font-mono text-slate-300">
            O Overview · W Workflows · I Inbox · C CRM · M Marketing · B Billing · S Settings
          </span>
        </div>
      )}
    </div>
    </MotionConfig>
  );
}
