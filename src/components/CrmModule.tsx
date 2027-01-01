import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Flame,
  LayoutGrid,
  Loader2,
  Mail,
  MessageSquareMore,
  Phone,
  Plus,
  Printer,
  ReceiptText,
  Search,
  Snowflake,
  Sparkles,
  Square,
  Sun,
  Tag,
  Trash2,
  Upload,
  User,
  X,
  Zap,
} from 'lucide-react';
import { computeInvoiceTotal, formatCurrency } from '../data/demoData';
import {
  convertFromUsd,
  convertToUsd,
  getCurrencyConfig,
  roundCurrencyInput,
} from '../utils/currency';
import {
  CSV_COLUMNS,
  CrmCsvExportModal,
  buildStageSummarySheet,
  type ExportFileFormat,
} from './CrmCsvExportModal';
import {
  buildCsvBlob,
  buildMultiSectionCsvBlob,
  buildXlsxBlob,
  downloadBlob,
} from '../utils/crmExport';
import { CrmProposalModal } from './CrmProposalModal';
import { CrmScoringRulesModal } from './CrmScoringRulesModal';
import { CrmTagsModal, getTagStyle } from './CrmTagsModal';
import { EmailTemplateManagerModal } from './EmailTemplateManagerModal';
import { LeadEmailSequenceCard } from './LeadEmailSequenceCard';
import { SalesPitchCoachTab } from './SalesPitchCoachTab';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import type {
  Appointment,
  CrmLead,
  CurrencyCode,
  EmailTemplate,
  InboxConversation,
  Invoice,
  LeadBriefing,
  LeadScore,
  LeadScoringRule,
  LeadStage,
  LeadTag,
  ScoringEventLog,
} from '../types';

interface CrmModuleProps {
  organizationName?: string;
  currency?: CurrencyCode;
  leads: CrmLead[];
  conversations?: InboxConversation[];
  invoices?: Invoice[];
  appointments?: Appointment[];
  leadTags?: LeadTag[];
  emailTemplates?: EmailTemplate[];
  onSaveEmailTemplate?: (template: EmailTemplate) => void;
  onDeleteEmailTemplate?: (templateId: string) => void;
  onCreateTag?: (tag: LeadTag) => void;
  onUpdateTag?: (tag: LeadTag) => void;
  onDeleteTag?: (tagId: string) => void;
  scoringRules?: LeadScoringRule[];
  scoringLogs?: ScoringEventLog[];
  onAddScoringRule?: (rule: LeadScoringRule) => void;
  onToggleScoringRule?: (id: string) => void;
  onDeleteScoringRule?: (id: string) => void;
  onDispatchScoringWebhook?: (
    leadId: string,
    eventType: string,
    payload: Record<string, unknown>
  ) => {
    matchedRules: string[];
    nextScore: LeadScore;
    nextValue: number;
    previousScore: LeadScore;
    previousValue: number;
  } | null;
  onAddLead: (lead: CrmLead) => void;
  onBulkAddLeads?: (leads: CrmLead[]) => void;
  onUpdateLead: (lead: CrmLead) => void;
  onMoveLeadStage: (leadId: string, nextStage: LeadStage) => void;
  onDeleteLead: (leadId: string) => void;
  onBulkMoveLeadStage?: (leadIds: string[], nextStage: LeadStage) => void;
  onBulkUpdateLeadScore?: (leadIds: string[], nextScore: LeadScore) => void;
  onBulkDeleteLeads?: (leadIds: string[]) => void;
  onCreateInvoiceFromLead: (lead: CrmLead) => void;
  onOpenInbox: () => void;
  onLogAiActivity?: (title: string, detail: string) => void;
}

const STAGES: LeadStage[] = ['New Lead', 'Contacted', 'Proposal Sent', 'Closed Won'];

const STAGE_STYLES: Record<LeadStage, { bar: string; dot: string; activeRing: string; text: string }> = {
  'New Lead': {
    bar: 'bg-slate-400',
    dot: 'bg-slate-400',
    activeRing: 'border-slate-400 bg-slate-50',
    text: 'text-slate-700',
  },
  Contacted: {
    bar: 'bg-blue-500',
    dot: 'bg-blue-500',
    activeRing: 'border-blue-400 bg-blue-50/70',
    text: 'text-blue-700',
  },
  'Proposal Sent': {
    bar: 'bg-amber-500',
    dot: 'bg-amber-500',
    activeRing: 'border-amber-400 bg-amber-50/70',
    text: 'text-amber-700',
  },
  'Closed Won': {
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
    activeRing: 'border-emerald-400 bg-emerald-50/70',
    text: 'text-emerald-700',
  },
};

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
        createdAt: new Date().toISOString().split('T')[0],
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
  currency = 'USD',
  leads,
  conversations = [],
  invoices = [],
  appointments = [],
  leadTags = [],
  emailTemplates = [],
  onSaveEmailTemplate,
  onDeleteEmailTemplate,
  onCreateTag,
  onUpdateTag,
  onDeleteTag,
  scoringRules = [],
  scoringLogs = [],
  onAddScoringRule,
  onToggleScoringRule,
  onDeleteScoringRule,
  onDispatchScoringWebhook,
  onAddLead,
  onBulkAddLeads,
  onUpdateLead,
  onMoveLeadStage,
  onDeleteLead,
  onBulkMoveLeadStage,
  onBulkUpdateLeadScore,
  onBulkDeleteLeads,
  onCreateInvoiceFromLead,
  onOpenInbox,
  onLogAiActivity,
}) => {
  const [activeCrmTab, setActiveCrmTab] = useState<'board' | 'pitch_coach'>('board');
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [pitchCoachLeadId, setPitchCoachLeadId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [scoreFilter, setScoreFilter] = useState<'All' | LeadScore>('All');
  const [ownerFilter, setOwnerFilter] = useState<string>('All');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [showTagsModal, setShowTagsModal] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [focusedStage, setFocusedStage] = useState<LeadStage | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [draggedLeadId, setDraggedLeadId] = useState<string | null>(null);
  const [dropTargetStage, setDropTargetStage] = useState<LeadStage | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // CSV Import & Export Report state
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvNotice, setCsvNotice] = useState<string | null>(null);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showCsvExportModal, setShowCsvExportModal] = useState(false);
  const [exportModalInitialFormat, setExportModalInitialFormat] =
    useState<ExportFileFormat>('xlsx');
  const [showPdfReportModal, setShowPdfReportModal] = useState(false);
  const [showProposalModal, setShowProposalModal] = useState(false);
  const [proposalLeadId, setProposalLeadId] = useState<string | null>(null);
  const [showScoringModal, setShowScoringModal] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const filterMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showExportMenu && !showFilterMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        showExportMenu &&
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setShowExportMenu(false);
      }
      if (
        showFilterMenu &&
        filterMenuRef.current &&
        !filterMenuRef.current.contains(e.target as Node)
      ) {
        setShowFilterMenu(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowExportMenu(false);
        setShowFilterMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [showExportMenu, showFilterMenu]);

  // AI Lead Scoring & Outreach state
  const [aiChannel, setAiChannel] = useState<'Email' | 'WhatsApp'>('Email');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);
  const [drawerVoiceError, setDrawerVoiceError] = useState<string | null>(null);
  const [drawerVoiceNotice, setDrawerVoiceNotice] = useState<string | null>(null);
  const [drawerInterimNote, setDrawerInterimNote] = useState('');
  const [addModalVoiceError, setAddModalVoiceError] = useState<string | null>(null);
  const [addModalInterimNote, setAddModalInterimNote] = useState('');
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);
  const [copiedBriefing, setCopiedBriefing] = useState(false);

  useEffect(() => {
    setDrawerVoiceError(null);
    setDrawerVoiceNotice(null);
    setDrawerInterimNote('');
    setBriefingError(null);
    setCopiedBriefing(false);
  }, [selectedLeadId]);

  useEffect(() => {
    if (!showAddModal) {
      setAddModalVoiceError(null);
      setAddModalInterimNote('');
    }
  }, [showAddModal]);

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
    tags: [] as string[],
  });

  const tagMap = useMemo(() => {
    const map = new Map<string, LeadTag>();
    for (const tag of leadTags) {
      map.set(tag.id, tag);
    }
    return map;
  }, [leadTags]);

  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tag of leadTags) {
      counts.set(tag.id, 0);
    }
    for (const lead of leads) {
      for (const id of lead.tags ?? []) {
        if (counts.has(id)) {
          counts.set(id, (counts.get(id) ?? 0) + 1);
        }
      }
    }
    return counts;
  }, [leadTags, leads]);

  // Keep selectedTagIds pruned if a tag is deleted from the manager
  useEffect(() => {
    setSelectedTagIds((prev) => {
      const next = prev.filter((id) => tagMap.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [tagMap]);

  const toggleTagFilter = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const toggleLeadTag = (lead: CrmLead, tagId: string) => {
    const current = lead.tags ?? [];
    const next = current.includes(tagId)
      ? current.filter((id) => id !== tagId)
      : [...current, tagId];
    onUpdateLead({ ...lead, tags: next });
  };

  const ownerOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const lead of leads) {
      const name = lead.owner?.trim();
      if (!name) continue;
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [leads]);

  const scoreCounts = useMemo(() => {
    return {
      All: leads.length,
      Hot: leads.filter((l) => l.score === 'Hot').length,
      Warm: leads.filter((l) => l.score === 'Warm').length,
      Cold: leads.filter((l) => l.score === 'Cold').length,
    };
  }, [leads]);

  const activeQuickFilterCount =
    (scoreFilter !== 'All' ? 1 : 0) +
    (ownerFilter !== 'All' ? 1 : 0) +
    selectedTagIds.length;

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      const matchesScore = scoreFilter === 'All' || lead.score === scoreFilter;
      const matchesOwner = ownerFilter === 'All' || lead.owner === ownerFilter;
      const leadTagIds = lead.tags ?? [];
      const matchesTags =
        selectedTagIds.length === 0 ||
        selectedTagIds.some((id) => leadTagIds.includes(id));
      const tagText = leadTagIds
        .map((id) => tagMap.get(id)?.name.toLowerCase() ?? '')
        .join(' ');
      const matchesQuery =
        !q ||
        lead.name.toLowerCase().includes(q) ||
        lead.company.toLowerCase().includes(q) ||
        lead.email.toLowerCase().includes(q) ||
        lead.owner.toLowerCase().includes(q) ||
        tagText.includes(q);
      return matchesScore && matchesOwner && matchesTags && matchesQuery;
    });
  }, [leads, searchQuery, scoreFilter, ownerFilter, selectedTagIds, tagMap]);

  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) ?? null,
    [leads, selectedLeadId]
  );

  const parsedCsvPreview = useMemo(() => parseLeadsFromCsv(csvText), [csvText]);

  const totalPipelineValue = filteredLeads.reduce((acc, l) => acc + l.value, 0);

  const reportSummary = useMemo(() => {
    const byStage = STAGES.map((stage) => {
      const stageLeads = filteredLeads.filter((l) => l.stage === stage);
      const value = stageLeads.reduce((sum, l) => sum + l.value, 0);
      const share = totalPipelineValue > 0 ? Math.round((value / totalPipelineValue) * 100) : 0;
      return { stage, count: stageLeads.length, value, share };
    });
    const closedWonValue = byStage.find((s) => s.stage === 'Closed Won')?.value ?? 0;
    const hotCount = filteredLeads.filter((l) => l.score === 'Hot').length;
    const avgDeal = filteredLeads.length > 0 ? totalPipelineValue / filteredLeads.length : 0;
    return {
      byStage,
      closedWonValue,
      hotCount,
      avgDeal,
      generatedAt: new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
    };
  }, [filteredLeads, totalPipelineValue]);

  const handleCreateLead = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name.trim() || !formState.company.trim()) return;
    const newLead: CrmLead = {
      id: `lead-${Date.now()}`,
      name: formState.name.trim(),
      company: formState.company.trim(),
      email: formState.email.trim() || `${formState.name.toLowerCase().replace(/\s+/g, '.')}@example.com`,
      phone: formState.phone.trim() || '+1 (555) 010-0000',
      value: Math.max(0, roundCurrencyInput(convertToUsd(Number(formState.value) || 0, currency), 2)),
      stage: formState.stage,
      score: formState.score,
      source: formState.source,
      owner: 'Elena Rostova',
      createdAt: new Date().toISOString().split('T')[0],
      lastActivity: 'Just now',
      notes: formState.notes.trim(),
      tags: formState.tags,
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
      tags: [],
    });
    setShowAddModal(false);
    setSelectedLeadId(newLead.id);
  };

  const handleOpenCsvExportModal = (format: ExportFileFormat = 'csv') => {
    setShowExportMenu(false);
    setShowPdfReportModal(false);
    setExportModalInitialFormat(format);
    setShowCsvExportModal(true);
  };

  const handleQuickExportPipeline = (format: ExportFileFormat) => {
    setShowExportMenu(false);
    if (filteredLeads.length === 0) {
      setCsvNotice('No leads match the current filter to export.');
      setTimeout(() => setCsvNotice(null), 3500);
      return;
    }

    const cols = CSV_COLUMNS.filter((c) => c.defaultSelected);
    const currencyMeta = getCurrencyConfig(currency);
    const headers = cols.map((c) => (c.key === 'value' ? `Value (${currencyMeta.code})` : c.label));
    const rows = filteredLeads.map((lead) =>
      cols.map((c) => {
        if (c.key === 'tags') {
          return (lead.tags ?? [])
            .map((id) => tagMap.get(id)?.name)
            .filter((name): name is string => Boolean(name))
            .join(', ');
        }
        if (c.key === 'value') {
          return roundCurrencyInput(convertFromUsd(lead.value, currency), 2);
        }
        return c.getValue(lead);
      })
    );
    const summaryRow = cols.map((col, idx) => {
      if (idx === 0) return `TOTAL (${filteredLeads.length} leads)`;
      if (col.key === 'value') return roundCurrencyInput(convertFromUsd(totalPipelineValue, currency), 2);
      return '';
    });
    const dateTag = new Date().toISOString().split('T')[0];

    if (format === 'xlsx') {
      const filename = `crm-pipeline-${dateTag}.xlsx`;
      const blob = buildXlsxBlob(
        [
          {
            name: 'Pipeline Deals',
            headers,
            rows,
            summaryRow,
          },
          buildStageSummarySheet(filteredLeads, currency),
        ],
        { includeHeader: true, sanitizeFormulas: true }
      );
      downloadBlob(blob, filename);
      setCsvNotice(
        `Downloaded ${filteredLeads.length} lead${filteredLeads.length === 1 ? '' : 's'} as Excel workbook (${filename}).`
      );
    } else {
      const filename = `crm-pipeline-${dateTag}.csv`;
      const blob = buildCsvBlob(headers, rows, {
        includeHeader: true,
        summaryRow,
        sanitizeFormulas: true,
      });
      downloadBlob(blob, filename);
      setCsvNotice(
        `Downloaded ${filteredLeads.length} lead${filteredLeads.length === 1 ? '' : 's'} as CSV (${filename}).`
      );
    }
    setTimeout(() => setCsvNotice(null), 3500);
  };

  const handleExportAnalyticsCsvReport = () => {
    setShowExportMenu(false);
    if (filteredLeads.length === 0) {
      setCsvNotice('No leads match the current filters to export.');
      setTimeout(() => setCsvNotice(null), 3000);
      return;
    }

    const currencyMeta = getCurrencyConfig(currency);
    const toLocal = (usd: number) => roundCurrencyInput(convertFromUsd(usd, currency), 2);
    const totalCount = filteredLeads.length;
    const totalValueUsd = filteredLeads.reduce((sum, l) => sum + l.value, 0);
    const closedWonLeads = filteredLeads.filter((l) => l.stage === 'Closed Won');
    const closedWonValueUsd = closedWonLeads.reduce((sum, l) => sum + l.value, 0);
    const avgDealUsd = totalCount > 0 ? totalValueUsd / totalCount : 0;
    const winRatePct = totalCount > 0 ? Math.round((closedWonLeads.length / totalCount) * 1000) / 10 : 0;

    // Stage probability weights for executive forecast value
    const stageWeights: Record<LeadStage, number> = {
      'New Lead': 0.15,
      Contacted: 0.35,
      'Proposal Sent': 0.65,
      'Closed Won': 1.0,
    };
    const weightedForecastUsd = filteredLeads.reduce(
      (sum, l) => sum + l.value * (stageWeights[l.stage] ?? 0.2),
      0
    );

    const activeFiltersList: string[] = [];
    if (searchQuery.trim()) activeFiltersList.push(`Search: "${searchQuery.trim()}"`);
    if (scoreFilter !== 'All') activeFiltersList.push(`Score: ${scoreFilter}`);
    if (ownerFilter !== 'All') activeFiltersList.push(`Owner: ${ownerFilter}`);
    if (selectedTagIds.length > 0) activeFiltersList.push(`${selectedTagIds.length} tag filter(s)`);
    const filterSummary =
      activeFiltersList.length > 0 ? activeFiltersList.join(' | ') : 'All pipeline leads (unfiltered)';

    const generatedAt = new Date();
    const dateTag = generatedAt.toISOString().split('T')[0];

    const metadataRows: (string | number)[][] = [
      ['Organization', organizationName],
      ['Generated At', generatedAt.toLocaleString('en-US')],
      ['Currency', `${currencyMeta.code} (${currencyMeta.name})`],
      ['Active Filters', filterSummary],
      ['Included Leads', totalCount],
    ];

    const hotCount = filteredLeads.filter((l) => l.score === 'Hot').length;
    const warmCount = filteredLeads.filter((l) => l.score === 'Warm').length;
    const coldCount = filteredLeads.filter((l) => l.score === 'Cold').length;

    const kpiSection = {
      title: 'Executive Pipeline KPIs',
      headers: ['Metric', 'Value', 'Notes'],
      rows: [
        ['Total Leads', totalCount, `${hotCount} Hot · ${warmCount} Warm · ${coldCount} Cold`],
        [`Total Pipeline Value (${currencyMeta.code})`, toLocal(totalValueUsd), formatCurrency(totalValueUsd, currency)],
        [`Weighted Forecast Value (${currencyMeta.code})`, toLocal(weightedForecastUsd), 'Stage-weighted expected revenue'],
        [`Closed Won Revenue (${currencyMeta.code})`, toLocal(closedWonValueUsd), `${closedWonLeads.length} closed-won deals`],
        ['Win Rate (%)', winRatePct, 'Closed Won divided by total included leads'],
        [`Average Deal Size (${currencyMeta.code})`, toLocal(avgDealUsd), formatCurrency(avgDealUsd, currency)],
        ['Active Scoring Rules', scoringRules.filter((r) => r.active).length, `${scoringRules.length} total configured`],
      ],
    };

    const stageSection = {
      title: 'Stage Pipeline & Conversion Breakdown',
      headers: [
        'Stage',
        'Lead Count',
        'Lead Share (%)',
        `Total Value (${currencyMeta.code})`,
        'Value Share (%)',
        `Avg Deal (${currencyMeta.code})`,
        'Hot Leads',
        'Stage Weight (%)',
      ],
      rows: STAGES.map((stage) => {
        const stageLeads = filteredLeads.filter((l) => l.stage === stage);
        const valUsd = stageLeads.reduce((sum, l) => sum + l.value, 0);
        const leadShare = totalCount > 0 ? Math.round((stageLeads.length / totalCount) * 1000) / 10 : 0;
        const valShare = totalValueUsd > 0 ? Math.round((valUsd / totalValueUsd) * 1000) / 10 : 0;
        const avgUsd = stageLeads.length > 0 ? valUsd / stageLeads.length : 0;
        const hot = stageLeads.filter((l) => l.score === 'Hot').length;
        return [
          stage,
          stageLeads.length,
          leadShare,
          toLocal(valUsd),
          valShare,
          toLocal(avgUsd),
          hot,
          Math.round(stageWeights[stage] * 100),
        ];
      }),
      summaryRow: [
        'TOTAL',
        totalCount,
        100,
        toLocal(totalValueUsd),
        totalValueUsd > 0 ? 100 : 0,
        toLocal(avgDealUsd),
        hotCount,
        '',
      ],
    };

    const scoreTiers: LeadScore[] = ['Hot', 'Warm', 'Cold'];
    const scoreSection = {
      title: 'Lead Temperature Analytics',
      headers: [
        'Score Tier',
        'Lead Count',
        'Lead Share (%)',
        `Total Value (${currencyMeta.code})`,
        'Value Share (%)',
        `Avg Deal (${currencyMeta.code})`,
      ],
      rows: scoreTiers.map((tier) => {
        const tierLeads = filteredLeads.filter((l) => l.score === tier);
        const valUsd = tierLeads.reduce((sum, l) => sum + l.value, 0);
        return [
          tier,
          tierLeads.length,
          totalCount > 0 ? Math.round((tierLeads.length / totalCount) * 1000) / 10 : 0,
          toLocal(valUsd),
          totalValueUsd > 0 ? Math.round((valUsd / totalValueUsd) * 1000) / 10 : 0,
          tierLeads.length > 0 ? toLocal(valUsd / tierLeads.length) : 0,
        ];
      }),
    };

    const sources = Array.from(new Set(filteredLeads.map((l) => l.source))).sort();
    const sourceSection = {
      title: 'Acquisition Source Breakdown',
      headers: [
        'Source',
        'Lead Count',
        `Total Value (${currencyMeta.code})`,
        'Value Share (%)',
        'Hot Leads',
        'Closed Won',
      ],
      rows: sources.map((source) => {
        const srcLeads = filteredLeads.filter((l) => l.source === source);
        const valUsd = srcLeads.reduce((sum, l) => sum + l.value, 0);
        return [
          source,
          srcLeads.length,
          toLocal(valUsd),
          totalValueUsd > 0 ? Math.round((valUsd / totalValueUsd) * 1000) / 10 : 0,
          srcLeads.filter((l) => l.score === 'Hot').length,
          srcLeads.filter((l) => l.stage === 'Closed Won').length,
        ];
      }),
    };

    const owners = Array.from(new Set(filteredLeads.map((l) => l.owner))).sort();
    const ownerSection = {
      title: 'Owner Performance Leaderboard',
      headers: [
        'Owner',
        'Lead Count',
        `Pipeline Value (${currencyMeta.code})`,
        `Closed Won (${currencyMeta.code})`,
        'Win Rate (%)',
        'Hot Leads',
      ],
      rows: owners.map((owner) => {
        const oLeads = filteredLeads.filter((l) => l.owner === owner);
        const oValUsd = oLeads.reduce((sum, l) => sum + l.value, 0);
        const oWon = oLeads.filter((l) => l.stage === 'Closed Won');
        const oWonValUsd = oWon.reduce((sum, l) => sum + l.value, 0);
        return [
          owner,
          oLeads.length,
          toLocal(oValUsd),
          toLocal(oWonValUsd),
          oLeads.length > 0 ? Math.round((oWon.length / oLeads.length) * 1000) / 10 : 0,
          oLeads.filter((l) => l.score === 'Hot').length,
        ];
      }),
    };

    const leadsSection = {
      title: 'Lead Pipeline Records (Detailed Data)',
      headers: [
        'Name',
        'Company',
        'Email',
        'Phone',
        `Deal Value (${currencyMeta.code})`,
        'Stage',
        'Score',
        'Source',
        'Owner',
        'Created Date',
        'Last Activity',
        'Tags',
        'AI Recommended Stage',
        'Notes',
      ],
      rows: filteredLeads.map((lead) => [
        lead.name,
        lead.company,
        lead.email,
        lead.phone,
        toLocal(lead.value),
        lead.stage,
        lead.score,
        lead.source,
        lead.owner,
        lead.createdAt || '',
        lead.lastActivity,
        (lead.tags ?? [])
          .map((id) => tagMap.get(id)?.name)
          .filter((n): n is string => Boolean(n))
          .join('; '),
        lead.aiRecommendedStage || '',
        lead.notes.replace(/\r?\n/g, ' '),
      ]),
      summaryRow: [
        `TOTAL (${totalCount} leads)`,
        '',
        '',
        '',
        toLocal(totalValueUsd),
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
      ],
    };

    const filename = `crm-pipeline-analytics-${dateTag}.csv`;
    const blob = buildMultiSectionCsvBlob(
      'CRM Lead Pipeline & Analytics Report',
      metadataRows,
      [kpiSection, stageSection, scoreSection, sourceSection, ownerSection, leadsSection],
      true
    );
    downloadBlob(blob, filename);
    setCsvNotice(
      `Exported formatted CSV report (${totalCount} lead${totalCount === 1 ? '' : 's'} + analytics) as ${filename}.`
    );
    onLogAiActivity?.(
      'Exported CRM analytics CSV report',
      `${totalCount} leads · ${formatCurrency(totalValueUsd, currency)} total (${currencyMeta.code}).`
    );
    setTimeout(() => setCsvNotice(null), 4000);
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
      {/* Module Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1"
          role="tablist"
          aria-label="CRM sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCrmTab === 'board'}
            onClick={() => setActiveCrmTab('board')}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeCrmTab === 'board'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Pipeline Board ({leads.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeCrmTab === 'pitch_coach'}
            onClick={() => setActiveCrmTab('pitch_coach')}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeCrmTab === 'pitch_coach'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Phone className="h-3.5 w-3.5 text-blue-600" />
            Sales Pitch Coach
          </button>
        </div>

        {activeCrmTab === 'pitch_coach' && (
          <p className="text-xs text-slate-500">
            Simulate live prospect calls grounded in your CRM pipeline with turn-by-turn scoring.
          </p>
        )}
      </div>

      {activeCrmTab === 'pitch_coach' ? (
        <SalesPitchCoachTab
          organizationName={organizationName}
          currency={currency}
          leads={leads}
          initialLeadId={pitchCoachLeadId}
          onSaveSessionToLeadNotes={(leadId, noteBlock) => {
            const target = leads.find((l) => l.id === leadId);
            if (!target) return;
            const existing = target.notes.trim();
            onUpdateLead({
              ...target,
              notes: existing ? `${existing}\n\n${noteBlock}` : noteBlock,
              lastActivity: 'Pitch call coached',
            });
            setCsvNotice(`Saved Pitch Coach scorecard summary to ${target.name}'s notes.`);
            setTimeout(() => setCsvNotice(null), 3500);
          }}
          onLogAiActivity={onLogAiActivity}
        />
      ) : (
      <>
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

          <div className="relative" ref={filterMenuRef}>
            <button
              type="button"
              onClick={() => setShowFilterMenu((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={showFilterMenu}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeQuickFilterCount > 0
                  ? 'border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              <span>
                Filter{activeQuickFilterCount > 0 ? ` (${activeQuickFilterCount})` : ''}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${showFilterMenu ? 'rotate-180' : ''}`}
              />
            </button>

            {showFilterMenu && (
              <div
                role="menu"
                className="absolute left-0 z-30 mt-1.5 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white p-3.5 shadow-lg space-y-4"
              >
                {/* Score section */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-500">Lead Score</span>
                    {scoreFilter !== 'All' && (
                      <button
                        type="button"
                        onClick={() => setScoreFilter('All')}
                        className="text-[11px] font-medium text-blue-700 hover:text-blue-900"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['All', 'Hot', 'Warm', 'Cold'] as const).map((tier) => {
                      const active = scoreFilter === tier;
                      const Icon =
                        tier === 'Hot'
                          ? Flame
                          : tier === 'Warm'
                            ? Sun
                            : tier === 'Cold'
                              ? Snowflake
                              : null;
                      const iconColor =
                        tier === 'Hot'
                          ? 'text-rose-500'
                          : tier === 'Warm'
                            ? 'text-amber-500'
                            : 'text-slate-400';
                      return (
                        <button
                          key={tier}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => setScoreFilter(tier)}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? 'border-blue-500 bg-blue-50 text-blue-800 font-semibold'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            {Icon && <Icon className={`h-3.5 w-3.5 ${iconColor}`} />}
                            {tier}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {scoreCounts[tier]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Owner section */}
                <div className="border-t border-slate-100 pt-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                      <User className="h-3 w-3" />
                      Owner
                    </span>
                    {ownerFilter !== 'All' && (
                      <button
                        type="button"
                        onClick={() => setOwnerFilter('All')}
                        className="text-[11px] font-medium text-blue-700 hover:text-blue-900"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="max-h-44 space-y-1 overflow-y-auto pr-0.5">
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={ownerFilter === 'All'}
                      onClick={() => setOwnerFilter('All')}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                        ownerFilter === 'All'
                          ? 'bg-blue-50 font-semibold text-blue-800'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>All Owners</span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {leads.length}
                      </span>
                    </button>
                    {ownerOptions.map((owner) => {
                      const active = ownerFilter === owner.name;
                      return (
                        <button
                          key={owner.name}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => setOwnerFilter(owner.name)}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                            active
                              ? 'bg-blue-50 font-semibold text-blue-800'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 truncate">
                            {active && <Check className="h-3.5 w-3.5 shrink-0 text-blue-600" />}
                            <span className="truncate">{owner.name}</span>
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0 ml-2">
                            {owner.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Tags section */}
                <div className="border-t border-slate-100 pt-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                      <Tag className="h-3 w-3" />
                      Tags &amp; Badges
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowFilterMenu(false);
                        setShowTagsModal(true);
                      }}
                      className="text-[11px] font-medium text-blue-700 hover:text-blue-900"
                    >
                      Manage
                    </button>
                  </div>
                  {leadTags.length === 0 ? (
                    <p className="text-[11px] text-slate-400">
                      No custom tags yet. Click Manage to create one.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {leadTags.map((tag) => {
                        const style = getTagStyle(tag.color);
                        const active = selectedTagIds.includes(tag.id);
                        const count = tagCounts.get(tag.id) ?? 0;
                        return (
                          <button
                            key={tag.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleTagFilter(tag.id)}
                            className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-semibold transition-colors ${
                              active ? style.activeBadge : `${style.badge} hover:opacity-85`
                            }`}
                          >
                            {!active && (
                              <span
                                className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`}
                                aria-hidden="true"
                              />
                            )}
                            <span>{tag.name}</span>
                            <span
                              className={`font-mono text-[10px] tabular-nums ${
                                active ? 'text-white/80' : 'opacity-65'
                              }`}
                            >
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Dropdown Footer */}
                <div className="flex items-center justify-between border-t border-slate-100 pt-2.5">
                  <button
                    type="button"
                    disabled={activeQuickFilterCount === 0}
                    onClick={() => {
                      setScoreFilter('All');
                      setOwnerFilter('All');
                      setSelectedTagIds([]);
                    }}
                    className="text-xs font-medium text-slate-500 transition-colors hover:text-slate-900 disabled:opacity-40"
                  >
                    Reset filters
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFilterMenu(false)}
                    className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>

          {activeQuickFilterCount > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              {scoreFilter !== 'All' && <span className="font-medium text-slate-800">{scoreFilter}</span>}
              {scoreFilter !== 'All' && (ownerFilter !== 'All' || selectedTagIds.length > 0) && (
                <span aria-hidden="true" className="text-slate-300">·</span>
              )}
              {ownerFilter !== 'All' && <span className="font-medium text-slate-800">{ownerFilter}</span>}
              {ownerFilter !== 'All' && selectedTagIds.length > 0 && (
                <span aria-hidden="true" className="text-slate-300">·</span>
              )}
              {selectedTagIds.map((id, idx) => {
                const tag = tagMap.get(id);
                if (!tag) return null;
                return (
                  <React.Fragment key={id}>
                    {idx > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
                    <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${getTagStyle(tag.color).dot}`}
                        aria-hidden="true"
                      />
                      {tag.name}
                    </span>
                  </React.Fragment>
                );
              })}
              <span aria-hidden="true" className="text-slate-300">·</span>
              <button
                type="button"
                onClick={() => {
                  setScoreFilter('All');
                  setOwnerFilter('All');
                  setSelectedTagIds([]);
                }}
                className="font-medium text-blue-700 hover:text-blue-900"
              >
                Clear
              </button>
            </div>
          )}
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
            onClick={() => {
              setBulkMode((v) => !v);
              setSelectedLeadIds([]);
              setConfirmBulkDelete(false);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              bulkMode
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <CheckSquare className="h-3.5 w-3.5" />
            {bulkMode ? 'Done Selecting' : 'Select Leads'}
          </button>
          <button
            type="button"
            onClick={() => setShowTagsModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Tag className="h-3.5 w-3.5 text-blue-600" />
            Tags ({leadTags.length})
          </button>
          <button
            type="button"
            onClick={() => setShowTemplateModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5 text-slate-600" />
            Templates ({emailTemplates.length})
          </button>
          <button
            type="button"
            onClick={() => setShowScoringModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <Zap className="h-3.5 w-3.5 text-amber-500" />
            Scoring Rules ({scoringRules.filter((r) => r.active).length})
          </button>
          <button
            type="button"
            onClick={() => {
              setProposalLeadId(null);
              setShowProposalModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Proposal
          </button>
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
            onClick={handleExportAnalyticsCsvReport}
            title="Export formatted CSV report with lead records, KPIs, stage conversion, source, and owner analytics"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-emerald-600" />
            Export CSV Report
          </button>
          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              onClick={() => setShowExportMenu((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={showExportMenu}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-slate-600" />
              More Exports
              <ChevronDown className={`h-3.5 w-3.5 text-slate-500 transition-transform ${showExportMenu ? 'rotate-180' : ''}`} />
            </button>

            {showExportMenu && (
              <div
                role="menu"
                className="absolute right-0 z-30 mt-1.5 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleExportAnalyticsCsvReport}
                  className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-emerald-50/70"
                >
                  <Download className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900">Analytics CSV Report (.csv)</p>
                    <p className="text-[11px] text-slate-500">KPIs, stage metrics &amp; {filteredLeads.length} leads</p>
                  </div>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleQuickExportPipeline('xlsx')}
                  className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-emerald-50/70"
                >
                  <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900">Download Excel (.xlsx)</p>
                    <p className="text-[11px] text-slate-500">Deals &amp; stage summary workbook</p>
                  </div>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleQuickExportPipeline('csv')}
                  className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-slate-50"
                >
                  <Download className="mt-0.5 h-4 w-4 shrink-0 text-slate-700" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900">Raw Leads CSV (.csv)</p>
                    <p className="text-[11px] text-slate-500">Flat UTF-8 table ({filteredLeads.length} leads)</p>
                  </div>
                </button>
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleOpenCsvExportModal('xlsx')}
                  className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-slate-50"
                >
                  <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900">Custom CSV / Excel...</p>
                    <p className="text-[11px] text-slate-500">
                      Date range filter &amp; selective columns
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowExportMenu(false);
                    setShowPdfReportModal(true);
                  }}
                  className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-slate-50"
                >
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900">Export PDF Report</p>
                    <p className="text-[11px] text-slate-500">Client-ready printable summary</p>
                  </div>
                </button>
              </div>
            )}
          </div>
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

      {/* Revenue Breakdown Summary Bar */}
      <section
        aria-label="CRM pipeline revenue breakdown"
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
      >
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-baseline">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Revenue Breakdown by Stage
            </h2>
            <p className="text-xs text-slate-500 tabular-nums">
              <span className="font-mono font-semibold text-slate-900">
                {formatCurrency(totalPipelineValue)}
              </span>{' '}
              total
              <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
              {filteredLeads.length} {filteredLeads.length === 1 ? 'lead' : 'leads'}
              <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
              Avg {formatCurrency(Math.round(reportSummary.avgDeal))}
              {(activeQuickFilterCount > 0 || searchQuery.trim() !== '') && (
                <span className="ml-1.5 text-slate-400">(filtered)</span>
              )}
            </p>
          </div>

          <p className="text-xs text-slate-500 tabular-nums">
            Closed Won:{' '}
            <span className="font-mono font-semibold text-emerald-700">
              {formatCurrency(reportSummary.closedWonValue)}
            </span>
            {totalPipelineValue > 0 && (
              <span className="ml-1 text-slate-400">
                ({Math.round((reportSummary.closedWonValue / totalPipelineValue) * 100)}%)
              </span>
            )}
          </p>
        </div>

        {/* Proportional stage value bar */}
        <div
          className="mt-3.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
          role="img"
          aria-label={reportSummary.byStage
            .map((s) => `${s.stage}: ${formatCurrency(s.value)} (${s.share}%)`)
            .join(', ')}
        >
          {totalPipelineValue > 0 ? (
            reportSummary.byStage.map((item) => {
              if (item.value <= 0) return null;
              const widthPct = (item.value / totalPipelineValue) * 100;
              const isDimmed = focusedStage !== null && focusedStage !== item.stage;
              return (
                <div
                  key={item.stage}
                  style={{ width: `${widthPct}%` }}
                  title={`${item.stage}: ${formatCurrency(item.value)} · ${item.count} ${item.count === 1 ? 'lead' : 'leads'} (${item.share}%)`}
                  className={`h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full ${STAGE_STYLES[item.stage].bar} ${
                    isDimmed ? 'opacity-30' : 'opacity-100'
                  }`}
                />
              );
            })
          ) : (
            <div className="h-full w-full bg-slate-200/70" />
          )}
        </div>

        {/* Per-stage value & lead count breakdown */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {reportSummary.byStage.map((item) => {
            const style = STAGE_STYLES[item.stage];
            const isSelected = focusedStage === item.stage;
            return (
              <button
                key={item.stage}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setFocusedStage(isSelected ? null : item.stage)}
                className={`rounded-lg border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  isSelected
                    ? style.activeRing
                    : 'border-slate-200/80 bg-slate-50/60 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-medium text-slate-600 truncate">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`} aria-hidden="true" />
                    <span className="truncate">{item.stage}</span>
                  </span>
                  <span className="font-mono text-[11px] font-medium text-slate-400 tabular-nums shrink-0">
                    {item.share}%
                  </span>
                </div>
                <p className="mt-1.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(item.value)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  {item.count} {item.count === 1 ? 'lead' : 'leads'}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bulk Selection Action Bar */}
      {(bulkMode || selectedLeadIds.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/65 px-4 py-2.5 text-xs dark:border-blue-800/70 dark:bg-blue-950/40">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                const visibleIds = filteredLeads.map((l) => l.id);
                const allSelected =
                  visibleIds.length > 0 && visibleIds.every((id) => selectedLeadIds.includes(id));
                setSelectedLeadIds(allSelected ? [] : visibleIds);
                setConfirmBulkDelete(false);
              }}
              className="inline-flex items-center gap-1.5 font-semibold text-slate-800 hover:text-blue-700 dark:text-slate-100 dark:hover:text-blue-300"
            >
              {filteredLeads.length > 0 &&
              filteredLeads.every((l) => selectedLeadIds.includes(l.id)) ? (
                <CheckSquare className="h-4 w-4 text-blue-600" />
              ) : (
                <Square className="h-4 w-4 text-slate-400" />
              )}
              {selectedLeadIds.length > 0
                ? `${selectedLeadIds.length} lead${selectedLeadIds.length === 1 ? '' : 's'} selected`
                : `Select all ${filteredLeads.length} shown`}
            </button>
            {selectedLeadIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedLeadIds([]);
                  setConfirmBulkDelete(false);
                }}
                className="font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                Clear
              </button>
            )}
          </div>

          {selectedLeadIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Bulk move selected leads to stage"
                defaultValue=""
                onChange={(e) => {
                  const stage = e.target.value as LeadStage;
                  if (!stage) return;
                  if (onBulkMoveLeadStage) {
                    onBulkMoveLeadStage(selectedLeadIds, stage);
                  } else {
                    selectedLeadIds.forEach((id) => onMoveLeadStage(id, stage));
                  }
                  setSelectedLeadIds([]);
                  e.target.value = '';
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">Move stage...</option>
                {STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              {onBulkUpdateLeadScore && (
                <select
                  aria-label="Bulk set selected leads temperature"
                  defaultValue=""
                  onChange={(e) => {
                    const score = e.target.value as LeadScore;
                    if (!score) return;
                    onBulkUpdateLeadScore(selectedLeadIds, score);
                    setSelectedLeadIds([]);
                    e.target.value = '';
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="">Set score...</option>
                  <option value="Hot">Hot</option>
                  <option value="Warm">Warm</option>
                  <option value="Cold">Cold</option>
                </select>
              )}

              <button
                type="button"
                onClick={() => {
                  const selectedRows = filteredLeads.filter((l) => selectedLeadIds.includes(l.id));
                  const cols = CSV_COLUMNS.slice(0, 8);
                  const headers = cols.map((c) => c.label);
                  const rows = selectedRows.map((lead) =>
                    cols.map((c) => c.getValue(lead))
                  );
                  const blob = buildCsvBlob(headers, rows);
                  downloadBlob(blob, `selected-leads-${selectedRows.length}.csv`);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>

              {confirmBulkDelete ? (
                <button
                  type="button"
                  onClick={() => {
                    if (onBulkDeleteLeads) {
                      onBulkDeleteLeads(selectedLeadIds);
                    } else {
                      selectedLeadIds.forEach((id) => onDeleteLead(id));
                    }
                    setSelectedLeadIds([]);
                    setConfirmBulkDelete(false);
                  }}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  Confirm Delete ({selectedLeadIds.length})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Kanban Board */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {STAGES.map((stage, stageIdx) => {
          const stageLeads = filteredLeads.filter((l) => l.stage === stage);
          const stageValue = stageLeads.reduce((acc, l) => acc + l.value, 0);
          const totalInStageUnfiltered = leads.filter((l) => l.stage === stage).length;
          const isFilteredView = filteredLeads.length !== leads.length;
          const filteredPipelineTotal = filteredLeads.reduce((acc, l) => acc + l.value, 0);
          const sharePct =
            filteredPipelineTotal > 0
              ? Math.round((stageValue / filteredPipelineTotal) * 100)
              : 0;
          const leadCountLabel = isFilteredView
            ? `${stageLeads.length} of ${totalInStageUnfiltered} ${
                totalInStageUnfiltered === 1 ? 'lead' : 'leads'
              }`
            : `${stageLeads.length} ${stageLeads.length === 1 ? 'lead' : 'leads'}`;
          const isDropZone = dropTargetStage === stage;
          const isFocused = focusedStage === stage;
          const isDimmed = focusedStage !== null && !isFocused;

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
              className={`flex min-h-[420px] flex-col rounded-xl border p-3 transition-all ${
                isDropZone
                  ? 'border-blue-400 bg-blue-50/50'
                  : isFocused
                    ? `${STAGE_STYLES[stage].activeRing} ring-1 ring-slate-300/60`
                    : 'border-slate-200 bg-slate-100/70 dark:border-slate-800 dark:bg-slate-900/60'
              } ${isDimmed ? 'opacity-60' : 'opacity-100'}`}
            >
              <div className="mb-3 border-b border-slate-200/80 px-1 pb-3 dark:border-slate-800">
                <div
                  className={`mb-2.5 h-0.5 w-full rounded-full ${STAGE_STYLES[stage].bar}`}
                  aria-hidden="true"
                />
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="truncate font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {stage}
                  </h2>
                  <span className="shrink-0 font-mono text-[11px] font-medium text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                    {leadCountLabel}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <p className="font-mono text-base font-semibold tracking-tight text-slate-900 tabular-nums dark:text-slate-100">
                    {formatCurrency(stageValue, currency)}
                  </p>
                  <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap dark:text-slate-400">
                    {sharePct}% of pipeline
                  </span>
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
                    const isCardSelected = selectedLeadIds.includes(lead.id);
                    return (
                      <div
                        key={lead.id}
                        draggable={!bulkMode}
                        onDragStart={() => {
                          if (!bulkMode) setDraggedLeadId(lead.id);
                        }}
                        onDragEnd={() => {
                          setDraggedLeadId(null);
                          setDropTargetStage(null);
                        }}
                        className={`rounded-lg border p-3.5 transition-colors ${
                          isCardSelected
                            ? 'border-blue-500 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-950/40'
                            : 'border-slate-200 bg-white hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-500/70'
                        } ${bulkMode ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          {bulkMode && (
                            <button
                              type="button"
                              aria-label={isCardSelected ? `Deselect ${lead.name}` : `Select ${lead.name}`}
                              onClick={() => {
                                setConfirmBulkDelete(false);
                                setSelectedLeadIds((prev) =>
                                  prev.includes(lead.id)
                                    ? prev.filter((id) => id !== lead.id)
                                    : [...prev, lead.id]
                                );
                              }}
                              className="mt-0.5 shrink-0 text-slate-400 hover:text-blue-600"
                            >
                              {isCardSelected ? (
                                <CheckSquare className="h-4 w-4 text-blue-600" />
                              ) : (
                                <Square className="h-4 w-4" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (bulkMode) {
                                setConfirmBulkDelete(false);
                                setSelectedLeadIds((prev) =>
                                  prev.includes(lead.id)
                                    ? prev.filter((id) => id !== lead.id)
                                    : [...prev, lead.id]
                                );
                                return;
                              }
                              setAiError(null);
                              setSelectedLeadId(lead.id);
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="truncate font-display text-sm font-semibold text-slate-900 hover:text-blue-700 dark:text-slate-100 dark:hover:text-blue-400">
                              {lead.name}
                            </p>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{lead.company}</p>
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

                        {lead.aiBriefing && (
                          <button
                            type="button"
                            onClick={() => {
                              setAiError(null);
                              setSelectedLeadId(lead.id);
                            }}
                            className={`mt-2 inline-flex w-full items-center justify-between gap-1.5 rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors ${
                              lead.aiBriefing.dealHealth === 'Strong'
                                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-50'
                                : lead.aiBriefing.dealHealth === 'At Risk'
                                  ? 'border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-50'
                                  : lead.aiBriefing.dealHealth === 'Needs Attention'
                                    ? 'border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-50'
                                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1">
                              <Sparkles className="h-2.5 w-2.5" />
                              Brief: {lead.aiBriefing.dealHealth}
                            </span>
                            <span className="font-mono tabular-nums opacity-80">
                              {lead.aiBriefing.nextBestActions.filter((a) => a.completed).length}/
                              {lead.aiBriefing.nextBestActions.length} actions
                            </span>
                          </button>
                        )}

                        {(() => {
                          const assigned = (lead.tags ?? [])
                            .map((id) => tagMap.get(id))
                            .filter((t): t is LeadTag => Boolean(t));
                          if (assigned.length === 0) return null;
                          const visible = assigned.slice(0, 3);
                          const overflow = assigned.length - visible.length;
                          return (
                            <div className="mt-2.5 flex flex-wrap items-center gap-1">
                              {visible.map((tag) => {
                                const style = getTagStyle(tag.color);
                                const isFiltered = selectedTagIds.includes(tag.id);
                                return (
                                  <button
                                    key={tag.id}
                                    type="button"
                                    onClick={() => toggleTagFilter(tag.id)}
                                    title={`Filter by ${tag.name}`}
                                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                                      isFiltered ? style.activeBadge : `${style.badge} hover:opacity-85`
                                    }`}
                                  >
                                    {!isFiltered && (
                                      <span
                                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`}
                                        aria-hidden="true"
                                      />
                                    )}
                                    <span className="truncate max-w-[110px]">{tag.name}</span>
                                  </button>
                                );
                              })}
                              {overflow > 0 && (
                                <span className="text-[10px] font-medium text-slate-400">
                                  +{overflow}
                                </span>
                              )}
                            </div>
                          );
                        })()}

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
      </>
      )}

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
                  Deal Value ({getCurrencyConfig(currency).code})
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={roundCurrencyInput(convertFromUsd(selectedLead.value, currency), 2)}
                  onChange={(e) => {
                    const localVal = Math.max(0, Number(e.target.value) || 0);
                    onUpdateLead({
                      ...selectedLead,
                      value: roundCurrencyInput(convertToUsd(localVal, currency), 2),
                    });
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none"
                />
              </div>

              {/* Tags & Badges Manager */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                    <Tag className="h-3.5 w-3.5 text-slate-400" />
                    Tags &amp; Badges
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTagsModal(true)}
                    className="text-[11px] font-semibold text-blue-700 hover:text-blue-900"
                  >
                    + Manage / New
                  </button>
                </div>
                {leadTags.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 px-3 py-2.5 text-[11px] text-slate-500">
                    No tags created yet. Click <strong>Manage / New</strong> to add colored badges.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {leadTags.map((tag) => {
                      const style = getTagStyle(tag.color);
                      const assigned = Boolean(selectedLead.tags?.includes(tag.id));
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          aria-pressed={assigned}
                          onClick={() => toggleLeadTag(selectedLead, tag.id)}
                          className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            assigned
                              ? style.activeBadge
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {assigned ? (
                            <Check className="h-3 w-3 shrink-0" />
                          ) : (
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`}
                              aria-hidden="true"
                            />
                          )}
                          <span>{tag.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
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

                <button
                  type="button"
                  onClick={() => {
                    setProposalLeadId(selectedLead.id);
                    setShowProposalModal(true);
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-50"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Open Full Cold Proposal Email Generator
                </button>

                <button
                  type="button"
                  onClick={() => setShowTemplateModal(true)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <FileText className="h-3.5 w-3.5 text-slate-500" />
                  Quick-Insert Email Template ({emailTemplates.length})
                </button>

                {aiError && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                    <span>{aiError}</span>
                  </div>
                )}

                {(selectedLead.aiReasoning || selectedLead.aiOutreachMessage) && (
                  <div className="space-y-3 border-t border-blue-200/70 pt-3 text-xs">
                    {selectedLead.aiReasoning && (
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
                    )}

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

              {/* AI Personalized Cold Email & Follow-Up Sequence Generator */}
              {(() => {
                const leadEmailLower = selectedLead.email.toLowerCase();
                const leadCompanyLower = selectedLead.company.toLowerCase();
                const seqConversations = conversations.filter(
                  (c) =>
                    c.linkedLeadId === selectedLead.id ||
                    c.email.toLowerCase() === leadEmailLower
                );
                const seqInvoices = invoices.filter(
                  (inv) =>
                    inv.linkedLeadId === selectedLead.id ||
                    inv.clientEmail.toLowerCase() === leadEmailLower ||
                    inv.clientName.toLowerCase() === leadCompanyLower
                );
                const seqAppointments = appointments.filter(
                  (apt) =>
                    apt.clientEmail.toLowerCase() === leadEmailLower ||
                    apt.company.toLowerCase() === leadCompanyLower
                );
                const seqTagNames = (selectedLead.tags ?? [])
                  .map((id) => tagMap.get(id)?.name)
                  .filter(Boolean) as string[];

                return (
                  <LeadEmailSequenceCard
                    organizationName={organizationName}
                    currency={currency}
                    lead={selectedLead}
                    leadTagNames={seqTagNames}
                    relatedConversations={seqConversations}
                    relatedInvoices={seqInvoices}
                    relatedAppointments={seqAppointments}
                    onUpdateLead={onUpdateLead}
                    onSaveEmailTemplate={onSaveEmailTemplate}
                    onLogAiActivity={onLogAiActivity}
                  />
                );
              })()}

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

              {/* AI Executive Summary & Interaction Briefing */}
              {(() => {
                const leadEmailLower = selectedLead.email.toLowerCase();
                const leadCompanyLower = selectedLead.company.toLowerCase();
                const relatedConvs = conversations.filter(
                  (c) =>
                    c.linkedLeadId === selectedLead.id ||
                    c.email.toLowerCase() === leadEmailLower
                );
                const relatedMsgsCount = relatedConvs.reduce(
                  (acc, c) => acc + c.messages.length,
                  0
                );
                const relatedInvoices = invoices.filter(
                  (inv) =>
                    inv.linkedLeadId === selectedLead.id ||
                    inv.clientEmail.toLowerCase() === leadEmailLower ||
                    inv.clientName.toLowerCase() === leadCompanyLower
                );
                const relatedAppointments = appointments.filter(
                  (apt) =>
                    apt.clientEmail.toLowerCase() === leadEmailLower ||
                    apt.company.toLowerCase() === leadCompanyLower
                );
                const relatedScoringLogs = scoringLogs.filter(
                  (log) => log.leadId === selectedLead.id
                );

                const handleGenerateLeadBriefing = async () => {
                  setBriefingLoading(true);
                  setBriefingError(null);
                  try {
                    const tagNames = (selectedLead.tags ?? [])
                      .map((id) => tagMap.get(id)?.name)
                      .filter(Boolean) as string[];
                    const response = await fetch('/api/ai/lead-briefing', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        organizationName,
                        lead: {
                          name: selectedLead.name,
                          company: selectedLead.company,
                          email: selectedLead.email,
                          value: selectedLead.value,
                          stage: selectedLead.stage,
                          score: selectedLead.score,
                          source: selectedLead.source,
                          owner: selectedLead.owner,
                          lastActivity: selectedLead.lastActivity,
                          notes: selectedLead.notes,
                          tags: tagNames,
                        },
                        conversations: relatedConvs.map((c) => ({
                          channel: c.channel,
                          leadScore: c.leadScore,
                          suggestedAction: c.suggestedAction,
                          messages: c.messages.slice(-8).map((m) => ({
                            sender: m.sender,
                            text: m.text.slice(0, 500),
                            timestamp: m.timestamp,
                          })),
                        })),
                        invoices: relatedInvoices.map((inv) => ({
                          invoiceNumber: inv.invoiceNumber,
                          status: inv.status,
                          total: Math.round(computeInvoiceTotal(inv)),
                          dueDate: inv.dueDate,
                          remindersSent: inv.remindersSent,
                        })),
                        appointments: relatedAppointments.map((apt) => ({
                          title: apt.title,
                          date: apt.date,
                          time: apt.time,
                          status: apt.status,
                        })),
                        scoringLogs: relatedScoringLogs.map((l) => ({
                          eventType: l.eventType,
                          ruleName: l.ruleName,
                          previousScore: l.previousScore,
                          nextScore: l.nextScore,
                          timestamp: l.timestamp,
                        })),
                      }),
                    });

                    const data = await response.json();
                    if (!response.ok) {
                      throw new Error(data.error || `Server error (${response.status})`);
                    }

                    const briefing: LeadBriefing = {
                      executiveSummary: data.executiveSummary,
                      dealHealth: data.dealHealth,
                      keyInsights: data.keyInsights ?? [],
                      interactionHighlights: data.interactionHighlights ?? [],
                      risks: data.risks ?? [],
                      nextBestActions: data.nextBestActions ?? [],
                      recommendedStage: data.recommendedStage ?? selectedLead.stage,
                      generatedAt:
                        data.generatedAt ??
                        new Date().toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        }),
                      model: data.model,
                    };

                    onUpdateLead({
                      ...selectedLead,
                      aiBriefing: briefing,
                    });
                    onLogAiActivity?.(
                      `Generated executive briefing for ${selectedLead.name}`,
                      `${selectedLead.company} · Deal Health: ${briefing.dealHealth} (${relatedMsgsCount} msgs, ${relatedInvoices.length} invoices, ${relatedAppointments.length} calls).`
                    );
                  } catch (err) {
                    setBriefingError(
                      err instanceof Error
                        ? err.message
                        : 'Unable to generate lead executive briefing.'
                    );
                  } finally {
                    setBriefingLoading(false);
                  }
                };

                const briefing = selectedLead.aiBriefing;
                const healthClass =
                  briefing?.dealHealth === 'Strong'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : briefing?.dealHealth === 'At Risk'
                      ? 'border-rose-200 bg-rose-50 text-rose-700'
                      : briefing?.dealHealth === 'Needs Attention'
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : 'border-slate-200 bg-slate-100 text-slate-700';

                const handleCopyBriefing = () => {
                  if (!briefing) return;
                  const text = [
                    `Executive Briefing: ${selectedLead.name} (${selectedLead.company})`,
                    `Deal Health: ${briefing.dealHealth} | Value: ${formatCurrency(selectedLead.value)} | Stage: ${selectedLead.stage}`,
                    '',
                    briefing.executiveSummary,
                    '',
                    briefing.keyInsights.length
                      ? `Key Insights:\n${briefing.keyInsights.map((i) => `- ${i}`).join('\n')}`
                      : '',
                    briefing.interactionHighlights.length
                      ? `\nInteraction Highlights:\n${briefing.interactionHighlights.map((i) => `- ${i}`).join('\n')}`
                      : '',
                    briefing.risks.length
                      ? `\nRisks:\n${briefing.risks.map((i) => `- ${i}`).join('\n')}`
                      : '',
                    briefing.nextBestActions.length
                      ? `\nNext Best Actions:\n${briefing.nextBestActions
                          .map((a) => `- [${a.completed ? 'x' : ' '}] [${a.urgency}] ${a.title}: ${a.detail}`)
                          .join('\n')}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join('\n');
                  void navigator.clipboard?.writeText(text);
                  setCopiedBriefing(true);
                  window.setTimeout(() => setCopiedBriefing(false), 2000);
                };

                const handleToggleBriefingAction = (actionIndex: number) => {
                  if (!briefing) return;
                  const nextActions = briefing.nextBestActions.map((act, idx) =>
                    idx === actionIndex ? { ...act, completed: !act.completed } : act
                  );
                  onUpdateLead({
                    ...selectedLead,
                    aiBriefing: {
                      ...briefing,
                      nextBestActions: nextActions,
                    },
                  });
                };

                const handleLogBriefingToNotes = () => {
                  if (!briefing) return;
                  const stamped = new Date().toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                  });
                  const summaryBlock = [
                    `[AI Executive Briefing — ${stamped} · ${briefing.dealHealth}]`,
                    briefing.executiveSummary,
                    briefing.nextBestActions.length > 0
                      ? `Action Plan: ${briefing.nextBestActions
                          .map((a) => `${a.completed ? '✓' : '•'} ${a.title} (${a.urgency})`)
                          .join('; ')}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join('\n');
                  const existing = selectedLead.notes.trim();
                  onUpdateLead({
                    ...selectedLead,
                    notes: existing ? `${existing}\n\n${summaryBlock}` : summaryBlock,
                    lastActivity: 'Just now',
                  });
                  setDrawerVoiceNotice('AI executive briefing saved to notes.');
                  onLogAiActivity?.(
                    `Logged AI briefing to ${selectedLead.name}`,
                    `Saved ${briefing.dealHealth} summary and action plan to CRM notes.`
                  );
                  window.setTimeout(() => {
                    setDrawerVoiceNotice((prev) =>
                      prev === 'AI executive briefing saved to notes.' ? null : prev
                    );
                  }, 4000);
                };

                const completedActionsCount =
                  briefing?.nextBestActions.filter((a) => a.completed).length ?? 0;

                return (
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Sparkles className="h-4 w-4 text-slate-800" />
                        <h3 className="font-display text-xs font-bold text-slate-900">
                          AI Executive Summary & Briefing
                        </h3>
                      </div>
                      {briefing && (
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${healthClass}`}
                        >
                          {briefing.dealHealth}
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-500">
                      Synthesizes{' '}
                      <span className="font-mono font-medium text-slate-700">
                        {relatedMsgsCount}
                      </span>{' '}
                      msgs ·{' '}
                      <span className="font-mono font-medium text-slate-700">
                        {relatedInvoices.length}
                      </span>{' '}
                      invoices ·{' '}
                      <span className="font-mono font-medium text-slate-700">
                        {relatedAppointments.length}
                      </span>{' '}
                      calls · notes
                    </p>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={briefingLoading}
                        onClick={() => void handleGenerateLeadBriefing()}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
                      >
                        {briefingLoading ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Building Briefing...
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                            {briefing ? 'Refresh Deal Briefing' : 'Generate Deal Briefing'}
                          </>
                        )}
                      </button>
                      {briefing && (
                        <>
                          <button
                            type="button"
                            onClick={handleLogBriefingToNotes}
                            title="Append this executive summary to Contact Notes"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                          >
                            <FileText className="h-3.5 w-3.5 text-blue-600" />
                            Log
                          </button>
                          <button
                            type="button"
                            onClick={handleCopyBriefing}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                          >
                            {copiedBriefing ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            {copiedBriefing ? 'Copied' : 'Copy'}
                          </button>
                        </>
                      )}
                    </div>

                    {briefingError && (
                      <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-[11px] text-red-800">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                        <span>{briefingError}</span>
                      </div>
                    )}

                    {briefing && (
                      <div className="space-y-3 border-t border-slate-200 pt-3 text-xs">
                        <div>
                          <p className="leading-relaxed text-slate-800">
                            {briefing.executiveSummary}
                          </p>
                          <p className="mt-1 text-[10px] text-slate-400">
                            Updated at {briefing.generatedAt}
                          </p>
                        </div>

                        {briefing.keyInsights.length > 0 && (
                          <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                            <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-blue-700">
                              <CheckCircle2 className="h-3 w-3" />
                              Key Insights
                            </p>
                            <ul className="mt-1.5 space-y-1 text-[11px] text-slate-700">
                              {briefing.keyInsights.map((item, idx) => (
                                <li key={idx}>• {item}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {briefing.interactionHighlights.length > 0 && (
                          <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                              Interaction Timeline Highlights
                            </p>
                            <ul className="mt-1.5 space-y-1 text-[11px] text-slate-700">
                              {briefing.interactionHighlights.map((item, idx) => (
                                <li key={idx}>• {item}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {briefing.risks.length > 0 && (
                          <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-2.5">
                            <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-amber-800">
                              <AlertTriangle className="h-3 w-3" />
                              Risks & Open Gaps
                            </p>
                            <ul className="mt-1.5 space-y-1 text-[11px] text-slate-700">
                              {briefing.risks.map((item, idx) => (
                                <li key={idx}>• {item}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {briefing.nextBestActions.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                                Executive Action Checklist
                              </p>
                              <span className="font-mono text-[10px] font-semibold text-slate-500 tabular-nums">
                                {completedActionsCount}/{briefing.nextBestActions.length} done
                              </span>
                            </div>
                            {briefing.nextBestActions.map((act, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => handleToggleBriefingAction(idx)}
                                className={`flex w-full items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors ${
                                  act.completed
                                    ? 'border-emerald-200 bg-emerald-50/40'
                                    : 'border-slate-200 bg-white hover:border-blue-200 hover:bg-blue-50/20'
                                }`}
                              >
                                <span
                                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                    act.completed
                                      ? 'border-emerald-600 bg-emerald-600 text-white'
                                      : 'border-slate-300 bg-white'
                                  }`}
                                >
                                  {act.completed && <Check className="h-2.5 w-2.5" />}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span
                                      className={`font-semibold ${
                                        act.completed
                                          ? 'text-slate-500 line-through'
                                          : 'text-slate-900'
                                      }`}
                                    >
                                      {act.title}
                                    </span>
                                    <span
                                      className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                        act.urgency === 'High'
                                          ? 'border-rose-200 bg-rose-50 text-rose-700'
                                          : act.urgency === 'Medium'
                                            ? 'border-amber-200 bg-amber-50 text-amber-700'
                                            : 'border-slate-200 bg-slate-50 text-slate-600'
                                      }`}
                                    >
                                      {act.urgency}
                                    </span>
                                  </div>
                                  <p
                                    className={`mt-0.5 text-[11px] ${
                                      act.completed ? 'text-slate-400' : 'text-slate-600'
                                    }`}
                                  >
                                    {act.detail}
                                  </p>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}

                        {briefing.recommendedStage &&
                          briefing.recommendedStage !== selectedLead.stage && (
                            <button
                              type="button"
                              onClick={() =>
                                onMoveLeadStage(selectedLead.id, briefing.recommendedStage)
                              }
                              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              Move Deal Stage to {briefing.recommendedStage}
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          )}

                        <div className="grid grid-cols-3 gap-1.5 border-t border-slate-200 pt-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setProposalLeadId(selectedLead.id);
                              setShowProposalModal(true);
                            }}
                            className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[10px] font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700"
                          >
                            <Mail className="h-3 w-3" />
                            Proposal
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onOpenInbox();
                              setSelectedLeadId(null);
                            }}
                            className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[10px] font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700"
                          >
                            <MessageSquareMore className="h-3 w-3" />
                            Inbox
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onCreateInvoiceFromLead(selectedLead);
                              setSelectedLeadId(null);
                            }}
                            className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[10px] font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700"
                          >
                            <ReceiptText className="h-3 w-3" />
                            Invoice
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-600">
                    Contact Notes & History
                  </label>
                  <VoiceRecorderButton
                    variant="inline"
                    label="Dictate Note"
                    contextHint={`CRM lead notes for ${selectedLead.name} at ${selectedLead.company}`}
                    title="Hands-free voice dictation into this lead's notes"
                    onInterimTranscript={(text) => setDrawerInterimNote(text)}
                    onError={(msg) => {
                      setDrawerVoiceError(msg);
                      if (msg) {
                        setDrawerVoiceNotice(null);
                        setDrawerInterimNote('');
                      }
                    }}
                    onTranscript={(transcript) => {
                      const existing = selectedLead.notes.trim();
                      const nextNotes = existing ? `${existing}\n\n${transcript}` : transcript;
                      onUpdateLead({
                        ...selectedLead,
                        notes: nextNotes,
                        lastActivity: 'Just now',
                      });
                      setDrawerVoiceError(null);
                      setDrawerInterimNote('');
                      setDrawerVoiceNotice('Voice note added.');
                      onLogAiActivity?.(
                        `Dictated CRM note for ${selectedLead.name}`,
                        `Appended voice note to ${selectedLead.company} (${selectedLead.stage}).`
                      );
                      window.setTimeout(() => {
                        setDrawerVoiceNotice((prev) =>
                          prev === 'Voice note added.' ? null : prev
                        );
                      }, 4000);
                    }}
                  />
                </div>
                {drawerInterimNote && (
                  <div className="mb-2 flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-[11px] text-emerald-900">
                    <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-emerald-600" aria-hidden="true" />
                    <span className="font-semibold text-emerald-700">Listening:</span>
                    <span className="truncate italic">{drawerInterimNote}</span>
                  </div>
                )}
                {drawerVoiceError && (
                  <div className="mb-2 flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                    <span>{drawerVoiceError}</span>
                  </div>
                )}
                {drawerVoiceNotice && (
                  <div className="mb-2 flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-700">
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>{drawerVoiceNotice}</span>
                  </div>
                )}
                <textarea
                  rows={4}
                  value={selectedLead.notes}
                  onChange={(e) => onUpdateLead({ ...selectedLead, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => {
                    setPitchCoachLeadId(selectedLead.id);
                    setActiveCrmTab('pitch_coach');
                    setSelectedLeadId(null);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                >
                  <Phone className="h-3.5 w-3.5" />
                  Practice Pitch
                </button>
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
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Deal Value ({getCurrencyConfig(currency).symbol})
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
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
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-700">Notes</label>
                  <VoiceRecorderButton
                    variant="inline"
                    label="Dictate"
                    contextHint="new CRM lead discovery notes"
                    title="Hands-free voice dictation for new lead notes"
                    onInterimTranscript={(text) => setAddModalInterimNote(text)}
                    onError={(msg) => {
                      setAddModalVoiceError(msg);
                      if (msg) setAddModalInterimNote('');
                    }}
                    onTranscript={(transcript) => {
                      setFormState((prev) => ({
                        ...prev,
                        notes: prev.notes.trim()
                          ? `${prev.notes.trim()}\n\n${transcript}`
                          : transcript,
                      }));
                      setAddModalVoiceError(null);
                      setAddModalInterimNote('');
                      onLogAiActivity?.(
                        'Dictated new lead note',
                        'Captured discovery context via voice inside Add Lead modal.'
                      );
                    }}
                  />
                </div>
                {addModalInterimNote && (
                  <div className="mb-1.5 flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-[11px] text-emerald-900">
                    <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-emerald-600" aria-hidden="true" />
                    <span className="font-semibold text-emerald-700">Listening:</span>
                    <span className="truncate italic">{addModalInterimNote}</span>
                  </div>
                )}
                {addModalVoiceError && (
                  <div className="mb-1.5 flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                    <span>{addModalVoiceError}</span>
                  </div>
                )}
                <textarea
                  rows={2}
                  value={formState.notes}
                  onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                  placeholder="Context from discovery or inbound chat..."
                />
              </div>
              {leadTags.length > 0 && (
                <div className="sm:col-span-2">
                  <span className="mb-1.5 block text-xs font-medium text-slate-700">
                    Tags (Optional)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {leadTags.map((tag) => {
                      const style = getTagStyle(tag.color);
                      const checked = formState.tags.includes(tag.id);
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          aria-pressed={checked}
                          onClick={() =>
                            setFormState((prev) => ({
                              ...prev,
                              tags: prev.tags.includes(tag.id)
                                ? prev.tags.filter((id) => id !== tag.id)
                                : [...prev.tags, tag.id],
                            }))
                          }
                          className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            checked ? style.activeBadge : `${style.badge} hover:opacity-85`
                          }`}
                        >
                          {checked ? (
                            <Check className="h-3 w-3 shrink-0" />
                          ) : (
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`}
                              aria-hidden="true"
                            />
                          )}
                          <span>{tag.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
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
      {/* Printable Client-Ready CRM Pipeline PDF Report Modal */}
      {showPdfReportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="no-print fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setShowPdfReportModal(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            {/* Modal Action Bar (hidden when printing) */}
            <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-3.5">
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900">
                  Client Report Preview
                </h2>
                <p className="text-[11px] text-slate-500">
                  Use Print / Save as PDF to export a clean client-facing report.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenCsvExportModal('csv')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                  Customize CSV / Excel
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / Save as PDF
                </button>
                <button
                  type="button"
                  onClick={() => setShowPdfReportModal(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                  aria-label="Close report preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Printable Report Area */}
            <div className="flex-1 overflow-y-auto bg-white">
              <div id="crm-report-print-area" className="p-8 space-y-6 bg-white text-slate-900">
                {/* Report Header */}
                <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                      {organizationName}
                    </p>
                    <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
                      CRM Pipeline Report
                    </h1>
                    <p className="mt-1 text-xs text-slate-500">
                      Filter scope: {scoreFilter === 'All' ? 'All lead scores' : `${scoreFilter} leads`}
                      {searchQuery.trim() ? ` · Matching "${searchQuery.trim()}"` : ''}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-xs text-slate-500">Report Date</p>
                    <p className="font-mono text-xs font-semibold text-slate-900">
                      {reportSummary.generatedAt}
                    </p>
                  </div>
                </div>

                {/* Executive KPI Strip */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { label: 'Total Pipeline', value: formatCurrency(totalPipelineValue) },
                    { label: 'Closed Won', value: formatCurrency(reportSummary.closedWonValue) },
                    { label: 'Average Deal Size', value: formatCurrency(Math.round(reportSummary.avgDeal)) },
                    { label: 'Total / Hot Deals', value: `${filteredLeads.length} / ${reportSummary.hotCount}` },
                  ].map((kpi) => (
                    <div key={kpi.label} className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                      <p className="text-[11px] font-medium text-slate-500">{kpi.label}</p>
                      <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                        {kpi.value}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Stage Breakdown Table */}
                <div>
                  <h3 className="mb-2.5 font-display text-xs font-bold uppercase tracking-wider text-slate-600">
                    Pipeline Stage Breakdown
                  </h3>
                  <div className="overflow-hidden rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <tr>
                          <th className="px-4 py-2.5">Stage</th>
                          <th className="px-4 py-2.5 text-right">Deals</th>
                          <th className="px-4 py-2.5 text-right">Total Value</th>
                          <th className="px-4 py-2.5 text-right">Share</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {reportSummary.byStage.map((row) => (
                          <tr key={row.stage}>
                            <td className="px-4 py-2.5 font-medium text-slate-900">{row.stage}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                              {row.count}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                              {formatCurrency(row.value)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                              {row.share}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Full Filtered Deal Table */}
                <div>
                  <h3 className="mb-2.5 font-display text-xs font-bold uppercase tracking-wider text-slate-600">
                    Deal Details ({filteredLeads.length})
                  </h3>
                  {filteredLeads.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
                      No leads match the current filter.
                    </p>
                  ) : (
                    <div className="overflow-hidden rounded-lg border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                          <tr>
                            <th className="px-3 py-2.5">Contact</th>
                            <th className="px-3 py-2.5">Company</th>
                            <th className="px-3 py-2.5">Stage</th>
                            <th className="px-3 py-2.5">Score</th>
                            <th className="px-3 py-2.5">Source</th>
                            <th className="px-3 py-2.5 text-right">Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredLeads.map((lead) => (
                            <tr key={lead.id}>
                              <td className="px-3 py-2.5 font-medium text-slate-900">
                                {lead.name}
                                <span className="block text-[10px] font-normal text-slate-500">
                                  {lead.email}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-slate-700">{lead.company}</td>
                              <td className="px-3 py-2.5 text-slate-700">{lead.stage}</td>
                              <td className="px-3 py-2.5 font-medium text-slate-700">{lead.score}</td>
                              <td className="px-3 py-2.5 text-slate-500">{lead.source}</td>
                              <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                                {formatCurrency(lead.value)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <p className="border-t border-slate-100 pt-4 text-[11px] text-slate-400">
                  Prepared for client reporting by {organizationName} · Generated on {reportSummary.generatedAt}.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
      {showProposalModal && (
        <CrmProposalModal
          organizationName={organizationName}
          leads={leads}
          initialLeadId={proposalLeadId}
          onClose={() => setShowProposalModal(false)}
          onSaveDraftToLead={(lead, subject, body) => {
            onUpdateLead({
              ...lead,
              aiOutreachSubject: subject,
              aiOutreachMessage: body,
              lastActivity: 'Proposal drafted with AI',
            });
            onLogAiActivity?.(
              `Saved cold proposal draft for ${lead.name}`,
              `${lead.company} · "${subject}"`
            );
          }}
          onLogAiActivity={onLogAiActivity}
        />
      )}
      {showScoringModal && onAddScoringRule && onToggleScoringRule && onDeleteScoringRule && onDispatchScoringWebhook && (
        <CrmScoringRulesModal
          currency={currency}
          leads={leads}
          rules={scoringRules}
          logs={scoringLogs}
          onClose={() => setShowScoringModal(false)}
          onAddRule={onAddScoringRule}
          onToggleRule={onToggleScoringRule}
          onDeleteRule={onDeleteScoringRule}
          onDispatchWebhookEvent={onDispatchScoringWebhook}
        />
      )}
      {showCsvExportModal && (
        <CrmCsvExportModal
          currency={currency}
          allLeads={leads}
          boardFilteredLeads={filteredLeads}
          leadTags={leadTags}
          activeSearchQuery={searchQuery}
          activeScoreFilter={scoreFilter}
          activeOwnerFilter={ownerFilter}
          activeTagFilterCount={selectedTagIds.length}
          initialFormat={exportModalInitialFormat}
          onClose={() => setShowCsvExportModal(false)}
          onExportSuccess={(msg) => {
            setCsvNotice(msg);
            setTimeout(() => setCsvNotice(null), 3500);
          }}
        />
      )}
      {showTagsModal && onCreateTag && onUpdateTag && onDeleteTag && (
        <CrmTagsModal
          tags={leadTags}
          leads={leads}
          onClose={() => setShowTagsModal(false)}
          onCreateTag={onCreateTag}
          onUpdateTag={onUpdateTag}
          onDeleteTag={onDeleteTag}
        />
      )}
      {showTemplateModal && onSaveEmailTemplate && onDeleteEmailTemplate && (
        <EmailTemplateManagerModal
          templates={emailTemplates}
          context={{
            name: (selectedLead ?? leads[0])?.name,
            company: (selectedLead ?? leads[0])?.company,
            email: (selectedLead ?? leads[0])?.email,
            phone: (selectedLead ?? leads[0])?.phone,
            value: (selectedLead ?? leads[0])?.value,
            stage: (selectedLead ?? leads[0])?.stage,
            score: (selectedLead ?? leads[0])?.score,
            owner: (selectedLead ?? leads[0])?.owner,
            source: (selectedLead ?? leads[0])?.source,
            senderOrg: organizationName,
          }}
          modeLabel={selectedLead ? `${selectedLead.name} Draft` : 'CRM Outreach'}
          onInsert={({ subject, body, templateName }) => {
            const target = selectedLead;
            if (target) {
              onUpdateLead({
                ...target,
                aiOutreachSubject: subject,
                aiOutreachMessage: body,
                lastActivity: 'Template drafted',
              });
              setCsvNotice(`Inserted template "${templateName}" for ${target.name}.`);
              onLogAiActivity?.(
                `Inserted email template for ${target.name}`,
                `${target.company} · "${templateName}"`
              );
            } else {
              navigator.clipboard?.writeText(`Subject: ${subject}\n\n${body}`).catch(() => {});
              setCsvNotice(`Copied resolved template "${templateName}" to clipboard. Open a lead to insert directly.`);
            }
            setTimeout(() => setCsvNotice(null), 3500);
          }}
          onSaveTemplate={onSaveEmailTemplate}
          onDeleteTemplate={onDeleteEmailTemplate}
          onClose={() => setShowTemplateModal(false)}
        />
      )}
    </div>
  );
};
