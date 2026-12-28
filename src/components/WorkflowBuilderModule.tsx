import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  CheckCircle2,
  GitBranch,
  Layers,
  Loader2,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { WORKFLOW_TEMPLATES, formatCurrency } from '../data/demoData';
import { WorkflowAnalyticsModal } from './WorkflowAnalyticsModal';
import type {
  Workflow,
  WorkflowNodeType,
  WorkflowStep,
  WorkflowTemplate,
} from '../types';

interface WorkflowBuilderModuleProps {
  organizationName?: string;
  workflows: Workflow[];
  initialOpenAiModal?: boolean;
  onResetAiModal?: () => void;
  onToggleWorkflow: (id: string) => void;
  onAddWorkflow: (workflow: Workflow) => void;
  onUpdateWorkflow: (workflow: Workflow) => void;
  onDeleteWorkflow: (id: string) => void;
  onRunTestWorkflow: (id: string) => void;
}

interface SelectedStepRef {
  stepId: string;
  parentConditionId?: string;
  branch?: 'yesBranch' | 'noBranch';
}

const NODE_STYLE: Record<WorkflowNodeType, { label: string; badge: string; border: string; iconBg: string }> = {
  trigger: {
    label: 'Trigger',
    badge: 'text-blue-700',
    border: 'border-blue-200',
    iconBg: 'bg-blue-600 text-white',
  },
  condition: {
    label: 'Condition',
    badge: 'text-amber-700',
    border: 'border-amber-200',
    iconBg: 'bg-amber-500 text-white',
  },
  action: {
    label: 'Action',
    badge: 'text-emerald-700',
    border: 'border-emerald-200',
    iconBg: 'bg-emerald-600 text-white',
  },
};

const AI_WORKFLOW_EXAMPLES = [
  'When a new lead submits our form and deal budget is over $3,000, send an instant WhatsApp welcome and alert sales; otherwise send an email nurture guide.',
  'When an invoice is overdue by 7 days and reminders sent is less than 3, send a polite WhatsApp reminder; otherwise flag it for account review.',
  'When a client books a discovery call and selects Video Call, attach a Zoom link and queue SMS reminders; otherwise email office directions.',
];

function cloneStepsWithPrefix(steps: WorkflowStep[], prefix: string): WorkflowStep[] {
  return steps.map((step, idx) => ({
    ...step,
    id: `${prefix}-s${idx + 1}`,
    yesBranch: step.yesBranch ? cloneStepsWithPrefix(step.yesBranch, `${prefix}-s${idx + 1}-y`) : undefined,
    noBranch: step.noBranch ? cloneStepsWithPrefix(step.noBranch, `${prefix}-s${idx + 1}-n`) : undefined,
  }));
}

function countAllSteps(steps: WorkflowStep[]): number {
  return steps.reduce(
    (acc, step) =>
      acc +
      1 +
      (step.yesBranch ? step.yesBranch.length : 0) +
      (step.noBranch ? step.noBranch.length : 0),
    0
  );
}

export const WorkflowBuilderModule: React.FC<WorkflowBuilderModuleProps> = ({
  organizationName = 'Business Automation Software',
  workflows,
  initialOpenAiModal = false,
  onResetAiModal,
  onToggleWorkflow,
  onAddWorkflow,
  onUpdateWorkflow,
  onDeleteWorkflow,
  onRunTestWorkflow,
}) => {
  const [selectedId, setSelectedId] = useState<string>(workflows[0]?.id ?? '');
  const [selectedRef, setSelectedRef] = useState<SelectedStepRef | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [testFeedback, setTestFeedback] = useState<string | null>(null);
  const [showTemplates, setShowTemplates] = useState(workflows.length === 0);
  const [analyticsWorkflowId, setAnalyticsWorkflowId] = useState<string | null>(null);

  // AI Workflow Builder Modal state
  const [showAiModal, setShowAiModal] = useState(initialOpenAiModal);
  const [aiPrompt, setAiPrompt] = useState('');
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  React.useEffect(() => {
    if (initialOpenAiModal) {
      setShowAiModal(true);
      onResetAiModal?.();
    }
  }, [initialOpenAiModal, onResetAiModal]);

  const activeWorkflow = useMemo(
    () => workflows.find((w) => w.id === selectedId) ?? workflows[0] ?? null,
    [workflows, selectedId]
  );

  const analyticsWorkflow = useMemo(
    () => (analyticsWorkflowId ? workflows.find((w) => w.id === analyticsWorkflowId) ?? null : null),
    [workflows, analyticsWorkflowId]
  );

  const filteredWorkflows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return workflows;
    return workflows.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.category.toLowerCase().includes(q) ||
        w.description.toLowerCase().includes(q)
    );
  }, [workflows, searchQuery]);

  const activeStep = useMemo(() => {
    if (!activeWorkflow || !selectedRef) return null;
    if (selectedRef.parentConditionId && selectedRef.branch) {
      const parent = activeWorkflow.steps.find((s) => s.id === selectedRef.parentConditionId);
      const list = parent?.[selectedRef.branch] ?? [];
      return list.find((s) => s.id === selectedRef.stepId) ?? null;
    }
    return activeWorkflow.steps.find((s) => s.id === selectedRef.stepId) ?? null;
  }, [activeWorkflow, selectedRef]);

  const handleUseTemplate = (tpl: WorkflowTemplate) => {
    const newId = `wf-${Date.now()}`;
    const newWorkflow: Workflow = {
      id: newId,
      name: tpl.name,
      category: tpl.category,
      description: tpl.description,
      active: true,
      runsThisMonth: 1,
      hoursSavedPerRun: tpl.hoursSavedPerRun,
      revenueImpact: tpl.estimatedRevenueImpact,
      lastRun: 'Just created',
      steps: cloneStepsWithPrefix(tpl.steps, newId),
    };
    onAddWorkflow(newWorkflow);
    setSelectedId(newId);
    setSelectedRef(null);
    setShowTemplates(false);
    setTestFeedback(`Template "${tpl.name}" activated and added to your workspace.`);
    setTimeout(() => setTestFeedback(null), 3500);
  };

  const handleCreateBlank = () => {
    const newId = `wf-${Date.now()}`;
    const blank: Workflow = {
      id: newId,
      name: 'New Custom Automation',
      category: 'Operations',
      description: 'Describe how this workflow moves data between your modules.',
      active: false,
      runsThisMonth: 0,
      hoursSavedPerRun: 0.2,
      revenueImpact: 1200,
      lastRun: 'Not run yet',
      steps: [
        {
          id: `${newId}-s1`,
          type: 'trigger',
          category: 'Webhook / Form',
          title: 'When a new record is submitted',
          description: 'Starts the automation immediately upon receipt.',
          configSummary: 'Source: Website Form',
        },
        {
          id: `${newId}-s2`,
          type: 'condition',
          category: 'Rule Filter',
          title: 'Is deal qualified?',
          description: 'Splits execution into Yes and No branches.',
          configSummary: 'If email is valid AND budget > $1,000',
          yesBranch: [
            {
              id: `${newId}-s2-y1`,
              type: 'action',
              category: 'WhatsApp',
              title: 'Send priority welcome message',
              description: 'Notifies prospect immediately with booking link.',
              configSummary: 'Delay: Instant',
            },
          ],
          noBranch: [
            {
              id: `${newId}-s2-n1`,
              type: 'action',
              category: 'Email',
              title: 'Add to email nurture sequence',
              description: 'Shares overview materials for later follow-up.',
              configSummary: 'Delay: 15 mins',
            },
          ],
        },
      ],
    };
    onAddWorkflow(blank);
    setSelectedId(newId);
    setSelectedRef({ stepId: `${newId}-s1` });
    setShowTemplates(false);
  };

  const handleGenerateWithAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setIsGeneratingAi(true);
    setAiError(null);
    try {
      const response = await fetch('/api/ai/generate-workflow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt.trim(), organizationName }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Server error (${response.status})`);
      }

      const generated = data.workflow;
      const newId = `wf-ai-${Date.now()}`;
      const rawSteps = Array.isArray(generated.steps) ? generated.steps : [];
      const newWorkflow: Workflow = {
        id: newId,
        name: generated.name || 'AI Generated Workflow',
        category: generated.category || 'Operations',
        description: generated.description || aiPrompt.trim(),
        active: true,
        runsThisMonth: 0,
        hoursSavedPerRun: Number(generated.hoursSavedPerRun) || 0.2,
        revenueImpact: Math.round(Number(generated.estimatedRevenueImpact) || 2500),
        lastRun: 'Generated with AI',
        steps: cloneStepsWithPrefix(
          rawSteps.map((s: WorkflowStep) => ({
            type: s.type || 'action',
            category: s.category || 'Automation',
            title: s.title || 'Workflow Step',
            description: s.description || '',
            configSummary: s.configSummary || 'Configured by AI',
            yesBranch: Array.isArray(s.yesBranch) ? s.yesBranch : undefined,
            noBranch: Array.isArray(s.noBranch) ? s.noBranch : undefined,
          })),
          newId
        ),
      };

      onAddWorkflow(newWorkflow);
      setSelectedId(newId);
      setSelectedRef(null);
      setShowAiModal(false);
      setShowTemplates(false);
      setAiPrompt('');
      setTestFeedback(`Gemini AI built "${newWorkflow.name}" with ${countAllSteps(newWorkflow.steps)} steps.`);
      setTimeout(() => setTestFeedback(null), 4000);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate workflow with Gemini AI.');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleAddStep = (type: WorkflowNodeType) => {
    if (!activeWorkflow) return;
    const newStep: WorkflowStep = {
      id: `step-${Date.now()}`,
      type,
      category: type === 'condition' ? 'Filter Rule' : type === 'action' ? 'Automation Step' : 'Event Source',
      title:
        type === 'condition'
          ? 'New Condition Branch'
          : type === 'action'
            ? 'Send Email / SMS Action'
            : 'New Trigger Event',
      description: 'Click to customize rules and delivery settings.',
      configSummary: type === 'condition' ? 'If field matches value' : 'Delay: Instant',
      ...(type === 'condition' ? { yesBranch: [], noBranch: [] } : {}),
    };
    onUpdateWorkflow({ ...activeWorkflow, steps: [...activeWorkflow.steps, newStep] });
    setSelectedRef({ stepId: newStep.id });
  };

  const handleAddBranchStep = (conditionId: string, branch: 'yesBranch' | 'noBranch') => {
    if (!activeWorkflow) return;
    const newBranchStep: WorkflowStep = {
      id: `bstep-${Date.now()}`,
      type: 'action',
      category: branch === 'yesBranch' ? 'Yes Action' : 'No Action',
      title: branch === 'yesBranch' ? 'Execute Matched Action' : 'Send Fallback Nurture',
      description:
        branch === 'yesBranch'
          ? 'Runs when the condition evaluates to Yes.'
          : 'Runs when the condition evaluates to No.',
      configSummary: 'Channel: Email / WhatsApp · Instant',
    };
    onUpdateWorkflow({
      ...activeWorkflow,
      steps: activeWorkflow.steps.map((s) =>
        s.id === conditionId
          ? { ...s, [branch]: [...(s[branch] ?? []), newBranchStep] }
          : s
      ),
    });
    setSelectedRef({
      stepId: newBranchStep.id,
      parentConditionId: conditionId,
      branch,
    });
  };

  const handleUpdateStep = (patch: Partial<WorkflowStep>) => {
    if (!activeWorkflow || !activeStep || !selectedRef) return;
    if (selectedRef.parentConditionId && selectedRef.branch) {
      const branchKey = selectedRef.branch;
      onUpdateWorkflow({
        ...activeWorkflow,
        steps: activeWorkflow.steps.map((s) =>
          s.id === selectedRef.parentConditionId
            ? {
                ...s,
                [branchKey]: (s[branchKey] ?? []).map((bs) =>
                  bs.id === activeStep.id ? { ...bs, ...patch } : bs
                ),
              }
            : s
        ),
      });
    } else {
      onUpdateWorkflow({
        ...activeWorkflow,
        steps: activeWorkflow.steps.map((s) =>
          s.id === activeStep.id
            ? {
                ...s,
                ...patch,
                ...(patch.type === 'condition'
                  ? { yesBranch: s.yesBranch ?? [], noBranch: s.noBranch ?? [] }
                  : {}),
              }
            : s
        ),
      });
    }
  };

  const handleMoveStep = (index: number, direction: -1 | 1) => {
    if (!activeWorkflow) return;
    const target = index + direction;
    if (target < 0 || target >= activeWorkflow.steps.length) return;
    const copy = [...activeWorkflow.steps];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    onUpdateWorkflow({ ...activeWorkflow, steps: copy });
  };

  const handleDeleteSelectedStep = () => {
    if (!activeWorkflow || !selectedRef) return;
    if (selectedRef.parentConditionId && selectedRef.branch) {
      const branchKey = selectedRef.branch;
      onUpdateWorkflow({
        ...activeWorkflow,
        steps: activeWorkflow.steps.map((s) =>
          s.id === selectedRef.parentConditionId
            ? {
                ...s,
                [branchKey]: (s[branchKey] ?? []).filter((bs) => bs.id !== selectedRef.stepId),
              }
            : s
        ),
      });
      setSelectedRef(null);
    } else if (activeWorkflow.steps.length > 1) {
      onUpdateWorkflow({
        ...activeWorkflow,
        steps: activeWorkflow.steps.filter((s) => s.id !== selectedRef.stepId),
      });
      setSelectedRef(null);
    }
  };

  const handleRunTest = () => {
    if (!activeWorkflow) return;
    onRunTestWorkflow(activeWorkflow.id);
    setTestFeedback(
      `Executed ${countAllSteps(activeWorkflow.steps)} steps for "${activeWorkflow.name}" successfully.`
    );
    setTimeout(() => setTestFeedback(null), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setAiError(null);
              setShowAiModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            Build with AI
          </button>
          <button
            type="button"
            onClick={() => setShowTemplates((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              showTemplates
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            {showTemplates ? 'Hide Templates' : '1-Click Templates'}
          </button>
          <button
            type="button"
            onClick={handleCreateBlank}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            New Workflow
          </button>
        </div>

        <p className="text-xs text-slate-500">
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {workflows.filter((w) => w.active).length}
          </span>{' '}
          active ·{' '}
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {workflows.reduce((acc, w) => acc + w.runsThisMonth, 0).toLocaleString()}
          </span>{' '}
          monthly executions
        </p>
      </div>

      {testFeedback && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{testFeedback}</span>
        </div>
      )}

      {/* Pre-Built Templates Library */}
      {showTemplates && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Pre-Built 1-Click Templates
            </h2>
            <p className="text-xs text-slate-500">
              Deploy a proven Trigger → Condition (Yes/No) → Action chain straight to your canvas
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {WORKFLOW_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/60 p-4"
              >
                <div>
                  <p className="text-[11px] font-medium text-blue-700">{tpl.category}</p>
                  <h3 className="mt-1 font-display text-sm font-semibold text-slate-900 leading-snug">
                    {tpl.name}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">{tpl.description}</p>
                  <p className="mt-3 font-mono text-[11px] text-slate-500 tabular-nums">
                    {countAllSteps(tpl.steps)} steps · Est. {formatCurrency(tpl.estimatedRevenueImpact)} impact
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleUseTemplate(tpl)}
                  className="mt-4 w-full rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-600"
                >
                  Use Template
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Builder Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Saved Workflows List */}
        <div className="rounded-xl border border-slate-200 bg-white xl:col-span-4">
          <div className="border-b border-slate-100 p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search workflows..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-[600px] divide-y divide-slate-100 overflow-y-auto">
            {filteredWorkflows.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <GitBranch className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                <p className="text-xs font-medium text-slate-700">No workflows found</p>
                <p className="mt-1 text-xs text-slate-500">Pick a template or build one with Gemini AI.</p>
              </div>
            ) : (
              filteredWorkflows.map((wf) => {
                const isSelected = activeWorkflow?.id === wf.id;
                return (
                  <div
                    key={wf.id}
                    className={`p-4 transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(wf.id);
                          setSelectedRef(null);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate font-display text-sm font-semibold text-slate-900">
                          {wf.name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {wf.category} · {countAllSteps(wf.steps)} steps
                        </p>
                      </button>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={wf.active}
                        aria-label={`Toggle ${wf.name}`}
                        onClick={() => onToggleWorkflow(wf.id)}
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                          wf.active ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                            wf.active ? 'translate-x-[18px]' : 'translate-x-[3px]'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-mono tabular-nums">
                        {wf.runsThisMonth.toLocaleString()} runs ·{' '}
                        <span className={wf.active ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                          {wf.active ? 'Active' : 'Paused'}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setAnalyticsWorkflowId(wf.id)}
                        className="inline-flex items-center gap-1 font-medium text-blue-700 transition-colors hover:text-blue-900 whitespace-nowrap"
                        aria-label={`View analytics for ${wf.name}`}
                      >
                        <BarChart3 className="h-3 w-3" />
                        Analytics
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Center/Right: Visual Branching Canvas & Step Inspector */}
        <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white xl:col-span-8">
          {!activeWorkflow ? (
            <div className="flex flex-1 flex-col items-center justify-center p-12 text-center">
              <Zap className="mb-3 h-8 w-8 text-blue-600" />
              <h3 className="font-display text-base font-semibold text-slate-900">
                Select or create a workflow to open the builder
              </h3>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Try Build with AI to generate branching Yes/No automations from plain English.
              </p>
            </div>
          ) : (
            <>
              {/* Canvas Header */}
              <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <input
                    type="text"
                    value={activeWorkflow.name}
                    onChange={(e) => onUpdateWorkflow({ ...activeWorkflow, name: e.target.value })}
                    aria-label="Workflow name"
                    className="w-full rounded px-1 -ml-1 bg-transparent font-display text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                  <p className="mt-0.5 text-xs text-slate-500">
                    {activeWorkflow.category} ·{' '}
                    <span className="font-mono tabular-nums">
                      {activeWorkflow.runsThisMonth.toLocaleString()} runs
                    </span>{' '}
                    · Impact: {formatCurrency(activeWorkflow.revenueImpact)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setAnalyticsWorkflowId(activeWorkflow.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 whitespace-nowrap"
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    Analytics
                  </button>
                  <button
                    type="button"
                    onClick={handleRunTest}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Run Test
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteWorkflow(activeWorkflow.id)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                    title="Delete workflow"
                    aria-label="Delete workflow"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Dotted Canvas + Side Step Editor */}
              <div className="grid flex-1 grid-cols-1 lg:grid-cols-12">
                <div className="workflow-canvas-grid min-h-[460px] overflow-y-auto p-5 lg:col-span-8">
                  <div className="mx-auto flex max-w-2xl flex-col items-center">
                    {activeWorkflow.steps.map((step, index) => {
                      const style = NODE_STYLE[step.type];
                      const isStepSelected =
                        selectedRef?.stepId === step.id && !selectedRef.parentConditionId;
                      const isCondition = step.type === 'condition';
                      const yesSteps = step.yesBranch ?? [];
                      const noSteps = step.noBranch ?? [];

                      return (
                        <React.Fragment key={step.id}>
                          {/* Main Node Card */}
                          <div
                            onClick={() => setSelectedRef({ stepId: step.id })}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedRef({ stepId: step.id });
                              }
                            }}
                            className={`w-full max-w-md rounded-xl border bg-white p-4 text-left transition-all ${
                              isStepSelected
                                ? 'border-blue-600 ring-2 ring-blue-600/20 shadow-sm'
                                : `${style.border} hover:border-blue-400`
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-semibold ${style.iconBg}`}
                                >
                                  {index + 1}
                                </span>
                                <div className="min-w-0">
                                  <p className={`text-[11px] font-semibold ${style.badge}`}>
                                    {style.label} · {step.category}
                                  </p>
                                  <h4 className="truncate font-display text-sm font-semibold text-slate-900">
                                    {step.title}
                                  </h4>
                                </div>
                              </div>

                              <div
                                className="flex items-center gap-1 shrink-0"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  disabled={index === 0}
                                  onClick={() => handleMoveStep(index, -1)}
                                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                                  aria-label="Move step up"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={index === activeWorkflow.steps.length - 1}
                                  onClick={() => handleMoveStep(index, 1)}
                                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                                  aria-label="Move step down"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                            <p className="mt-2 text-xs text-slate-600">{step.description}</p>
                            <p className="mt-2.5 border-t border-slate-100 pt-2 font-mono text-[11px] text-slate-500">
                              {step.configSummary}
                            </p>
                          </div>

                          {/* Branching Yes / No Paths below Condition Nodes */}
                          {isCondition && (
                            <div className="w-full">
                              {/* Fork Connector Lines */}
                              <div className="mx-auto flex h-5 w-px bg-amber-300" />
                              <div className="mx-auto grid w-full max-w-xl grid-cols-2">
                                <div className="h-3 border-r border-t border-amber-300 rounded-tr-none border-l border-emerald-400 rounded-tl-md" />
                                <div className="h-3 border-t border-r border-slate-300 rounded-tr-md" />
                              </div>

                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
                                {/* YES Path */}
                                <div className="rounded-xl border border-emerald-200 bg-emerald-50/45 p-3">
                                  <div className="mb-2.5 flex items-center justify-between">
                                    <span className="text-[11px] font-bold text-emerald-800">
                                      Yes Path
                                    </span>
                                    <span className="font-mono text-[10px] text-emerald-700 tabular-nums">
                                      {yesSteps.length} step{yesSteps.length !== 1 ? 's' : ''}
                                    </span>
                                  </div>

                                  <div className="space-y-2">
                                    {yesSteps.map((bStep) => {
                                      const isSelectedBranch =
                                        selectedRef?.stepId === bStep.id &&
                                        selectedRef.parentConditionId === step.id &&
                                        selectedRef.branch === 'yesBranch';
                                      return (
                                        <button
                                          key={bStep.id}
                                          type="button"
                                          onClick={() =>
                                            setSelectedRef({
                                              stepId: bStep.id,
                                              parentConditionId: step.id,
                                              branch: 'yesBranch',
                                            })
                                          }
                                          className={`block w-full rounded-lg border bg-white p-2.5 text-left transition-all ${
                                            isSelectedBranch
                                              ? 'border-blue-600 ring-2 ring-blue-600/20'
                                              : 'border-emerald-200 hover:border-emerald-400'
                                          }`}
                                        >
                                          <p className="text-[10px] font-semibold text-emerald-700">
                                            {bStep.category}
                                          </p>
                                          <p className="mt-0.5 text-xs font-semibold text-slate-900">
                                            {bStep.title}
                                          </p>
                                          <p className="mt-1 font-mono text-[10px] text-slate-500">
                                            {bStep.configSummary}
                                          </p>
                                        </button>
                                      );
                                    })}

                                    <button
                                      type="button"
                                      onClick={() => handleAddBranchStep(step.id, 'yesBranch')}
                                      className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-emerald-400 bg-white/80 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-white"
                                    >
                                      <Plus className="h-3 w-3" />
                                      Add Yes Step
                                    </button>
                                  </div>
                                </div>

                                {/* NO Path */}
                                <div className="rounded-xl border border-slate-300 bg-slate-100/70 p-3">
                                  <div className="mb-2.5 flex items-center justify-between">
                                    <span className="text-[11px] font-bold text-slate-700">
                                      No Path
                                    </span>
                                    <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                                      {noSteps.length} step{noSteps.length !== 1 ? 's' : ''}
                                    </span>
                                  </div>

                                  <div className="space-y-2">
                                    {noSteps.map((bStep) => {
                                      const isSelectedBranch =
                                        selectedRef?.stepId === bStep.id &&
                                        selectedRef.parentConditionId === step.id &&
                                        selectedRef.branch === 'noBranch';
                                      return (
                                        <button
                                          key={bStep.id}
                                          type="button"
                                          onClick={() =>
                                            setSelectedRef({
                                              stepId: bStep.id,
                                              parentConditionId: step.id,
                                              branch: 'noBranch',
                                            })
                                          }
                                          className={`block w-full rounded-lg border bg-white p-2.5 text-left transition-all ${
                                            isSelectedBranch
                                              ? 'border-blue-600 ring-2 ring-blue-600/20'
                                              : 'border-slate-200 hover:border-slate-400'
                                          }`}
                                        >
                                          <p className="text-[10px] font-semibold text-slate-600">
                                            {bStep.category}
                                          </p>
                                          <p className="mt-0.5 text-xs font-semibold text-slate-900">
                                            {bStep.title}
                                          </p>
                                          <p className="mt-1 font-mono text-[10px] text-slate-500">
                                            {bStep.configSummary}
                                          </p>
                                        </button>
                                      );
                                    })}

                                    <button
                                      type="button"
                                      onClick={() => handleAddBranchStep(step.id, 'noBranch')}
                                      className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-slate-400 bg-white/80 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-white"
                                    >
                                      <Plus className="h-3 w-3" />
                                      Add No Step
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}

                          {index < activeWorkflow.steps.length - 1 && (
                            <div className="flex h-7 flex-col items-center justify-center">
                              <div className="h-full w-px bg-slate-300" />
                              <ArrowDown className="-mt-1 h-3.5 w-3.5 text-slate-400" />
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}

                    {/* Add Main Node Buttons */}
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleAddStep('condition')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Condition (Yes/No)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddStep('action')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-emerald-400 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Action
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right: Step Inspector */}
                <div className="border-t border-slate-200 bg-white p-5 lg:col-span-4 lg:border-l lg:border-t-0">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
                    <SlidersHorizontal className="h-4 w-4 text-slate-500" />
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      Step Configuration
                    </h3>
                  </div>

                  {!activeStep ? (
                    <div className="py-10 text-center">
                      <p className="text-xs font-medium text-slate-700">Click any node or branch step</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Customize triggers, Yes/No branching conditions, delays, or channel actions right here.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-4">
                      {selectedRef?.branch && (
                        <p
                          className={`text-[11px] font-semibold ${
                            selectedRef.branch === 'yesBranch' ? 'text-emerald-700' : 'text-slate-600'
                          }`}
                        >
                          Editing {selectedRef.branch === 'yesBranch' ? 'Yes Path' : 'No Path'} branch step
                        </p>
                      )}

                      {!selectedRef?.branch && (
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-700">
                            Node Type
                          </label>
                          <select
                            value={activeStep.type}
                            onChange={(e) =>
                              handleUpdateStep({ type: e.target.value as WorkflowNodeType })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                          >
                            <option value="trigger">Trigger</option>
                            <option value="condition">Condition (Yes / No Split)</option>
                            <option value="action">Action</option>
                          </select>
                        </div>
                      )}

                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Category
                        </label>
                        <input
                          type="text"
                          value={activeStep.category}
                          onChange={(e) => handleUpdateStep({ category: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Step Title
                        </label>
                        <input
                          type="text"
                          value={activeStep.title}
                          onChange={(e) => handleUpdateStep({ title: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Description
                        </label>
                        <textarea
                          rows={2}
                          value={activeStep.description}
                          onChange={(e) => handleUpdateStep({ description: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Rule / Delivery Summary
                        </label>
                        <input
                          type="text"
                          value={activeStep.configSummary}
                          onChange={(e) => handleUpdateStep({ configSummary: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                        />
                      </div>

                      {(selectedRef?.branch || activeWorkflow.steps.length > 1) && (
                        <button
                          type="button"
                          onClick={handleDeleteSelectedStep}
                          className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove this step
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Natural-Language AI Workflow Builder Modal */}
      {showAiModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => !isGeneratingAi && setShowAiModal(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleGenerateWithAi}
            className="relative z-10 w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
                  <Sparkles className="h-4 w-4 text-blue-600" />
                  Build Workflow with Gemini AI
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Describe your automation in plain English — Gemini creates the triggers, Yes/No branches, and actions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAiModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close AI workflow builder"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label htmlFor="ai-workflow-prompt" className="mb-1.5 block text-xs font-medium text-slate-700">
                What would you like to automate?
              </label>
              <textarea
                id="ai-workflow-prompt"
                required
                rows={4}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Example: When a website lead submits our contact form and their budget is above $3,000, send a WhatsApp greeting and alert our sales lead; otherwise send a polite email overview."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-slate-500">Try an example prompt:</p>
              <div className="flex flex-col gap-1.5">
                {AI_WORKFLOW_EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => setAiPrompt(ex)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/60"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>

            {aiError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{aiError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isGeneratingAi}
                onClick={() => setShowAiModal(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isGeneratingAi || !aiPrompt.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
              >
                {isGeneratingAi ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Building Workflow...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    Generate on Canvas
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {analyticsWorkflow && (
        <WorkflowAnalyticsModal
          workflow={analyticsWorkflow}
          onClose={() => setAnalyticsWorkflowId(null)}
          onRetryRun={onRunTestWorkflow}
        />
      )}
    </div>
  );
};
