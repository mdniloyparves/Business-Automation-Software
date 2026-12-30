import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Calendar,
  CheckCircle2,
  GitBranch,
  Headphones,
  Layers,
  Loader2,
  Play,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingUp,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import { WORKFLOW_TEMPLATES, formatCurrency } from '../data/demoData';
import { WorkflowAnalyticsModal } from './WorkflowAnalyticsModal';
import { WorkflowTemplateGalleryModal } from './WorkflowTemplateGalleryModal';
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

interface AiTemplatePill {
  id: string;
  label: string;
  category: string;
  includeBranching: boolean;
  icon: React.ComponentType<{ className?: string }>;
  prompt: string;
}

const AI_TEMPLATE_PILLS: AiTemplatePill[] = [
  {
    id: 'ecommerce-recovery',
    label: 'E-Commerce Cart Recovery',
    category: 'Revenue Recovery',
    includeBranching: true,
    icon: ShoppingCart,
    prompt:
      'When a shopper abandons a checkout cart for 1 hour and cart value is over $150, send a personalized WhatsApp reminder with a 10% recovery code and notify sales; otherwise send an automated follow-up email with product reviews.',
  },
  {
    id: 'lead-routing',
    label: 'Smart Lead Routing',
    category: 'Lead Capture',
    includeBranching: true,
    icon: UserPlus,
    prompt:
      'When a new lead submits our website form and deal budget is over $3,000, assign them to a senior AE, send an instant WhatsApp welcome with a booking link, and mark them Hot; otherwise add them to the email nurture sequence.',
  },
  {
    id: 'trial-conversion',
    label: 'Trial-to-Paid Nudge',
    category: 'Revenue Recovery',
    includeBranching: true,
    icon: TrendingUp,
    prompt:
      'When a free trial reaches day 10 and the user has created at least 2 workflows, send an email highlighting their hours saved with a 20% annual upgrade offer; otherwise schedule a WhatsApp check-in offering a 15-minute setup call.',
  },
  {
    id: 'invoice-chase',
    label: 'Overdue Invoice Chase',
    category: 'Billing',
    includeBranching: true,
    icon: ReceiptText,
    prompt:
      'When an invoice is overdue by 7 days and reminders sent is less than 3, send a polite WhatsApp and email payment reminder with the invoice link; otherwise flag the account for manual finance review.',
  },
  {
    id: 'meeting-rescue',
    label: 'No-Show Meeting Rescue',
    category: 'Scheduling',
    includeBranching: true,
    icon: Calendar,
    prompt:
      'When a client books a discovery call and selects Video Call, auto-attach a Zoom link and queue 24-hour SMS and email reminders; otherwise email office directions and parking details.',
  },
  {
    id: 'vip-support',
    label: 'VIP Support Escalation',
    category: 'Support',
    includeBranching: true,
    icon: Headphones,
    prompt:
      'When an inbound chat message mentions urgent downtime and the customer is on Growth or Agency plan, escalate immediately to the on-call lead via alert and reply with priority SLA ETA; otherwise send a helpful AI troubleshooting reply.',
  },
  {
    id: 'failed-payment',
    label: 'Failed Payment Dunning',
    category: 'Billing',
    includeBranching: true,
    icon: Zap,
    prompt:
      'When a recurring subscription payment fails and retry count is under 2, email a secure card-update link and retry billing in 48 hours; otherwise pause automated outbound campaigns and alert the account owner.',
  },
  {
    id: 'client-onboarding',
    label: 'New Client Onboarding',
    category: 'Operations',
    includeBranching: true,
    icon: Layers,
    prompt:
      'When a CRM deal moves to Closed Won and contract value exceeds $1,500, auto-draft a PDF invoice, create an onboarding folder, and send a kickoff booking link; otherwise send the self-serve quick-start guide via email.',
  },
];

const AI_CATEGORY_OPTIONS = [
  'Auto-detect',
  'Lead Capture',
  'Revenue Recovery',
  'Billing',
  'Scheduling',
  'Support',
  'Operations',
] as const;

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
  const [showTemplates, setShowTemplates] = useState(false);
  const [analyticsWorkflowId, setAnalyticsWorkflowId] = useState<string | null>(null);

  // AI Workflow Builder Modal state
  const [showAiModal, setShowAiModal] = useState(initialOpenAiModal);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiCategoryHint, setAiCategoryHint] = useState<string>('Auto-detect');
  const [aiIncludeBranching, setAiIncludeBranching] = useState(true);
  const [aiActivateOnInsert, setAiActivateOnInsert] = useState(true);
  const [aiDraft, setAiDraft] = useState<Workflow | null>(null);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Live animated test run state
  const [isTestRunning, setIsTestRunning] = useState(false);
  const [activeExecNodeId, setActiveExecNodeId] = useState<string | null>(null);
  const [completedExecNodeIds, setCompletedExecNodeIds] = useState<string[]>([]);
  const [activeConnectorIndex, setActiveConnectorIndex] = useState<number | null>(null);
  const [activeForkConditionId, setActiveForkConditionId] = useState<string | null>(null);
  const [execProgressLabel, setExecProgressLabel] = useState<string | null>(null);
  const execTimersRef = React.useRef<number[]>([]);

  const clearExecTimers = React.useCallback(() => {
    execTimersRef.current.forEach((id) => window.clearTimeout(id));
    execTimersRef.current = [];
  }, []);

  React.useEffect(() => {
    return () => clearExecTimers();
  }, [clearExecTimers]);

  // Reset running visual state when switching workflows
  React.useEffect(() => {
    clearExecTimers();
    setIsTestRunning(false);
    setActiveExecNodeId(null);
    setCompletedExecNodeIds([]);
    setActiveConnectorIndex(null);
    setActiveForkConditionId(null);
    setExecProgressLabel(null);
  }, [selectedId, clearExecTimers]);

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

  const handleUseTemplate = (tpl: WorkflowTemplate, activateOnImport = true) => {
    const newId = `wf-${Date.now()}`;
    const newWorkflow: Workflow = {
      id: newId,
      name: tpl.name,
      category: tpl.category,
      description: tpl.description,
      active: activateOnImport,
      runsThisMonth: activateOnImport ? 1 : 0,
      hoursSavedPerRun: tpl.hoursSavedPerRun,
      revenueImpact: tpl.estimatedRevenueImpact,
      lastRun: activateOnImport ? 'Just created' : 'Draft — not yet run',
      steps: cloneStepsWithPrefix(tpl.steps, newId),
    };
    onAddWorkflow(newWorkflow);
    setSelectedId(newId);
    setSelectedRef(null);
    setShowTemplates(false);
    setTestFeedback(
      activateOnImport
        ? `Template "${tpl.name}" imported, activated, and loaded on your canvas.`
        : `Template "${tpl.name}" imported as an editable draft on your canvas.`
    );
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

  const handleCloseAiModal = () => {
    if (isGeneratingAi) return;
    setShowAiModal(false);
    setAiError(null);
  };

  const requestAiWorkflowDraft = async () => {
    if (!aiPrompt.trim()) return;
    setIsGeneratingAi(true);
    setAiError(null);
    try {
      const response = await fetch('/api/ai/generate-workflow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: aiPrompt.trim(),
          organizationName,
          includeBranching: aiIncludeBranching,
          categoryHint: aiCategoryHint,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Server error (${response.status})`);
      }

      const generated = data.workflow;
      const newId = `wf-ai-${Date.now()}`;
      const rawSteps = Array.isArray(generated.steps) ? generated.steps : [];
      const draftWorkflow: Workflow = {
        id: newId,
        name: generated.name || 'AI Generated Workflow',
        category:
          aiCategoryHint !== 'Auto-detect'
            ? aiCategoryHint
            : generated.category || 'Operations',
        description: generated.description || aiPrompt.trim(),
        active: aiActivateOnInsert,
        runsThisMonth: 0,
        hoursSavedPerRun: Number(generated.hoursSavedPerRun) || 0.2,
        revenueImpact: Math.round(Number(generated.estimatedRevenueImpact) || 2500),
        lastRun: aiActivateOnInsert ? 'Listening' : 'Generated draft',
        steps: cloneStepsWithPrefix(
          rawSteps.map((s: WorkflowStep) => ({
            type: s.type || 'action',
            category: s.category || 'Automation',
            title: s.title || 'Workflow Step',
            description: s.description || '',
            configSummary: s.configSummary || 'Configured by AI',
            yesBranch:
              aiIncludeBranching && Array.isArray(s.yesBranch) && s.yesBranch.length > 0
                ? s.yesBranch
                : undefined,
            noBranch:
              aiIncludeBranching && Array.isArray(s.noBranch) && s.noBranch.length > 0
                ? s.noBranch
                : undefined,
          })),
          newId
        ),
      };

      setAiDraft(draftWorkflow);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate workflow with Gemini AI.');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleGenerateWithAi = async (e: React.FormEvent) => {
    e.preventDefault();
    await requestAiWorkflowDraft();
  };

  const handleInsertAiDraft = () => {
    if (!aiDraft) return;
    const finalized: Workflow = {
      ...aiDraft,
      active: aiActivateOnInsert,
      lastRun: aiActivateOnInsert ? 'Listening' : 'Paused draft',
    };
    onAddWorkflow(finalized);
    setSelectedId(finalized.id);
    setSelectedRef(null);
    setShowAiModal(false);
    setShowTemplates(false);
    setAiDraft(null);
    setAiPrompt('');
    setAiError(null);
    setTestFeedback(
      `Gemini AI built "${finalized.name}" with ${countAllSteps(finalized.steps)} steps.`
    );
    setTimeout(() => setTestFeedback(null), 4000);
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
    if (!activeWorkflow || isTestRunning) return;
    clearExecTimers();

    interface ExecFrame {
      nodeId: string;
      label: string;
      connectorAfterIndex?: number;
      forkConditionId?: string;
    }

    const frames: ExecFrame[] = [];
    activeWorkflow.steps.forEach((step, idx) => {
      frames.push({
        nodeId: step.id,
        label: step.title,
        forkConditionId: step.type === 'condition' ? step.id : undefined,
        connectorAfterIndex:
          idx < activeWorkflow.steps.length - 1 ? idx : undefined,
      });
      if (step.type === 'condition' && step.yesBranch && step.yesBranch.length > 0) {
        step.yesBranch.forEach((bStep) => {
          frames.push({
            nodeId: bStep.id,
            label: `${bStep.title} (Yes Path)`,
            forkConditionId: step.id,
          });
        });
      }
    });

    if (frames.length === 0) return;

    setIsTestRunning(true);
    setCompletedExecNodeIds([]);
    setActiveExecNodeId(null);
    setActiveConnectorIndex(null);
    setActiveForkConditionId(null);

    const STEP_MS = 620;
    const completedIds: string[] = [];

    frames.forEach((frame, i) => {
      const t = window.setTimeout(() => {
        setActiveExecNodeId(frame.nodeId);
        setActiveForkConditionId(frame.forkConditionId ?? null);
        setActiveConnectorIndex(
          typeof frame.connectorAfterIndex === 'number' ? frame.connectorAfterIndex : null
        );
        setExecProgressLabel(`Step ${i + 1} of ${frames.length}: ${frame.label}`);
        if (i > 0) {
          completedIds.push(frames[i - 1].nodeId);
          setCompletedExecNodeIds([...completedIds]);
        }
      }, i * STEP_MS);
      execTimersRef.current.push(t);
    });

    const finishTimer = window.setTimeout(() => {
      const allIds = frames.map((f) => f.nodeId);
      setActiveExecNodeId(null);
      setActiveConnectorIndex(null);
      setActiveForkConditionId(null);
      setCompletedExecNodeIds(allIds);
      setIsTestRunning(false);
      setExecProgressLabel(null);
      onRunTestWorkflow(activeWorkflow.id);
      setTestFeedback(
        `Executed ${frames.length} step${frames.length !== 1 ? 's' : ''} for "${activeWorkflow.name}" successfully.`
      );

      const clearGlowTimer = window.setTimeout(() => {
        setCompletedExecNodeIds([]);
      }, 1500);
      const clearToastTimer = window.setTimeout(() => {
        setTestFeedback(null);
      }, 3600);
      execTimersRef.current.push(clearGlowTimer, clearToastTimer);
    }, frames.length * STEP_MS + 180);

    execTimersRef.current.push(finishTimer);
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
            onClick={() => setShowTemplates(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 whitespace-nowrap"
          >
            <Layers className="h-3.5 w-3.5" />
            Template Gallery ({WORKFLOW_TEMPLATES.length})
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
                <button
                  type="button"
                  onClick={() => setShowTemplates(true)}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-600"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Browse Templates
                </button>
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
              <button
                type="button"
                onClick={() => {
                  setAiError(null);
                  setShowAiModal(true);
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Build with AI
              </button>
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
                    disabled={isTestRunning}
                    onClick={handleRunTest}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-80 whitespace-nowrap"
                  >
                    {isTestRunning ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Running Test...
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        Run Test
                      </>
                    )}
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

              {/* Live Test Execution Progress Strip */}
              {execProgressLabel && (
                <div className="flex items-center gap-2 border-b border-emerald-200 bg-emerald-50/90 px-5 py-2 text-xs font-medium text-emerald-900">
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-600" />
                  <span className="truncate">{execProgressLabel}</span>
                </div>
              )}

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

                      const isNodeRunning = activeExecNodeId === step.id;
                      const isNodeDone = completedExecNodeIds.includes(step.id);
                      const isForkActive = activeForkConditionId === step.id;
                      const isConnectorActive = activeConnectorIndex === index;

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
                            className={`relative w-full max-w-md rounded-xl border bg-white p-4 text-left transition-all ${
                              isNodeRunning
                                ? 'workflow-node-running border-emerald-500 scale-[1.015]'
                                : isNodeDone
                                  ? 'border-emerald-400 bg-emerald-50/35'
                                  : isStepSelected
                                    ? 'border-blue-600 ring-2 ring-blue-600/20 shadow-sm'
                                    : `${style.border} hover:border-blue-400`
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-semibold transition-colors ${
                                    isNodeDone ? 'bg-emerald-600 text-white' : style.iconBg
                                  }`}
                                >
                                  {isNodeDone ? (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  ) : isNodeRunning ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    index + 1
                                  )}
                                </span>
                                <div className="min-w-0">
                                  <p
                                    className={`text-[11px] font-semibold ${
                                      isNodeRunning
                                        ? 'text-emerald-700'
                                        : isNodeDone
                                          ? 'text-emerald-700'
                                          : style.badge
                                    }`}
                                  >
                                    {style.label} · {step.category}
                                    {isNodeRunning ? ' · Executing' : isNodeDone ? ' · Passed' : ''}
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
                              {/* Fork Connector Lines with Execution Trail Particles */}
                              <div className="relative mx-auto flex h-6 w-px bg-amber-300">
                                {isForkActive && (
                                  <>
                                    <span className="workflow-particle-down" />
                                    <span
                                      className="workflow-particle-down"
                                      style={{ animationDelay: '0.32s' }}
                                    />
                                  </>
                                )}
                              </div>
                              <div className="mx-auto grid w-full max-w-xl grid-cols-2">
                                <div
                                  className={`relative h-3 rounded-tl-md border-l border-r border-t transition-colors ${
                                    isForkActive
                                      ? 'border-emerald-500'
                                      : 'border-l-emerald-400 border-r-amber-300 border-t-amber-300'
                                  }`}
                                >
                                  {isForkActive && (
                                    <>
                                      <span className="workflow-particle-left" />
                                      <span
                                        className="workflow-particle-left"
                                        style={{ animationDelay: '0.28s' }}
                                      />
                                    </>
                                  )}
                                </div>
                                <div
                                  className={`relative h-3 rounded-tr-md border-r border-t transition-colors ${
                                    isForkActive ? 'border-slate-400' : 'border-slate-300'
                                  }`}
                                >
                                  {isForkActive && <span className="workflow-particle-right" />}
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
                                {/* YES Path */}
                                <div
                                  className={`rounded-xl border p-3 transition-colors ${
                                    isForkActive
                                      ? 'border-emerald-400 bg-emerald-50/75'
                                      : 'border-emerald-200 bg-emerald-50/45'
                                  }`}
                                >
                                  <div className="mb-2.5 flex items-center justify-between">
                                    <span className="text-[11px] font-bold text-emerald-800">
                                      Yes Path
                                      {isForkActive ? ' · Active Route' : ''}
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
                                      const isBranchRunning = activeExecNodeId === bStep.id;
                                      const isBranchDone = completedExecNodeIds.includes(bStep.id);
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
                                            isBranchRunning
                                              ? 'workflow-branch-running border-blue-600'
                                              : isBranchDone
                                                ? 'border-emerald-400 bg-emerald-50/40'
                                                : isSelectedBranch
                                                  ? 'border-blue-600 ring-2 ring-blue-600/20'
                                                  : 'border-emerald-200 hover:border-emerald-400'
                                          }`}
                                        >
                                          <p className="flex items-center justify-between text-[10px] font-semibold text-emerald-700">
                                            <span>{bStep.category}</span>
                                            {isBranchRunning && (
                                              <Loader2 className="h-3 w-3 animate-spin text-blue-600" />
                                            )}
                                            {isBranchDone && !isBranchRunning && (
                                              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                            )}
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
                            <div className="relative flex h-8 flex-col items-center justify-center">
                              <div
                                className={`h-full w-px transition-colors ${
                                  isConnectorActive || isNodeDone ? 'bg-emerald-400' : 'bg-slate-300'
                                }`}
                              />
                              {isConnectorActive && (
                                <>
                                  <span className="workflow-particle-down" />
                                  <span
                                    className="workflow-particle-down"
                                    style={{ animationDelay: '0.32s' }}
                                  />
                                </>
                              )}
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
            onClick={handleCloseAiModal}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
                  <Sparkles className="h-4 w-4 text-blue-600" />
                  {aiDraft ? 'Review AI-Generated Workflow Draft' : 'Build Workflow with Gemini AI'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {aiDraft
                    ? 'Inspect the generated sequence and Yes/No branches before inserting it onto the canvas.'
                    : 'Describe your automation in plain English — Gemini creates the triggers, branching logic, and actions.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseAiModal}
                disabled={isGeneratingAi}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close AI workflow builder"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!aiDraft ? (
              <form onSubmit={handleGenerateWithAi} className="space-y-4">
                <div>
                  <label
                    htmlFor="ai-workflow-prompt"
                    className="mb-1.5 block text-xs font-medium text-slate-700"
                  >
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

                {/* Controls: Category Hint, Branching Toggle, Activate Toggle */}
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="ai-workflow-category"
                      className="mb-1 block text-[11px] font-semibold text-slate-700"
                    >
                      Category Hint
                    </label>
                    <select
                      id="ai-workflow-category"
                      value={aiCategoryHint}
                      onChange={(e) => setAiCategoryHint(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                    >
                      {AI_CATEGORY_OPTIONS.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800">
                    <input
                      type="checkbox"
                      checked={aiIncludeBranching}
                      onChange={(e) => setAiIncludeBranching(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="leading-tight">
                      <span className="block font-semibold text-slate-900">Yes/No Branching</span>
                      <span className="text-[10px] text-slate-500">Add conditional splits</span>
                    </span>
                  </label>

                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800">
                    <input
                      type="checkbox"
                      checked={aiActivateOnInsert}
                      onChange={(e) => setAiActivateOnInsert(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="leading-tight">
                      <span className="block font-semibold text-slate-900">Activate on Insert</span>
                      <span className="text-[10px] text-slate-500">Turn on immediately</span>
                    </span>
                  </label>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-semibold text-slate-700">
                      Quick-start SaaS templates
                    </p>
                    <span className="text-[10px] text-slate-400">
                      Click to fill prompt & category
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {AI_TEMPLATE_PILLS.map((tpl) => {
                      const PillIcon = tpl.icon;
                      const isSelected = aiPrompt.trim() === tpl.prompt.trim();
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => {
                            setAiPrompt(tpl.prompt);
                            setAiCategoryHint(tpl.category);
                            setAiIncludeBranching(tpl.includeBranching);
                            setAiError(null);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                            isSelected
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-700'
                          }`}
                        >
                          <PillIcon
                            className={`h-3.5 w-3.5 shrink-0 ${
                              isSelected ? 'text-white' : 'text-blue-600'
                            }`}
                          />
                          {tpl.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {aiError && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>{aiError}</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    disabled={isGeneratingAi}
                    onClick={handleCloseAiModal}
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
                        Generating Draft...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        Generate Draft Preview
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                {/* Summary Header */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-sm font-bold text-slate-900">
                        {aiDraft.name}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">{aiDraft.description}</p>
                    </div>
                    <span className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                      {aiDraft.category}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-slate-200/80 pt-3 text-xs text-slate-600">
                    <span className="font-mono tabular-nums">
                      <strong className="font-semibold text-slate-900">
                        {countAllSteps(aiDraft.steps)}
                      </strong>{' '}
                      total steps
                    </span>
                    <span className="font-mono tabular-nums">
                      Saves{' '}
                      <strong className="font-semibold text-emerald-700">
                        {aiDraft.hoursSavedPerRun}h
                      </strong>
                      /run
                    </span>
                    <span className="font-mono tabular-nums">
                      Est. impact{' '}
                      <strong className="font-semibold text-slate-900">
                        {formatCurrency(aiDraft.revenueImpact)}
                      </strong>
                    </span>
                    <span className="ml-auto text-[11px] font-medium text-slate-500">
                      Status on insert:{' '}
                      <strong
                        className={aiActivateOnInsert ? 'text-emerald-700' : 'text-slate-700'}
                      >
                        {aiActivateOnInsert ? 'Active' : 'Paused draft'}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Structured Step Sequence Outline */}
                <div className="space-y-2.5">
                  {aiDraft.steps.map((step, idx) => {
                    const style = NODE_STYLE[step.type] ?? NODE_STYLE.action;
                    return (
                      <div
                        key={step.id}
                        className={`rounded-xl border ${style.border} bg-white p-3.5`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className={`text-[11px] font-semibold ${style.badge}`}>
                              {idx + 1}. {style.label} · {step.category}
                            </p>
                            <p className="mt-0.5 text-xs font-semibold text-slate-900">
                              {step.title}
                            </p>
                            {step.description && (
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                {step.description}
                              </p>
                            )}
                          </div>
                          <span className="shrink-0 rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-600">
                            {step.configSummary}
                          </span>
                        </div>

                        {step.type === 'condition' &&
                          ((step.yesBranch && step.yesBranch.length > 0) ||
                            (step.noBranch && step.noBranch.length > 0)) && (
                            <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2">
                              <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2.5 space-y-1.5">
                                <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-800">
                                  Yes Path
                                </p>
                                {(step.yesBranch ?? []).length === 0 ? (
                                  <p className="text-[11px] text-slate-500">No steps</p>
                                ) : (
                                  (step.yesBranch ?? []).map((ys) => (
                                    <div key={ys.id} className="text-[11px]">
                                      <p className="font-semibold text-slate-900">{ys.title}</p>
                                      <p className="font-mono text-[10px] text-emerald-800/80">
                                        {ys.category} · {ys.configSummary}
                                      </p>
                                    </div>
                                  ))
                                )}
                              </div>
                              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                                  No Path
                                </p>
                                {(step.noBranch ?? []).length === 0 ? (
                                  <p className="text-[11px] text-slate-500">No steps</p>
                                ) : (
                                  (step.noBranch ?? []).map((ns) => (
                                    <div key={ns.id} className="text-[11px]">
                                      <p className="font-semibold text-slate-900">{ns.title}</p>
                                      <p className="font-mono text-[10px] text-slate-500">
                                        {ns.category} · {ns.configSummary}
                                      </p>
                                    </div>
                                  ))
                                )}
                              </div>
                            </div>
                          )}
                      </div>
                    );
                  })}
                </div>

                {aiError && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>{aiError}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    disabled={isGeneratingAi}
                    onClick={() => {
                      setAiDraft(null);
                      setAiError(null);
                    }}
                    className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Edit Prompt
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isGeneratingAi}
                      onClick={requestAiWorkflowDraft}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                    >
                      {isGeneratingAi ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" />
                      )}
                      Regenerate
                    </button>
                    <button
                      type="button"
                      disabled={isGeneratingAi}
                      onClick={handleInsertAiDraft}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Insert to Canvas
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {showTemplates && (
        <WorkflowTemplateGalleryModal
          templates={WORKFLOW_TEMPLATES}
          existingWorkflows={workflows}
          onImport={(tpl, activateOnImport) => handleUseTemplate(tpl, activateOnImport)}
          onClose={() => setShowTemplates(false)}
        />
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
