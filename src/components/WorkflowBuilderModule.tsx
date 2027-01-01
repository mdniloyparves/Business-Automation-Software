import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BarChart3,
  Cable,
  Calendar,
  CheckCircle2,
  CornerDownRight,
  GitBranch,
  GripVertical,
  Headphones,
  Layers,
  Loader2,
  Minus,
  Play,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Spline,
  Trash2,
  TrendingUp,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import { WORKFLOW_TEMPLATES, formatCurrency } from '../data/demoData';
import { WorkflowAnalyticsModal } from './WorkflowAnalyticsModal';
import { WorkflowPerformanceTab } from './WorkflowPerformanceTab';
import { WorkflowTemplateGalleryModal } from './WorkflowTemplateGalleryModal';
import {
  WIRE_COLOR_HEX,
  WIRE_STYLE_META,
  computeWirePath,
  type WirePoint,
} from '../utils/workflowWirePath';
import type {
  Workflow,
  WorkflowConnection,
  WorkflowNodeType,
  WorkflowStep,
  WorkflowTemplate,
  WorkflowWireColor,
  WorkflowWireStyle,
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

type NodeDragPayload =
  | { kind: 'main'; stepId: string; fromIndex: number }
  | {
      kind: 'branch';
      stepId: string;
      parentConditionId: string;
      fromBranch: 'yesBranch' | 'noBranch';
      fromIndex: number;
    };

type DropSlotTarget =
  | { kind: 'main'; toIndex: number }
  | {
      kind: 'branch';
      parentConditionId: string;
      toBranch: 'yesBranch' | 'noBranch';
      toIndex: number;
    };

interface DrawingWireState {
  sourceId: string;
  sourcePort: 'main' | 'yes' | 'no';
  startPoint: WirePoint;
  currentPoint: WirePoint;
  mode: 'drag' | 'click';
}

interface PortMap {
  portIn: Record<string, WirePoint>;
  portOut: Record<string, WirePoint>;
  branchTop: Record<string, WirePoint>;
  afterBlock: Record<string, WirePoint>;
  width: number;
  height: number;
}

const EMPTY_PORT_MAP: PortMap = {
  portIn: {},
  portOut: {},
  branchTop: {},
  afterBlock: {},
  width: 0,
  height: 0,
};

const WIRE_COLOR_OPTIONS: WorkflowWireColor[] = ['blue', 'emerald', 'amber', 'slate', 'rose'];

const WIRE_STYLE_OPTIONS: WorkflowWireStyle[] = ['bezier', 'orthogonal', 'straight'];

const NODE_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 32,
  mass: 0.82,
};

const DROP_SLOT_SPRING = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 34,
  mass: 0.62,
};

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
  const [activeTab, setActiveTab] = useState<'builder' | 'analytics'>('builder');
  const [selectedRef, setSelectedRef] = useState<SelectedStepRef | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [testFeedback, setTestFeedback] = useState<string | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const [analyticsWorkflowId, setAnalyticsWorkflowId] = useState<string | null>(null);

  const handleJumpToNode = useCallback(
    (workflowId: string, stepId: string) => {
      const targetWf = workflows.find((w) => w.id === workflowId);
      setSelectedId(workflowId);
      setActiveTab('builder');
      if (!targetWf) {
        setSelectedRef(null);
        return;
      }
      if (targetWf.steps.some((s) => s.id === stepId)) {
        setSelectedRef({ stepId });
        return;
      }
      for (const s of targetWf.steps) {
        if (s.yesBranch?.some((child) => child.id === stepId)) {
          setSelectedRef({ stepId, parentConditionId: s.id, branch: 'yesBranch' });
          return;
        }
        if (s.noBranch?.some((child) => child.id === stepId)) {
          setSelectedRef({ stepId, parentConditionId: s.id, branch: 'noBranch' });
          return;
        }
      }
      setSelectedRef(null);
    },
    [workflows]
  );

  // Drag-and-drop node reordering state
  const [dragPayload, setDragPayload] = useState<NodeDragPayload | null>(null);
  const [dropTarget, setDropTarget] = useState<DropSlotTarget | null>(null);
  const [recentlyMovedNodeId, setRecentlyMovedNodeId] = useState<string | null>(null);
  const snapTimerRef = useRef<number | null>(null);
  const springSyncRafRef = useRef<number | null>(null);

  // Custom connection wire state
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [portMap, setPortMap] = useState<PortMap>(EMPTY_PORT_MAP);
  const [drawingWire, setDrawingWire] = useState<DrawingWireState | null>(null);
  const [hoveredInputNodeId, setHoveredInputNodeId] = useState<string | null>(null);
  const [connectModeArmed, setConnectModeArmed] = useState(false);
  const [wireDragState, setWireDragState] = useState<{
    wireId: string;
    anchorX: number;
    startOffset: number;
    baseStartX: number;
  } | null>(null);
  const [canvasNotice, setCanvasNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const suppressPortClickRef = useRef(false);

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
  const execTimersRef = useRef<number[]>([]);

  const showNotice = useCallback((message: string) => {
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    setCanvasNotice(message);
    noticeTimerRef.current = window.setTimeout(() => {
      setCanvasNotice(null);
    }, 2800);
  }, []);

  const clearExecTimers = useCallback(() => {
    execTimersRef.current.forEach((id) => window.clearTimeout(id));
    execTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearExecTimers();
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      if (snapTimerRef.current) window.clearTimeout(snapTimerRef.current);
      if (springSyncRafRef.current) window.cancelAnimationFrame(springSyncRafRef.current);
    };
  }, [clearExecTimers]);

  // Reset running visual & selection state when switching workflows
  useEffect(() => {
    clearExecTimers();
    setIsTestRunning(false);
    setActiveExecNodeId(null);
    setCompletedExecNodeIds([]);
    setActiveConnectorIndex(null);
    setActiveForkConditionId(null);
    setExecProgressLabel(null);
    setSelectedWireId(null);
    setDrawingWire(null);
    setConnectModeArmed(false);
    setDragPayload(null);
    setDropTarget(null);
  }, [selectedId, clearExecTimers]);

  useEffect(() => {
    if (initialOpenAiModal) {
      setShowAiModal(true);
      onResetAiModal?.();
    }
  }, [initialOpenAiModal, onResetAiModal]);

  const activeWorkflow = useMemo(
    () => workflows.find((w) => w.id === selectedId) ?? workflows[0] ?? null,
    [workflows, selectedId]
  );

  const activeWireStyle: WorkflowWireStyle = activeWorkflow?.wireStyle ?? 'bezier';
  const customConnections = useMemo(
    () => activeWorkflow?.customConnections ?? [],
    [activeWorkflow?.customConnections]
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

  const nodeLookup = useMemo(() => {
    const map: Record<string, { title: string; type: WorkflowNodeType; branchLabel?: string }> = {};
    if (!activeWorkflow) return map;
    for (const s of activeWorkflow.steps) {
      map[s.id] = { title: s.title, type: s.type };
      for (const ys of s.yesBranch ?? []) {
        map[ys.id] = { title: ys.title, type: ys.type, branchLabel: 'Yes Path' };
      }
      for (const ns of s.noBranch ?? []) {
        map[ns.id] = { title: ns.title, type: ns.type, branchLabel: 'No Path' };
      }
    }
    return map;
  }, [activeWorkflow]);

  const activeStep = useMemo(() => {
    if (!activeWorkflow || !selectedRef) return null;
    if (selectedRef.parentConditionId && selectedRef.branch) {
      const parent = activeWorkflow.steps.find((s) => s.id === selectedRef.parentConditionId);
      const list = parent?.[selectedRef.branch] ?? [];
      return list.find((s) => s.id === selectedRef.stepId) ?? null;
    }
    return activeWorkflow.steps.find((s) => s.id === selectedRef.stepId) ?? null;
  }, [activeWorkflow, selectedRef]);

  const selectedWire = useMemo(
    () => (selectedWireId ? customConnections.find((c) => c.id === selectedWireId) ?? null : null),
    [customConnections, selectedWireId]
  );

  const measurePorts = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const stageRect = stage.getBoundingClientRect();
    const portIn: Record<string, WirePoint> = {};
    const portOut: Record<string, WirePoint> = {};
    const branchTop: Record<string, WirePoint> = {};
    const afterBlock: Record<string, WirePoint> = {};

    stage.querySelectorAll<HTMLElement>('[data-port-in]').forEach((el) => {
      const id = el.dataset.portIn;
      if (!id) return;
      const r = el.getBoundingClientRect();
      portIn[id] = {
        x: r.left - stageRect.left + r.width / 2,
        y: r.top - stageRect.top + r.height / 2,
      };
    });

    stage.querySelectorAll<HTMLElement>('[data-port-out]').forEach((el) => {
      const key = el.dataset.portOut;
      if (!key) return;
      const r = el.getBoundingClientRect();
      portOut[key] = {
        x: r.left - stageRect.left + r.width / 2,
        y: r.top - stageRect.top + r.height / 2,
      };
    });

    stage.querySelectorAll<HTMLElement>('[data-branch-box]').forEach((el) => {
      const key = el.dataset.branchBox;
      if (!key) return;
      const r = el.getBoundingClientRect();
      branchTop[key] = {
        x: r.left - stageRect.left + r.width / 2,
        y: r.top - stageRect.top,
      };
    });

    stage.querySelectorAll<HTMLElement>('[data-after-block]').forEach((el) => {
      const key = el.dataset.afterBlock;
      if (!key) return;
      const r = el.getBoundingClientRect();
      afterBlock[key] = {
        x: r.left - stageRect.left + r.width / 2,
        y: r.top - stageRect.top + r.height / 2,
      };
    });

    setPortMap({
      portIn,
      portOut,
      branchTop,
      afterBlock,
      width: stage.scrollWidth,
      height: stage.scrollHeight,
    });
  }, []);

  /**
   * Re-measures SVG port anchors continuously while Framer Motion spring layout
   * animations are running so wires track moving nodes smoothly in real time.
   */
  const syncPortsDuringSpring = useCallback(
    (durationMs = 460) => {
      if (springSyncRafRef.current) window.cancelAnimationFrame(springSyncRafRef.current);
      const start = performance.now();
      const tick = (now: number) => {
        measurePorts();
        if (now - start < durationMs) {
          springSyncRafRef.current = window.requestAnimationFrame(tick);
        } else {
          springSyncRafRef.current = null;
        }
      };
      springSyncRafRef.current = window.requestAnimationFrame(tick);
    },
    [measurePorts]
  );

  const triggerSnapFeedback = useCallback(
    (nodeId: string) => {
      if (snapTimerRef.current) window.clearTimeout(snapTimerRef.current);
      setRecentlyMovedNodeId(nodeId);
      syncPortsDuringSpring(480);
      snapTimerRef.current = window.setTimeout(() => {
        setRecentlyMovedNodeId((curr) => (curr === nodeId ? null : curr));
      }, 720);
    },
    [syncPortsDuringSpring]
  );

  useLayoutEffect(() => {
    measurePorts();
    const raf = window.requestAnimationFrame(measurePorts);
    return () => window.cancelAnimationFrame(raf);
  }, [
    measurePorts,
    activeWorkflow?.id,
    activeWorkflow?.steps,
    activeWireStyle,
    customConnections,
    dragPayload,
    isTestRunning,
  ]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      measurePorts();
    });
    ro.observe(stage);
    window.addEventListener('resize', measurePorts);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measurePorts);
    };
  }, [measurePorts, activeWorkflow?.id]);

  // Escape key cancels wire drawing / connect mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (drawingWire) setDrawingWire(null);
        if (connectModeArmed) setConnectModeArmed(false);
        if (wireDragState) setWireDragState(null);
        setHoveredInputNodeId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawingWire, connectModeArmed, wireDragState]);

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
    triggerSnapFeedback(item.id);
  };

  // Drag-and-drop node reordering handlers
  const clearDragState = useCallback(() => {
    setDragPayload(null);
    setDropTarget(null);
  }, []);

  const handleMainDragStart = (e: React.DragEvent, stepId: string, fromIndex: number) => {
    if (isTestRunning || drawingWire || wireDragState || connectModeArmed) {
      e.preventDefault();
      return;
    }
    const payload: NodeDragPayload = { kind: 'main', stepId, fromIndex };
    setDragPayload(payload);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', stepId);
  };

  const handleBranchDragStart = (
    e: React.DragEvent,
    stepId: string,
    parentConditionId: string,
    fromBranch: 'yesBranch' | 'noBranch',
    fromIndex: number
  ) => {
    e.stopPropagation();
    if (isTestRunning || drawingWire || wireDragState || connectModeArmed) {
      e.preventDefault();
      return;
    }
    const payload: NodeDragPayload = {
      kind: 'branch',
      stepId,
      parentConditionId,
      fromBranch,
      fromIndex,
    };
    setDragPayload(payload);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', stepId);
  };

  const handleDropOnMainSlot = (e: React.DragEvent, toIndex: number) => {
    e.preventDefault();
    if (!activeWorkflow || !dragPayload || dragPayload.kind !== 'main') {
      clearDragState();
      return;
    }
    const { fromIndex } = dragPayload;
    // Dropping in the same slot does nothing
    if (toIndex === fromIndex || toIndex === fromIndex + 1) {
      clearDragState();
      return;
    }
    const copy = [...activeWorkflow.steps];
    const [moved] = copy.splice(fromIndex, 1);
    const adjustedIndex = fromIndex < toIndex ? toIndex - 1 : toIndex;
    copy.splice(adjustedIndex, 0, moved);
    onUpdateWorkflow({ ...activeWorkflow, steps: copy });
    setSelectedRef({ stepId: moved.id });
    setSelectedWireId(null);
    triggerSnapFeedback(moved.id);
    showNotice(`Moved "${moved.title}" to position ${adjustedIndex + 1}.`);
    clearDragState();
  };

  const handleDropOnBranchSlot = (
    e: React.DragEvent,
    targetConditionId: string,
    targetBranch: 'yesBranch' | 'noBranch',
    toIndex: number
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (!activeWorkflow || !dragPayload || dragPayload.kind !== 'branch') {
      clearDragState();
      return;
    }
    const { stepId, parentConditionId, fromBranch, fromIndex } = dragPayload;
    if (
      parentConditionId === targetConditionId &&
      fromBranch === targetBranch &&
      (toIndex === fromIndex || toIndex === fromIndex + 1)
    ) {
      clearDragState();
      return;
    }

    const sourceCond = activeWorkflow.steps.find((s) => s.id === parentConditionId);
    const movedStep = (sourceCond?.[fromBranch] ?? []).find((bs) => bs.id === stepId);
    if (!movedStep) {
      clearDragState();
      return;
    }

    const isSameBranch = parentConditionId === targetConditionId && fromBranch === targetBranch;
    const adjustedIndex = isSameBranch && fromIndex < toIndex ? toIndex - 1 : toIndex;

    const updatedSteps = activeWorkflow.steps.map((s) => {
      if (s.id !== parentConditionId && s.id !== targetConditionId) return s;

      if (isSameBranch && s.id === parentConditionId) {
        const list = [...(s[fromBranch] ?? [])];
        const [item] = list.splice(fromIndex, 1);
        list.splice(adjustedIndex, 0, item);
        return { ...s, [fromBranch]: list };
      }

      if (s.id === parentConditionId && s.id === targetConditionId) {
        const sourceList = (s[fromBranch] ?? []).filter((bs) => bs.id !== stepId);
        const targetList = [...(s[targetBranch] ?? [])];
        targetList.splice(adjustedIndex, 0, {
          ...movedStep,
          category:
            movedStep.category === 'Yes Action' || movedStep.category === 'No Action'
              ? targetBranch === 'yesBranch'
                ? 'Yes Action'
                : 'No Action'
              : movedStep.category,
        });
        return {
          ...s,
          [fromBranch]: sourceList,
          [targetBranch]: targetList,
        };
      }

      if (s.id === parentConditionId) {
        return {
          ...s,
          [fromBranch]: (s[fromBranch] ?? []).filter((bs) => bs.id !== stepId),
        };
      }

      const targetList = [...(s[targetBranch] ?? [])];
      targetList.splice(adjustedIndex, 0, movedStep);
      return { ...s, [targetBranch]: targetList };
    });

    onUpdateWorkflow({ ...activeWorkflow, steps: updatedSteps });
    setSelectedRef({
      stepId: movedStep.id,
      parentConditionId: targetConditionId,
      branch: targetBranch,
    });
    setSelectedWireId(null);
    triggerSnapFeedback(movedStep.id);
    showNotice(
      isSameBranch
        ? `Reordered "${movedStep.title}" in ${targetBranch === 'yesBranch' ? 'Yes Path' : 'No Path'}.`
        : `Moved "${movedStep.title}" to ${targetBranch === 'yesBranch' ? 'Yes Path' : 'No Path'}.`
    );
    clearDragState();
  };

  // Custom wire path & connection handlers
  const handleSetWireStyle = (wireStyle: WorkflowWireStyle) => {
    if (!activeWorkflow) return;
    onUpdateWorkflow({ ...activeWorkflow, wireStyle });
    showNotice(`Switched wire paths to ${WIRE_STYLE_META[wireStyle].label}.`);
  };

  const getStageRelativePoint = useCallback((clientX: number, clientY: number): WirePoint => {
    const stage = stageRef.current;
    if (!stage) return { x: 0, y: 0 };
    const rect = stage.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }, []);

  const handleCompleteWire = useCallback(
    (sourceId: string, sourcePort: 'main' | 'yes' | 'no', targetId: string) => {
      if (!activeWorkflow) return;
      if (sourceId === targetId) {
        showNotice('Choose a different target node to connect.');
        return;
      }
      const existing = activeWorkflow.customConnections ?? [];
      if (existing.some((c) => c.sourceId === sourceId && c.targetId === targetId)) {
        const dup = existing.find((c) => c.sourceId === sourceId && c.targetId === targetId);
        if (dup) {
          setSelectedWireId(dup.id);
          setSelectedRef(null);
        }
        showNotice('Connection already exists — opened in inspector.');
        return;
      }

      const startPt =
        portMap.portOut[`${sourceId}:${sourcePort}`] ?? portMap.portOut[`${sourceId}:main`];
      const endPt = portMap.portIn[targetId];
      const sameColumn = startPt && endPt ? Math.abs(startPt.x - endPt.x) < 40 : true;
      const isUpward = startPt && endPt ? endPt.y < startPt.y - 10 : false;
      const defaultOffset = isUpward
        ? 195
        : sameColumn && Math.abs((endPt?.y ?? 0) - (startPt?.y ?? 0)) > 170
          ? 165
          : 0;

      const defaultColor: WorkflowWireColor =
        sourcePort === 'yes' ? 'emerald' : sourcePort === 'no' ? 'slate' : 'blue';

      const newWire: WorkflowConnection = {
        id: `wire-${Date.now()}`,
        sourceId,
        targetId,
        sourcePort,
        style: activeWorkflow.wireStyle ?? 'bezier',
        bendOffset: defaultOffset,
        color: defaultColor,
        dashed: isUpward,
        label: isUpward ? 'Retry loop' : sourcePort === 'yes' ? 'Yes route' : sourcePort === 'no' ? 'Fallback' : '',
      };

      onUpdateWorkflow({
        ...activeWorkflow,
        customConnections: [...existing, newWire],
      });
      setSelectedWireId(newWire.id);
      setSelectedRef(null);
      setConnectModeArmed(false);
      setDrawingWire(null);
      setHoveredInputNodeId(null);
      showNotice(
        `Connected "${nodeLookup[sourceId]?.title ?? 'Step'}" → "${nodeLookup[targetId]?.title ?? 'Step'}".`
      );
    },
    [activeWorkflow, nodeLookup, onUpdateWorkflow, portMap.portIn, portMap.portOut, showNotice]
  );

  const handleStartWirePointerDown = (
    e: React.PointerEvent,
    sourceId: string,
    sourcePort: 'main' | 'yes' | 'no'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    if (isTestRunning) return;
    if (drawingWire?.mode === 'click' && drawingWire.sourceId === sourceId) {
      suppressPortClickRef.current = true;
      setDrawingWire(null);
      setHoveredInputNodeId(null);
      return;
    }
    suppressPortClickRef.current = true;
    const outKey = `${sourceId}:${sourcePort}`;
    const startPt =
      portMap.portOut[outKey] ?? portMap.portOut[`${sourceId}:main`] ?? getStageRelativePoint(e.clientX, e.clientY);
    setSelectedWireId(null);
    setDrawingWire({
      sourceId,
      sourcePort,
      startPoint: startPt,
      currentPoint: getStageRelativePoint(e.clientX, e.clientY),
      mode: 'drag',
    });
  };

  const handleStartWireClick = (
    e: React.MouseEvent,
    sourceId: string,
    sourcePort: 'main' | 'yes' | 'no'
  ) => {
    e.stopPropagation();
    if (suppressPortClickRef.current) {
      suppressPortClickRef.current = false;
      return;
    }
    if (isTestRunning) return;
    if (drawingWire && drawingWire.sourceId === sourceId) {
      setDrawingWire(null);
      setHoveredInputNodeId(null);
      return;
    }
    const outKey = `${sourceId}:${sourcePort}`;
    const startPt = portMap.portOut[outKey] ?? portMap.portOut[`${sourceId}:main`];
    if (!startPt) return;
    setSelectedWireId(null);
    setDrawingWire({
      sourceId,
      sourcePort,
      startPoint: startPt,
      currentPoint: startPt,
      mode: 'click',
    });
    showNotice('Click any highlighted top input port to finish the wire.');
  };

  // Global pointer tracking for live wire drawing & wire bend dragging
  useEffect(() => {
    if (!drawingWire && !wireDragState) return;

    const onPointerMove = (e: PointerEvent) => {
      if (drawingWire) {
        const pt = getStageRelativePoint(e.clientX, e.clientY);
        setDrawingWire((prev) => (prev ? { ...prev, currentPoint: pt } : null));

        // Snap-detect closest input port within 42px
        let closestId: string | null = null;
        let closestDist = 42;
        Object.entries(portMap.portIn).forEach(([id, port]) => {
          if (id === drawingWire.sourceId) return;
          const dist = Math.hypot(port.x - pt.x, port.y - pt.y);
          if (dist < closestDist) {
            closestDist = dist;
            closestId = id;
          }
        });
        setHoveredInputNodeId(closestId);
      } else if (wireDragState && activeWorkflow) {
        const pt = getStageRelativePoint(e.clientX, e.clientY);
        const deltaX = pt.x - wireDragState.anchorX;
        const nextOffset = Math.max(-240, Math.min(240, Math.round(wireDragState.startOffset + deltaX)));
        onUpdateWorkflow({
          ...activeWorkflow,
          customConnections: (activeWorkflow.customConnections ?? []).map((c) =>
            c.id === wireDragState.wireId ? { ...c, bendOffset: nextOffset } : c
          ),
        });
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (drawingWire) {
        const pt = getStageRelativePoint(e.clientX, e.clientY);
        const movedDist = Math.hypot(
          pt.x - drawingWire.startPoint.x,
          pt.y - drawingWire.startPoint.y
        );

        if (drawingWire.mode === 'drag' && movedDist < 10) {
          // Short tap turns into click-to-connect mode
          setDrawingWire((prev) => (prev ? { ...prev, mode: 'click' } : null));
          showNotice('Now click any target node input port to connect (Esc to cancel).');
          return;
        }

        // Check hovered input port or element under cursor
        let targetId = hoveredInputNodeId;
        if (!targetId) {
          const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
          const nodeEl = el?.closest('[data-node-id]') as HTMLElement | null;
          if (nodeEl?.dataset.nodeId && nodeEl.dataset.nodeId !== drawingWire.sourceId) {
            targetId = nodeEl.dataset.nodeId;
          }
        }

        if (targetId && targetId !== drawingWire.sourceId) {
          handleCompleteWire(drawingWire.sourceId, drawingWire.sourcePort, targetId);
        } else if (drawingWire.mode === 'drag') {
          setDrawingWire(null);
          setHoveredInputNodeId(null);
        }
      }
      if (wireDragState) {
        setWireDragState(null);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [
    drawingWire,
    wireDragState,
    hoveredInputNodeId,
    portMap.portIn,
    activeWorkflow,
    getStageRelativePoint,
    handleCompleteWire,
    onUpdateWorkflow,
    showNotice,
  ]);

  const handleUpdateWire = (wireId: string, patch: Partial<WorkflowConnection>) => {
    if (!activeWorkflow) return;
    onUpdateWorkflow({
      ...activeWorkflow,
      customConnections: (activeWorkflow.customConnections ?? []).map((c) =>
        c.id === wireId ? { ...c, ...patch } : c
      ),
    });
  };

  const handleReverseWire = (wireId: string) => {
    if (!activeWorkflow) return;
    onUpdateWorkflow({
      ...activeWorkflow,
      customConnections: (activeWorkflow.customConnections ?? []).map((c) =>
        c.id === wireId
          ? {
              ...c,
              sourceId: c.targetId,
              targetId: c.sourceId,
              sourcePort: 'main',
            }
          : c
      ),
    });
    showNotice('Reversed wire direction.');
  };

  const handleDeleteWire = (wireId: string) => {
    if (!activeWorkflow) return;
    onUpdateWorkflow({
      ...activeWorkflow,
      customConnections: (activeWorkflow.customConnections ?? []).filter((c) => c.id !== wireId),
    });
    if (selectedWireId === wireId) setSelectedWireId(null);
    showNotice('Custom wire removed.');
  };

  const handleClearCustomWires = () => {
    if (!activeWorkflow) return;
    onUpdateWorkflow({ ...activeWorkflow, customConnections: [] });
    setSelectedWireId(null);
    showNotice('Cleared all custom connection wires.');
  };

  const handleDeleteSelectedStep = () => {
    if (!activeWorkflow || !selectedRef) return;
    if (selectedRef.parentConditionId && selectedRef.branch) {
      const branchKey = selectedRef.branch;
      const prunedConnections = (activeWorkflow.customConnections ?? []).filter(
        (c) => c.sourceId !== selectedRef.stepId && c.targetId !== selectedRef.stepId
      );
      onUpdateWorkflow({
        ...activeWorkflow,
        customConnections: prunedConnections,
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
      const removedStep = activeWorkflow.steps.find((s) => s.id === selectedRef.stepId);
      const removedIds = new Set<string>([selectedRef.stepId]);
      removedStep?.yesBranch?.forEach((b) => removedIds.add(b.id));
      removedStep?.noBranch?.forEach((b) => removedIds.add(b.id));
      const prunedConnections = (activeWorkflow.customConnections ?? []).filter(
        (c) => !removedIds.has(c.sourceId) && !removedIds.has(c.targetId)
      );
      onUpdateWorkflow({
        ...activeWorkflow,
        customConnections: prunedConnections,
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
      <div className="flex flex-col items-start justify-between gap-3 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1"
            role="tablist"
            aria-label="Workflow module view"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'builder'}
              onClick={() => setActiveTab('builder')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'builder'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              Builder
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'analytics'}
              onClick={() => setActiveTab('analytics')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'analytics'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Performance Analytics
            </button>
          </div>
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

      {activeTab === 'analytics' ? (
        <WorkflowPerformanceTab
          workflows={workflows}
          selectedWorkflowId={activeWorkflow?.id}
          onJumpToNode={handleJumpToNode}
          onBrowseTemplates={() => setShowTemplates(true)}
        />
      ) : (
      /* Main Builder Split */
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

              {/* Canvas Wire Path & Drag-and-Drop Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-600">Wire Path</span>
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
                    {WIRE_STYLE_OPTIONS.map((styleOpt) => {
                      const isActive = activeWireStyle === styleOpt;
                      return (
                        <button
                          key={styleOpt}
                          type="button"
                          onClick={() => handleSetWireStyle(styleOpt)}
                          title={WIRE_STYLE_META[styleOpt].description}
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            isActive
                              ? 'bg-slate-900 text-white shadow-sm'
                              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          {styleOpt === 'bezier' && <Spline className="h-3 w-3" />}
                          {styleOpt === 'orthogonal' && <CornerDownRight className="h-3 w-3" />}
                          {styleOpt === 'straight' && <Minus className="h-3 w-3 -rotate-45" />}
                          {WIRE_STYLE_META[styleOpt].shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (connectModeArmed || drawingWire) {
                        setConnectModeArmed(false);
                        setDrawingWire(null);
                        setHoveredInputNodeId(null);
                      } else {
                        setConnectModeArmed(true);
                        showNotice('Drag from any node bottom port or click a source port to draw a wire.');
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      connectModeArmed || drawingWire
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700'
                    }`}
                  >
                    <Cable className="h-3 w-3" />
                    {drawingWire ? 'Cancel Wire' : connectModeArmed ? 'Connecting...' : 'Connect Wire'}
                  </button>

                  {customConnections.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearCustomWires}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600 whitespace-nowrap"
                      title="Remove all custom wires"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Clear {customConnections.length} wire{customConnections.length !== 1 ? 's' : ''}
                    </button>
                  )}
                </div>

                <AnimatePresence mode="wait">
                  <motion.p
                    key={canvasNotice ?? (dragPayload ? 'dragging' : drawingWire ? 'wiring' : 'idle')}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={DROP_SLOT_SPRING}
                    className="text-[11px] text-slate-500"
                  >
                    {canvasNotice ? (
                      <span className="font-medium text-blue-700">{canvasNotice}</span>
                    ) : dragPayload ? (
                      <span className="font-medium text-blue-700">Drop onto a highlighted blue slot</span>
                    ) : drawingWire ? (
                      <span className="font-medium text-blue-700">
                        Click any top node port to connect · Esc to cancel
                      </span>
                    ) : (
                      'Drag handles to reorder · Drag ports to wire'
                    )}
                  </motion.p>
                </AnimatePresence>
              </div>

              {/* Dotted Canvas + Side Step / Wire Inspector */}
              <MotionConfig reducedMotion="user">
              <div className="grid flex-1 grid-cols-1 lg:grid-cols-12">
                <div
                  className="workflow-canvas-grid relative min-h-[500px] overflow-auto lg:col-span-8"
                  onClick={(e) => {
                    if (e.target === e.currentTarget) {
                      setSelectedWireId(null);
                      if (drawingWire?.mode === 'click') {
                        setDrawingWire(null);
                        setHoveredInputNodeId(null);
                      }
                    }
                  }}
                >
                  <LayoutGroup id={`wf-canvas-${activeWorkflow.id}`}>
                  <div
                    ref={stageRef}
                    className="relative mx-auto flex min-w-[560px] max-w-3xl flex-col items-center px-14 py-7"
                  >
                    {/* Live SVG Wire Path Overlay */}
                    {portMap.width > 0 && portMap.height > 0 && (
                      <svg
                        className="pointer-events-none absolute inset-0 z-0 overflow-visible"
                        width={portMap.width}
                        height={portMap.height}
                        aria-hidden="true"
                      >
                        <defs>
                          {(['slate', 'emerald', 'blue', 'amber', 'rose'] as WorkflowWireColor[]).map(
                            (colorKey) => (
                              <marker
                                key={colorKey}
                                id={`wf-arrow-${colorKey}`}
                                viewBox="0 0 10 10"
                                refX="8"
                                refY="5"
                                markerWidth="6"
                                markerHeight="6"
                                orient="auto-start-reverse"
                              >
                                <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill={WIRE_COLOR_HEX[colorKey].stroke} />
                              </marker>
                            )
                          )}
                          <marker
                            id="wf-arrow-preview"
                            viewBox="0 0 10 10"
                            refX="8"
                            refY="5"
                            markerWidth="6"
                            markerHeight="6"
                            orient="auto-start-reverse"
                          >
                            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#2563eb" />
                          </marker>
                        </defs>

                        {/* 1. Primary Main Sequence Wires */}
                        {activeWorkflow.steps.map((step, index) => {
                          if (index >= activeWorkflow.steps.length - 1) return null;
                          const nextStep = activeWorkflow.steps[index + 1];
                          const isCondition = step.type === 'condition';
                          const start = isCondition
                            ? portMap.afterBlock[step.id] ?? portMap.portOut[`${step.id}:main`]
                            : portMap.portOut[`${step.id}:main`];
                          const end = portMap.portIn[nextStep.id];
                          if (!start || !end) return null;

                          const isConnectorActive = activeConnectorIndex === index;
                          const isNodeDone = completedExecNodeIds.includes(step.id);
                          const wireGeom = computeWirePath(start, end, activeWireStyle, 0);
                          const stroke =
                            isConnectorActive || isNodeDone ? '#10b981' : '#94a3b8';
                          const markerId =
                            isConnectorActive || isNodeDone ? 'wf-arrow-emerald' : 'wf-arrow-slate';

                          return (
                            <g key={`seq-${step.id}-${nextStep.id}`}>
                              <path
                                d={wireGeom.d}
                                fill="none"
                                stroke={stroke}
                                strokeWidth={isConnectorActive ? 2.5 : 1.75}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                markerEnd={`url(#${markerId})`}
                                className="transition-colors duration-200"
                              />
                              {isConnectorActive && (
                                <path
                                  d={wireGeom.d}
                                  fill="none"
                                  stroke="#34d399"
                                  strokeWidth={3}
                                  strokeLinecap="round"
                                  className="workflow-wire-animated"
                                />
                              )}
                            </g>
                          );
                        })}

                        {/* 2. Condition Yes / No Fork Wires */}
                        {activeWorkflow.steps.map((step) => {
                          if (step.type !== 'condition') return null;
                          const condOut = portMap.portOut[`${step.id}:main`];
                          const yesTarget = portMap.branchTop[`${step.id}:yesBranch`];
                          const noTarget = portMap.branchTop[`${step.id}:noBranch`];
                          if (!condOut) return null;
                          const isForkActive = activeForkConditionId === step.id;

                          return (
                            <g key={`fork-${step.id}`}>
                              {yesTarget && (() => {
                                const g = computeWirePath(
                                  condOut,
                                  yesTarget,
                                  activeWireStyle === 'straight' ? 'straight' : activeWireStyle,
                                  0,
                                  true
                                );
                                return (
                                  <>
                                    <path
                                      d={g.d}
                                      fill="none"
                                      stroke={isForkActive ? '#059669' : '#34d399'}
                                      strokeWidth={isForkActive ? 2.5 : 1.8}
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      markerEnd="url(#wf-arrow-emerald)"
                                    />
                                    {isForkActive && (
                                      <path
                                        d={g.d}
                                        fill="none"
                                        stroke="#10b981"
                                        strokeWidth={2.75}
                                        className="workflow-wire-animated"
                                      />
                                    )}
                                  </>
                                );
                              })()}
                              {noTarget && (() => {
                                const g = computeWirePath(
                                  condOut,
                                  noTarget,
                                  activeWireStyle === 'straight' ? 'straight' : activeWireStyle,
                                  0,
                                  true
                                );
                                return (
                                  <>
                                    <path
                                      d={g.d}
                                      fill="none"
                                      stroke={isForkActive ? '#64748b' : '#cbd5e1'}
                                      strokeWidth={1.7}
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      markerEnd="url(#wf-arrow-slate)"
                                    />
                                    {isForkActive && (
                                      <path
                                        d={g.d}
                                        fill="none"
                                        stroke="#94a3b8"
                                        strokeWidth={2.2}
                                        className="workflow-wire-animated"
                                      />
                                    )}
                                  </>
                                );
                              })()}
                            </g>
                          );
                        })}

                        {/* 3. Custom User-Drawn Connection Wires */}
                        {customConnections.map((conn) => {
                          const start =
                            portMap.portOut[`${conn.sourceId}:${conn.sourcePort ?? 'main'}`] ??
                            portMap.portOut[`${conn.sourceId}:main`];
                          const end = portMap.portIn[conn.targetId];
                          if (!start || !end) return null;

                          const styleToUse = conn.style ?? activeWireStyle;
                          const colorKey = conn.color ?? 'blue';
                          const colorMeta = WIRE_COLOR_HEX[colorKey];
                          const isSelected = selectedWireId === conn.id;
                          const isPulsing = activeExecNodeId === conn.sourceId;
                          const isUpward = end.y < start.y - 10;
                          const geom = computeWirePath(
                            start,
                            end,
                            styleToUse,
                            conn.bendOffset ?? 0,
                            isUpward
                          );

                          return (
                            <g key={conn.id} className="pointer-events-auto">
                              {/* Selection halo */}
                              {isSelected && (
                                <path
                                  d={geom.d}
                                  fill="none"
                                  stroke={colorMeta.stroke}
                                  strokeOpacity={0.22}
                                  strokeWidth={8}
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              )}
                              {/* Visible wire stroke */}
                              <motion.path
                                d={geom.d}
                                fill="none"
                                stroke={colorMeta.stroke}
                                strokeWidth={isSelected ? 2.8 : 2.1}
                                strokeDasharray={conn.dashed ? '6 5' : undefined}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                markerEnd={`url(#wf-arrow-${colorKey})`}
                                initial={{ pathLength: 0, opacity: 0 }}
                                animate={{ pathLength: 1, opacity: 1 }}
                                transition={{
                                  pathLength: { type: 'spring', stiffness: 260, damping: 28 },
                                  opacity: { duration: 0.2 },
                                }}
                                className={isPulsing ? 'workflow-wire-animated' : ''}
                              />
                              {/* Invisible generous click hit target */}
                              <path
                                d={geom.d}
                                fill="none"
                                stroke="transparent"
                                strokeWidth={16}
                                className="cursor-pointer"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedWireId(conn.id);
                                  setSelectedRef(null);
                                }}
                              />
                              {/* Midpoint label pill */}
                              {conn.label && (
                                <g
                                  transform={`translate(${geom.midX}, ${geom.midY - (isSelected ? 18 : 0)})`}
                                  className="cursor-pointer"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedWireId(conn.id);
                                    setSelectedRef(null);
                                  }}
                                >
                                  <rect
                                    x={-Math.max(36, conn.label.length * 3.8 + 12)}
                                    y={-10}
                                    width={Math.max(72, conn.label.length * 7.6 + 24)}
                                    height={20}
                                    rx={10}
                                    fill={colorMeta.badgeBg}
                                    stroke={isSelected ? colorMeta.stroke : colorMeta.badgeBorder}
                                    strokeWidth={isSelected ? 1.5 : 1}
                                  />
                                  <text
                                    x={0}
                                    y={3.5}
                                    textAnchor="middle"
                                    fill={colorMeta.badgeText}
                                    fontSize={10}
                                    fontWeight={600}
                                    fontFamily="var(--font-sans)"
                                  >
                                    {conn.label}
                                  </text>
                                </g>
                              )}
                              {/* Draggable bend handle when wire is selected */}
                              {isSelected && (
                                <g
                                  transform={`translate(${geom.handleX}, ${geom.handleY})`}
                                  className="cursor-ew-resize"
                                  onPointerDown={(e) => {
                                    e.stopPropagation();
                                    e.preventDefault();
                                    const pt = getStageRelativePoint(e.clientX, e.clientY);
                                    setWireDragState({
                                      wireId: conn.id,
                                      anchorX: pt.x,
                                      startOffset: conn.bendOffset ?? 0,
                                      baseStartX: start.x,
                                    });
                                  }}
                                >
                                  <title>Drag left or right to bend wire path</title>
                                  <circle
                                    r={8}
                                    fill="#ffffff"
                                    stroke={colorMeta.stroke}
                                    strokeWidth={2.5}
                                  />
                                  <circle r={2.5} fill={colorMeta.stroke} />
                                </g>
                              )}
                            </g>
                          );
                        })}

                        {/* 4. Live Drawing Preview Wire */}
                        {drawingWire && (() => {
                          const snapEnd =
                            hoveredInputNodeId && portMap.portIn[hoveredInputNodeId]
                              ? portMap.portIn[hoveredInputNodeId]
                              : drawingWire.currentPoint;
                          const previewGeom = computeWirePath(
                            drawingWire.startPoint,
                            snapEnd,
                            activeWireStyle,
                            0
                          );
                          return (
                            <path
                              d={previewGeom.d}
                              fill="none"
                              stroke="#2563eb"
                              strokeWidth={2.5}
                              strokeLinecap="round"
                              markerEnd="url(#wf-arrow-preview)"
                              className="workflow-wire-preview"
                            />
                          );
                        })()}
                      </svg>
                    )}

                    {/* Nodes & Drag-and-Drop Reorder Slots */}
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
                      const isBeingDragged =
                        dragPayload?.kind === 'main' && dragPayload.stepId === step.id;
                      const isInputDropTarget =
                        Boolean(drawingWire && drawingWire.sourceId !== step.id) &&
                        hoveredInputNodeId === step.id;
                      const isValidWireTarget = Boolean(
                        drawingWire && drawingWire.sourceId !== step.id
                      );

                      const isTopDropActive =
                        dragPayload?.kind === 'main' &&
                        dropTarget?.kind === 'main' &&
                        dropTarget.toIndex === index &&
                        dragPayload.fromIndex !== index &&
                        dragPayload.fromIndex + 1 !== index;

                      const isRecentlyMoved = recentlyMovedNodeId === step.id;

                      return (
                        <React.Fragment key={step.id}>
                          {/* Drop Slot Above Main Node */}
                          <motion.div
                            layout
                            transition={DROP_SLOT_SPRING}
                            onDragOver={(e) => {
                              if (dragPayload?.kind !== 'main') return;
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'move';
                              setDropTarget({ kind: 'main', toIndex: index });
                            }}
                            onDragLeave={() => {
                              if (dropTarget?.kind === 'main' && dropTarget.toIndex === index) {
                                setDropTarget(null);
                              }
                            }}
                            onDrop={(e) => handleDropOnMainSlot(e, index)}
                            className={`relative z-10 flex w-full max-w-md items-center justify-center ${
                              dragPayload?.kind === 'main'
                                ? isTopDropActive
                                  ? 'h-11 my-1.5'
                                  : 'h-6'
                                : index === 0
                                  ? 'h-2'
                                  : 'h-9'
                            }`}
                          >
                            <AnimatePresence>
                              {isTopDropActive && (
                                <motion.div
                                  key="active-drop-slot"
                                  initial={{ opacity: 0, scaleX: 0.88, scaleY: 0.55 }}
                                  animate={{ opacity: 1, scaleX: 1, scaleY: 1 }}
                                  exit={{ opacity: 0, scaleX: 0.9, scaleY: 0.5 }}
                                  transition={DROP_SLOT_SPRING}
                                  className="workflow-drop-indicator flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-blue-500 bg-blue-50/95 px-3 py-1.5 text-[11px] font-semibold text-blue-700"
                                >
                                  <span>Release to snap step here</span>
                                </motion.div>
                              )}
                              {!isTopDropActive && dragPayload?.kind === 'main' && (
                                <motion.div
                                  key="idle-drop-guide"
                                  initial={{ opacity: 0, scaleX: 0.6 }}
                                  animate={{ opacity: 1, scaleX: 1 }}
                                  exit={{ opacity: 0, scaleX: 0.6 }}
                                  transition={DROP_SLOT_SPRING}
                                  className="h-0.5 w-24 rounded-full bg-blue-200/80"
                                />
                              )}
                            </AnimatePresence>
                          </motion.div>

                          {/* Main Node Card */}
                          <motion.div
                            layout="position"
                            layoutId={`wf-main-node-${step.id}`}
                            data-node-id={step.id}
                            draggable={!isTestRunning && !drawingWire && !wireDragState && !connectModeArmed}
                            onDragStart={(e) =>
                              handleMainDragStart(
                                e as unknown as React.DragEvent,
                                step.id,
                                index
                              )
                            }
                            onDragEnd={clearDragState}
                            onLayoutAnimationStart={() => syncPortsDuringSpring(480)}
                            onLayoutAnimationComplete={measurePorts}
                            initial={{ opacity: 0, y: 12, scale: 0.96 }}
                            animate={
                              isBeingDragged
                                ? { opacity: 0.42, scale: 0.965, y: 0 }
                                : isRecentlyMoved
                                  ? {
                                      opacity: 1,
                                      y: 0,
                                      scale: [1.045, 0.992, 1],
                                      boxShadow: [
                                        '0 14px 28px -10px rgba(37, 99, 235, 0.32)',
                                        '0 4px 12px -4px rgba(37, 99, 235, 0.14)',
                                        '0 1px 2px 0 rgba(15, 23, 42, 0.05)',
                                      ],
                                    }
                                  : isNodeRunning
                                    ? { opacity: 1, y: 0, scale: 1.015 }
                                    : { opacity: 1, y: 0, scale: 1 }
                            }
                            transition={
                              isRecentlyMoved
                                ? {
                                    layout: NODE_SPRING,
                                    scale: { duration: 0.46, ease: [0.22, 1, 0.36, 1] },
                                    boxShadow: { duration: 0.65, ease: 'easeOut' },
                                  }
                                : { layout: NODE_SPRING, ...NODE_SPRING }
                            }
                            onClick={() => {
                              if (drawingWire && drawingWire.sourceId !== step.id) {
                                handleCompleteWire(
                                  drawingWire.sourceId,
                                  drawingWire.sourcePort,
                                  step.id
                                );
                                return;
                              }
                              setSelectedRef({ stepId: step.id });
                              setSelectedWireId(null);
                            }}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedRef({ stepId: step.id });
                                setSelectedWireId(null);
                              }
                            }}
                            className={`group relative z-10 w-full max-w-md rounded-xl border bg-white p-4 text-left transition-colors ${
                              isBeingDragged
                                ? 'border-dashed border-blue-400 shadow-none'
                                : isRecentlyMoved
                                  ? 'border-blue-500 ring-2 ring-blue-500/30'
                                  : isInputDropTarget
                                    ? 'border-blue-600 ring-4 ring-blue-500/25 shadow-md'
                                    : isNodeRunning
                                      ? 'workflow-node-running border-emerald-500'
                                      : isNodeDone
                                        ? 'border-emerald-400 bg-emerald-50/35'
                                        : isStepSelected
                                          ? 'border-blue-600 ring-2 ring-blue-600/20 shadow-sm'
                                          : `${style.border} hover:border-blue-400`
                            }`}
                          >
                            {/* Top Input Port */}
                            <button
                              type="button"
                              data-port-in={step.id}
                              aria-label={`Input port for ${step.title}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (drawingWire && drawingWire.sourceId !== step.id) {
                                  handleCompleteWire(
                                    drawingWire.sourceId,
                                    drawingWire.sourcePort,
                                    step.id
                                  );
                                }
                              }}
                              className={`absolute -top-2 left-1/2 -translate-x-1/2 flex h-4 w-4 items-center justify-center rounded-full border-2 transition-all ${
                                isInputDropTarget
                                  ? 'scale-125 border-blue-600 bg-blue-600 shadow-md'
                                  : isValidWireTarget
                                    ? 'scale-110 border-blue-500 bg-blue-50 hover:bg-blue-600'
                                    : 'border-slate-300 bg-white group-hover:border-blue-400'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isInputDropTarget ? 'bg-white' : isValidWireTarget ? 'bg-blue-500' : 'bg-slate-400'
                                }`}
                              />
                            </button>

                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="flex h-6 w-4 shrink-0 cursor-grab items-center justify-center rounded text-slate-300 hover:bg-slate-100 hover:text-slate-600 active:cursor-grabbing"
                                  title="Drag to reorder node"
                                >
                                  <GripVertical className="h-3.5 w-3.5" />
                                </span>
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
                                className="flex items-center gap-0.5 shrink-0"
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
                            <p className="mt-2 pl-6 text-xs text-slate-600">{step.description}</p>
                            <p className="mt-2.5 border-t border-slate-100 pt-2 pl-6 font-mono text-[11px] text-slate-500">
                              {step.configSummary}
                            </p>

                            {/* Bottom Output Port (Drag or click to draw custom wire) */}
                            <button
                              type="button"
                              data-port-out={`${step.id}:main`}
                              aria-label={`Draw wire from ${step.title}`}
                              title="Drag or click to draw a custom connection wire"
                              onPointerDown={(e) => handleStartWirePointerDown(e, step.id, 'main')}
                              onClick={(e) => handleStartWireClick(e, step.id, 'main')}
                              className={`absolute -bottom-2 left-1/2 -translate-x-1/2 flex h-4 w-4 items-center justify-center rounded-full border-2 transition-all cursor-crosshair ${
                                connectModeArmed || drawingWire?.sourceId === step.id
                                  ? 'scale-125 border-blue-600 bg-blue-600 shadow-md'
                                  : 'border-slate-300 bg-white group-hover:border-blue-500 hover:scale-125 hover:border-blue-600 hover:bg-blue-50'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  connectModeArmed || drawingWire?.sourceId === step.id
                                    ? 'bg-white'
                                    : 'bg-blue-500'
                                }`}
                              />
                            </button>
                          </motion.div>

                          {/* Branching Yes / No Paths below Condition Nodes */}
                          {isCondition && (
                            <motion.div
                              layout="position"
                              transition={NODE_SPRING}
                              className="relative z-10 w-full max-w-2xl pt-9"
                            >
                              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                {(['yesBranch', 'noBranch'] as const).map((branchKey) => {
                                  const isYes = branchKey === 'yesBranch';
                                  const bSteps = isYes ? yesSteps : noSteps;
                                  const isBranchDropHover =
                                    dragPayload?.kind === 'branch' &&
                                    dropTarget?.kind === 'branch' &&
                                    dropTarget.parentConditionId === step.id &&
                                    dropTarget.toBranch === branchKey;

                                  return (
                                    <div
                                      key={branchKey}
                                      data-branch-box={`${step.id}:${branchKey}`}
                                      onDragOver={(e) => {
                                        if (dragPayload?.kind !== 'branch') return;
                                        e.preventDefault();
                                        e.dataTransfer.dropEffect = 'move';
                                        setDropTarget({
                                          kind: 'branch',
                                          parentConditionId: step.id,
                                          toBranch: branchKey,
                                          toIndex: bSteps.length,
                                        });
                                      }}
                                      onDrop={(e) =>
                                        handleDropOnBranchSlot(e, step.id, branchKey, bSteps.length)
                                      }
                                      className={`rounded-xl border p-3 transition-colors ${
                                        isBranchDropHover
                                          ? 'border-blue-500 bg-blue-50/75 ring-2 ring-blue-500/20'
                                          : isYes
                                            ? isForkActive
                                              ? 'border-emerald-400 bg-emerald-50/80'
                                              : 'border-emerald-200 bg-emerald-50/50'
                                            : 'border-slate-300 bg-slate-100/75'
                                      }`}
                                    >
                                      <div className="mb-2.5 flex items-center justify-between">
                                        <span
                                          className={`text-[11px] font-bold ${
                                            isYes ? 'text-emerald-800' : 'text-slate-700'
                                          }`}
                                        >
                                          {isYes ? 'Yes Path' : 'No Path'}
                                          {isYes && isForkActive ? ' · Active Route' : ''}
                                        </span>
                                        <span
                                          className={`font-mono text-[10px] tabular-nums ${
                                            isYes ? 'text-emerald-700' : 'text-slate-500'
                                          }`}
                                        >
                                          {bSteps.length} step{bSteps.length !== 1 ? 's' : ''}
                                        </span>
                                      </div>

                                      <div className="space-y-1.5">
                                        {bSteps.map((bStep, bIndex) => {
                                          const isSelectedBranch =
                                            selectedRef?.stepId === bStep.id &&
                                            selectedRef.parentConditionId === step.id &&
                                            selectedRef.branch === branchKey;
                                          const isBranchRunning = activeExecNodeId === bStep.id;
                                          const isBranchDone = completedExecNodeIds.includes(bStep.id);
                                          const isBranchDragging =
                                            dragPayload?.kind === 'branch' &&
                                            dragPayload.stepId === bStep.id;
                                          const isBranchWireTarget = Boolean(
                                            drawingWire && drawingWire.sourceId !== bStep.id
                                          );
                                          const isBranchInputHover =
                                            isBranchWireTarget && hoveredInputNodeId === bStep.id;
                                          const isBranchSlotActive =
                                            dragPayload?.kind === 'branch' &&
                                            dropTarget?.kind === 'branch' &&
                                            dropTarget.parentConditionId === step.id &&
                                            dropTarget.toBranch === branchKey &&
                                            dropTarget.toIndex === bIndex;

                                          return (
                                            <React.Fragment key={bStep.id}>
                                              <motion.div
                                                layout
                                                transition={DROP_SLOT_SPRING}
                                                onDragOver={(e) => {
                                                  if (dragPayload?.kind !== 'branch') return;
                                                  e.preventDefault();
                                                  e.stopPropagation();
                                                  setDropTarget({
                                                    kind: 'branch',
                                                    parentConditionId: step.id,
                                                    toBranch: branchKey,
                                                    toIndex: bIndex,
                                                  });
                                                }}
                                                onDrop={(e) =>
                                                  handleDropOnBranchSlot(e, step.id, branchKey, bIndex)
                                                }
                                                className={`rounded-full ${
                                                  isBranchSlotActive
                                                    ? 'my-1.5 h-1.5 bg-blue-500 shadow-[0_0_8px_rgba(37,99,235,0.45)]'
                                                    : dragPayload?.kind === 'branch'
                                                      ? 'h-1.5'
                                                      : 'h-0'
                                                }`}
                                              />

                                              <motion.div
                                                layout="position"
                                                layoutId={`wf-branch-node-${bStep.id}`}
                                                data-node-id={bStep.id}
                                                draggable={
                                                  !isTestRunning &&
                                                  !drawingWire &&
                                                  !wireDragState &&
                                                  !connectModeArmed
                                                }
                                                onDragStart={(e) =>
                                                  handleBranchDragStart(
                                                    e as unknown as React.DragEvent,
                                                    bStep.id,
                                                    step.id,
                                                    branchKey,
                                                    bIndex
                                                  )
                                                }
                                                onDragEnd={clearDragState}
                                                onLayoutAnimationStart={() => syncPortsDuringSpring(480)}
                                                onLayoutAnimationComplete={measurePorts}
                                                initial={{ opacity: 0, scale: 0.94, y: 8 }}
                                                animate={
                                                  isBranchDragging
                                                    ? { opacity: 0.38, scale: 0.95, y: 0 }
                                                    : recentlyMovedNodeId === bStep.id
                                                      ? {
                                                          opacity: 1,
                                                          y: 0,
                                                          scale: [1.055, 0.985, 1],
                                                        }
                                                      : { opacity: 1, y: 0, scale: 1 }
                                                }
                                                transition={
                                                  recentlyMovedNodeId === bStep.id
                                                    ? {
                                                        layout: NODE_SPRING,
                                                        scale: {
                                                          duration: 0.42,
                                                          ease: [0.22, 1, 0.36, 1],
                                                        },
                                                      }
                                                    : { layout: NODE_SPRING, ...NODE_SPRING }
                                                }
                                                onClick={() => {
                                                  if (drawingWire && drawingWire.sourceId !== bStep.id) {
                                                    handleCompleteWire(
                                                      drawingWire.sourceId,
                                                      drawingWire.sourcePort,
                                                      bStep.id
                                                    );
                                                    return;
                                                  }
                                                  setSelectedRef({
                                                    stepId: bStep.id,
                                                    parentConditionId: step.id,
                                                    branch: branchKey,
                                                  });
                                                  setSelectedWireId(null);
                                                }}
                                                role="button"
                                                tabIndex={0}
                                                onKeyDown={(e) => {
                                                  if (e.key === 'Enter' || e.key === ' ') {
                                                    e.preventDefault();
                                                    setSelectedRef({
                                                      stepId: bStep.id,
                                                      parentConditionId: step.id,
                                                      branch: branchKey,
                                                    });
                                                    setSelectedWireId(null);
                                                  }
                                                }}
                                                className={`group/branch relative block w-full rounded-lg border bg-white p-2.5 text-left transition-colors ${
                                                  isBranchDragging
                                                    ? 'border-dashed border-blue-400'
                                                    : recentlyMovedNodeId === bStep.id
                                                      ? 'border-blue-500 ring-2 ring-blue-500/30 shadow-md'
                                                      : isBranchInputHover
                                                        ? 'border-blue-600 ring-2 ring-blue-500/30'
                                                        : isBranchRunning
                                                          ? 'workflow-branch-running border-blue-600'
                                                          : isBranchDone
                                                            ? 'border-emerald-400 bg-emerald-50/40'
                                                            : isSelectedBranch
                                                              ? 'border-blue-600 ring-2 ring-blue-600/20'
                                                              : isYes
                                                                ? 'border-emerald-200 hover:border-emerald-400'
                                                                : 'border-slate-200 hover:border-slate-400'
                                                }`}
                                              >
                                                {/* Branch Top Input Port */}
                                                <button
                                                  type="button"
                                                  data-port-in={bStep.id}
                                                  aria-label={`Input port for ${bStep.title}`}
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    if (
                                                      drawingWire &&
                                                      drawingWire.sourceId !== bStep.id
                                                    ) {
                                                      handleCompleteWire(
                                                        drawingWire.sourceId,
                                                        drawingWire.sourcePort,
                                                        bStep.id
                                                      );
                                                    }
                                                  }}
                                                  className={`absolute -top-1.5 left-1/2 -translate-x-1/2 h-3 w-3 rounded-full border-2 transition-all ${
                                                    isBranchInputHover
                                                      ? 'scale-125 border-blue-600 bg-blue-600'
                                                      : isBranchWireTarget
                                                        ? 'border-blue-500 bg-blue-50'
                                                        : 'border-slate-300 bg-white opacity-0 group-hover/branch:opacity-100'
                                                  }`}
                                                />

                                                <div className="flex items-start gap-1.5">
                                                  <GripVertical className="mt-0.5 h-3.5 w-3.5 shrink-0 cursor-grab text-slate-300 hover:text-slate-600" />
                                                  <div className="min-w-0 flex-1">
                                                    <p
                                                      className={`flex items-center justify-between text-[10px] font-semibold ${
                                                        isYes ? 'text-emerald-700' : 'text-slate-600'
                                                      }`}
                                                    >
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
                                                  </div>
                                                </div>

                                                {/* Branch Bottom Output Port */}
                                                <button
                                                  type="button"
                                                  data-port-out={`${bStep.id}:main`}
                                                  aria-label={`Draw wire from ${bStep.title}`}
                                                  title="Drag or click to draw wire"
                                                  onPointerDown={(e) =>
                                                    handleStartWirePointerDown(
                                                      e,
                                                      bStep.id,
                                                      isYes ? 'yes' : 'no'
                                                    )
                                                  }
                                                  onClick={(e) =>
                                                    handleStartWireClick(
                                                      e,
                                                      bStep.id,
                                                      isYes ? 'yes' : 'no'
                                                    )
                                                  }
                                                  className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-3 w-3 rounded-full border-2 cursor-crosshair transition-all ${
                                                    connectModeArmed ||
                                                    drawingWire?.sourceId === bStep.id
                                                      ? 'border-blue-600 bg-blue-600 opacity-100'
                                                      : 'border-blue-400 bg-white opacity-0 group-hover/branch:opacity-100 hover:bg-blue-50'
                                                  }`}
                                                />
                                              </motion.div>
                                            </React.Fragment>
                                          );
                                        })}

                                        <button
                                          type="button"
                                          onClick={() => handleAddBranchStep(step.id, branchKey)}
                                          className={`flex w-full items-center justify-center gap-1 rounded-lg border border-dashed bg-white/80 py-1.5 text-[11px] font-semibold hover:bg-white ${
                                            isYes
                                              ? 'border-emerald-400 text-emerald-800'
                                              : 'border-slate-400 text-slate-700'
                                          }`}
                                        >
                                          <Plus className="h-3 w-3" />
                                          {isYes ? 'Add Yes Step' : 'Add No Step'}
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                              {/* Anchor for outgoing primary wire below the condition branch container */}
                              <div data-after-block={step.id} className="mx-auto mt-1 h-1 w-1" />
                            </motion.div>
                          )}
                        </React.Fragment>
                      );
                    })}

                    {/* End Drop Slot for Main Node Reordering */}
                    <motion.div
                      layout
                      transition={DROP_SLOT_SPRING}
                      onDragOver={(e) => {
                        if (dragPayload?.kind !== 'main') return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        setDropTarget({ kind: 'main', toIndex: activeWorkflow.steps.length });
                      }}
                      onDragLeave={() => {
                        if (
                          dropTarget?.kind === 'main' &&
                          dropTarget.toIndex === activeWorkflow.steps.length
                        ) {
                          setDropTarget(null);
                        }
                      }}
                      onDrop={(e) => handleDropOnMainSlot(e, activeWorkflow.steps.length)}
                      className={`relative z-10 flex w-full max-w-md items-center justify-center ${
                        dragPayload?.kind === 'main'
                          ? dropTarget?.kind === 'main' &&
                            dropTarget.toIndex === activeWorkflow.steps.length &&
                            dragPayload.fromIndex !== activeWorkflow.steps.length - 1
                            ? 'my-2 h-11'
                            : 'mt-2 h-6'
                          : 'h-3'
                      }`}
                    >
                      <AnimatePresence>
                        {dragPayload?.kind === 'main' &&
                          dropTarget?.kind === 'main' &&
                          dropTarget.toIndex === activeWorkflow.steps.length &&
                          dragPayload.fromIndex !== activeWorkflow.steps.length - 1 && (
                            <motion.div
                              key="end-drop-slot"
                              initial={{ opacity: 0, scaleX: 0.88, scaleY: 0.55 }}
                              animate={{ opacity: 1, scaleX: 1, scaleY: 1 }}
                              exit={{ opacity: 0, scaleX: 0.9, scaleY: 0.5 }}
                              transition={DROP_SLOT_SPRING}
                              className="workflow-drop-indicator flex w-full items-center justify-center rounded-lg border-2 border-dashed border-blue-500 bg-blue-50/95 px-3 py-1.5 text-[11px] font-semibold text-blue-700"
                            >
                              Release to snap step at end
                            </motion.div>
                          )}
                      </AnimatePresence>
                    </motion.div>

                    {/* Add Main Node Buttons */}
                    <motion.div
                      layout="position"
                      transition={NODE_SPRING}
                      className="relative z-10 mt-3 flex flex-wrap items-center justify-center gap-2"
                    >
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
                    </motion.div>
                  </div>
                  </LayoutGroup>
                </div>

                {/* Right: Step Configuration or Wire Path Inspector */}
                <div className="border-t border-slate-200 bg-white p-5 lg:col-span-4 lg:border-l lg:border-t-0">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-2">
                      {selectedWire ? (
                        <Cable className="h-4 w-4 text-blue-600" />
                      ) : (
                        <SlidersHorizontal className="h-4 w-4 text-slate-500" />
                      )}
                      <h3 className="font-display text-sm font-semibold text-slate-900">
                        {selectedWire ? 'Wire Path Configuration' : 'Step Configuration'}
                      </h3>
                    </div>
                    {selectedWire && (
                      <button
                        type="button"
                        onClick={() => setSelectedWireId(null)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        aria-label="Close wire inspector"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <AnimatePresence mode="wait">
                  <motion.div
                    key={selectedWire ? `wire-${selectedWire.id}` : activeStep ? `step-${activeStep.id}` : 'empty'}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={DROP_SLOT_SPRING}
                  >
                  {selectedWire ? (
                    <div className="mt-4 space-y-4">
                      {/* Source -> Target Summary */}
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Connected Route
                        </p>
                        <p className="mt-1 font-semibold text-slate-900 truncate">
                          {nodeLookup[selectedWire.sourceId]?.title ?? 'Unknown step'}
                        </p>
                        <p className="my-0.5 text-[10px] text-slate-400">↓ connects to</p>
                        <p className="font-semibold text-slate-900 truncate">
                          {nodeLookup[selectedWire.targetId]?.title ?? 'Unknown step'}
                        </p>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Wire Label
                        </label>
                        <input
                          type="text"
                          value={selectedWire.label ?? ''}
                          placeholder="e.g. Retry path, VIP escalation"
                          onChange={(e) =>
                            handleUpdateWire(selectedWire.id, { label: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-700">
                          Path Style
                        </label>
                        <div className="grid grid-cols-3 gap-1.5">
                          {WIRE_STYLE_OPTIONS.map((styleOpt) => {
                            const active = (selectedWire.style ?? activeWireStyle) === styleOpt;
                            return (
                              <button
                                key={styleOpt}
                                type="button"
                                onClick={() =>
                                  handleUpdateWire(selectedWire.id, { style: styleOpt })
                                }
                                className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-semibold transition-colors ${
                                  active
                                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                {styleOpt === 'bezier' && <Spline className="h-3.5 w-3.5" />}
                                {styleOpt === 'orthogonal' && <CornerDownRight className="h-3.5 w-3.5" />}
                                {styleOpt === 'straight' && <Minus className="h-3.5 w-3.5 -rotate-45" />}
                                {WIRE_STYLE_META[styleOpt].shortLabel}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <label className="text-xs font-medium text-slate-700">
                            Curve / Route Bend Offset
                          </label>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                              {selectedWire.bendOffset ?? 0}px
                            </span>
                            {(selectedWire.bendOffset ?? 0) !== 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateWire(selectedWire.id, { bendOffset: 0 })
                                }
                                className="text-[10px] font-semibold text-blue-600 hover:text-blue-800"
                              >
                                Reset
                              </button>
                            )}
                          </div>
                        </div>
                        <input
                          type="range"
                          min={-240}
                          max={240}
                          step={5}
                          value={selectedWire.bendOffset ?? 0}
                          onChange={(e) =>
                            handleUpdateWire(selectedWire.id, {
                              bendOffset: Number(e.target.value),
                            })
                          }
                          className="w-full accent-blue-600"
                        />
                        <p className="mt-1 text-[10px] text-slate-500">
                          Tip: drag the round handle on the selected wire directly on the canvas.
                        </p>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-700">
                          Wire Color
                        </label>
                        <div className="flex items-center gap-2">
                          {WIRE_COLOR_OPTIONS.map((cKey) => {
                            const active = (selectedWire.color ?? 'blue') === cKey;
                            return (
                              <button
                                key={cKey}
                                type="button"
                                onClick={() =>
                                  handleUpdateWire(selectedWire.id, { color: cKey })
                                }
                                aria-label={`Set wire color ${WIRE_COLOR_HEX[cKey].label}`}
                                className={`h-6 w-6 rounded-full border-2 transition-transform ${
                                  active
                                    ? 'scale-110 border-slate-900 ring-2 ring-slate-300'
                                    : 'border-white shadow-sm hover:scale-105'
                                }`}
                                style={{ backgroundColor: WIRE_COLOR_HEX[cKey].stroke }}
                              />
                            );
                          })}
                        </div>
                      </div>

                      <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800">
                        <span className="font-medium">Dashed line style</span>
                        <input
                          type="checkbox"
                          checked={Boolean(selectedWire.dashed)}
                          onChange={(e) =>
                            handleUpdateWire(selectedWire.id, { dashed: e.target.checked })
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                      </label>

                      <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          onClick={() => handleReverseWire(selectedWire.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5" />
                          Reverse
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteWire(selectedWire.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete Wire
                        </button>
                      </div>
                    </div>
                  ) : !activeStep ? (
                    <div className="space-y-4 py-8 text-center">
                      <div>
                        <p className="text-xs font-medium text-slate-700">
                          Click any node, branch step, or custom wire
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Drag nodes by their grip handle to reorder, or pull from a bottom port dot to draw custom wire paths.
                        </p>
                      </div>

                      {customConnections.length > 0 && (
                        <div className="border-t border-slate-100 pt-4 text-left">
                          <p className="mb-2 text-[11px] font-semibold text-slate-600">
                            Custom Connections ({customConnections.length})
                          </p>
                          <div className="space-y-1.5">
                            {customConnections.map((conn) => (
                              <button
                                key={conn.id}
                                type="button"
                                onClick={() => setSelectedWireId(conn.id)}
                                className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-left text-[11px] hover:border-blue-300 hover:bg-blue-50/50"
                              >
                                <span className="truncate font-medium text-slate-800">
                                  {conn.label ||
                                    `${nodeLookup[conn.sourceId]?.title ?? 'Step'} → ${nodeLookup[conn.targetId]?.title ?? 'Step'}`}
                                </span>
                                <span className="shrink-0 font-mono text-[10px] text-slate-500">
                                  {WIRE_STYLE_META[conn.style ?? activeWireStyle].shortLabel}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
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

                      {/* Linked Custom Wires Quick List */}
                      {(() => {
                        const related = customConnections.filter(
                          (c) => c.sourceId === activeStep.id || c.targetId === activeStep.id
                        );
                        if (related.length === 0) return null;
                        return (
                          <div className="border-t border-slate-100 pt-3">
                            <p className="mb-2 text-[11px] font-semibold text-slate-600">
                              Custom Wires ({related.length})
                            </p>
                            <div className="space-y-1.5">
                              {related.map((conn) => {
                                const isOut = conn.sourceId === activeStep.id;
                                const peerId = isOut ? conn.targetId : conn.sourceId;
                                return (
                                  <button
                                    key={conn.id}
                                    type="button"
                                    onClick={() => {
                                      setSelectedWireId(conn.id);
                                      setSelectedRef(null);
                                    }}
                                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-left text-[11px] hover:border-blue-300 hover:bg-blue-50/50"
                                  >
                                    <span className="truncate font-medium text-slate-800">
                                      {isOut ? '→ ' : '← '}
                                      {conn.label || nodeLookup[peerId]?.title || 'Step'}
                                    </span>
                                    <span
                                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                                      style={{
                                        backgroundColor:
                                          WIRE_COLOR_HEX[conn.color ?? 'blue'].stroke,
                                      }}
                                    />
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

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
                  </motion.div>
                  </AnimatePresence>
                </div>
              </div>
              </MotionConfig>
            </>
          )}
        </div>
      </div>
      )}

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
