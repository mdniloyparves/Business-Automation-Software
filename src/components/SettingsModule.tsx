import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Database,
  Download,
  Globe,
  MessageSquareMore,
  PlugZap,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Webhook,
  X,
} from 'lucide-react';
import {
  CURRENCY_OPTIONS,
  PRICING_PLANS,
  formatCurrency,
  getCurrencyConfig,
} from '../data/demoData';
import {
  ChatWidgetGenerator,
  type WidgetCaptureResult,
  type WidgetLeadSubmission,
} from './ChatWidgetGenerator';
import type {
  ChatWidgetConfig,
  CurrencyCode,
  DashboardModule,
  IntegrationItem,
  LeadScore,
  Organization,
  SubscriptionPlanId,
  TeamMember,
  WebhookEndpoint,
} from '../types';

interface SettingsModuleProps {
  organization: Organization;
  selectedPlanId: SubscriptionPlanId;
  currency: CurrencyCode;
  onChangeCurrency: (currency: CurrencyCode) => void;
  usageCounts: {
    contacts: number;
    runsThisMonth: number;
    teamSeats: number;
  };
  teamMembers: TeamMember[];
  integrations: IntegrationItem[];
  webhooks: WebhookEndpoint[];
  onSelectPlan: (planId: SubscriptionPlanId) => void;
  onAddTeamMember: (member: TeamMember) => void;
  onUpdateTeamRole: (id: string, role: TeamMember['role']) => void;
  onRemoveTeamMember: (id: string) => void;
  onToggleIntegration: (id: string) => void;
  onAddWebhook: (webhook: WebhookEndpoint) => void;
  onToggleWebhook: (id: string) => void;
  onTestWebhook: (id: string) => void;
  onDeleteWebhook: (id: string) => void;
  onExportBackup: () => void;
  onRestoreDemoData: () => void;
  onClearAllData: () => void;
  widgetConfig: ChatWidgetConfig;
  onUpdateWidgetConfig: (config: ChatWidgetConfig) => void;
  onCaptureWidgetLead: (submission: WidgetLeadSubmission) => WidgetCaptureResult;
  onAppendWidgetAiReply: (
    result: WidgetCaptureResult,
    reply: string,
    leadScore: LeadScore,
    intent: string,
    suggestedAction: string
  ) => void;
  onNavigateModule: (module: DashboardModule) => void;
}

export const SettingsModule: React.FC<SettingsModuleProps> = ({
  organization,
  selectedPlanId,
  currency,
  onChangeCurrency,
  usageCounts,
  teamMembers,
  integrations,
  webhooks,
  onSelectPlan,
  onAddTeamMember,
  onUpdateTeamRole,
  onRemoveTeamMember,
  onToggleIntegration,
  onAddWebhook,
  onToggleWebhook,
  onTestWebhook,
  onDeleteWebhook,
  onExportBackup,
  onRestoreDemoData,
  onClearAllData,
  widgetConfig,
  onUpdateWidgetConfig,
  onCaptureWidgetLead,
  onAppendWidgetAiReply,
  onNavigateModule,
}) => {
  const [activeTab, setActiveTab] = useState<'workspace' | 'team' | 'integrations' | 'widget'>('workspace');
  const [toast, setToast] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  // Invite modal
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<TeamMember['role']>('Agent');

  // Webhook modal
  const [showWebhookModal, setShowWebhookModal] = useState(false);
  const [whName, setWhName] = useState('');
  const [whUrl, setWhUrl] = useState('');
  const [whEvent, setWhEvent] = useState('crm.deal.closed_won');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const currentPlan = PRICING_PLANS.find((p) => p.id === selectedPlanId) ?? PRICING_PLANS[1];
  const contactCap = selectedPlanId === 'starter' ? 1500 : selectedPlanId === 'growth' ? 10000 : null;
  const runCap = selectedPlanId === 'starter' ? 2500 : selectedPlanId === 'growth' ? 30000 : null;
  const seatCap = selectedPlanId === 'starter' ? 3 : selectedPlanId === 'growth' ? 15 : null;

  const pct = (value: number, cap: number | null) =>
    cap === null ? 12 : Math.min(100, Math.round((value / cap) * 100));

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim() || !inviteEmail.trim()) return;
    const initials = inviteName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('');
    onAddTeamMember({
      id: `tm-${Date.now()}`,
      name: inviteName.trim(),
      email: inviteEmail.trim(),
      role: inviteRole,
      status: 'Invited',
      initials: initials || 'TM',
      joinedDate: new Date().toISOString().split('T')[0],
    });
    setInviteName('');
    setInviteEmail('');
    setShowInviteModal(false);
    notify(`Invitation sent to ${inviteEmail.trim()}.`);
  };

  const handleWebhookSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!whName.trim() || !whUrl.trim()) return;
    onAddWebhook({
      id: `wh-${Date.now()}`,
      name: whName.trim(),
      url: whUrl.trim(),
      event: whEvent,
      active: true,
      lastPing: 'Never sent',
    });
    setWhName('');
    setWhUrl('');
    setShowWebhookModal(false);
    notify(`Webhook "${whName.trim()}" added.`);
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation Tabs */}
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('workspace')}
            className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'workspace'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            Workspace & Storage
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('team')}
            className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'team'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Team ({teamMembers.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('integrations')}
            className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'integrations'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PlugZap className="h-3.5 w-3.5" />
            Integrations & Webhooks
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('widget')}
            className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'widget'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquareMore className="h-3.5 w-3.5" />
            AI Chat Widget
          </button>
        </div>

        {activeTab === 'team' && (
          <button
            type="button"
            onClick={() => setShowInviteModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Invite Member
          </button>
        )}

        {activeTab === 'integrations' && (
          <button
            type="button"
            onClick={() => setShowWebhookModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Webhook
          </button>
        )}
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{toast}</span>
        </div>
      )}

      {/* TAB 1: Workspace, Plan Capacity & Local Storage Persistence */}
      {activeTab === 'workspace' && (
        <div className="space-y-6">
          {/* Capacity Usage */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {organization.name} · {currentPlan.name} Plan
                </h2>
                <p className="text-xs text-slate-500">
                  All 6 platform modules are unlocked. Upgrade capacity anytime.
                </p>
              </div>
              <span className="text-xs font-semibold text-emerald-700">All Features Active</span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-3">
              {[
                {
                  label: 'CRM Contacts',
                  used: usageCounts.contacts,
                  limitLabel: contactCap ? contactCap.toLocaleString() : 'Unlimited',
                  percent: pct(usageCounts.contacts, contactCap),
                },
                {
                  label: 'Monthly Automation Runs',
                  used: usageCounts.runsThisMonth,
                  limitLabel: runCap ? runCap.toLocaleString() : 'Unlimited',
                  percent: pct(usageCounts.runsThisMonth, runCap),
                },
                {
                  label: 'Team Seats',
                  used: usageCounts.teamSeats,
                  limitLabel: seatCap ? String(seatCap) : 'Unlimited',
                  percent: pct(usageCounts.teamSeats, seatCap),
                },
              ].map((meter) => (
                <div key={meter.label} className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{meter.label}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {meter.used.toLocaleString()} / {meter.limitLabel}
                    </span>
                  </div>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{ width: `${meter.percent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
              {PRICING_PLANS.map((plan) => {
                const active = plan.id === selectedPlanId;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => {
                      onSelectPlan(plan.id);
                      notify(`Switched workspace plan to ${plan.name}.`);
                    }}
                    className={`flex flex-col items-start rounded-xl border p-4 text-left transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50/50'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="font-display text-sm font-bold text-slate-900">
                        {plan.name}
                      </span>
                      {active && <Check className="h-4 w-4 text-blue-600" />}
                    </div>
                    <p className="mt-1 font-mono text-xs text-slate-700 tabular-nums">
                      {formatCurrency(plan.monthlyPrice, currency)}/mo · {plan.contactsLimit}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{plan.runsLimit}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Currency & Localization */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 font-display text-base font-semibold text-slate-900">
                  <Globe className="h-4 w-4 text-blue-600" />
                  Display Currency
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Dynamically convert all invoice totals, CRM pipeline values, charts, and exports between USD, EUR, GBP, and CAD.
                </p>
              </div>

              <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
                <label htmlFor="workspace-currency-select" className="text-[11px] font-semibold text-slate-700">
                  Active Currency
                </label>
                <select
                  id="workspace-currency-select"
                  value={currency}
                  onChange={(e) => {
                    const next = e.target.value as CurrencyCode;
                    onChangeCurrency(next);
                    const meta = getCurrencyConfig(next);
                    notify(
                      `Currency updated to ${meta.code} (${meta.symbol}). All invoices and CRM values converted.`
                    );
                  }}
                  className="min-w-[230px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none"
                >
                  {CURRENCY_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
              {CURRENCY_OPTIONS.map((opt) => {
                const isSelected = opt.code === currency;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => {
                      if (opt.code === currency) return;
                      onChangeCurrency(opt.code);
                      notify(
                        `Currency updated to ${opt.code} (${opt.symbol}). All invoices and CRM values converted.`
                      );
                    }}
                    className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/60'
                        : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {opt.code}
                      </span>
                      {isSelected && <Check className="h-3.5 w-3.5 text-blue-600" />}
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-600 tabular-nums">
                      $1 USD = {opt.symbol}
                      {opt.rateFromUsd.toFixed(2)}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Local Storage Persistence & Reset Controls */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 className="flex items-center gap-2 font-display text-base font-semibold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Browser Local Storage Persistence
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Workflows, CRM leads, invoices, bookings, social posts, and team changes save automatically in your browser and persist across reloads.
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onExportBackup();
                  notify('Downloaded full JSON backup of workspace data.');
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON Backup
              </button>

              <button
                type="button"
                onClick={() => {
                  onRestoreDemoData();
                  setConfirmClear(false);
                  notify('Workspace restored to full sample demo dataset.');
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset to Demo Data
              </button>

              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-white px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear All Saved Data
                </button>
              ) : (
                <div className="inline-flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5">
                  <span className="text-xs font-medium text-rose-800">Erase everything saved?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllData();
                      setConfirmClear(false);
                      notify('Cleared saved workspace data.');
                    }}
                    className="rounded bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="rounded px-2 py-1 text-xs font-medium text-slate-600 hover:bg-white"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: Team Members */}
      {activeTab === 'team' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="font-display text-sm font-semibold text-slate-900">Team Members & Roles</h2>
            <p className="text-xs text-slate-500">Manage access across shared workflows, inbox, CRM, and billing</p>
          </div>
          <div className="divide-y divide-slate-100">
            {teamMembers.map((member) => (
              <div
                key={member.id}
                className="flex flex-col justify-between gap-3 px-6 py-4 sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {member.avatar ? (
                    <img
                      src={member.avatar}
                      alt={member.name}
                      referrerPolicy="no-referrer"
                      className="h-9 w-9 rounded-full border border-slate-200 object-cover shrink-0"
                    />
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 font-display text-xs font-semibold text-white">
                      {member.initials}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-semibold text-slate-900">
                      {member.name}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {member.email} · {member.status} · Joined {member.joinedDate}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={member.role}
                    onChange={(e) => {
                      onUpdateTeamRole(member.id, e.target.value as TeamMember['role']);
                      notify(`Updated ${member.name}'s role to ${e.target.value}.`);
                    }}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="Owner">Owner</option>
                    <option value="Admin">Admin</option>
                    <option value="Agent">Agent</option>
                  </select>
                  {member.role !== 'Owner' && (
                    <button
                      type="button"
                      onClick={() => onRemoveTeamMember(member.id)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                      aria-label={`Remove ${member.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 3: Integrations & Webhooks */}
      {activeTab === 'integrations' && (
        <div className="space-y-6">
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-6 py-4">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Connected Channel Integrations
              </h2>
              <p className="text-xs text-slate-500">
                Toggle native connectors feeding your AI Inbox, CRM, and Booking Calendar
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {integrations.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 px-6 py-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="font-display text-sm font-semibold text-slate-900">
                      {item.name}
                      <span className="ml-2 font-sans text-xs font-normal text-slate-500">
                        · {item.category}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">{item.description}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {item.connected ? `Connected · Last synced ${item.lastSynced}` : 'Disconnected'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.connected}
                    onClick={() => {
                      onToggleIntegration(item.id);
                      notify(`${item.name} ${item.connected ? 'disconnected' : 'connected'}.`);
                    }}
                    className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      item.connected
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {item.connected ? 'Connected' : 'Connect'}
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-6 py-4">
              <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900">
                <Webhook className="h-4 w-4 text-blue-600" />
                Outbound Webhooks
              </h2>
              <p className="text-xs text-slate-500">
                Deliver JSON payloads whenever deals close, workflows fire, or invoices are paid
              </p>
            </div>
            {webhooks.length === 0 ? (
              <p className="px-6 py-8 text-center text-xs text-slate-500">
                No webhooks configured yet. Click Add Webhook above.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {webhooks.map((wh) => (
                  <div
                    key={wh.id}
                    className="flex flex-col justify-between gap-3 px-6 py-4 lg:flex-row lg:items-center"
                  >
                    <div className="min-w-0">
                      <p className="font-display text-sm font-semibold text-slate-900">
                        {wh.name}{' '}
                        <span className="font-mono text-[11px] font-normal text-blue-700">
                          · {wh.event}
                        </span>
                      </p>
                      <p className="mt-0.5 truncate font-mono text-xs text-slate-500">{wh.url}</p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {wh.active ? 'Active' : 'Paused'} · Last ping: {wh.lastPing || 'Never'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onTestWebhook(wh.id);
                          notify(`Sent test ping to ${wh.name} (200 OK).`);
                        }}
                        className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap"
                      >
                        Send Test Ping
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleWebhook(wh.id)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        {wh.active ? 'Pause' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteWebhook(wh.id)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                        aria-label={`Delete ${wh.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: AI Chat Widget Generator */}
      {activeTab === 'widget' && (
        <ChatWidgetGenerator
          organizationName={organization.name}
          config={widgetConfig}
          onChangeConfig={onUpdateWidgetConfig}
          onCaptureWidgetLead={onCaptureWidgetLead}
          onAppendWidgetAiReply={onAppendWidgetAiReply}
          onNavigateModule={onNavigateModule}
        />
      )}

      {/* Invite Member Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setShowInviteModal(false)} />
          <form
            onSubmit={handleInviteSubmit}
            className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-display text-base font-bold text-slate-900">Invite Team Member</h2>
              <button type="button" onClick={() => setShowInviteModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Full Name</label>
                <input
                  required
                  type="text"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Alex Kim"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Work Email</label>
                <input
                  required
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="alex@company.com"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Role</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as TeamMember['role'])}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                >
                  <option value="Agent">Agent</option>
                  <option value="Admin">Admin</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowInviteModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
                Send Invite
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Webhook Modal */}
      {showWebhookModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setShowWebhookModal(false)} />
          <form
            onSubmit={handleWebhookSubmit}
            className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-display text-base font-bold text-slate-900">Add Outbound Webhook</h2>
              <button type="button" onClick={() => setShowWebhookModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Label</label>
                <input
                  required
                  type="text"
                  value={whName}
                  onChange={(e) => setWhName(e.target.value)}
                  placeholder="Slack Deal Alert"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Endpoint URL</label>
                <input
                  required
                  type="url"
                  value={whUrl}
                  onChange={(e) => setWhUrl(e.target.value)}
                  placeholder="https://example.com/webhooks/events"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Trigger Event</label>
                <select
                  value={whEvent}
                  onChange={(e) => setWhEvent(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs focus:border-blue-500 focus:outline-none"
                >
                  <option value="crm.deal.closed_won">crm.deal.closed_won</option>
                  <option value="crm.lead.created">crm.lead.created</option>
                  <option value="billing.invoice.paid">billing.invoice.paid</option>
                  <option value="workflow.run.completed">workflow.run.completed</option>
                  <option value="booking.meeting.confirmed">booking.meeting.confirmed</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowWebhookModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
                Save Webhook
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
