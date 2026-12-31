import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { formatCurrency } from '../data/demoData';
import type { EmailTemplate, EmailTemplateCategory } from '../types';

export interface LeadTemplateContext {
  name?: string;
  company?: string;
  email?: string;
  phone?: string;
  value?: number;
  stage?: string;
  score?: string;
  owner?: string;
  source?: string;
  senderOrg?: string;
}

export interface BuiltInPlaceholder {
  key: string;
  label: string;
  token: string;
  description: string;
}

export const BUILT_IN_PLACEHOLDERS: BuiltInPlaceholder[] = [
  { key: 'first_name', label: 'First Name', token: '{{first_name}}', description: 'First word of lead name' },
  { key: 'name', label: 'Full Name', token: '{{name}}', description: 'Full contact name' },
  { key: 'company', label: 'Company', token: '{{company}}', description: 'Company or organization' },
  { key: 'email', label: 'Email', token: '{{email}}', description: 'Contact email address' },
  { key: 'deal_value', label: 'Deal Value', token: '{{deal_value}}', description: 'Formatted deal value in active currency' },
  { key: 'stage', label: 'Stage', token: '{{stage}}', description: 'Current pipeline stage' },
  { key: 'score', label: 'Score', token: '{{score}}', description: 'Hot / Warm / Cold temperature' },
  { key: 'owner', label: 'Owner', token: '{{owner}}', description: 'Assigned team owner' },
  { key: 'source', label: 'Source', token: '{{source}}', description: 'Lead / chat channel source' },
  { key: 'sender_org', label: 'Your Org', token: '{{sender_org}}', description: 'Your workspace name' },
];

const BUILT_IN_KEYS = new Set(BUILT_IN_PLACEHOLDERS.map((p) => p.key));

const CATEGORIES: ('All' | EmailTemplateCategory)[] = [
  'All',
  'Follow-Up',
  'Proposal',
  'Pricing',
  'Meeting',
  'Onboarding',
  'Custom',
];

const EDITABLE_CATEGORIES: EmailTemplateCategory[] = [
  'Follow-Up',
  'Proposal',
  'Pricing',
  'Meeting',
  'Onboarding',
  'Custom',
];

export function extractTemplatePlaceholders(text: string): string[] {
  const matches = new Set<string>();
  const regex = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  let m: RegExpExecArray | null = regex.exec(text);
  while (m) {
    matches.add(m[1].toLowerCase());
    m = regex.exec(text);
  }
  return Array.from(matches);
}

export function buildContextValues(ctx: LeadTemplateContext): Record<string, string> {
  const fullName = (ctx.name ?? '').trim();
  const firstName = fullName.split(/\s+/)[0] ?? '';
  return {
    name: fullName || 'there',
    first_name: firstName || 'there',
    company: ctx.company?.trim() || 'your team',
    email: ctx.email?.trim() || '',
    phone: ctx.phone?.trim() || '',
    deal_value:
      typeof ctx.value === 'number' && Number.isFinite(ctx.value) && ctx.value > 0
        ? formatCurrency(ctx.value)
        : formatCurrency(0),
    stage: ctx.stage?.trim() || 'New Lead',
    score: ctx.score?.trim() || 'Warm',
    owner: ctx.owner?.trim() || 'Our Team',
    source: ctx.source?.trim() || 'Direct',
    sender_org: ctx.senderOrg?.trim() || 'Business Automation Software',
  };
}

export function renderEmailTemplate(
  text: string,
  ctx: LeadTemplateContext,
  customValues: Record<string, string> = {}
): string {
  const builtIn = buildContextValues(ctx);
  return text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, rawKey: string) => {
    const key = rawKey.toLowerCase();
    if (key in customValues && customValues[key].trim() !== '') {
      return customValues[key].trim();
    }
    if (key in builtIn) {
      return builtIn[key];
    }
    return match;
  });
}

function formatPlaceholderLabel(key: string): string {
  return key
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

interface EmailTemplateManagerModalProps {
  templates: EmailTemplate[];
  context: LeadTemplateContext;
  modeLabel?: string; // e.g., "CRM Outreach" or "Inbox Reply"
  onInsert: (resolved: { subject: string; body: string; templateName: string }) => void;
  onSaveTemplate: (template: EmailTemplate) => void;
  onDeleteTemplate: (templateId: string) => void;
  onClose: () => void;
}

export const EmailTemplateManagerModal: React.FC<EmailTemplateManagerModalProps> = ({
  templates,
  context,
  modeLabel = 'Message Composer',
  onInsert,
  onSaveTemplate,
  onDeleteTemplate,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'browse' | 'manage'>('browse');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | EmailTemplateCategory>('All');
  const [selectedId, setSelectedId] = useState<string>(templates[0]?.id ?? '');
  const [customValues, setCustomValues] = useState<Record<string, string>>({
    booking_link: 'https://cal.example.com/discovery-call',
    suggested_time: 'Thursday at 10:30 AM',
  });
  const [copiedState, setCopiedState] = useState(false);

  // Create / Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftCategory, setDraftCategory] = useState<EmailTemplateCategory>('Follow-Up');
  const [draftSubject, setDraftSubject] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [customPlaceholderName, setCustomPlaceholderName] = useState('');
  const [activeField, setActiveField] = useState<'subject' | 'body'>('body');
  const [formError, setFormError] = useState<string | null>(null);

  const subjectRef = useRef<HTMLInputElement | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((tpl) => {
      const matchesCat = categoryFilter === 'All' || tpl.category === categoryFilter;
      const matchesQuery =
        !q ||
        tpl.name.toLowerCase().includes(q) ||
        tpl.subject.toLowerCase().includes(q) ||
        tpl.body.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [templates, searchQuery, categoryFilter]);

  const selectedTemplate = useMemo(
    () =>
      templates.find((t) => t.id === selectedId) ??
      filteredTemplates[0] ??
      templates[0] ??
      null,
    [templates, filteredTemplates, selectedId]
  );

  const customPlaceholdersForSelected = useMemo(() => {
    if (!selectedTemplate) return [];
    const allKeys = extractTemplatePlaceholders(
      `${selectedTemplate.subject} ${selectedTemplate.body}`
    );
    return allKeys.filter((k) => !BUILT_IN_KEYS.has(k));
  }, [selectedTemplate]);

  const renderedSubject = useMemo(
    () =>
      selectedTemplate
        ? renderEmailTemplate(selectedTemplate.subject, context, customValues)
        : '',
    [selectedTemplate, context, customValues]
  );

  const renderedBody = useMemo(
    () =>
      selectedTemplate
        ? renderEmailTemplate(selectedTemplate.body, context, customValues)
        : '',
    [selectedTemplate, context, customValues]
  );

  const startNewTemplate = () => {
    setEditingId(null);
    setDraftName('');
    setDraftCategory('Custom');
    setDraftSubject('Quick note for {{company}}');
    setDraftBody('Hi {{first_name}},\n\n');
    setFormError(null);
    setActiveTab('manage');
  };

  const startEditTemplate = (tpl: EmailTemplate) => {
    setEditingId(tpl.id);
    setDraftName(tpl.name);
    setDraftCategory(tpl.category);
    setDraftSubject(tpl.subject);
    setDraftBody(tpl.body);
    setFormError(null);
    setActiveTab('manage');
  };

  const insertTokenAtCursor = (token: string) => {
    if (activeField === 'subject' && subjectRef.current) {
      const el = subjectRef.current;
      const start = el.selectionStart ?? draftSubject.length;
      const end = el.selectionEnd ?? draftSubject.length;
      const next = draftSubject.slice(0, start) + token + draftSubject.slice(end);
      setDraftSubject(next);
      setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + token.length, start + token.length);
      }, 0);
      return;
    }

    const el = bodyRef.current;
    if (el) {
      const start = el.selectionStart ?? draftBody.length;
      const end = el.selectionEnd ?? draftBody.length;
      const next = draftBody.slice(0, start) + token + draftBody.slice(end);
      setDraftBody(next);
      setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + token.length, start + token.length);
      }, 0);
    } else {
      setDraftBody((prev) => prev + token);
    }
  };

  const handleAddCustomPlaceholder = () => {
    const cleaned = customPlaceholderName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!cleaned) return;
    insertTokenAtCursor(`{{${cleaned}}}`);
    setCustomPlaceholderName('');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftName.trim() || !draftBody.trim()) {
      setFormError('Template name and message body are required.');
      return;
    }
    const id = editingId ?? `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const saved: EmailTemplate = {
      id,
      name: draftName.trim(),
      category: draftCategory,
      subject: draftSubject.trim() || draftName.trim(),
      body: draftBody.trim(),
      updatedAt: 'Just now',
    };
    onSaveTemplate(saved);
    setSelectedId(id);
    setFormError(null);
    setActiveTab('browse');
  };

  const handleCopy = async () => {
    if (!selectedTemplate) return;
    const text = renderedSubject
      ? `Subject: ${renderedSubject}\n\n${renderedBody}`
      : renderedBody;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedState(true);
      setTimeout(() => setCopiedState(false), 1800);
    } catch {
      setCopiedState(false);
    }
  };

  const handleInsertClick = () => {
    if (!selectedTemplate) return;
    onInsert({
      subject: renderedSubject,
      body: renderedBody,
      templateName: selectedTemplate.name,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="email-template-manager-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700">
              <FileText className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="email-template-manager-title"
                className="font-display text-base font-bold text-slate-900"
              >
                Email Template Manager
              </h2>
              <p className="truncate text-xs text-slate-500">
                Quick-insert for <span className="font-medium text-slate-700">{modeLabel}</span>
                {context.name ? ` · Previewing for ${context.name}` : ''}
                {context.company ? ` (${context.company})` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5">
              <button
                type="button"
                onClick={() => setActiveTab('browse')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'browse'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Quick Insert ({templates.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  if (activeTab !== 'manage') startNewTemplate();
                }}
                className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'manage'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                {editingId && activeTab === 'manage' ? 'Edit Template' : 'New Template'}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
              aria-label="Close email template manager"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {activeTab === 'browse' ? (
          <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-12">
            {/* Left List */}
            <div className="flex flex-col border-b border-slate-200 lg:col-span-5 lg:border-b-0 lg:border-r max-h-[38vh] lg:max-h-none">
              <div className="space-y-2.5 border-b border-slate-100 p-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search templates or placeholders..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                        categoryFilter === cat
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
                {filteredTemplates.length === 0 ? (
                  <div className="px-5 py-10 text-center text-xs text-slate-500">
                    No matching templates. Try clearing filters or create a new template.
                  </div>
                ) : (
                  filteredTemplates.map((tpl) => {
                    const active = selectedTemplate?.id === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setSelectedId(tpl.id)}
                        className={`flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors ${
                          active
                            ? 'bg-blue-50/80 border-l-2 border-l-blue-600'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-display text-xs font-semibold text-slate-900">
                            {tpl.name}
                          </span>
                          <span className="shrink-0 text-[10px] font-medium text-slate-500">
                            {tpl.category}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-slate-600">{tpl.subject}</p>
                        <p className="line-clamp-2 text-[11px] text-slate-400">{tpl.body}</p>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Live Preview */}
            <div className="flex flex-1 flex-col overflow-y-auto bg-slate-50/50 p-5 lg:col-span-7">
              {!selectedTemplate ? (
                <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                  <FileText className="mb-2 h-8 w-8 text-slate-300" />
                  <p className="text-xs font-medium text-slate-700">No template selected</p>
                  <button
                    type="button"
                    onClick={startNewTemplate}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create First Template
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-medium text-blue-700">
                        {selectedTemplate.category} · Updated {selectedTemplate.updatedAt}
                      </p>
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {selectedTemplate.name}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEditTemplate(selectedTemplate)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTemplate(selectedTemplate.id)}
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                        title="Delete template"
                        aria-label={`Delete ${selectedTemplate.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Custom Placeholders Fill-In */}
                  {customPlaceholdersForSelected.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-2.5">
                      <p className="text-[11px] font-semibold text-amber-900">
                        Custom placeholders in this template
                      </p>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {customPlaceholdersForSelected.map((key) => (
                          <div key={key}>
                            <label className="mb-1 block text-[11px] font-medium text-amber-800">
                              {formatPlaceholderLabel(key)}{' '}
                              <span className="font-mono text-[10px] opacity-75">{`{{${key}}}`}</span>
                            </label>
                            <input
                              type="text"
                              value={customValues[key] ?? ''}
                              onChange={(e) =>
                                setCustomValues((prev) => ({ ...prev, [key]: e.target.value }))
                              }
                              placeholder={`Enter ${formatPlaceholderLabel(key).toLowerCase()}...`}
                              className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Rendered Preview Card */}
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <div className="border-b border-slate-100 bg-slate-50 px-4 py-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Subject Preview
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-slate-900">
                        {renderedSubject}
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                        {renderedBody}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Manage / Edit Form */
          <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-5">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Template Name
                    </label>
                    <input
                      type="text"
                      required
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      placeholder="e.g. Post-Demo Follow-Up"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Category
                    </label>
                    <select
                      value={draftCategory}
                      onChange={(e) => setDraftCategory(e.target.value as EmailTemplateCategory)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                    >
                      {EDITABLE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Subject Line
                  </label>
                  <input
                    ref={subjectRef}
                    type="text"
                    value={draftSubject}
                    onFocus={() => setActiveField('subject')}
                    onChange={(e) => setDraftSubject(e.target.value)}
                    placeholder="Subject with optional {{company}} placeholder..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Message Body
                  </label>
                  <textarea
                    ref={bodyRef}
                    rows={8}
                    required
                    value={draftBody}
                    onFocus={() => setActiveField('body')}
                    onChange={(e) => setDraftBody(e.target.value)}
                    placeholder="Hi {{first_name}},&#10;&#10;Write your message using placeholders like {{company}} or {{booking_link}}..."
                    className="w-full rounded-lg border border-slate-200 p-3 text-xs leading-relaxed text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                {formError && (
                  <p className="text-xs font-medium text-rose-600">{formError}</p>
                )}
              </div>

              {/* Right: Placeholder Picker & Live Preview */}
              <div className="space-y-4 lg:col-span-5">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div>
                    <p className="font-display text-xs font-bold text-slate-900">
                      Insert Lead Placeholders
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Click any token to insert into the{' '}
                      <span className="font-semibold text-slate-700">{activeField}</span> field.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {BUILT_IN_PLACEHOLDERS.map((ph) => (
                      <button
                        key={ph.key}
                        type="button"
                        title={ph.description}
                        onClick={() => insertTokenAtCursor(ph.token)}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] font-medium text-blue-700 transition-colors hover:border-blue-300 hover:bg-blue-50"
                      >
                        {ph.token}
                      </button>
                    ))}
                  </div>

                  {/* Custom Placeholder Adder */}
                  <div className="border-t border-slate-200 pt-3">
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Add Custom Placeholder
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={customPlaceholderName}
                        onChange={(e) => setCustomPlaceholderName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomPlaceholder();
                          }
                        }}
                        placeholder="e.g. discount_code"
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] focus:border-blue-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomPlaceholder}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Insert
                      </button>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Live Preview ({context.name || 'Sample Lead'})
                  </p>
                  <p className="text-xs font-semibold text-slate-900">
                    {renderEmailTemplate(draftSubject || 'No subject', context, customValues)}
                  </p>
                  <p className="whitespace-pre-wrap text-[11px] leading-relaxed text-slate-600 max-h-40 overflow-y-auto">
                    {renderEmailTemplate(draftBody || 'Type a message body to preview...', context, customValues)}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setActiveTab('browse')}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Back to Library
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Check className="h-3.5 w-3.5" />
                {editingId ? 'Save Changes' : 'Create Template'}
              </button>
            </div>
          </form>
        )}

        {/* Footer (Browse Tab) */}
        {activeTab === 'browse' && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
            <p className="text-xs text-slate-500">
              {selectedTemplate
                ? `Placeholders auto-fill for ${context.name || 'the active lead'}.`
                : 'Select a template to insert.'}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!selectedTemplate}
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50"
              >
                {copiedState ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Text
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={!selectedTemplate}
                onClick={handleInsertClick}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                Insert into {modeLabel}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
