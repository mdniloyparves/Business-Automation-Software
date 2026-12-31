import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  History,
  Play,
  Plus,
  Trash2,
  Webhook,
  X,
  Zap,
} from 'lucide-react';
import { formatCurrency } from '../data/demoData';
import { convertToUsd, getCurrencyConfig, roundCurrencyInput } from '../utils/currency';
import type {
  CrmLead,
  CurrencyCode,
  LeadScore,
  LeadScoringRule,
  ScoringConditionOperator,
  ScoringEventLog,
  ScoringTemperatureAction,
} from '../types';

const EVENT_PRESETS: Record<string, { label: string; samplePayload: Record<string, unknown> }> = {
  'demo.booked': {
    label: 'demo.booked',
    samplePayload: { source: 'Zoom Scheduler', duration_minutes: 30, plan_interest: 'Growth' },
  },
  'pricing.viewed': {
    label: 'pricing.viewed',
    samplePayload: { visits: 4, page: '/pricing', tier_hovered: 'Agency' },
  },
  'email.replied': {
    label: 'email.replied',
    samplePayload: { sentiment: 'positive', campaign: 'Q4 Outreach', replies: 1 },
  },
  'plan.upgraded': {
    label: 'plan.upgraded',
    samplePayload: { plan: 'Agency', seats: 12, billing: 'annual' },
  },
  'checkout.abandoned': {
    label: 'checkout.abandoned',
    samplePayload: { amount: 249, items: 2 },
  },
  'inactivity.14d': {
    label: 'inactivity.14d',
    samplePayload: { days_idle: 14 },
  },
  'website.form_submitted': {
    label: 'website.form_submitted',
    samplePayload: { form: 'Enterprise Quote', budget: 4500 },
  },
};

const ACTION_LABELS: Record<ScoringTemperatureAction, string> = {
  set_hot: 'Set Hot',
  set_warm: 'Set Warm',
  set_cold: 'Set Cold',
  promote: 'Promote (+1 tier)',
  demote: 'Demote (-1 tier)',
  unchanged: 'Keep Score',
};

const OPERATOR_LABELS: Record<ScoringConditionOperator, string> = {
  gte: '≥',
  lte: '≤',
  equals: '=',
  contains: 'contains',
};

export function applyScoreAction(current: LeadScore, action: ScoringTemperatureAction): LeadScore {
  const order: LeadScore[] = ['Cold', 'Warm', 'Hot'];
  const idx = order.indexOf(current);
  switch (action) {
    case 'set_hot':
      return 'Hot';
    case 'set_warm':
      return 'Warm';
    case 'set_cold':
      return 'Cold';
    case 'promote':
      return order[Math.min(order.length - 1, idx + 1)];
    case 'demote':
      return order[Math.max(0, idx - 1)];
    case 'unchanged':
    default:
      return current;
  }
}

export function ruleMatchesPayload(
  rule: LeadScoringRule,
  eventType: string,
  payload: Record<string, unknown>
): boolean {
  if (!rule.active) return false;
  if (rule.eventType.trim().toLowerCase() !== eventType.trim().toLowerCase()) return false;
  const field = rule.conditionField.trim();
  const target = rule.conditionValue.trim();
  if (!field || !target) return true;

  const rawValue = payload[field];
  if (rawValue === undefined || rawValue === null) return false;

  const numActual = Number(rawValue);
  const numTarget = Number(target);
  const bothNumeric = Number.isFinite(numActual) && Number.isFinite(numTarget);

  switch (rule.conditionOperator) {
    case 'gte':
      return bothNumeric ? numActual >= numTarget : false;
    case 'lte':
      return bothNumeric ? numActual <= numTarget : false;
    case 'contains':
      return String(rawValue).toLowerCase().includes(target.toLowerCase());
    case 'equals':
    default:
      return String(rawValue).toLowerCase() === target.toLowerCase();
  }
}

interface CrmScoringRulesModalProps {
  currency?: CurrencyCode;
  leads: CrmLead[];
  rules: LeadScoringRule[];
  logs: ScoringEventLog[];
  onClose: () => void;
  onAddRule: (rule: LeadScoringRule) => void;
  onToggleRule: (id: string) => void;
  onDeleteRule: (id: string) => void;
  onDispatchWebhookEvent: (
    leadId: string,
    eventType: string,
    payload: Record<string, unknown>
  ) => { matchedRules: string[]; nextScore: LeadScore; nextValue: number; previousScore: LeadScore; previousValue: number } | null;
}

export const CrmScoringRulesModal: React.FC<CrmScoringRulesModalProps> = ({
  currency = 'USD',
  leads,
  rules,
  logs,
  onClose,
  onAddRule,
  onToggleRule,
  onDeleteRule,
  onDispatchWebhookEvent,
}) => {
  const currencyMeta = getCurrencyConfig(currency);
  const [activeTab, setActiveTab] = useState<'rules' | 'simulate' | 'logs'>('rules');
  const [showNewRuleForm, setShowNewRuleForm] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // New rule builder state
  const [ruleName, setRuleName] = useState('');
  const [ruleEvent, setRuleEvent] = useState('pricing.viewed');
  const [ruleField, setRuleField] = useState('visits');
  const [ruleOperator, setRuleOperator] = useState<ScoringConditionOperator>('gte');
  const [ruleCondValue, setRuleCondValue] = useState('3');
  const [ruleAction, setRuleAction] = useState<ScoringTemperatureAction>('set_hot');
  const [ruleValueDelta, setRuleValueDelta] = useState('250');

  // Webhook simulator state
  const [simLeadId, setSimLeadId] = useState<string>(leads[0]?.id ?? '');
  const [simEvent, setSimEvent] = useState<string>('pricing.viewed');
  const [simPayloadText, setSimPayloadText] = useState<string>(
    JSON.stringify(EVENT_PRESETS['pricing.viewed'].samplePayload, null, 2)
  );
  const [simError, setSimError] = useState<string | null>(null);
  const [simResult, setSimResult] = useState<string | null>(null);

  const webhookUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://app.businessautomation.example';
    return `${origin}/api/webhooks/lead-scoring`;
  }, []);

  const activeRuleCount = rules.filter((r) => r.active).length;

  const handleCopyWebhookUrl = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
    }
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim() || !ruleEvent.trim()) return;
    const newRule: LeadScoringRule = {
      id: `rule-${Date.now()}`,
      name: ruleName.trim(),
      eventType: ruleEvent.trim(),
      active: true,
      conditionField: ruleField.trim(),
      conditionOperator: ruleOperator,
      conditionValue: ruleCondValue.trim(),
      scoreAction: ruleAction,
      valueDelta: roundCurrencyInput(convertToUsd(Number(ruleValueDelta) || 0, currency), 2),
      matchesCount: 0,
      lastTriggered: 'Never',
    };
    onAddRule(newRule);
    setRuleName('');
    setRuleField('');
    setRuleCondValue('');
    setRuleValueDelta('200');
    setShowNewRuleForm(false);
  };

  const handleSelectSimEvent = (ev: string) => {
    setSimEvent(ev);
    const preset = EVENT_PRESETS[ev];
    if (preset) {
      setSimPayloadText(JSON.stringify(preset.samplePayload, null, 2));
    }
    setSimError(null);
    setSimResult(null);
  };

  const handleDispatchSimulation = (e: React.FormEvent) => {
    e.preventDefault();
    setSimError(null);
    setSimResult(null);

    if (!simLeadId) {
      setSimError('Select a CRM lead to evaluate incoming webhook events against.');
      return;
    }

    let parsedPayload: Record<string, unknown>;
    try {
      const parsed = JSON.parse(simPayloadText || '{}');
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('Payload must be a JSON object.');
      }
      parsedPayload = parsed as Record<string, unknown>;
    } catch (err) {
      setSimError(err instanceof Error ? err.message : 'Invalid JSON payload.');
      return;
    }

    const outcome = onDispatchWebhookEvent(simLeadId, simEvent, parsedPayload);
    const lead = leads.find((l) => l.id === simLeadId);
    if (!outcome || outcome.matchedRules.length === 0) {
      setSimResult(
        `No active rules matched "${simEvent}" with this payload. Lead "${lead?.name ?? ''}" was unchanged.`
      );
      return;
    }

    const delta = outcome.nextValue - outcome.previousValue;
    const deltaLabel = delta >= 0 ? `+${formatCurrency(delta)}` : `-${formatCurrency(Math.abs(delta))}`;
    setSimResult(
      `Matched ${outcome.matchedRules.length} rule${outcome.matchedRules.length > 1 ? 's' : ''} (${outcome.matchedRules.join(', ')}). Updated ${lead?.name ?? 'lead'}: ${outcome.previousScore} → ${outcome.nextScore} · ${formatCurrency(outcome.previousValue)} → ${formatCurrency(outcome.nextValue)} (${deltaLabel}).`
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
              <Zap className="h-4 w-4 text-blue-600" />
              Automated Lead Scoring Rule Engine
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Adjust lead temperature (Hot / Warm / Cold) and deal value automatically from incoming webhook events.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close scoring rules"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-navigation Tabs + Inbound Endpoint Hint */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-3">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('rules')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'rules'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              Rules ({activeRuleCount} active)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('simulate')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'simulate'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Webhook className="h-3.5 w-3.5" />
              Test Webhook
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'logs'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Event Log ({logs.length})
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopyWebhookUrl}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-600 hover:bg-slate-50"
          >
            {copiedUrl ? (
              <Check className="h-3 w-3 text-emerald-600" />
            ) : (
              <Copy className="h-3 w-3 text-slate-400" />
            )}
            {copiedUrl ? 'Copied Webhook URL' : 'Copy Webhook Endpoint'}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* TAB 1: Rules */}
          {activeTab === 'rules' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-600">
                  Rules execute top-to-bottom whenever a matching webhook event arrives.
                </p>
                <button
                  type="button"
                  onClick={() => setShowNewRuleForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {showNewRuleForm ? 'Cancel' : 'New Scoring Rule'}
                </button>
              </div>

              {showNewRuleForm && (
                <form
                  onSubmit={handleCreateRule}
                  className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        Rule Name
                      </label>
                      <input
                        required
                        type="text"
                        value={ruleName}
                        onChange={(e) => setRuleName(e.target.value)}
                        placeholder="e.g., High-Value Checkout Abandon"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        Webhook Event Type
                      </label>
                      <select
                        value={ruleEvent}
                        onChange={(e) => setRuleEvent(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs focus:border-blue-500 focus:outline-none"
                      >
                        {Object.keys(EVENT_PRESETS).map((ev) => (
                          <option key={ev} value={ev}>
                            {ev}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        Payload Field (optional)
                      </label>
                      <input
                        type="text"
                        value={ruleField}
                        onChange={(e) => setRuleField(e.target.value)}
                        placeholder="e.g., visits or amount"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        Operator
                      </label>
                      <select
                        value={ruleOperator}
                        onChange={(e) =>
                          setRuleOperator(e.target.value as ScoringConditionOperator)
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                      >
                        <option value="gte">Greater or equal (≥)</option>
                        <option value="lte">Less or equal (≤)</option>
                        <option value="equals">Equals (=)</option>
                        <option value="contains">Contains</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        Threshold Value
                      </label>
                      <input
                        type="text"
                        value={ruleCondValue}
                        onChange={(e) => setRuleCondValue(e.target.value)}
                        placeholder="e.g., 3 or Agency"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        Lead Temperature Action
                      </label>
                      <select
                        value={ruleAction}
                        onChange={(e) => setRuleAction(e.target.value as ScoringTemperatureAction)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                      >
                        <option value="set_hot">Set to Hot</option>
                        <option value="set_warm">Set to Warm</option>
                        <option value="set_cold">Set to Cold</option>
                        <option value="promote">Promote (+1 tier)</option>
                        <option value="demote">Demote (-1 tier)</option>
                        <option value="unchanged">Keep current score</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        Deal Value Adjustment ({currencyMeta.code}, use negative to deduct)
                      </label>
                      <input
                        type="number"
                        value={ruleValueDelta}
                        onChange={(e) => setRuleValueDelta(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs tabular-nums focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Save Scoring Rule
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-2.5">
                {rules.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-xs text-slate-500">
                    No scoring rules yet. Click New Scoring Rule above to automate lead adjustments.
                  </p>
                ) : (
                  rules.map((rule) => {
                    const deltaPositive = rule.valueDelta >= 0;
                    const condText =
                      rule.conditionField && rule.conditionValue
                        ? `and ${rule.conditionField} ${OPERATOR_LABELS[rule.conditionOperator]} ${rule.conditionValue}`
                        : '(any payload)';
                    return (
                      <div
                        key={rule.id}
                        className={`flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
                          rule.active
                            ? 'border-slate-200 bg-white'
                            : 'border-slate-200 bg-slate-50/70 opacity-75'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-display text-sm font-semibold text-slate-900">
                              {rule.name}
                            </p>
                            <span className="font-mono text-[11px] font-medium text-blue-700">
                              {rule.eventType}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600">
                            When <code className="font-mono text-slate-800">{rule.eventType}</code>{' '}
                            <span className="text-slate-500">{condText}</span>
                            <ArrowRight className="mx-1.5 inline h-3 w-3 text-slate-400" />
                            <strong className="text-slate-900">
                              {ACTION_LABELS[rule.scoreAction]}
                            </strong>
                            {' · '}
                            <strong
                              className={`font-mono tabular-nums ${
                                rule.valueDelta === 0
                                  ? 'text-slate-600'
                                  : deltaPositive
                                    ? 'text-emerald-700'
                                    : 'text-rose-700'
                              }`}
                            >
                              {rule.valueDelta === 0
                                ? formatCurrency(0, currency)
                                : deltaPositive
                                  ? `+${formatCurrency(rule.valueDelta, currency)}`
                                  : `-${formatCurrency(Math.abs(rule.valueDelta), currency)}`}
                            </strong>
                          </p>
                          <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {rule.matchesCount} matches · Last triggered: {rule.lastTriggered || 'Never'}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={rule.active}
                            aria-label={`Toggle ${rule.name}`}
                            onClick={() => onToggleRule(rule.id)}
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                              rule.active ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                                rule.active ? 'translate-x-[18px]' : 'translate-x-[3px]'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRule(rule.id)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            aria-label={`Delete ${rule.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}

          {/* TAB 2: Simulate Incoming Webhook Event */}
          {activeTab === 'simulate' && (
            <form onSubmit={handleDispatchSimulation} className="space-y-4">
              <p className="text-xs text-slate-600">
                Fire a real test webhook event against any CRM lead to see your active scoring rules automatically adjust temperature and deal value in the pipeline.
              </p>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Target CRM Lead
                  </label>
                  <select
                    value={simLeadId}
                    onChange={(e) => setSimLeadId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                  >
                    {leads.length === 0 ? (
                      <option value="">No leads available</option>
                    ) : (
                      leads.map((lead) => (
                        <option key={lead.id} value={lead.id}>
                          {lead.name} · {lead.company} ({lead.score} · {formatCurrency(lead.value)})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Webhook Event Type
                  </label>
                  <select
                    value={simEvent}
                    onChange={(e) => handleSelectSimEvent(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                  >
                    {Object.keys(EVENT_PRESETS).map((ev) => (
                      <option key={ev} value={ev}>
                        {ev}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Incoming JSON Payload
                </label>
                <textarea
                  rows={6}
                  value={simPayloadText}
                  onChange={(e) => setSimPayloadText(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              {simError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{simError}</span>
                </div>
              )}

              {simResult && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{simResult}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={leads.length === 0}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  Dispatch Webhook Event
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: Execution Log */}
          {activeTab === 'logs' && (
            <div>
              {logs.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-xs text-slate-500">
                  No scoring events recorded yet. Run a test event in the Test Webhook tab.
                </p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <tr>
                        <th className="px-4 py-2.5">Lead</th>
                        <th className="px-4 py-2.5">Event / Rule</th>
                        <th className="px-4 py-2.5">Temperature</th>
                        <th className="px-4 py-2.5 text-right">Value Shift</th>
                        <th className="px-4 py-2.5 text-right">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {logs.map((entry) => {
                        const diff = entry.nextValue - entry.previousValue;
                        return (
                          <tr key={entry.id}>
                            <td className="px-4 py-2.5">
                              <p className="font-semibold text-slate-900">{entry.leadName}</p>
                              <p className="text-[11px] text-slate-500">{entry.leadCompany}</p>
                            </td>
                            <td className="px-4 py-2.5">
                              <p className="font-mono text-[11px] font-medium text-blue-700">
                                {entry.eventType}
                              </p>
                              <p className="text-[11px] text-slate-500">{entry.ruleName}</p>
                            </td>
                            <td className="px-4 py-2.5 font-medium text-slate-800">
                              {entry.previousScore} → {entry.nextScore}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                              <span
                                className={
                                  diff >= 0 ? 'font-semibold text-emerald-700' : 'font-semibold text-rose-700'
                                }
                              >
                                {diff >= 0 ? `+${formatCurrency(diff)}` : `-${formatCurrency(Math.abs(diff))}`}
                              </span>
                              <span className="block text-[10px] text-slate-400">
                                {formatCurrency(entry.nextValue)}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right text-[11px] text-slate-500">
                              {entry.timestamp}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
