import React, { useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  GitBranch,
  Layers,
  Megaphone,
  MessageSquareMore,
  ReceiptText,
  TrendingUp,
} from 'lucide-react';
import { ASSETS, PRICING_PLANS } from '../data/demoData';
import type { DashboardModule, SubscriptionPlanId } from '../types';

interface LandingPageProps {
  selectedPlanId: SubscriptionPlanId;
  onStartTrial: (planId: SubscriptionPlanId) => void;
  onLaunchDemo: () => void;
  onOpenModule: (module: DashboardModule) => void;
}

const CAPABILITIES: {
  num: string;
  module: DashboardModule;
  title: string;
  description: string;
  outcome: string;
  icon: React.FC<{ className?: string }>;
  wide?: boolean;
}[] = [
  {
    num: '01.',
    module: 'workflows',
    title: 'Visual Workflow Builder',
    description:
      'Chain Trigger, Condition, and Action steps on a clean visual canvas. Launch proven automations in one click for lead follow-ups, PDF invoicing, and SMS booking reminders.',
    outcome: 'Save 14+ hours/week per operations lead',
    icon: GitBranch,
    wide: true,
  },
  {
    num: '02.',
    module: 'inbox',
    title: 'Omnichannel AI Inbox',
    description:
      'Handle Website Chat, WhatsApp, and Facebook Messenger in one shared queue. Built-in Gemini AI drafts context-aware business replies and assesses lead intent automatically.',
    outcome: 'Median reply time under 15 seconds',
    icon: MessageSquareMore,
  },
  {
    num: '03.',
    module: 'crm',
    title: 'CRM & Lead Pipeline',
    description:
      'Track deals across New Lead, Contacted, Proposal Sent, and Closed Won stages with Hot, Warm, and Cold lead scoring and a full contact history drawer.',
    outcome: 'Zero dropped leads between chat and close',
    icon: TrendingUp,
  },
  {
    num: '04.',
    module: 'marketing',
    title: 'Social Media & Marketing Automation',
    description:
      'Generate ready-to-publish Facebook, LinkedIn, and Instagram captions with hashtags using Gemini AI, then schedule directly into your visual content calendar.',
    outcome: '3x faster weekly campaign output',
    icon: Megaphone,
    wide: true,
  },
  {
    num: '05.',
    module: 'billing',
    title: 'Auto-Invoicing & Payment Reminders',
    description:
      'Create itemized invoices with automatic tax calculations, monitor Paid, Pending, and Overdue balances, and trigger polite payment reminders in one click.',
    outcome: 'Collect overdue balances 42% faster',
    icon: ReceiptText,
  },
  {
    num: '06.',
    module: 'billing',
    title: 'Appointment Bookings & Reminders',
    description:
      'Coordinate discovery calls and client meetings with automated Zoom links and SMS/email reminder tracking so teams stay prepared and no-shows drop.',
    outcome: '31% fewer missed client appointments',
    icon: CalendarClock,
  },
];

const COMPARISON_ROWS: { label: string; starter: string; growth: string; agency: string }[] = [
  { label: 'Core platform modules', starter: 'All 6 unlocked', growth: 'All 6 unlocked', agency: 'All 6 unlocked' },
  { label: 'Contacts capacity', starter: '1,000', growth: '10,000', agency: 'Unlimited' },
  { label: 'Automation runs / month', starter: '2,500', growth: '25,000', agency: 'Unlimited' },
  { label: 'Team members', starter: '2 seats', growth: '10 seats', agency: 'Unlimited' },
  { label: 'Gemini AI processing', starter: 'Standard queue', growth: 'Priority queue', agency: 'Priority queue' },
  { label: 'Custom webhooks & white-label', starter: 'Not included', growth: 'Not included', agency: 'Included' },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  selectedPlanId,
  onStartTrial,
  onLaunchDemo,
  onOpenModule,
}) => {
  const [annualBilling, setAnnualBilling] = useState(true);
  const [heroImgError, setHeroImgError] = useState(false);

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top Bar Contract: 3 exact zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Business Automation Software
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#modules" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Modules
            </a>
            <a href="#workflow-preview" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#results" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Results
            </a>
            <a href="#pricing" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Pricing
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onOpenModule('overview')}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-600 whitespace-nowrap shrink-0"
          >
            App Dashboard
          </button>
        </div>
      </header>

      <main id="top">
        {/* Hero Section — Balanced 2-column split */}
        <section className="border-b border-slate-200 bg-slate-50/70">
          <div className="mx-auto max-w-[1280px] px-6 py-16 lg:py-20">
            <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
              <div className="flex flex-col justify-center lg:col-span-6">
                <p className="mb-4 text-xs font-semibold text-blue-700">
                  All-in-One Operations Suite · Built for Growing Teams
                </p>
                <h1
                  className="font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.08] tracking-tight text-slate-900"
                  style={{ textWrap: 'balance' }}
                >
                  Automate Your Entire Business in One Platform
                </h1>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
                  Replace scattered spreadsheets, inbox tabs, and billing tools. Connect visual workflows, an AI-powered omnichannel inbox, CRM pipeline, social scheduler, auto-invoicing, and appointment reminders in one crisp workspace.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onStartTrial(selectedPlanId)}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
                  >
                    Start 14-Day Free Trial
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onLaunchDemo}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    Launch Live Demo
                  </button>
                </div>

                <p className="mt-5 text-xs text-slate-500">
                  No credit card required · Every plan includes all 6 modules · Switch to App Dashboard anytime
                </p>
              </div>

              <div className="lg:col-span-6">
                <div className="relative h-full min-h-[300px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
                  {!heroImgError ? (
                    <img
                      src={ASSETS.heroWorkspace}
                      alt="Modern operations team reviewing automated workflows and revenue metrics on an ultrawide display"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgError(true)}
                      className="h-full w-full object-cover lg:h-full"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 p-10 text-center text-white">
                      <Layers className="mb-3 h-10 w-10 text-blue-400" />
                      <p className="font-display text-lg font-semibold">Unified Automation Workspace</p>
                      <p className="mt-1 text-xs text-slate-300">Workflows · AI Inbox · CRM · Marketing · Billing</p>
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/75 via-slate-950/25 to-transparent p-6">
                    <p className="text-xs font-medium text-blue-200">Connected Revenue Flow</p>
                    <p className="mt-1 font-display text-base font-semibold text-white">
                      New lead captured to paid invoice without manual handoffs
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Full-width 4-column quantified proof strip below hero split */}
            <div className="mt-14 grid grid-cols-2 gap-6 border-t border-slate-200 pt-8 lg:grid-cols-4">
              <div>
                <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">14.2 hrs</p>
                <p className="mt-1 text-xs text-slate-600">Average weekly admin time saved per team</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">&lt; 15 sec</p>
                <p className="mt-1 text-xs text-slate-600">First response time via Gemini AI Inbox</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">+38%</p>
                <p className="mt-1 text-xs text-slate-600">Faster invoice collection with reminders</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">6 in 1</p>
                <p className="mt-1 text-xs text-slate-600">Modules included on every subscription tier</p>
              </div>
            </div>
          </div>
        </section>

        {/* Core Capabilities Bento Grid */}
        <section id="modules" className="mx-auto max-w-[1280px] px-6 py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-blue-700">Platform Capabilities</p>
            <h2
              className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900"
              style={{ textWrap: 'balance' }}
            >
              Six connected modules sharing one live customer record
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Every action in one module updates the rest automatically. Close a deal in CRM to trigger an invoice draft, or reply with AI in the inbox to score the lead temperature.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <button
                  key={cap.num}
                  type="button"
                  onClick={() => onOpenModule(cap.module)}
                  className={`group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-7 text-left transition-colors hover:border-blue-300 hover:bg-slate-50/60 ${
                    cap.wide ? 'md:col-span-2' : 'md:col-span-1'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-medium text-slate-400 tabular-nums">
                        {cap.num}
                      </span>
                      <Icon className="h-5 w-5 text-blue-600" />
                    </div>
                    <h3 className="mt-4 font-display text-xl font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                      {cap.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{cap.description}</p>
                  </div>
                  <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
                    <span className="font-medium text-emerald-700">{cap.outcome}</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-700 group-hover:text-blue-700">
                      Open module
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* How It Works Flow Band */}
        <section id="workflow-preview" className="border-y border-slate-200 bg-slate-900 text-white">
          <div className="mx-auto max-w-[1280px] px-6 py-20">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <div className="max-w-xl">
                <p className="text-xs font-semibold text-emerald-400">End-to-End Automation Flow</p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white">
                  From first inquiry to settled invoice in three rules
                </h2>
              </div>
              <button
                type="button"
                onClick={onLaunchDemo}
                className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-blue-50 whitespace-nowrap shrink-0 self-start lg:self-auto"
              >
                Try interactive demo data
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              {[
                {
                  step: 'Trigger',
                  title: 'Capture inquiries across every channel',
                  detail: 'Website Chat, WhatsApp, Messenger, and lead forms feed directly into one inbox and pipeline without manual copy-paste.',
                },
                {
                  step: 'Condition',
                  title: 'Qualify and route with Gemini AI',
                  detail: 'Draft accurate, polite replies instantly, assign Hot, Warm, or Cold lead temperatures, and apply local tax or calendar routing rules.',
                },
                {
                  step: 'Action',
                  title: 'Invoice, schedule, and follow up on autopilot',
                  detail: 'Confirm orders with auto-generated invoices, dispatch SMS reminders for upcoming Zoom calls, and follow up on overdue accounts.',
                },
              ].map((item, idx) => (
                <div key={item.step} className="rounded-xl border border-slate-700/80 bg-slate-800/60 p-6">
                  <p className="font-mono text-xs text-blue-300 tabular-nums">
                    0{idx + 1} · {item.step}
                  </p>
                  <h3 className="mt-3 font-display text-lg font-semibold text-white">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Results & Attributable Testimonials */}
        <section id="results" className="mx-auto max-w-[1280px] px-6 py-20">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-8">
              <p className="text-base leading-relaxed text-slate-800">
                “Before consolidating onto Business Automation Software, our account managers juggled four separate subscriptions and still chased overdue invoices by hand. Within six weeks, automated WhatsApp greetings and payment reminders cut our weekly admin work by 16 hours.”
              </p>
              <div className="mt-8 flex items-center gap-4 border-t border-slate-200 pt-5">
                <img
                  src={ASSETS.avatarElena}
                  alt="Elena Rostova"
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 rounded-full object-cover border border-slate-200"
                />
                <div>
                  <p className="font-display text-sm font-semibold text-slate-900">Elena Rostova</p>
                  <p className="text-xs text-slate-500">Managing Partner · Apex Growth Studio</p>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-8">
              <p className="text-base leading-relaxed text-slate-800">
                “Every clinic location used to miss at least ten appointments a week. Turning on the Appointment Booked workflow sent Zoom links and SMS reminders automatically, bringing our show-up rate from 71% to 92% inside the first quarter.”
              </p>
              <div className="mt-8 flex items-center gap-4 border-t border-slate-200 pt-5">
                <img
                  src={ASSETS.avatarMarcus}
                  alt="Marcus Vance"
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 rounded-full object-cover border border-slate-200"
                />
                <div>
                  <p className="font-display text-sm font-semibold text-slate-900">Marcus Vance</p>
                  <p className="text-xs text-slate-500">Operations Director · Northstar Dental Group</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* All-Inclusive Pricing Section */}
        <section id="pricing" className="border-t border-slate-200 bg-slate-50/80 py-20">
          <div className="mx-auto max-w-[1280px] px-6">
            <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
              <div className="max-w-xl">
                <p className="text-xs font-semibold text-blue-700">All-Inclusive Pricing</p>
                <h2
                  className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900"
                  style={{ textWrap: 'balance' }}
                >
                  Every plan unlocks 100% of platform features
                </h2>
                <p className="mt-2 text-sm text-slate-600">
                  No gated modules or surprise per-feature add-ons. Choose strictly by contact volume, automation runs, and team size.
                </p>
              </div>

              {/* Monthly / Yearly Toggle */}
              <div
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1"
                role="group"
                aria-label="Billing cycle"
              >
                <button
                  type="button"
                  onClick={() => setAnnualBilling(false)}
                  className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    !annualBilling ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setAnnualBilling(true)}
                  className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    annualBilling ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Yearly (Save 20%)
                </button>
              </div>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
              {PRICING_PLANS.map((plan) => {
                const price = annualBilling ? plan.yearlyMonthlyPrice : plan.monthlyPrice;
                const isSelected = plan.id === selectedPlanId;
                return (
                  <div
                    key={plan.id}
                    className={`flex flex-col justify-between rounded-2xl border p-8 transition-colors ${
                      plan.highlight
                        ? 'border-blue-600 bg-white ring-1 ring-blue-600/20'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-display text-xl font-bold text-slate-900">{plan.name}</h3>
                        {plan.highlight && (
                          <span className="text-xs font-semibold text-blue-700">Most Popular</span>
                        )}
                      </div>
                      <p className="mt-1.5 text-sm text-slate-600">{plan.audience}</p>

                      <div className="mt-6 flex items-baseline gap-1.5 border-b border-slate-100 pb-6">
                        <span className="font-display text-4xl font-bold text-slate-900 tabular-nums">
                          ${price}
                        </span>
                        <span className="text-sm text-slate-500">/month</span>
                        {annualBilling && (
                          <span className="ml-2 text-xs font-medium text-emerald-700">
                            Billed annually
                          </span>
                        )}
                      </div>

                      <div className="mt-6 space-y-2.5 text-sm font-medium text-slate-900">
                        <p className="text-emerald-700">All Features Unlocked</p>
                        <p>{plan.contactsLimit}</p>
                        <p>{plan.runsLimit}</p>
                        <p>{plan.seatsLimit}</p>
                        <p className="text-slate-600 font-normal">{plan.extraNote}</p>
                      </div>

                      <ul className="mt-6 space-y-2.5 border-t border-slate-100 pt-6 text-sm text-slate-600">
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2.5">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => onStartTrial(plan.id)}
                      className={`mt-8 w-full rounded-lg px-4 py-3 text-sm font-semibold transition-colors ${
                        plan.highlight
                          ? 'bg-blue-600 text-white hover:bg-blue-700'
                          : isSelected
                            ? 'bg-slate-900 text-white hover:bg-slate-800'
                            : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      {isSelected ? `Continue with ${plan.name}` : `Start ${plan.name} Trial`}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Clean Capacity Comparison Matrix */}
            <div className="mt-12 overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70">
                    <th className="px-6 py-3.5 font-display text-xs font-semibold text-slate-700">
                      Capacity & Feature Access
                    </th>
                    <th className="px-6 py-3.5 font-display text-xs font-semibold text-slate-700">
                      Starter
                    </th>
                    <th className="px-6 py-3.5 font-display text-xs font-semibold text-blue-700">
                      Growth
                    </th>
                    <th className="px-6 py-3.5 font-display text-xs font-semibold text-slate-700">
                      Agency / Enterprise
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.label} className="hover:bg-slate-50/50">
                      <td className="px-6 py-3.5 text-slate-700">{row.label}</td>
                      <td className="px-6 py-3.5 font-mono text-xs text-slate-800 tabular-nums">
                        {row.starter}
                      </td>
                      <td className="px-6 py-3.5 font-mono text-xs font-medium text-blue-700 tabular-nums">
                        {row.growth}
                      </td>
                      <td className="px-6 py-3.5 font-mono text-xs text-slate-800 tabular-nums">
                        {row.agency}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-6 px-6 py-10 sm:flex-row sm:items-center">
          <div>
            <p className="font-display text-sm font-bold text-slate-900">Business Automation Software</p>
            <p className="mt-1 text-xs text-slate-500">
              All-in-one workflow automation, AI inbox, CRM, marketing, and billing platform.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600">
            <a href="#modules" className="hover:text-slate-900">
              Modules
            </a>
            <a href="#pricing" className="hover:text-slate-900">
              Pricing
            </a>
            <button
              type="button"
              onClick={onLaunchDemo}
              className="hover:text-blue-700"
            >
              Live Demo
            </button>
            <span className="text-slate-400">© {new Date().getFullYear()} Business Automation Software</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
