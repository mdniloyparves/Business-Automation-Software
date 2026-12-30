import React, { useEffect, useState } from 'react';
import { Check, Pencil, Plus, Tag, Trash2, X } from 'lucide-react';
import type { CrmLead, LeadTag, LeadTagColor } from '../types';

export interface TagColorOption {
  id: LeadTagColor;
  label: string;
  swatch: string;
  dot: string;
  badge: string;
  activeBadge: string;
}

export const TAG_COLOR_OPTIONS: TagColorOption[] = [
  {
    id: 'slate',
    label: 'Slate',
    swatch: 'bg-slate-600',
    dot: 'bg-slate-500',
    badge: 'border-slate-200 bg-slate-100 text-slate-700',
    activeBadge: 'border-slate-600 bg-slate-700 text-white',
  },
  {
    id: 'blue',
    label: 'Blue',
    swatch: 'bg-blue-600',
    dot: 'bg-blue-500',
    badge: 'border-blue-200 bg-blue-50 text-blue-700',
    activeBadge: 'border-blue-600 bg-blue-600 text-white',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    swatch: 'bg-indigo-600',
    dot: 'bg-indigo-500',
    badge: 'border-indigo-200 bg-indigo-50 text-indigo-700',
    activeBadge: 'border-indigo-600 bg-indigo-600 text-white',
  },
  {
    id: 'violet',
    label: 'Violet',
    swatch: 'bg-violet-600',
    dot: 'bg-violet-500',
    badge: 'border-violet-200 bg-violet-50 text-violet-700',
    activeBadge: 'border-violet-600 bg-violet-600 text-white',
  },
  {
    id: 'cyan',
    label: 'Cyan',
    swatch: 'bg-cyan-600',
    dot: 'bg-cyan-500',
    badge: 'border-cyan-200 bg-cyan-50 text-cyan-800',
    activeBadge: 'border-cyan-600 bg-cyan-600 text-white',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    swatch: 'bg-emerald-600',
    dot: 'bg-emerald-500',
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    activeBadge: 'border-emerald-600 bg-emerald-600 text-white',
  },
  {
    id: 'amber',
    label: 'Amber',
    swatch: 'bg-amber-500',
    dot: 'bg-amber-500',
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
    activeBadge: 'border-amber-600 bg-amber-600 text-white',
  },
  {
    id: 'rose',
    label: 'Rose',
    swatch: 'bg-rose-600',
    dot: 'bg-rose-500',
    badge: 'border-rose-200 bg-rose-50 text-rose-700',
    activeBadge: 'border-rose-600 bg-rose-600 text-white',
  },
];

export function getTagStyle(color: LeadTagColor): TagColorOption {
  return TAG_COLOR_OPTIONS.find((opt) => opt.id === color) ?? TAG_COLOR_OPTIONS[0];
}

interface CrmTagsModalProps {
  tags: LeadTag[];
  leads: CrmLead[];
  onClose: () => void;
  onCreateTag: (tag: LeadTag) => void;
  onUpdateTag: (tag: LeadTag) => void;
  onDeleteTag: (tagId: string) => void;
}

export const CrmTagsModal: React.FC<CrmTagsModalProps> = ({
  tags,
  leads,
  onClose,
  onCreateTag,
  onUpdateTag,
  onDeleteTag,
}) => {
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<LeadTagColor>('blue');
  const [formError, setFormError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<LeadTagColor>('blue');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const countUsage = (tagId: string) =>
    leads.filter((lead) => lead.tags?.includes(tagId)).length;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setFormError('Enter a tag name.');
      return;
    }
    if (tags.some((t) => t.name.toLowerCase() === trimmed.toLowerCase())) {
      setFormError('A tag with that name already exists.');
      return;
    }
    onCreateTag({
      id: `tag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      color: newColor,
    });
    setNewName('');
    setFormError(null);
  };

  const startEdit = (tag: LeadTag) => {
    setEditingId(tag.id);
    setEditName(tag.name);
    setEditColor(tag.color);
    setFormError(null);
  };

  const saveEdit = (tagId: string) => {
    const trimmed = editName.trim();
    if (!trimmed) {
      setFormError('Tag name cannot be empty.');
      return;
    }
    if (tags.some((t) => t.id !== tagId && t.name.toLowerCase() === trimmed.toLowerCase())) {
      setFormError('Another tag already uses that name.');
      return;
    }
    onUpdateTag({ id: tagId, name: trimmed, color: editColor });
    setEditingId(null);
    setFormError(null);
  };

  const previewStyle = getTagStyle(newColor);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crm-tags-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700">
              <Tag className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="crm-tags-modal-title"
                className="font-display text-base font-bold text-slate-900"
              >
                Manage CRM Tags &amp; Badges
              </h2>
              <p className="truncate text-xs text-slate-500">
                Create custom colored badges to organize and filter pipeline deals.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
            aria-label="Close tag manager"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Create Form */}
          <form
            onSubmit={handleCreate}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-xs font-bold text-slate-900">
                Create New Tag
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-semibold ${previewStyle.badge}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${previewStyle.dot}`} aria-hidden="true" />
                {newName.trim() || 'Preview'}
              </span>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={newName}
                maxLength={28}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="e.g. VIP, Q1 Target, Needs Legal..."
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Tag
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-slate-500">Color:</span>
              {TAG_COLOR_OPTIONS.map((opt) => {
                const selected = newColor === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setNewColor(opt.id)}
                    aria-label={`Select ${opt.label} color`}
                    aria-pressed={selected}
                    title={opt.label}
                    className={`flex h-6 w-6 items-center justify-center rounded-full transition-transform ${opt.swatch} ${
                      selected
                        ? 'ring-2 ring-slate-900 ring-offset-2 scale-105'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                  >
                    {selected && <Check className="h-3 w-3 text-white" />}
                  </button>
                );
              })}
            </div>

            {formError && (
              <p className="text-[11px] font-medium text-rose-600">{formError}</p>
            )}
          </form>

          {/* Existing Tags List */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="font-display text-xs font-bold text-slate-900">
                Existing Badges ({tags.length})
              </h3>
              <span className="text-[11px] text-slate-500">Changes sync across all leads</span>
            </div>

            {tags.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-xs text-slate-500">
                No tags yet. Create your first colored tag above to categorize pipeline leads.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                {tags.map((tag) => {
                  const style = getTagStyle(tag.color);
                  const usage = countUsage(tag.id);
                  const isEditing = editingId === tag.id;

                  if (isEditing) {
                    return (
                      <div key={tag.id} className="space-y-2.5 bg-slate-50/70 p-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={editName}
                            maxLength={28}
                            onChange={(e) => setEditName(e.target.value)}
                            className="flex-1 min-w-[160px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                            aria-label="Edit tag name"
                          />
                          <button
                            type="button"
                            onClick={() => saveEdit(tag.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            <Check className="h-3 w-3" />
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setFormError(null);
                            }}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                          >
                            Cancel
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {TAG_COLOR_OPTIONS.map((opt) => {
                            const selected = editColor === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setEditColor(opt.id)}
                                aria-label={`Change color to ${opt.label}`}
                                title={opt.label}
                                className={`flex h-5 w-5 items-center justify-center rounded-full ${opt.swatch} ${
                                  selected ? 'ring-2 ring-slate-900 ring-offset-1' : 'opacity-75 hover:opacity-100'
                                }`}
                              >
                                {selected && <Check className="h-2.5 w-2.5 text-white" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={tag.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/60"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-semibold truncate ${style.badge}`}
                        >
                          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} aria-hidden="true" />
                          <span className="truncate">{tag.name}</span>
                        </span>
                        <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                          {usage} {usage === 1 ? 'lead' : 'leads'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(tag)}
                          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                          title={`Edit ${tag.name}`}
                          aria-label={`Edit ${tag.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTag(tag.id)}
                          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                          title={`Delete ${tag.name}`}
                          aria-label={`Delete ${tag.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
