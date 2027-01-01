import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Keyboard, Search, X } from 'lucide-react';

interface ShortcutEntry {
  id: string;
  label: string;
  keys: string[][];
}

interface ShortcutGroup {
  title: string;
  items: ShortcutEntry[];
}

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const isMacPlatform =
  typeof navigator !== 'undefined' &&
  /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);

const MOD_KEY = isMacPlatform ? '⌘' : 'Ctrl';

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Global workspace',
    items: [
      {
        id: 'global-palette',
        label: 'Open or close Command Palette',
        keys: [[MOD_KEY, 'K']],
      },
      {
        id: 'global-help',
        label: 'Open or close Keyboard Shortcuts',
        keys: [['?']],
      },
      {
        id: 'global-esc',
        label: 'Close active modal or dropdown',
        keys: [['Esc']],
      },
    ],
  },
  {
    title: 'Go to module',
    items: [
      { id: 'go-overview', label: 'Unified Overview', keys: [['G', 'O']] },
      { id: 'go-workflows', label: 'Visual Workflow Builder', keys: [['G', 'W']] },
      { id: 'go-inbox', label: 'Omnichannel AI Inbox', keys: [['G', 'I']] },
      { id: 'go-crm', label: 'CRM & Pipeline', keys: [['G', 'C']] },
      { id: 'go-marketing', label: 'Marketing & Social', keys: [['G', 'M']] },
      { id: 'go-billing', label: 'Invoices & Bookings', keys: [['G', 'B']] },
      { id: 'go-settings', label: 'Settings & Team', keys: [['G', 'S']] },
    ],
  },
  {
    title: 'Command Palette',
    items: [
      {
        id: 'palette-move',
        label: 'Move through matching results',
        keys: [['↑'], ['↓']],
      },
      {
        id: 'palette-run',
        label: 'Open selected module, record, or action',
        keys: [['Enter']],
      },
      {
        id: 'palette-close',
        label: 'Dismiss Command Palette',
        keys: [['Esc']],
      },
    ],
  },
  {
    title: 'Workflow Builder',
    items: [
      {
        id: 'wf-cancel',
        label: 'Cancel wire drawing or connect mode',
        keys: [['Esc']],
      },
      {
        id: 'wf-select',
        label: 'Open focused workflow step or template card',
        keys: [['Enter'], ['Space']],
      },
      {
        id: 'wf-modals',
        label: 'Close Analytics or Template Gallery modal',
        keys: [['Esc']],
      },
    ],
  },
  {
    title: 'CRM & Sales Pitch Coach',
    items: [
      {
        id: 'pitch-send',
        label: 'Send message in Sales Pitch Coach',
        keys: [['Enter']],
      },
      {
        id: 'pitch-newline',
        label: 'Insert a new line in Pitch Coach input',
        keys: [['Shift', 'Enter']],
      },
      {
        id: 'tpl-placeholder',
        label: 'Add custom placeholder in Email Templates',
        keys: [['Enter']],
      },
      {
        id: 'crm-close',
        label: 'Close CRM menus, Tags, or Template modal',
        keys: [['Esc']],
      },
    ],
  },
  {
    title: 'Overview & reports',
    items: [
      {
        id: 'overview-export',
        label: 'Close Export menu',
        keys: [['Esc']],
      },
      {
        id: 'overview-report',
        label: 'Close Executive Report modal',
        keys: [['Esc']],
      },
    ],
  },
];

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  open,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const focusTimer = window.setTimeout(() => {
      searchRef.current?.focus();
    }, 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SHORTCUT_GROUPS;

    return SHORTCUT_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        const keyText = item.keys
          .flat()
          .join(' ')
          .toLowerCase();
        return (
          item.label.toLowerCase().includes(q) ||
          group.title.toLowerCase().includes(q) ||
          keyText.includes(q)
        );
      }),
    })).filter((group) => group.items.length > 0);
  }, [query]);

  const totalCount = useMemo(
    () => filteredGroups.reduce((sum, group) => sum + group.items.length, 0),
    [filteredGroups]
  );

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="keyboard-shortcuts-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[1px]"
            aria-hidden="true"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5 dark:border-slate-800">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <Keyboard className="h-4.5 w-4.5 text-slate-700 shrink-0 dark:text-slate-300" />
                  <h2
                    id="keyboard-shortcuts-title"
                    className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100"
                  >
                    Keyboard shortcuts
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Press <kbd className="mx-0.5 rounded border border-slate-200 bg-slate-50 px-1 py-0.5 font-mono text-[10px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">?</kbd> anytime outside text fields to toggle this guide.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close keyboard shortcuts"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Filter Bar */}
            <div className="border-b border-slate-100 px-6 py-3">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter shortcuts by action, module, or key..."
                  aria-label="Filter keyboard shortcuts"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2.5 text-[11px] font-medium text-slate-500 hover:text-slate-800"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Shortcut Groups */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {filteredGroups.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    No shortcuts match &ldquo;{query}&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="mt-2 text-xs font-medium text-blue-600 hover:text-blue-800"
                  >
                    Reset filter
                  </button>
                </div>
              ) : (
                <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
                  {filteredGroups.map((group) => (
                    <section key={group.title} aria-label={group.title}>
                      <h3 className="mb-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {group.title}
                      </h3>
                      <div className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                        {group.items.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-3 py-2.5"
                          >
                            <span className="text-xs leading-snug text-slate-600 dark:text-slate-300">
                              {item.label}
                            </span>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {item.keys.map((combo, comboIdx) => (
                                <React.Fragment key={comboIdx}>
                                  {comboIdx > 0 && (
                                    <span className="text-[10px] text-slate-400">or</span>
                                  )}
                                  <span className="inline-flex items-center gap-0.5">
                                    {combo.map((keyLabel, keyIdx) => (
                                      <React.Fragment key={keyIdx}>
                                        {keyIdx > 0 && (
                                          <span className="px-0.5 text-[10px] text-slate-400">
                                            +
                                          </span>
                                        )}
                                        <kbd className="inline-flex min-w-[22px] items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-700 shadow-[0_1px_0_rgba(15,23,42,0.06)] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                          {keyLabel}
                                        </kbd>
                                      </React.Fragment>
                                    ))}
                                  </span>
                                </React.Fragment>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/60 px-6 py-3">
              <p className="text-[11px] text-slate-500 tabular-nums">
                {totalCount} {totalCount === 1 ? 'shortcut' : 'shortcuts'}
                <span aria-hidden="true" className="mx-1.5 text-slate-300">
                  ·
                </span>
                {isMacPlatform ? 'macOS keybindings shown' : 'Windows/Linux keybindings shown'}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                Close
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
