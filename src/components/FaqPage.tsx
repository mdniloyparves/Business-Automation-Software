import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ChevronDown,
  Mail,
  Search,
} from 'lucide-react';
import {
  AmbientMotionBackdrop,
  MOTION_EASE,
  ScrollReveal,
  SignalFlowLine,
} from './MotionGraphics';
import type { FaqCategory, FaqItem, PublicPage, PublicSiteSettings } from '../types';

interface FaqPageProps {
  faqs: FaqItem[];
  siteSettings: PublicSiteSettings;
  loading?: boolean;
  onNavigatePage: (page: PublicPage) => void;
}

const CATEGORIES: ('All' | FaqCategory)[] = [
  'All',
  'General',
  'Automation & AI',
  'Billing & Plans',
  'Security & Support',
];

export const FaqPage: React.FC<FaqPageProps> = ({
  faqs,
  siteSettings,
  loading = false,
  onNavigatePage,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'All' | FaqCategory>('All');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(faqs[0]?.id ?? null);

  const contactEmail = siteSettings.contactEmail || 'mdniloyparves76@gmail.com';

  const filteredFaqs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return faqs.filter((item) => {
      if (!item.published) return false;
      const matchesCat = selectedCategory === 'All' || item.category === selectedCategory;
      const matchesQuery =
        !q ||
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [faqs, query, selectedCategory]);

  return (
    <div className="bg-white">
      {/* Animated FAQ Hero */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-slate-50/75">
        <AmbientMotionBackdrop tone="light" />
        <div className="relative z-10 mx-auto max-w-[1040px] px-6 py-16 text-center lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: MOTION_EASE }}
          >
            <p className="text-xs font-semibold text-blue-700">Frequently Asked Questions</p>
            <h1
              className="mx-auto mt-3 max-w-2xl font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.08] tracking-tight text-slate-900"
              style={{ textWrap: 'balance' }}
            >
              Clear answers before you launch
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-slate-600">
              Everything you need to know about our automation workflows, AI inbox, pricing plans, and server-secured Admin Panel.
            </p>

            {/* Search Input */}
            <div className="mx-auto mt-8 max-w-lg">
              <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search questions (e.g., webhooks, billing, admin)..."
                  aria-label="Search FAQs"
                  className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-11 pr-4 text-sm text-slate-900 shadow-sm outline-none transition-colors focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <SignalFlowLine />

      {/* Category Filter + Accordion List */}
      <section className="mx-auto max-w-[960px] px-6 py-16 lg:py-20">
        {/* Interactive Filter Tabs with layoutId motion indicator */}
        <div
          className="flex flex-wrap items-center justify-center gap-1.5 rounded-xl bg-slate-100 p-1.5"
          role="tablist"
          aria-label="FAQ categories"
        >
          {CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(category)}
                className={`relative rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="faqCategoryActivePill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-white shadow-sm"
                  />
                )}
                <span className="relative z-10">{category}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-10 space-y-3">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-20 animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
              ))}
            </div>
          ) : filteredFaqs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-14 text-center">
              <p className="font-display text-base font-semibold text-slate-900">
                No matching questions found
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Try another search term or send your question directly to {contactEmail}.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSelectedCategory('All');
                }}
                className="mt-5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {filteredFaqs.map((item, idx) => {
                const isOpen = openId === item.id;
                return (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.28, delay: Math.min(idx * 0.03, 0.18), ease: MOTION_EASE }}
                    className={`overflow-hidden rounded-xl border transition-colors ${
                      isOpen ? 'border-blue-300 bg-blue-50/20' : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenId(isOpen ? null : item.id)}
                      className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left"
                    >
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500">
                          {item.category}
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          <span className="tabular-nums">Updated {item.updatedAt}</span>
                        </p>
                        <h2 className="mt-1 font-display text-base font-semibold text-slate-900">
                          {item.question}
                        </h2>
                      </div>
                      <motion.span
                        animate={{ rotate: isOpen ? 180 : 0 }}
                        transition={{ duration: 0.24, ease: MOTION_EASE }}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600"
                      >
                        <ChevronDown className="h-4 w-4" />
                      </motion.span>
                    </button>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          key="content"
                          initial={{ opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.24, ease: MOTION_EASE }}
                        >
                          <div className="border-t border-slate-200/80 px-6 py-4 text-sm leading-relaxed text-slate-700">
                            {item.answer}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          )}
        </div>

        {/* Bottom Support CTA */}
        <ScrollReveal className="mt-14">
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-slate-800 bg-[#0f172a] p-8 text-white sm:flex-row sm:items-center">
            <div>
              <h3 className="font-display text-xl font-bold text-white">Still have a question?</h3>
              <p className="mt-1.5 text-sm text-slate-300">
                Reach out via our Contact page or email{' '}
                <a
                  href={`mailto:${contactEmail}`}
                  className="font-mono text-white underline decoration-blue-400 underline-offset-4 hover:text-blue-300"
                >
                  {contactEmail}
                </a>
                .
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <a
                href={`mailto:${contactEmail}`}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Mail className="h-4 w-4" />
                <span>Email Directly</span>
              </a>
              <button
                type="button"
                onClick={() => onNavigatePage('contact')}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
              >
                <span>Open Contact Form</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </ScrollReveal>
      </section>
    </div>
  );
};
