import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  Flame,
  Loader2,
  Mail,
  MessageSquareMore,
  Phone,
  Plus,
  ReceiptText,
  Search,
  Snowflake,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatCurrency } from '../data/demoData';
import type { CrmLead, LeadScore, LeadStage } from '../types';

interface CrmModuleProps {
  organizationName?: string;
  leads: CrmLead[];
  onAddLead: (lead: CrmLead) => void;
  onBulkAddLeads?: (leads: CrmLead[]) => void;
  onUpdateLead: (lead: CrmLead) => void;
  onMoveLeadStage: (leadId: string, nextStage: LeadStage) => void;
  onDeleteLead: (leadId: string) => void;
  onCreateInvoiceFromLead: (lead: CrmLead) => void;
  onOpenInbox: () => void;
  onLogAiActivity?: (title: string, detail: string) => void;
}

const STAGES: LeadStage[] = ['New Lead', 'Contacted', 'Proposal Sent', 'Closed Won'];

function getScoreBadge(score: LeadScore) {
  if (score === 'Hot') {
    return {
      icon: Flame,
      classes: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }
  if (score === 'Warm') {
    return {
      icon: Sun,
      classes: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  return {
    icon: Snowflake,
    classes: 'bg-slate-100 text-slate-600 border-slate-200',
  };
}

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  values.push(current.trim());
  return values;
}

function parseLeadsFromCsv(raw: string): CrmLead[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCols = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const hasHeader = firstCols.some((h) => h.includes('name') || h.includes('email') || h.includes('company'));
  const dataLines = hasHeader ? lines.slice(1) : lines;

  const colIdx = (names: string[], fallback: number) => {
    if (!hasHeader) return fallback;
    const found = firstCols.findIndex((h) => names.some((n) => h.includes(n)));
    return found >= 0 ? found : -1;
  };

  const nameI = colIdx(['name', 'contact'], 0);
  const compI = colIdx(['company', 'org'], 1);
  const emailI = colIdx(['email'], 2);
  const phoneI = colIdx(['phone'], 3);
  const valI = colIdx(['value', 'amount', 'deal'], 4);
  const stageI = colIdx(['stage'], 5);
  const scoreI = colIdx(['score', 'temp'], 6);
  const notesI = colIdx(['note'], 7);

  return dataLines
    .map((line, idx): CrmLead | null => {
      const cols = parseCsvLine(line);
      const name = (nameI >= 0 ? cols[nameI] : cols[0])?.trim() || '';
      const company = (compI >= 0 ? cols[compI] : cols[1])?.trim() || name;
      if (!name) return null;

      const rawStage = stageI >= 0 ? cols[stageI]?.trim() : '';
      const stage = (STAGES.find((s) => s.toLowerCase() === rawStage?.toLowerCase()) ??
        'New Lead') as LeadStage;

      const rawScore = scoreI >= 0 ? cols[scoreI]?.trim() : '';
      const score = ((['Hot', 'Warm', 'Cold'] as LeadScore[]).find(
        (s) => s.toLowerCase() === rawScore?.toLowerCase()
      ) ?? 'Warm') as LeadScore;

      const rawValue = valI >= 0 ? cols[valI] : '';
      const numericValue = Number(String(rawValue || '0').replace(/[^0-9.]/g, '')) || 0;

      return {
        id: `lead-csv-${Date.now()}-${idx}`,
        name,
        company: company || name,
        email: (emailI >= 0 ? cols[emailI] : '')?.trim() || `${name.toLowerCase().replace(/\s+/g, '.')}@example.com`,
        phone: (phoneI >= 0 ? cols[phoneI] : '')?.trim() || '+1 (555) 010-0000',
        value: numericValue,
        stage,
        score,
        source: 'Website Form',
        owner: 'Elena Rostova',
        lastActivity: 'Imported via CSV',
        notes: (notesI >= 0 ? cols[notesI] : '')?.trim() || '',
      };
    })
    .filter((item): item is CrmLead => item !== null);
}

const SAMPLE_CSV = `Name,Company,Email,Phone,Value,Stage,Score,Notes
Jordan Ellis,Northwind Retail,jordan@northwind.co,+1 415 555 0199,1800,New Lead,Hot,Requested demo for WhatsApp automation
Tessa Morgan,Blue Ridge Dental,tessa@blueridgedental.com,+1 303 555 0142,1200,Contacted,Warm,Interested in SMS appointment reminders
Devon Brooks,Harbor Creative,devon@harborcreative.io,+1 206 555 0171,2400,Proposal Sent,Hot,Evaluating Agency plan for 4 client workspaces`;

export const CrmModule: React.FC<CrmModuleProps> = ({
  organizationName = 'Business Automation Software',
  leads,
  onAddLead,
  onBulkAddLeads,
  onUpdateLead,
  onMoveLeadStage,
  onDeleteLead,
  onCreateInvoiceFromLead,
  onOpenInbox,
  onLogAiActivity,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [scoreFilter, setScoreFilter] = useState<'All' | LeadScore>('All');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [draggedLeadId, setDraggedLeadId] = useState<string | null>(null);
  const [dropTargetStage, setDropTargetStage] = useState<LeadStage | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // CSV Import Modal state
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvNotice, setCsvNotice] = useState<string | null>(null);

  // AI Lead Scoring & Outreach state
  const [aiChannel, setAiChannel] = useState<'Email' | 'WhatsApp'>('Email');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  const [formState, setFormState] = useState({
    name: '',
    company: '',
    email: '',
    phone: '',
    value: '950',
    score: 'Warm' as LeadScore,
    stage: 'New Lead' as LeadStage,
    source: 'Website Form' as CrmLead['source'],
    notes: '',
  });

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      const matchesScore = scoreFilter === 'All' || lead.score === scoreFilter;
      const matchesQuery =
        !q ||
        lead.name.toLowerCase().includes(q) ||
        lead.company.toLowerCase().includes(q) ||
        lead.email.toLowerCase().includes(q);
      return matchesScore && matchesQuery;
    });
  }, [leads, searchQuery, scoreFilter]);

  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) ?? null,
    [leads, selectedLeadId]
  );

  const parsedCsvPreview = useMemo(() => parseLeadsFromCsv(csvText), [csvText]);

  const totalPipelineValue = filteredLeads.reduce((acc, l) => acc + l.value, 0);

  const handleCreateLead = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name.trim() || !formState.company.trim()) return;
    const newLead: CrmLead = {
      id: `lead-${Date.now()}`,
      name: formState.name.trim(),
      company: formState.company.trim(),
      email: formState.email.trim() || `${formState.name.toLowerCase().replace(/\s+/g, '.')}@example.com`,
      phone: formState.phone.trim() || '+1 (555) 010-0000',
      value: Math.max(0, Number(formState.value) || 0),
      stage: formState.stage,
      score: formState.score,
      source: formState.source,
      owner: 'Elena Rostova',
      lastActivity: 'Just now',
      notes: formState.notes.trim(),
    };
    onAddLead(newLead);
    setFormState({
      name: '',
      company: '',
      email: '',
      phone: '',
      value: '950',
      score: 'Warm',
      stage: 'New Lead',
      source: 'Website Form',
      notes: '',
    });
    setShowAddModal(false);
    setSelectedLeadId(newLead.id);
  };

  const handleExportCsv = () => {
    const escape = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['Name', 'Company', 'Email', 'Phone', 'Value', 'Stage', 'Score', 'Source', 'Notes'];
    const rows = filteredLeads.map((l) =>
      [l.name, l.company, l.email, l.phone, l.value, l.stage, l.score, l.source, l.notes]
        .map(escape)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `crm-pipeline-leads-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample-crm-leads.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmCsvImport = () => {
    if (parsedCsvPreview.length === 0) return;
    if (onBulkAddLeads) {
      onBulkAddLeads(parsedCsvPreview);
    } else {
      parsedCsvPreview.forEach((lead) => onAddLead(lead));
    }
    setCsvNotice(`Imported ${parsedCsvPreview.length} leads into your CRM pipeline.`);
    setCsvText('');
    setShowCsvModal(false);
    setTimeout(() => setCsvNotice(null), 3500);
  };

  const handleRunAiScoring = async () => {
    if (!selectedLead) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const response = await fetch('/api/ai/crm-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationName,
          channel: aiChannel,
          lead: {
            name: selectedLead.name,
            company: selectedLead.company,
            stage: selectedLead.stage,
            value: selectedLead.value,
            source: selectedLead.source,
            lastActivity: selectedLead.lastActivity,
            notes: selectedLead.notes,
          },
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Server error (${response.status})`);
      }

      const nextScore = (['Hot', 'Warm', 'Cold'].includes(data.score)
        ? data.score
        : selectedLead.score) as LeadScore;
      const nextStage = (STAGES.includes(data.recommendedStage)
        ? data.recommendedStage
        : selectedLead.stage) as LeadStage;

      onUpdateLead({
        ...selectedLead,
        score: nextScore,
        aiReasoning: data.reasoning,
        aiRecommendedStage: nextStage,
        aiOutreachSubject: data.outreachSubject,
        aiOutreachMessage: data.outreachMessage,
        lastActivity: 'AI scored just now',
      });

      onLogAiActivity?.(
        `AI scored ${selectedLead.name} (${nextScore})`,
        `Drafted ${aiChannel} outreach for ${selectedLead.company}.`
      );
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to analyze lead with Gemini AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleCopyOutreach = async () => {
    if (!selectedLead?.aiOutreachMessage) return;
    const text = selectedLead.aiOutreachSubject
      ? `Subject: ${selectedLead.aiOutreachSubject}\n\n${selectedLead.aiOutreachMessage}`
      : selectedLead.aiOutreachMessage;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedDraft(true);
      setTimeout(() => setCopiedDraft(false), 2000);
    } catch {
      setCopiedDraft(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 xl:flex-row xl:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search leads or companies..."
              className="w-56 rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(['All', 'Hot', 'Warm', 'Cold'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setScoreFilter(tier)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  scoreFilter === tier
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tier}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <p className="mr-2 text-xs text-slate-500">
            Pipeline:{' '}
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {formatCurrency(totalPipelineValue)}
            </span>
          </p>
          <button
            type="button"
            onClick={() => setShowCsvModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Import CSV
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Lead
          </button>
        </div>
      </div>

      {csvNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <Check className="h-4 w-4 text-emerald-600" />
          <span>{csvNotice}</span>
        </div>
      )}

      {/* Kanban Board */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {STAGES.map((stage, stageIdx) => {
          const stageLeads = filteredLeads.filter((l) => l.stage === stage);
          const stageValue = stageLeads.reduce((acc, l) => acc + l.value, 0);
          const isDropZone = dropTargetStage === stage;

          return (
            <div
              key={stage}
              onDragOver={(e) => {
                e.preventDefault();
                setDropTargetStage(stage);
              }}
              onDragLeave={() => setDropTargetStage(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDropTargetStage(null);
                if (draggedLeadId) {
                  onMoveLeadStage(draggedLeadId, stage);
                  setDraggedLeadId(null);
                }
              }}
              className={`flex min-h-[420px] flex-col rounded-xl border p-3 transition-colors ${
                isDropZone
                  ? 'border-blue-400 bg-blue-50/50'
                  : 'border-slate-200 bg-slate-100/70'
              }`}
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-900">{stage}</h2>
                  <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {stageLeads.length} deals · {formatCurrency(stageValue)}
                  </p>
                </div>
              </div>

              <div className="flex-1 space-y-2.5">
                {stageLeads.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 bg-white/60 px-3 py-8 text-center text-xs text-slate-400">
                    Drop a deal here
                  </div>
                ) : (
                  stageLeads.map((lead) => {
                    const scoreMeta = getScoreBadge(lead.score);
                    const ScoreIcon = scoreMeta.icon;
                    return (
                      <div
                        key={lead.id}
                        draggable
                        onDragStart={() => setDraggedLeadId(lead.id)}
                        onDragEnd={() => {
                          setDraggedLeadId(null);
                          setDropTargetStage(null);
                        }}
                        className="cursor-grab rounded-lg border border-slate-200 bg-white p-3.5 transition-colors hover:border-blue-300 active:cursor-grabbing"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setAiError(null);
                              setSelectedLeadId(lead.id);
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="truncate font-display text-sm font-semibold text-slate-900 hover:text-blue-700">
                              {lead.name}
                            </p>
                            <p className="truncate text-xs text-slate-500">{lead.company}</p>
                          </button>

                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold ${scoreMeta.classes}`}
                          >
                            <ScoreIcon className="h-3 w-3" />
                            {lead.score}
                          </span>
                        </div>

                        <div className="mt-3 flex items-center justify-between text-xs">
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(lead.value)}
                          </span>
                          <span className="text-[11px] text-slate-500">{lead.source}</span>
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setAiError(null);
                              setSelectedLeadId(lead.id);
                            }}
                            className="text-[11px] font-medium text-blue-700 hover:text-blue-900"
                          >
                            Details & AI
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={stageIdx === 0}
                              onClick={() => onMoveLeadStage(lead.id, STAGES[stageIdx - 1])}
                              className="rounded border border-slate-200 p-1 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-30"
                              title={`Move to ${STAGES[stageIdx - 1] ?? ''}`}
                              aria-label={`Move ${lead.name} left`}
                            >
                              <ArrowLeft className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={stageIdx === STAGES.length - 1}
                              onClick={() => onMoveLeadStage(lead.id, STAGES[stageIdx + 1])}
                              className="rounded border border-slate-200 p-1 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-30"
                              title={`Move to ${STAGES[stageIdx + 1] ?? ''}`}
                              aria-label={`Move ${lead.name} right`}
                            >
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Contact Details Drawer with AI Lead-Score Reasoning & Outreach Drafter */}
      {selectedLead && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setSelectedLeadId(null)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  {selectedLead.name}
                </h2>
                <p className="text-xs text-slate-500">{selectedLead.company}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLeadId(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close contact drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Pipeline Stage
                  </label>
                  <select
                    value={selectedLead.stage}
                    onChange={(e) => onMoveLeadStage(selectedLead.id, e.target.value as LeadStage)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  >
                    {STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    AI Lead Score
                  </label>
                  <select
                    value={selectedLead.score}
                    onChange={(e) =>
                      onUpdateLead({ ...selectedLead, score: e.target.value as LeadScore })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  >
                    <option value="Hot">Hot</option>
                    <option value="Warm">Warm</option>
                    <option value="Cold">Cold</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Deal Value (USD)
                </label>
                <input
                  type="number"
                  min={0}
                  value={selectedLead.value}
                  onChange={(e) =>
                    onUpdateLead({ ...selectedLead, value: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none"
                />
              </div>

              {/* AI Lead-Score Reasoning & Outreach Drafter */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/45 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-blue-600" />
                    <h3 className="font-display text-xs font-bold text-slate-900">
                      AI Lead Reasoning & Outreach Drafter
                    </h3>
                  </div>
                  <div className="inline-flex rounded-md bg-white p-0.5 border border-slate-200">
                    {(['Email', 'WhatsApp'] as const).map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => setAiChannel(ch)}
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                          aiChannel === ch
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={handleRunAiScoring}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
                >
                  {aiLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Analyzing lead with Gemini AI...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      Score Lead & Draft {aiChannel} Outreach
                    </>
                  )}
                </button>

                {aiError && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                    <span>{aiError}</span>
                  </div>
                )}

                {selectedLead.aiReasoning && (
                  <div className="space-y-3 border-t border-blue-200/70 pt-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-800">Score Reasoning</p>
                      <p className="mt-1 leading-relaxed text-slate-700">
                        {selectedLead.aiReasoning}
                      </p>
                      {selectedLead.aiRecommendedStage &&
                        selectedLead.aiRecommendedStage !== selectedLead.stage && (
                          <button
                            type="button"
                            onClick={() =>
                              onMoveLeadStage(selectedLead.id, selectedLead.aiRecommendedStage!)
                            }
                            className="mt-2 text-[11px] font-semibold text-blue-700 underline underline-offset-2 hover:text-blue-900"
                          >
                            Move stage to {selectedLead.aiRecommendedStage}
                          </button>
                        )}
                    </div>

                    {selectedLead.aiOutreachMessage && (
                      <div className="rounded-lg border border-slate-200 bg-white p-3">
                        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
                          <span className="font-semibold text-slate-800">
                            {selectedLead.aiOutreachSubject || `${aiChannel} Draft`}
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyOutreach}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-900"
                          >
                            {copiedDraft ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            {copiedDraft ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                          {selectedLead.aiOutreachMessage}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
                <div className="flex items-center gap-2 text-slate-700">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  <span>{selectedLead.email}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  <span>{selectedLead.phone}</span>
                </div>
                <p className="pt-1 text-[11px] text-slate-500">
                  Source: {selectedLead.source} · Owner: {selectedLead.owner}
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Contact Notes & History
                </label>
                <textarea
                  rows={4}
                  value={selectedLead.notes}
                  onChange={(e) => onUpdateLead({ ...selectedLead, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onCreateInvoiceFromLead(selectedLead);
                    setSelectedLeadId(null);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <ReceiptText className="h-3.5 w-3.5" />
                  Create Invoice
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenInbox();
                    setSelectedLeadId(null);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <MessageSquareMore className="h-3.5 w-3.5" />
                  Open Inbox
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => {
                  onDeleteLead(selectedLead.id);
                  setSelectedLeadId(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Lead
              </button>
              <button
                type="button"
                onClick={() => setSelectedLeadId(null)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Done
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* CSV Import Modal */}
      {showCsvModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/45"
            onClick={() => setShowCsvModal(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Import CRM Leads from CSV
                </h2>
                <p className="text-xs text-slate-500">
                  Columns: Name, Company, Email, Phone, Value, Stage, Score, Notes
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCsvModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-white">
                <Upload className="h-3.5 w-3.5" />
                Choose .csv File
                <input type="file" accept=".csv,text/csv" onChange={handleCsvFileUpload} className="hidden" />
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCsvText(SAMPLE_CSV)}
                  className="text-xs font-medium text-blue-700 hover:text-blue-900"
                >
                  Paste Sample Rows
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Download Template
                </button>
              </div>
            </div>

            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="Paste CSV rows here or choose a .csv file above..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
            />

            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-500 tabular-nums">
                {parsedCsvPreview.length > 0
                  ? `${parsedCsvPreview.length} valid lead${parsedCsvPreview.length > 1 ? 's' : ''} ready to import`
                  : 'Waiting for CSV data'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowCsvModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={parsedCsvPreview.length === 0}
                  onClick={handleConfirmCsvImport}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  Import {parsedCsvPreview.length > 0 ? parsedCsvPreview.length : ''} Leads
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Lead Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setShowAddModal(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleCreateLead}
            className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2 className="font-display text-base font-bold text-slate-900">Add New Lead</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Full Name</label>
                <input
                  required
                  type="text"
                  value={formState.name}
                  onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                  placeholder="Jordan Ellis"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Company</label>
                <input
                  required
                  type="text"
                  value={formState.company}
                  onChange={(e) => setFormState({ ...formState, company: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                  placeholder="Northwind Retail"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
                <input
                  type="email"
                  value={formState.email}
                  onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                  placeholder="jordan@northwind.co"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Deal Value ($)</label>
                <input
                  type="number"
                  min={0}
                  value={formState.value}
                  onChange={(e) => setFormState({ ...formState, value: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs tabular-nums focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Stage</label>
                <select
                  value={formState.stage}
                  onChange={(e) => setFormState({ ...formState, stage: e.target.value as LeadStage })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                >
                  {STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Lead Score</label>
                <select
                  value={formState.score}
                  onChange={(e) => setFormState({ ...formState, score: e.target.value as LeadScore })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                >
                  <option value="Hot">Hot</option>
                  <option value="Warm">Warm</option>
                  <option value="Cold">Cold</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">Notes</label>
                <textarea
                  rows={2}
                  value={formState.notes}
                  onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                  placeholder="Context from discovery or inbound chat..."
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Save Lead
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
