import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  Columns3,
  Download,
  FileSpreadsheet,
  Filter,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatCurrency } from '../data/demoData';
import {
  convertFromUsd,
  getCurrencyConfig,
  roundCurrencyInput,
} from '../utils/currency';
import {
  buildCsvBlob,
  buildXlsxBlob,
  downloadBlob,
} from '../utils/crmExport';
import type { CrmLead, CurrencyCode, LeadScore, LeadStage, LeadTag } from '../types';

export type ExportFileFormat = 'csv' | 'xlsx';
type DatePreset = 'all' | 'today' | '7d' | '30d' | '90d' | 'this_month' | 'custom';

export interface CsvColumnDef {
  key: string;
  label: string;
  group: 'core' | 'insights';
  defaultSelected: boolean;
  clientSafe?: boolean;
  getValue: (lead: CrmLead) => string | number;
}

const STAGES: LeadStage[] = ['New Lead', 'Contacted', 'Proposal Sent', 'Closed Won'];
const SCORES: LeadScore[] = ['Hot', 'Warm', 'Cold'];

function toIsoDate(date: Date): string {
  return date.toISOString().split('T')[0];
}

function getDaysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toIsoDate(d);
}

/**
 * Resolves an ISO YYYY-MM-DD date string for a lead.
 * Falls back gracefully when older leads from localStorage don't carry createdAt.
 */
export function resolveLeadIsoDate(lead: CrmLead): string {
  if (lead.createdAt && /^\d{4}-\d{2}-\d{2}/.test(lead.createdAt)) {
    return lead.createdAt.slice(0, 10);
  }
  const lower = (lead.lastActivity || '').toLowerCase();
  if (lower.includes('just now') || lower.includes('m ago') || lower.includes('h ago') || lower.includes('today')) {
    return toIsoDate(new Date());
  }
  if (lower.includes('yesterday')) {
    return getDaysAgoIso(1);
  }
  const dayMatch = lower.match(/(\d+)\s*d\s*ago/);
  if (dayMatch) {
    return getDaysAgoIso(Number(dayMatch[1]) || 0);
  }
  const weekMatch = lower.match(/(\d+)\s*w\s*ago/);
  if (weekMatch) {
    return getDaysAgoIso((Number(weekMatch[1]) || 1) * 7);
  }
  return toIsoDate(new Date());
}

export const CSV_COLUMNS: CsvColumnDef[] = [
  { key: 'name', label: 'Name', group: 'core', defaultSelected: true, clientSafe: true, getValue: (l) => l.name },
  { key: 'company', label: 'Company', group: 'core', defaultSelected: true, clientSafe: true, getValue: (l) => l.company },
  { key: 'email', label: 'Email', group: 'core', defaultSelected: true, clientSafe: true, getValue: (l) => l.email },
  { key: 'phone', label: 'Phone', group: 'core', defaultSelected: true, clientSafe: false, getValue: (l) => l.phone },
  { key: 'value', label: 'Value (USD)', group: 'core', defaultSelected: true, clientSafe: true, getValue: (l) => l.value },
  { key: 'stage', label: 'Stage', group: 'core', defaultSelected: true, clientSafe: true, getValue: (l) => l.stage },
  { key: 'score', label: 'Score', group: 'core', defaultSelected: true, clientSafe: true, getValue: (l) => l.score },
  { key: 'source', label: 'Source', group: 'core', defaultSelected: true, clientSafe: true, getValue: (l) => l.source },
  { key: 'owner', label: 'Owner', group: 'core', defaultSelected: true, clientSafe: true, getValue: (l) => l.owner },
  { key: 'createdAt', label: 'Created Date', group: 'core', defaultSelected: true, clientSafe: true, getValue: (l) => resolveLeadIsoDate(l) },
  { key: 'lastActivity', label: 'Last Activity', group: 'core', defaultSelected: true, clientSafe: false, getValue: (l) => l.lastActivity },
  { key: 'tags', label: 'Tags', group: 'core', defaultSelected: true, clientSafe: true, getValue: (l) => (l.tags ?? []).join('; ') },
  { key: 'notes', label: 'Notes', group: 'insights', defaultSelected: true, clientSafe: false, getValue: (l) => l.notes },
  { key: 'aiReasoning', label: 'AI Score Reasoning', group: 'insights', defaultSelected: false, clientSafe: false, getValue: (l) => l.aiReasoning ?? '' },
  { key: 'aiRecommendedStage', label: 'AI Recommended Stage', group: 'insights', defaultSelected: false, clientSafe: false, getValue: (l) => l.aiRecommendedStage ?? '' },
  { key: 'aiOutreachSubject', label: 'AI Outreach Subject', group: 'insights', defaultSelected: false, clientSafe: false, getValue: (l) => l.aiOutreachSubject ?? '' },
  { key: 'aiOutreachMessage', label: 'AI Outreach Draft', group: 'insights', defaultSelected: false, clientSafe: false, getValue: (l) => l.aiOutreachMessage ?? '' },
];

const DEFAULT_SELECTED_KEYS = CSV_COLUMNS.filter((c) => c.defaultSelected).map((c) => c.key);

const DATE_PRESETS: { id: DatePreset; label: string }[] = [
  { id: 'all', label: 'All Time' },
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 Days' },
  { id: '30d', label: 'Last 30 Days' },
  { id: '90d', label: 'Last 90 Days' },
  { id: 'this_month', label: 'This Month' },
  { id: 'custom', label: 'Custom' },
];

function computePresetRange(preset: DatePreset): { from: string; to: string } {
  const today = new Date();
  const todayIso = toIsoDate(today);
  switch (preset) {
    case 'today':
      return { from: todayIso, to: todayIso };
    case '7d':
      return { from: getDaysAgoIso(6), to: todayIso };
    case '30d':
      return { from: getDaysAgoIso(29), to: todayIso };
    case '90d':
      return { from: getDaysAgoIso(89), to: todayIso };
    case 'this_month': {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      return { from: toIsoDate(start), to: todayIso };
    }
    case 'all':
    default:
      return { from: '', to: '' };
  }
}

export function buildStageSummarySheet(leads: CrmLead[], currency: CurrencyCode = 'USD') {
  const currencyMeta = getCurrencyConfig(currency);
  const totalValue = leads.reduce((sum, l) => sum + l.value, 0);
  const rows: (string | number)[][] = STAGES.map((stage) => {
    const stageLeads = leads.filter((l) => l.stage === stage);
    const val = stageLeads.reduce((sum, l) => sum + l.value, 0);
    const share = totalValue > 0 ? Math.round((val / totalValue) * 1000) / 10 : 0;
    return [stage, stageLeads.length, roundCurrencyInput(convertFromUsd(val, currency), 2), share];
  });
  return {
    name: 'Stage Summary',
    headers: ['Stage', 'Lead Count', `Total Value (${currencyMeta.code})`, 'Share (%)'],
    rows,
    summaryRow: [
      'TOTAL',
      leads.length,
      roundCurrencyInput(convertFromUsd(totalValue, currency), 2),
      totalValue > 0 ? 100 : 0,
    ],
  };
}

interface CrmCsvExportModalProps {
  currency?: CurrencyCode;
  allLeads: CrmLead[];
  boardFilteredLeads: CrmLead[];
  leadTags?: LeadTag[];
  activeSearchQuery: string;
  activeScoreFilter: 'All' | LeadScore;
  activeOwnerFilter?: string;
  activeTagFilterCount?: number;
  initialFormat?: ExportFileFormat;
  onClose: () => void;
  onExportSuccess: (message: string) => void;
}

export const CrmCsvExportModal: React.FC<CrmCsvExportModalProps> = ({
  currency = 'USD',
  allLeads,
  boardFilteredLeads,
  leadTags = [],
  activeSearchQuery,
  activeScoreFilter,
  activeOwnerFilter = 'All',
  activeTagFilterCount = 0,
  initialFormat = 'csv',
  onClose,
  onExportSuccess,
}) => {
  const currencyMeta = getCurrencyConfig(currency);
  const hasBoardFilter =
    Boolean(activeSearchQuery.trim()) ||
    activeScoreFilter !== 'All' ||
    activeOwnerFilter !== 'All' ||
    activeTagFilterCount > 0;

  const tagNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const tag of leadTags) {
      map.set(tag.id, tag.name);
    }
    return map;
  }, [leadTags]);

  const getCellValue = (col: CsvColumnDef, lead: CrmLead): string | number => {
    if (col.key === 'tags') {
      return (lead.tags ?? [])
        .map((id) => tagNameMap.get(id))
        .filter((name): name is string => Boolean(name))
        .join(', ');
    }
    if (col.key === 'value') {
      return roundCurrencyInput(convertFromUsd(lead.value, currency), 2);
    }
    return col.getValue(lead);
  };

  const [exportFormat, setExportFormat] = useState<ExportFileFormat>(initialFormat);
  const [respectBoardFilter, setRespectBoardFilter] = useState(hasBoardFilter);
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [selectedStages, setSelectedStages] = useState<LeadStage[]>([...STAGES]);
  const [selectedScores, setSelectedScores] = useState<LeadScore[]>([...SCORES]);
  const [selectedColumns, setSelectedColumns] = useState<string[]>(DEFAULT_SELECTED_KEYS);

  const [includeHeader, setIncludeHeader] = useState(true);
  const [sanitizeFormulas, setSanitizeFormulas] = useState(true);
  const [includeSummaryRow, setIncludeSummaryRow] = useState(false);

  const invalidDateRange = Boolean(fromDate && toDate && fromDate > toDate);

  const handleSelectPreset = (preset: DatePreset) => {
    setDatePreset(preset);
    if (preset !== 'custom') {
      const range = computePresetRange(preset);
      setFromDate(range.from);
      setToDate(range.to);
    }
  };

  const handleFromDateChange = (val: string) => {
    setFromDate(val);
    setDatePreset('custom');
  };

  const handleToDateChange = (val: string) => {
    setToDate(val);
    setDatePreset('custom');
  };

  const toggleStage = (stage: LeadStage) => {
    setSelectedStages((prev) =>
      prev.includes(stage) ? prev.filter((s) => s !== stage) : [...prev, stage]
    );
  };

  const toggleScore = (score: LeadScore) => {
    setSelectedScores((prev) =>
      prev.includes(score) ? prev.filter((s) => s !== score) : [...prev, score]
    );
  };

  const toggleColumn = (key: string) => {
    setSelectedColumns((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const applyColumnPreset = (mode: 'all' | 'core' | 'client_safe' | 'default') => {
    if (mode === 'all') {
      setSelectedColumns(CSV_COLUMNS.map((c) => c.key));
    } else if (mode === 'core') {
      setSelectedColumns(['name', 'company', 'email', 'value', 'stage', 'score', 'createdAt']);
    } else if (mode === 'client_safe') {
      setSelectedColumns(CSV_COLUMNS.filter((c) => c.clientSafe).map((c) => c.key));
    } else {
      setSelectedColumns(DEFAULT_SELECTED_KEYS);
    }
  };

  const sourceLeads = respectBoardFilter ? boardFilteredLeads : allLeads;

  const matchingLeads = useMemo(() => {
    if (invalidDateRange) return [];
    return sourceLeads.filter((lead) => {
      if (!selectedStages.includes(lead.stage)) return false;
      if (!selectedScores.includes(lead.score)) return false;
      const leadDate = resolveLeadIsoDate(lead);
      if (fromDate && leadDate < fromDate) return false;
      if (toDate && leadDate > toDate) return false;
      return true;
    });
  }, [fromDate, invalidDateRange, selectedScores, selectedStages, sourceLeads, toDate]);

  const activeColumnDefs = useMemo(
    () => CSV_COLUMNS.filter((c) => selectedColumns.includes(c.key)),
    [selectedColumns]
  );

  const matchingValue = useMemo(
    () => matchingLeads.reduce((sum, l) => sum + l.value, 0),
    [matchingLeads]
  );

  const generatedFilename = useMemo(() => {
    const ext = exportFormat === 'xlsx' ? 'xlsx' : 'csv';
    if (fromDate && toDate) return `crm-leads-${fromDate}_to_${toDate}.${ext}`;
    if (fromDate) return `crm-leads-from-${fromDate}.${ext}`;
    if (toDate) return `crm-leads-through-${toDate}.${ext}`;
    return `crm-pipeline-report-${toIsoDate(new Date())}.${ext}`;
  }, [exportFormat, fromDate, toDate]);

  const canExport =
    !invalidDateRange && matchingLeads.length > 0 && activeColumnDefs.length > 0;

  const handleDownload = () => {
    if (!canExport) return;

    const headers = activeColumnDefs.map((c) =>
      c.key === 'value' ? `Value (${currencyMeta.code})` : c.label
    );
    const rows = matchingLeads.map((lead) =>
      activeColumnDefs.map((c) => getCellValue(c, lead))
    );
    const summaryRow = includeSummaryRow
      ? activeColumnDefs.map((col, idx) => {
          if (idx === 0) return `TOTAL (${matchingLeads.length} leads)`;
          if (col.key === 'value') {
            return roundCurrencyInput(convertFromUsd(matchingValue, currency), 2);
          }
          return '';
        })
      : undefined;

    if (exportFormat === 'xlsx') {
      const blob = buildXlsxBlob(
        [
          {
            name: 'Pipeline Deals',
            headers,
            rows,
            summaryRow,
          },
          buildStageSummarySheet(matchingLeads, currency),
        ],
        { includeHeader, sanitizeFormulas }
      );
      downloadBlob(blob, generatedFilename);
      onExportSuccess(
        `Exported ${matchingLeads.length} lead${matchingLeads.length === 1 ? '' : 's'} to Excel workbook ${generatedFilename} (2 sheets).`
      );
    } else {
      const blob = buildCsvBlob(headers, rows, {
        includeHeader,
        summaryRow,
        sanitizeFormulas,
      });
      downloadBlob(blob, generatedFilename);
      onExportSuccess(
        `Exported ${matchingLeads.length} lead${matchingLeads.length === 1 ? '' : 's'} (${activeColumnDefs.length} columns) to ${generatedFilename}.`
      );
    }
    onClose();
  };

  const coreColumns = CSV_COLUMNS.filter((c) => c.group === 'core');
  const insightColumns = CSV_COLUMNS.filter((c) => c.group === 'insights');
  const previewRows = matchingLeads.slice(0, 4);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crm-csv-export-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="crm-csv-export-title"
                className="font-display text-base font-bold text-slate-900"
              >
                Export CRM Pipeline ({exportFormat === 'xlsx' ? 'Excel' : 'CSV'})
              </h2>
              <p className="truncate text-xs text-slate-500">
                Choose CSV or Excel (.xlsx), filter by date or segment, and select columns to include.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
            aria-label="Close CSV export modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Row Count & Value Live Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold text-slate-900 tabular-nums">
                {matchingLeads.length} of {sourceLeads.length} leads matched
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                {formatCurrency(matchingValue)} pipeline value
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="text-slate-600 tabular-nums">
                {activeColumnDefs.length} of {CSV_COLUMNS.length} columns
              </span>
            </div>

            {hasBoardFilter && (
              <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={respectBoardFilter}
                  onChange={(e) => setRespectBoardFilter(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Apply active board filter ({boardFilteredLeads.length})</span>
              </label>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* LEFT: Date Range + Stage/Score Filters */}
            <div className="space-y-5 lg:col-span-6">
              {/* Date Range Section */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-blue-600" />
                    <h3 className="font-display text-xs font-bold text-slate-900">
                      Date Range Filter (Created Date)
                    </h3>
                  </div>
                  {(fromDate || toDate) && (
                    <button
                      type="button"
                      onClick={() => handleSelectPreset('all')}
                      className="text-[11px] font-semibold text-blue-700 hover:text-blue-900"
                    >
                      Clear dates
                    </button>
                  )}
                </div>

                {/* Preset Buttons */}
                <div className="flex flex-wrap gap-1.5">
                  {DATE_PRESETS.map((preset) => {
                    const active = datePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset.id)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                {/* Custom From / To Pickers */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label
                      htmlFor="csv-date-from"
                      className="mb-1 block text-[11px] font-medium text-slate-600"
                    >
                      From Date
                    </label>
                    <input
                      id="csv-date-from"
                      type="date"
                      value={fromDate}
                      max={toDate || undefined}
                      onChange={(e) => handleFromDateChange(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="csv-date-to"
                      className="mb-1 block text-[11px] font-medium text-slate-600"
                    >
                      To Date
                    </label>
                    <input
                      id="csv-date-to"
                      type="date"
                      value={toDate}
                      min={fromDate || undefined}
                      onChange={(e) => handleToDateChange(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                {invalidDateRange && (
                  <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>Start date must be on or before the end date.</span>
                  </div>
                )}
              </div>

              {/* Stage & Score Filter Section */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
                <div className="flex items-center gap-2">
                  <Filter className="h-4 w-4 text-slate-600" />
                  <h3 className="font-display text-xs font-bold text-slate-900">
                    Additional Segment Filters
                  </h3>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-600">Pipeline Stages</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedStages(
                          selectedStages.length === STAGES.length ? [] : [...STAGES]
                        )
                      }
                      className="text-[11px] font-medium text-blue-700 hover:text-blue-900"
                    >
                      {selectedStages.length === STAGES.length ? 'Clear' : 'All'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {STAGES.map((stage) => {
                      const checked = selectedStages.includes(stage);
                      return (
                        <button
                          key={stage}
                          type="button"
                          onClick={() => toggleStage(stage)}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                            checked
                              ? 'border-blue-300 bg-blue-50/70 text-blue-900'
                              : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {checked && <Check className="h-2.5 w-2.5" />}
                          </span>
                          <span className="truncate">{stage}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-[11px] font-medium text-slate-600">
                    Lead Temperatures
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {SCORES.map((score) => {
                      const checked = selectedScores.includes(score);
                      return (
                        <button
                          key={score}
                          type="button"
                          onClick={() => toggleScore(score)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                            checked
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                          <span>{score}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT: Selective Column Export + CSV Options */}
            <div className="space-y-5 lg:col-span-6">
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Columns3 className="h-4 w-4 text-emerald-600" />
                    <h3 className="font-display text-xs font-bold text-slate-900">
                      Selective Column Export
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
                    <button
                      type="button"
                      onClick={() => applyColumnPreset('all')}
                      className="text-blue-700 hover:text-blue-900"
                    >
                      All
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={() => applyColumnPreset('core')}
                      className="text-slate-600 hover:text-slate-900"
                    >
                      Minimal
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={() => applyColumnPreset('client_safe')}
                      className="text-slate-600 hover:text-slate-900"
                    >
                      Client-Safe
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={() => applyColumnPreset('default')}
                      className="text-slate-600 hover:text-slate-900"
                    >
                      Default
                    </button>
                  </div>
                </div>

                {/* Core Deal Columns */}
                <div>
                  <p className="mb-2 text-[11px] font-medium text-slate-500">Core Deal Fields</p>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {coreColumns.map((col) => {
                      const checked = selectedColumns.includes(col.key);
                      return (
                        <label
                          key={col.key}
                          className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                            checked
                              ? 'border-emerald-300 bg-emerald-50/70 text-emerald-900'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleColumn(col.key)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <span className="truncate">
                            {col.key === 'value' ? `Value (${currencyMeta.code})` : col.label}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Notes & AI Insights Columns */}
                <div>
                  <p className="mb-2 text-[11px] font-medium text-slate-500">
                    Notes & AI Insights
                  </p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {insightColumns.map((col) => {
                      const checked = selectedColumns.includes(col.key);
                      return (
                        <label
                          key={col.key}
                          className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                            checked
                              ? 'border-emerald-300 bg-emerald-50/70 text-emerald-900'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleColumn(col.key)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <span className="truncate">{col.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {selectedColumns.length === 0 && (
                  <p className="text-[11px] font-medium text-rose-600">
                    Select at least one column to export.
                  </p>
                )}
              </div>

              {/* Format & Export Options */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-xs font-bold text-slate-900">File Format & Options</p>
                  <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5">
                    <button
                      type="button"
                      onClick={() => setExportFormat('csv')}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        exportFormat === 'csv'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      CSV (.csv)
                    </button>
                    <button
                      type="button"
                      onClick={() => setExportFormat('xlsx')}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        exportFormat === 'xlsx'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Excel (.xlsx)
                    </button>
                  </div>
                </div>
                {exportFormat === 'xlsx' && (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-[11px] text-emerald-800">
                    Includes two workbook tabs: <strong>Pipeline Deals</strong> and <strong>Stage Summary</strong> (totals &amp; share per stage).
                  </p>
                )}
                <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={includeHeader}
                    onChange={(e) => setIncludeHeader(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Include column header row</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={includeSummaryRow}
                    onChange={(e) => setIncludeSummaryRow(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Append summary totals row (lead count & deal value)</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={sanitizeFormulas}
                    onChange={(e) => setSanitizeFormulas(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    Guard against spreadsheet formula injection
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* Live CSV Preview Table */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2.5">
              <p className="text-xs font-semibold text-slate-800">
                Export Preview
                <span className="ml-2 font-normal text-slate-500">
                  Showing {previewRows.length} of {matchingLeads.length} matching row
                  {matchingLeads.length === 1 ? '' : 's'}
                </span>
              </p>
              <span className="truncate font-mono text-[11px] text-slate-500">
                {generatedFilename}
              </span>
            </div>

            {activeColumnDefs.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-slate-500">
                Select one or more columns above to preview your CSV output.
              </p>
            ) : previewRows.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-slate-500">
                No leads match the selected date range and filters.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-[11px]">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                    <tr>
                      {activeColumnDefs.map((col) => (
                        <th key={col.key} className="whitespace-nowrap px-3 py-2 font-semibold">
                          {col.key === 'value' ? `Value (${currencyMeta.code})` : col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewRows.map((lead) => (
                      <tr key={lead.id} className="hover:bg-slate-50/60">
                        {activeColumnDefs.map((col) => {
                          const raw = getCellValue(col, lead);
                          return (
                            <td
                              key={col.key}
                              className="max-w-[180px] truncate px-3 py-2 font-mono text-slate-700 tabular-nums"
                              title={String(raw)}
                            >
                              {col.key === 'value'
                                ? formatCurrency(lead.value, currency)
                                : String(raw || '—')}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <p className="text-xs text-slate-500 tabular-nums">
            Ready to download{' '}
            <span className="font-semibold text-slate-900">{matchingLeads.length}</span> row
            {matchingLeads.length === 1 ? '' : 's'} ×{' '}
            <span className="font-semibold text-slate-900">{activeColumnDefs.length}</span> col
            {activeColumnDefs.length === 1 ? '' : 's'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canExport}
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {exportFormat === 'xlsx' ? 'Download Excel (.xlsx)' : 'Download CSV'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
