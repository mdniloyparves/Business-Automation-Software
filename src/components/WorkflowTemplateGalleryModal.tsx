import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Check,
  Clock,
  DollarSign,
  GitBranch,
  Layers,
  Search,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { formatCurrency } from '../data/demoData';
import type { Workflow, WorkflowNodeType, WorkflowStep, WorkflowTemplate } from '../types';

interface WorkflowTemplateGalleryModalProps {
  templates: WorkflowTemplate[];
  existingWorkflows: Workflow[];
  onImport: (template: WorkflowTemplate, activateOnImport: boolean) => void;
  onClose: () => void;
}

type SortOption = 'impact' | 'timeSaved' | 'steps' | 'name';

const NODE_STYLE: Record<
  WorkflowNodeType,
  { label: string; badge: string; border: string; bg: string; dot: string }
> = {
  trigger: {
    label: 'Trigger',
    badge: 'text-blue-700 bg-blue-50 border-blue-200',
    border: 'border-blue-200',
    bg: 'bg-blue-50/40',
    dot: 'bg-blue-600',
  },
  condition: {
    label: 'Condition',
    badge: 'text-amber-700 bg-amber-50 border-amber-200',
    border: 'border-amber-200',
    bg: 'bg-amber-50/40',
    dot: 'bg-amber-500',
  },
  action: {
    label: 'Action',
    badge: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    border: 'border-emerald-200',
    bg: 'bg-emerald-50/40',
    dot: 'bg-emerald-600',
  },
};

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

function hasBranching(steps: WorkflowStep[]): boolean {
  return steps.some((step) => step.type === 'condition');
}

function formatHoursSaved(hours: number): string {
  const mins = Math.round(hours * 60);
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const r = mins % 60;
    return r ? `${h}h ${r}m / run` : `${h}h / run`;
  }
  return `${mins} min / run`;
}

export const WorkflowTemplateGalleryModal: React.FC<WorkflowTemplateGalleryModalProps> = ({
  templates,
  existingWorkflows,
  onImport,
  onClose,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<SortOption>('impact');
  const [activateOnImport, setActivateOnImport] = useState(true);
  const [previewTemplateId, setPreviewTemplateId] = useState<string>(templates[0]?.id ?? '');

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const installedNames = useMemo(() => {
    return new Set(existingWorkflows.map((wf) => wf.name.trim().toLowerCase()));
  }, [existingWorkflows]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    templates.forEach((tpl) => {
      counts.set(tpl.category, (counts.get(tpl.category) ?? 0) + 1);
    });
    return [
      { name: 'All', count: templates.length },
      ...Array.from(counts.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([name, count]) => ({ name, count })),
    ];
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = templates.filter((tpl) => {
      const matchesCat = categoryFilter === 'All' || tpl.category === categoryFilter;
      if (!matchesCat) return false;
      if (!q) return true;
      const stepMatch = tpl.steps.some(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          (s.yesBranch ?? []).some((b) => b.title.toLowerCase().includes(q)) ||
          (s.noBranch ?? []).some((b) => b.title.toLowerCase().includes(q))
      );
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        stepMatch
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'impact') return b.estimatedRevenueImpact - a.estimatedRevenueImpact;
      if (sortBy === 'timeSaved') return b.hoursSavedPerRun - a.hoursSavedPerRun;
      if (sortBy === 'steps') return countAllSteps(b.steps) - countAllSteps(a.steps);
      return a.name.localeCompare(b.name);
    });
  }, [templates, searchQuery, categoryFilter, sortBy]);

  const activeTemplate = useMemo(() => {
    return (
      filteredTemplates.find((t) => t.id === previewTemplateId) ??
      filteredTemplates[0] ??
      null
    );
  }, [filteredTemplates, previewTemplateId]);

  const resetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('All');
    setSortBy('impact');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-[2px] sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="workflow-gallery-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Layers className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <h2
                id="workflow-gallery-title"
                className="font-display text-base font-bold text-slate-900 sm:text-lg"
              >
                Workflow Template Gallery
              </h2>
              <p className="text-xs text-slate-500">
                Browse {templates.length} proven automation blueprints and import straight to your canvas in one click.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={activateOnImport}
              onClick={() => setActivateOnImport((prev) => !prev)}
              className={`hidden items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors sm:inline-flex ${
                activateOnImport
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              Activate on import: {activateOnImport ? 'On' : 'Draft'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close template gallery"
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Search, Sort & Category Filters */}
        <div className="space-y-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 sm:px-6">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search templates by name, trigger, channel, or outcome..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="gallery-sort" className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                Sort by
              </label>
              <select
                id="gallery-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
              >
                <option value="impact">Highest Revenue Impact</option>
                <option value="timeSaved">Most Time Saved</option>
                <option value="steps">Most Steps</option>
                <option value="name">Name (A–Z)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map((cat) => {
              const active = categoryFilter === cat.name;
              return (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => setCategoryFilter(cat.name)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  <span>{cat.name}</span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      active ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {cat.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Split Content */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* Left: Template Cards Grid */}
          <div className="overflow-y-auto p-5 lg:col-span-7 lg:border-r lg:border-slate-200 sm:p-6">
            {filteredTemplates.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-6 text-center">
                <Search className="mb-2 h-6 w-6 text-slate-300" />
                <p className="text-sm font-semibold text-slate-800">No matching templates</p>
                <p className="mt-1 text-xs text-slate-500">
                  Try clearing your search query or switching to another category.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {filteredTemplates.map((tpl) => {
                  const isSelected = activeTemplate?.id === tpl.id;
                  const isInstalled = installedNames.has(tpl.name.trim().toLowerCase());
                  const stepTotal = countAllSteps(tpl.steps);
                  const branched = hasBranching(tpl.steps);

                  return (
                    <div
                      key={tpl.id}
                      onClick={() => setPreviewTemplateId(tpl.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setPreviewTemplateId(tpl.id);
                        }
                      }}
                      className={`group flex cursor-pointer flex-col justify-between rounded-xl border p-4 transition-all ${
                        isSelected
                          ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-500/20'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[11px] font-semibold text-blue-700">
                            {tpl.category}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {branched && (
                              <span
                                title="Includes conditional Yes/No branching"
                                className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700"
                              >
                                <GitBranch className="h-2.5 w-2.5" />
                                Branching
                              </span>
                            )}
                            {isInstalled && (
                              <span className="inline-flex items-center gap-0.5 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                <Check className="h-2.5 w-2.5" />
                                Added
                              </span>
                            )}
                          </div>
                        </div>

                        <h3 className="mt-1.5 font-display text-sm font-semibold leading-snug text-slate-900">
                          {tpl.name}
                        </h3>
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                          {tpl.description}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                          <span className="font-mono font-medium text-slate-700 tabular-nums">
                            {stepTotal} steps
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatHoursSaved(tpl.hoursSavedPerRun)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                            {formatCurrency(tpl.estimatedRevenueImpact)} est.
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onImport(tpl, activateOnImport);
                          }}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-600"
                        >
                          <Zap className="h-3.5 w-3.5" />
                          {isInstalled ? 'Import Copy' : 'Use Template'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Live Blueprint Preview */}
          <div className="hidden flex-col overflow-y-auto bg-slate-50/60 p-6 lg:col-span-5 lg:flex">
            {!activeTemplate ? (
              <div className="flex flex-1 flex-col items-center justify-center text-center text-xs text-slate-500">
                <Sparkles className="mb-2 h-6 w-6 text-slate-300" />
                Select a template card to preview its automation blueprint.
              </div>
            ) : (
              <div className="flex h-full flex-col justify-between gap-5">
                <div className="space-y-5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                        {activeTemplate.category}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">
                        Blueprint Preview
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-lg font-bold leading-snug text-slate-900">
                      {activeTemplate.name}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {activeTemplate.description}
                    </p>
                  </div>

                  {/* Impact Summary Row */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <div className="flex items-center gap-1 text-[11px] text-slate-500">
                        <Layers className="h-3 w-3" />
                        <span>Steps</span>
                      </div>
                      <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {countAllSteps(activeTemplate.steps)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <div className="flex items-center gap-1 text-[11px] text-slate-500">
                        <Clock className="h-3 w-3" />
                        <span>Saved</span>
                      </div>
                      <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {Math.round(activeTemplate.hoursSavedPerRun * 60)}m
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <div className="flex items-center gap-1 text-[11px] text-slate-500">
                        <DollarSign className="h-3 w-3" />
                        <span>Impact</span>
                      </div>
                      <p className="mt-1 font-mono text-sm font-bold text-emerald-700 tabular-nums">
                        {formatCurrency(activeTemplate.estimatedRevenueImpact)}
                      </p>
                    </div>
                  </div>

                  {/* Visual Flow Steps */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Execution Flow
                    </p>
                    <div className="space-y-1.5">
                      {activeTemplate.steps.map((step, idx) => {
                        const style = NODE_STYLE[step.type];
                        return (
                          <div key={step.id}>
                            {idx > 0 && (
                              <div className="flex justify-center py-1">
                                <ArrowDown className="h-3.5 w-3.5 text-slate-400" />
                              </div>
                            )}

                            <div className={`rounded-xl border bg-white p-3.5 ${style.border}`}>
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${style.badge}`}
                                >
                                  <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                                  {style.label}
                                </span>
                                <span className="text-[11px] text-slate-400">
                                  {step.category}
                                </span>
                              </div>
                              <p className="mt-1.5 font-display text-xs font-semibold text-slate-900">
                                {step.title}
                              </p>
                              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                                {step.description}
                              </p>
                              <p className="mt-2 font-mono text-[10px] text-slate-500">
                                {step.configSummary}
                              </p>

                              {step.type === 'condition' &&
                                ((step.yesBranch && step.yesBranch.length > 0) ||
                                  (step.noBranch && step.noBranch.length > 0)) && (
                                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2.5">
                                      <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                                        Yes Branch
                                      </p>
                                      {(step.yesBranch ?? []).map((b) => (
                                        <div key={b.id} className="mt-1.5">
                                          <p className="text-[11px] font-semibold text-slate-900">
                                            {b.title}
                                          </p>
                                          <p className="text-[10px] text-slate-500">
                                            {b.category}
                                          </p>
                                        </div>
                                      ))}
                                    </div>
                                    <div className="rounded-lg border border-slate-200 bg-slate-100/70 p-2.5">
                                      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                                        No Branch
                                      </p>
                                      {(step.noBranch ?? []).map((b) => (
                                        <div key={b.id} className="mt-1.5">
                                          <p className="text-[11px] font-semibold text-slate-900">
                                            {b.title}
                                          </p>
                                          <p className="text-[10px] text-slate-500">
                                            {b.category}
                                          </p>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Sticky Preview Footer Action */}
                <div className="border-t border-slate-200 pt-4">
                  <button
                    type="button"
                    onClick={() => onImport(activeTemplate, activateOnImport)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                  >
                    <Zap className="h-4 w-4" />
                    Import “{activeTemplate.name}”
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <p className="mt-2 text-center text-[11px] text-slate-500">
                    {activateOnImport
                      ? 'Imports activated and ready for instant testing on your canvas.'
                      : 'Imports paused as an editable draft on your canvas.'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
