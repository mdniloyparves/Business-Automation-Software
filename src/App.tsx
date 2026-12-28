import { useCallback, useEffect, useMemo, useState } from 'react';
import { BillingBookingsModule } from './components/BillingBookingsModule';
import { CommandPalette } from './components/CommandPalette';
import { CrmModule } from './components/CrmModule';
import { Header } from './components/Header';
import { InboxModule } from './components/InboxModule';
import { LandingPage } from './components/LandingPage';
import { MarketingModule } from './components/MarketingModule';
import { OverviewModule } from './components/OverviewModule';
import { SettingsModule } from './components/SettingsModule';
import { Sidebar } from './components/Sidebar';
import { WorkflowBuilderModule } from './components/WorkflowBuilderModule';
import {
  DEMO_ACTIVITIES,
  DEMO_APPOINTMENTS,
  DEMO_CONVERSATIONS,
  DEMO_INTEGRATIONS,
  DEMO_INVOICES,
  DEMO_LEADS,
  DEMO_NOTIFICATIONS,
  DEMO_SOCIAL_POSTS,
  DEMO_TEAM_MEMBERS,
  DEMO_WEBHOOKS,
  DEMO_WORKFLOWS,
  ORGANIZATIONS,
  computeInvoiceTotal,
  formatCurrency,
} from './data/demoData';
import type {
  ActivityEvent,
  AppViewMode,
  Appointment,
  AppointmentStatus,
  CrmLead,
  DashboardModule,
  InboxConversation,
  IntegrationItem,
  Invoice,
  InvoiceStatus,
  LeadScore,
  LeadStage,
  NotificationItem,
  SocialPost,
  SubscriptionPlanId,
  TeamMember,
  WebhookEndpoint,
  Workflow,
} from './types';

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
    };
  } catch {
    return null;
  }
}

export default function App() {
  const initialPersisted = useMemo(() => loadPersistedState(), []);

  const [viewMode, setViewMode] = useState<AppViewMode>('dashboard');
  const [activeModule, setActiveModule] = useState<DashboardModule>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [openAiWorkflowModal, setOpenAiWorkflowModal] = useState(false);

  const [currentOrgId, setCurrentOrgId] = useState<string>(
    initialPersisted?.currentOrgId ?? ORGANIZATIONS[0].id
  );
  const [selectedPlanId, setSelectedPlanId] = useState<SubscriptionPlanId>(
    initialPersisted?.selectedPlanId ?? ORGANIZATIONS[0].planId
  );
  const [demoMode, setDemoMode] = useState<boolean>(initialPersisted?.demoMode ?? true);

  const [workflows, setWorkflows] = useState<Workflow[]>(
    () => initialPersisted?.workflows ?? DEMO_WORKFLOWS
  );
  const [conversations, setConversations] = useState<InboxConversation[]>(
    () => initialPersisted?.conversations ?? DEMO_CONVERSATIONS
  );
  const [leads, setLeads] = useState<CrmLead[]>(() => initialPersisted?.leads ?? DEMO_LEADS);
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
  ]);

  // Global keyboard shortcut for Command Palette (Cmd+K / Ctrl+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const currentOrg = useMemo(
    () => ORGANIZATIONS.find((o) => o.id === currentOrgId) ?? ORGANIZATIONS[0],
    [currentOrgId]
  );

  useEffect(() => {
    document.title =
      viewMode === 'landing'
        ? 'Business Automation Software — All-in-One SaaS Platform'
        : 'Business Automation Software';
  }, [viewMode]);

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
        outcome,
      };
      setActivities((prev) => [event, ...prev].slice(0, 30));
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
      workflows,
      leads,
      conversations,
      socialPosts,
      invoices,
      appointments,
      teamMembers,
      integrations,
      webhooks,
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

  // --- Inbox Handlers ---
  const handleUpdateConversation = (updated: InboxConversation) => {
    setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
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

  // --- CRM Handlers ---
  const handleAddLead = (lead: CrmLead) => {
    setLeads((prev) => [lead, ...prev]);
    appendActivity(
      'CRM',
      `Captured new lead: ${lead.name}`,
      `${lead.company} · ${formatCurrency(lead.value)} · ${lead.score} score.`,
      'Success'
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
    }
  };

  const handleDeleteLead = (leadId: string) => {
    const target = leads.find((l) => l.id === leadId);
    setLeads((prev) => prev.filter((l) => l.id !== leadId));
    if (target) {
      appendActivity('CRM', `Removed lead ${target.name}`, target.company, 'Updated');
    }
  };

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
  };

  const handleUpdateInvoiceStatus = (id: string, status: InvoiceStatus) => {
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
  };

  const handleSendPaymentReminder = (id: string) => {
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

  if (viewMode === 'landing') {
    return (
      <LandingPage
        selectedPlanId={selectedPlanId}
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
      />
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        activeModule={activeModule}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        organization={currentOrg}
        counts={sidebarCounts}
        onSelectModule={setActiveModule}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSwitchToLanding={() => setViewMode('landing')}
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
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6">
          {activeModule === 'overview' && (
            <OverviewModule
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
              onUpdateConversation={handleUpdateConversation}
              onSyncLeadScore={handleSyncLeadScore}
              onLogAiActivity={(title, detail) =>
                appendActivity('AI Inbox', title, detail, 'AI Reply')
              }
            />
          )}

          {activeModule === 'crm' && (
            <CrmModule
              organizationName={currentOrg.name}
              leads={leads}
              onAddLead={handleAddLead}
              onBulkAddLeads={handleBulkAddLeads}
              onUpdateLead={handleUpdateLead}
              onMoveLeadStage={handleMoveLeadStage}
              onDeleteLead={handleDeleteLead}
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
              onUpdatePostStatus={handleUpdateSocialPostStatus}
              onDeletePost={handleDeleteSocialPost}
            />
          )}

          {activeModule === 'billing' && (
            <BillingBookingsModule
              organizationName={currentOrg.name}
              organizationEmail={currentOrg.ownerEmail}
              invoices={invoices}
              appointments={appointments}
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
            />
          )}
        </main>
      </div>

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        workflows={workflows}
        leads={leads}
        conversations={conversations}
        invoices={invoices}
        onNavigateModule={setActiveModule}
        onOpenAiWorkflowBuilder={() => {
          setActiveModule('workflows');
          setOpenAiWorkflowModal(true);
        }}
        onSwitchToLanding={() => setViewMode('landing')}
        onToggleDemoMode={handleToggleDemoMode}
        demoMode={demoMode}
      />
    </div>
  );
}
