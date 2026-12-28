import type {
  Workflow,
  WorkflowAnalyticsTimeframe,
  WorkflowErrorLog,
  WorkflowHistoryPoint,
} from '../types';

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function seededRandom(seed: number): () => number {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

export function buildWorkflowHistory(
  workflow: Workflow,
  timeframe: WorkflowAnalyticsTimeframe
): WorkflowHistoryPoint[] {
  const seed = hashString(`${workflow.id}-${timeframe}`);
  const rng = seededRandom(seed);

  const count = timeframe === '7d' ? 7 : timeframe === '30d' ? 12 : 12;
  const baseRuns = Math.max(4, Math.round(workflow.runsThisMonth / (timeframe === '7d' ? 28 : timeframe === '30d' ? 11 : 4)));
  const baseDuration = 320 + workflow.steps.length * 145 + (seed % 180);
  const baseSuccess = workflow.active ? 97.6 + (seed % 18) * 0.1 : 94.4 + (seed % 25) * 0.1;

  const points: WorkflowHistoryPoint[] = [];
  const today = new Date();

  for (let i = count - 1; i >= 0; i -= 1) {
    let label = '';
    if (timeframe === '7d') {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      label = d.toLocaleDateString('en-US', { weekday: 'short' });
    } else if (timeframe === '30d') {
      const d = new Date(today);
      d.setDate(today.getDate() - i * 2);
      label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    } else {
      const d = new Date(today);
      d.setDate(today.getDate() - i * 7);
      label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }

    const runVariance = 0.72 + rng() * 0.58;
    const runs = workflow.runsThisMonth === 0 ? 0 : Math.max(1, Math.round(baseRuns * runVariance));
    const dipChance = rng();
    const rateJitter = dipChance > 0.84 ? -(rng() * 3.8 + 0.8) : (rng() - 0.35) * 1.4;
    const successRate =
      runs === 0
        ? 100
        : Number(Math.min(100, Math.max(88.5, baseSuccess + rateJitter)).toFixed(1));
    const failedRuns = runs === 0 ? 0 : Math.max(0, Math.round((runs * (100 - successRate)) / 100));

    const latencySpike = dipChance > 0.86 ? 1.45 + rng() * 0.3 : 0.86 + rng() * 0.32;
    const avgDurationMs = runs === 0 ? 0 : Math.round(baseDuration * latencySpike);
    const p95DurationMs = runs === 0 ? 0 : Math.round(avgDurationMs * (1.38 + rng() * 0.25));

    points.push({
      label,
      runs,
      failedRuns,
      successRate,
      avgDurationMs,
      p95DurationMs,
    });
  }

  return points;
}

export function buildWorkflowStepMetrics(workflow: Workflow) {
  const seed = hashString(`steps-${workflow.id}`);
  const rng = seededRandom(seed);

  return workflow.steps.map((step, idx) => {
    const baseMs =
      step.type === 'trigger'
        ? 95 + Math.round(rng() * 75)
        : step.type === 'condition'
          ? 65 + Math.round(rng() * 90)
          : 260 + Math.round(rng() * 340);
    const successRate = Number(
      Math.min(100, Math.max(94.2, 99.6 - rng() * (step.type === 'action' ? 3.2 : 1.1))).toFixed(1)
    );
    return {
      stepId: step.id,
      index: idx + 1,
      type: step.type,
      title: step.title,
      category: step.category,
      avgDurationMs: workflow.runsThisMonth === 0 ? 0 : baseMs,
      successRate: workflow.runsThisMonth === 0 ? 100 : successRate,
    };
  });
}

const ERROR_TEMPLATES: Omit<WorkflowErrorLog, 'id' | 'stepTitle' | 'timestamp' | 'resolved'>[] = [
  {
    errorCode: 'RATE_LIMIT_429',
    message: 'Upstream messaging gateway temporarily throttled outbound request; automatic backoff retried after 30s.',
    severity: 'Warning',
  },
  {
    errorCode: 'TIMEOUT_504',
    message: 'Downstream webhook did not acknowledge within 5,000ms threshold during peak traffic window.',
    severity: 'Error',
  },
  {
    errorCode: 'INVALID_PHONE',
    message: 'Contact record was missing a country code prefix required for SMS/WhatsApp delivery.',
    severity: 'Warning',
  },
  {
    errorCode: 'TAX_REGION_MISS',
    message: 'Billing postal code could not be matched to an active tax rule; defaulted to workspace standard rate.',
    severity: 'Warning',
  },
  {
    errorCode: 'AUTH_REFRESH',
    message: 'OAuth session token expired mid-execution before retry queue re-established connection.',
    severity: 'Error',
  },
];

export function buildWorkflowErrorLogs(workflow: Workflow): WorkflowErrorLog[] {
  if (workflow.runsThisMonth === 0) return [];
  const seed = hashString(`errors-${workflow.id}`);
  const rng = seededRandom(seed);
  const count = workflow.active ? 2 + Math.floor(rng() * 3) : 3 + Math.floor(rng() * 2);

  const relativeTimes = ['14 mins ago', '2 hrs ago', '6 hrs ago', 'Yesterday, 4:18 PM', '3 days ago', '5 days ago'];

  return Array.from({ length: count }).map((_, idx) => {
    const tpl = ERROR_TEMPLATES[(seed + idx * 3) % ERROR_TEMPLATES.length];
    const step = workflow.steps[Math.min(workflow.steps.length - 1, (seed + idx) % workflow.steps.length)];
    return {
      id: `${workflow.id}-err-${idx + 1}`,
      timestamp: relativeTimes[idx % relativeTimes.length],
      stepTitle: step ? step.title : 'Execution Step',
      errorCode: tpl.errorCode,
      message: tpl.message,
      severity: tpl.severity,
      resolved: idx >= 2,
    };
  });
}
