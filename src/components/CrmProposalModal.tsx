import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Mail,
  RotateCcw,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { formatCurrency } from '../data/demoData';
import type { CrmLead } from '../types';

interface CrmProposalModalProps {
  organizationName: string;
  leads: CrmLead[];
  initialLeadId?: string | null;
  onClose: () => void;
  onSaveDraftToLead: (lead: CrmLead, subject: string, body: string) => void;
  onLogAiActivity?: (title: string, detail: string) => void;
}

interface ProposalResult {
  subjectLines: string[];
  previewText: string;
  body: string;
  valuePoints: string[];
  followUpSubject: string;
  followUpBody: string;
}

const SAMPLE_OFFERS = [
  'All-in-one automation setup (CRM pipeline, WhatsApp lead welcome, SMS booking reminders, and auto-invoicing) delivered in 10 days.',
  'Monthly operations retainer replacing 4 disconnected SaaS subscriptions with a unified Growth workspace and automated client follow-ups.',
];

export const CrmProposalModal: React.FC<CrmProposalModalProps> = ({
  organizationName,
  leads,
  initialLeadId = null,
  onClose,
  onSaveDraftToLead,
  onLogAiActivity,
}) => {
  const [targetMode, setTargetMode] = useState<'lead' | 'template'>(
    initialLeadId || leads.length > 0 ? 'lead' : 'template'
  );
  const [selectedLeadId, setSelectedLeadId] = useState<string>(
    initialLeadId ?? leads[0]?.id ?? ''
  );
  const [targetAudience, setTargetAudience] = useState('Founders & Ops Leads at 5–30 person agencies');
  const [offerSummary, setOfferSummary] = useState(SAMPLE_OFFERS[0]);
  const [painPoint, setPainPoint] = useState(
    'Leads go cold waiting for manual replies and invoices take hours of weekly chasing.'
  );
  const [proposalType, setProposalType] = useState('Fixed-Fee Proposal');
  const [tone, setTone] = useState('Consultative');

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProposalResult | null>(null);
  const [selectedSubjectIdx, setSelectedSubjectIdx] = useState(0);
  const [emailTab, setEmailTab] = useState<'initial' | 'followup'>('initial');
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) ?? null,
    [leads, selectedLeadId]
  );

  const activeSubject =
    emailTab === 'initial'
      ? result?.subjectLines[selectedSubjectIdx] ?? result?.subjectLines[0] ?? ''
      : result?.followUpSubject ?? '';

  const activeBody = emailTab === 'initial' ? result?.body ?? '' : result?.followUpBody ?? '';

  const requestProposal = async () => {
    if (!offerSummary.trim()) return;
    setIsGenerating(true);
    setError(null);
    setSavedNotice(null);

    try {
      const response = await fetch('/api/ai/email-proposal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationName,
          offerSummary: offerSummary.trim(),
          painPoint: painPoint.trim(),
          targetAudience: targetAudience.trim(),
          proposalType,
          tone,
          useMergeTags: targetMode === 'template',
          targetLead:
            targetMode === 'lead' && selectedLead
              ? {
                  name: selectedLead.name,
                  company: selectedLead.company,
                  value: selectedLead.value,
                  stage: selectedLead.stage,
                  notes: selectedLead.notes,
                }
              : null,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Server error (${response.status})`);
      }

      setResult({
        subjectLines: Array.isArray(data.subjectLines) ? data.subjectLines : [],
        previewText: data.previewText || '',
        body: data.body || '',
        valuePoints: Array.isArray(data.valuePoints) ? data.valuePoints : [],
        followUpSubject: data.followUpSubject || '',
        followUpBody: data.followUpBody || '',
      });
      setSelectedSubjectIdx(0);
      setEmailTab('initial');
      onLogAiActivity?.(
        targetMode === 'lead' && selectedLead
          ? `Drafted cold proposal for ${selectedLead.company}`
          : `Generated reusable cold proposal template`,
        `${proposalType} · ${tone} tone`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to generate cold email proposal with Gemini.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await requestProposal();
  };

  const handleCopy = async () => {
    if (!result) return;
    const text = `Subject: ${activeSubject}\n\n${activeBody}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleSaveToLead = () => {
    if (!result || !selectedLead) return;
    onSaveDraftToLead(selectedLead, activeSubject, activeBody);
    setSavedNotice(`Saved proposal draft to ${selectedLead.name}'s contact drawer.`);
    setTimeout(() => setSavedNotice(null), 3500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
        onClick={() => !isGenerating && onClose()}
        aria-hidden="true"
      />
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
              <Mail className="h-4 w-4 text-blue-600" />
              AI Cold Proposal Email Generator
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Powered by Gemini 2.5 Flash — draft personalized proposals for a specific CRM lead or reusable outreach templates.
            </p>
          </div>
          <button
            type="button"
            disabled={isGenerating}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close proposal generator"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          {/* Left: Inputs */}
          <form
            onSubmit={handleSubmit}
            className="space-y-4 border-b border-slate-200 bg-slate-50/60 p-6 lg:col-span-5 lg:border-b-0 lg:border-r"
          >
            {/* Mode Switch */}
            <div className="inline-flex w-full rounded-lg bg-slate-200/70 p-1">
              <button
                type="button"
                disabled={leads.length === 0}
                onClick={() => setTargetMode('lead')}
                className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 ${
                  targetMode === 'lead'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                CRM Lead
              </button>
              <button
                type="button"
                onClick={() => setTargetMode('template')}
                className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  targetMode === 'template'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Reusable Template
              </button>
            </div>

            {targetMode === 'lead' ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Target CRM Lead
                </label>
                <select
                  value={selectedLeadId}
                  onChange={(e) => setSelectedLeadId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                >
                  {leads.map((lead) => (
                    <option key={lead.id} value={lead.id}>
                      {lead.name} · {lead.company} ({formatCurrency(lead.value)})
                    </option>
                  ))}
                </select>
                {selectedLead && (
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Stage: <strong className="text-slate-700">{selectedLead.stage}</strong> · Score:{' '}
                    <strong className="text-slate-700">{selectedLead.score}</strong>
                    {selectedLead.notes ? ` · "${selectedLead.notes.slice(0, 72)}..."` : ''}
                  </p>
                )}
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Target Audience
                </label>
                <input
                  type="text"
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value)}
                  placeholder="e.g., B2B SaaS founders or clinic owners"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Uses merge tags like <code className="font-mono text-slate-700">{'{{FirstName}}'}</code> and{' '}
                  <code className="font-mono text-slate-700">{'{{Company}}'}</code>.
                </p>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Proposal Offer Summary
              </label>
              <textarea
                required
                rows={3}
                value={offerSummary}
                onChange={(e) => setOfferSummary(e.target.value)}
                placeholder="Describe what you are pitching, turnaround time, or key deliverable..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-blue-500 focus:outline-none"
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {SAMPLE_OFFERS.map((sample, i) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setOfferSummary(sample)}
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-600 hover:border-blue-300 hover:text-blue-700"
                  >
                    Sample {i + 1}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Key Prospect Pain Point
              </label>
              <textarea
                rows={2}
                value={painPoint}
                onChange={(e) => setPainPoint(e.target.value)}
                placeholder="What operational problem are you solving for them?"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Proposal Type
                </label>
                <select
                  value={proposalType}
                  onChange={(e) => setProposalType(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                >
                  <option>Fixed-Fee Proposal</option>
                  <option>Monthly Retainer</option>
                  <option>Discovery Call Pitch</option>
                  <option>Annual Software Upgrade</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Tone</label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                >
                  <option>Consultative</option>
                  <option>Direct & Executive</option>
                  <option>Warm & Friendly</option>
                </select>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isGenerating || !offerSummary.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Drafting Cold Proposal...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Generate Proposal Email
                </>
              )}
            </button>
          </form>

          {/* Right: Output Preview */}
          <div className="flex flex-col p-6 lg:col-span-7">
            {!result ? (
              <div className="flex h-full min-h-[340px] flex-col items-center justify-center text-center">
                <Sparkles className="mb-3 h-8 w-8 text-blue-600" />
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Your cold proposal template appears here
                </h3>
                <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500">
                  Gemini creates 3 subject line options, inbox preview text, a concise personalized proposal email, outcome bullets, and a Day-3 follow-up.
                </p>
              </div>
            ) : (
              <div className="flex h-full flex-col space-y-4">
                {savedNotice && (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{savedNotice}</span>
                  </div>
                )}

                {/* Initial vs Day 3 Follow-Up Switch + Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setEmailTab('initial')}
                      className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                        emailTab === 'initial'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Initial Proposal
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmailTab('followup')}
                      className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                        emailTab === 'followup'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Day 3 Follow-Up
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isGenerating}
                      onClick={requestProposal}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Regenerate
                    </button>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copied ? 'Copied' : 'Copy Email'}
                    </button>
                  </div>
                </div>

                {/* Subject Lines */}
                {emailTab === 'initial' ? (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-600">
                      Subject line options (click to select)
                    </p>
                    <div className="flex flex-col gap-1.5">
                      {result.subjectLines.map((subj, idx) => (
                        <button
                          key={subj}
                          type="button"
                          onClick={() => setSelectedSubjectIdx(idx)}
                          className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                            selectedSubjectIdx === idx
                              ? 'border-blue-600 bg-blue-50 text-blue-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {subj}
                        </button>
                      ))}
                    </div>
                    {result.previewText && (
                      <p className="text-[11px] text-slate-500">
                        Preview text: <span className="italic">{result.previewText}</span>
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                    <span className="font-semibold text-slate-600">Subject: </span>
                    <span className="font-medium text-slate-900">{result.followUpSubject}</span>
                  </div>
                )}

                {/* Editable Email Body */}
                <div className="flex-1">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Email body (editable)
                  </label>
                  <textarea
                    rows={9}
                    value={activeBody}
                    onChange={(e) => {
                      const val = e.target.value;
                      setResult((prev) => {
                        if (!prev) return prev;
                        return emailTab === 'initial'
                          ? { ...prev, body: val }
                          : { ...prev, followUpBody: val };
                      });
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white p-3.5 text-xs leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                {/* Key Value Points */}
                {emailTab === 'initial' && result.valuePoints.length > 0 && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                    <p className="mb-1.5 text-[11px] font-semibold text-slate-700">
                      Key Proposal Highlights
                    </p>
                    <ul className="space-y-1 text-xs text-slate-700">
                      {result.valuePoints.map((pt) => (
                        <li key={pt} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Footer Save to Lead Action */}
                <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  {targetMode === 'lead' && selectedLead && (
                    <button
                      type="button"
                      onClick={handleSaveToLead}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      Save Draft to {selectedLead.name}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
