import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  CalendarClock,
  Check,
  GitBranch,
  Lock,
  Mail,
  Megaphone,
  Menu,
  MessageSquareMore,
  ReceiptText,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import { ASSETS, PRICING_PLANS } from '../data/demoData';
import { ContactPage } from './ContactPage';
import { FaqPage } from './FaqPage';
import {
  AmbientMotionBackdrop,
  AnimatedCounter,
  HeroMotionStage,
  MOTION_EASE,
  ScrollReveal,
  SignalFlowLine,
  StaggerContainer,
  StaggerItem,
} from './MotionGraphics';
import type {
  DashboardModule,
  FaqItem,
  PublicPage,
  PublicSiteSettings,
  SubscriptionPlanId,
} from '../types';

interface LandingPageProps {
  activePage: PublicPage;
  onChangePage: (page: PublicPage) => void;
  selectedPlanId: SubscriptionPlanId;
  siteSettings: PublicSiteSettings;
  faqs: FaqItem[];
  faqsLoading?: boolean;
  isAdminSignedIn: boolean;
  onOpenAdmin: () => void;
  onStartTrial: (planId: SubscriptionPlanId) => void;
  onLaunchDemo: () => void;
  onOpenModule: (module: DashboardModule) => void;
  onContactLeadCaptured?: (payload: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }) => void;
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
      'Chain Trigger, Condition, and Action steps on a clean visual canvas with animated live test runs, pulsing node feedback, and Yes/No branching logic.',
    outcome: 'Save 14+ hours/week per operations lead',
    icon: GitBranch,
    wide: true,
  },
  {
    num: '02.',
    module: 'inbox',
    title: 'Omnichannel AI Inbox',
    description:
      'Handle Website Chat, WhatsApp, and Facebook Messenger in one shared queue. Built-in Gemini AI drafts context-aware business replies and scores intent.',
    outcome: 'Median reply time under 15 seconds',
    icon: MessageSquareMore,
  },
  {
    num: '03.',
    module: 'crm',
    title: 'CRM & Lead Scoring Engine',
    description:
      'Track deals across stages with automated webhook scoring rules, PDF/CSV pipeline exports, and AI-drafted cold email proposals.',
    outcome: 'Zero dropped leads between chat and close',
    icon: TrendingUp,
  },
  {
    num: '04.',
    module: 'marketing',
    title: '30-Day AI Campaign Scheduler',
    description:
      'Turn one product description into a complete 30-day multi-platform social calendar across Facebook, LinkedIn, and Instagram with Gemini AI.',
    outcome: '3x faster weekly campaign output',
    icon: Megaphone,
    wide: true,
  },
  {
    num: '05.',
    module: 'billing',
    title: 'Auto-Invoicing & Reminders',
    description:
      'Create itemized invoices with automatic tax calculations, monitor Paid, Pending, and Overdue balances, and trigger payment reminders in one click.',
    outcome: 'Collect overdue balances 42% faster',
    icon: ReceiptText,
  },
  {
    num: '06.',
    module: 'billing',
    title: 'Appointment Bookings',
    description:
      'Coordinate discovery calls and client meetings with automated Zoom links and SMS/email reminder tracking so teams stay prepared.',
    outcome: '31% fewer missed client appointments',
    icon: CalendarClock,
  },
];

const COMPARISON_ROWS: { label: string; starter: string; growth: string; agency: string }[] = [
  { label: 'Platform features', starter: 'All Features Unlocked', growth: 'All Features Unlocked', agency: 'All Features Unlocked' },
  { label: 'Contacts capacity', starter: 'Up to 1,500', growth: 'Up to 10,000', agency: 'Unlimited' },
  { label: 'Automation runs / month', starter: '2,500', growth: '30,000', agency: 'Unlimited' },
  { label: 'Team members', starter: '3 members', growth: '15 members', agency: 'Unlimited' },
  { label: 'AI processing', starter: 'Standard queue', growth: 'Priority AI Processing', agency: 'Priority AI Processing' },
  { label: 'Custom Webhook & White-label', starter: 'Not included', growth: 'Not included', agency: 'Included' },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  activePage,
  onChangePage,
  selectedPlanId,
  siteSettings,
  faqs,
  faqsLoading,
  isAdminSignedIn,
  onOpenAdmin,
  onStartTrial,
  onLaunchDemo,
  onOpenModule,
  onContactLeadCaptured,
}) => {
  const [annualBilling, setAnnualBilling] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const contactEmail = siteSettings.contactEmail || 'mdniloyparves76@gmail.com';

  const navigate = (page: PublicPage) => {
    onChangePage(page);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navLinks: { label: string; onClick: () => void; active: boolean }[] = [
    { label: 'Home', onClick: () => navigate('home'), active: activePage === 'home' },
    { label: 'Contact', onClick: () => navigate('contact'), active: activePage === 'contact' },
    { label: 'FAQ', onClick: () => navigate('faq'), active: activePage === 'faq' },
    { label: 'Dashboard', onClick: () => onOpenModule('overview'), active: false },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      {/* Top Bar Contract: 3 exact zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-6">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="bg-[#000000] font-display text-[20px] font-bold tracking-tight text-[#e9e21e] whitespace-nowrap shrink-0"
          >
            {siteSettings.brandName}
          </button>

          {/* Zone 2: Clean single-line typography nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600" aria-label="Primary navigation">
            {navLinks.map((link) => (
              <button
                key={link.label}
                type="button"
                onClick={link.onClick}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 ${
                  link.active ? 'text-slate-900 font-semibold' : 'hover:text-slate-900'
                }`}
              >
                {link.label}
                {link.active && (
                  <motion.span
                    layoutId="publicNavUnderline"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-x-0 -bottom-[2px] h-[2px] rounded-full bg-blue-600"
                  />
                )}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single primary action button */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-600 whitespace-nowrap shrink-0"
            >
              {isAdminSignedIn ? (
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Lock className="h-3.5 w-3.5" />
              )}
              <span>{isAdminSignedIn ? 'Admin Panel' : 'Admin Login'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 md:hidden"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: MOTION_EASE }}
              className="border-t border-slate-200 bg-white px-6 py-4 md:hidden"
            >
              <div className="flex flex-col gap-2">
                {navLinks.map((link) => (
                  <button
                    key={link.label}
                    type="button"
                    onClick={link.onClick}
                    className={`rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                      link.active ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {link.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAdmin();
                  }}
                  className="mt-2 inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white"
                >
                  <Lock className="h-4 w-4" />
                  <span>{isAdminSignedIn ? 'Admin Panel' : 'Admin Login'}</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main Routed Public Content */}
      <main className="flex-1">
        <AnimatePresence mode="wait">
          {activePage === 'home' && (
            <motion.div
              key="page-home"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3, ease: MOTION_EASE }}
            >
              {/* Motion-Graphics Hero Section */}
              <section className="relative overflow-hidden border-b border-slate-200 bg-slate-50/70">
                <AmbientMotionBackdrop tone="light" />
                <div className="relative z-10 mx-auto max-w-[1280px] px-6 py-16 lg:py-20">
                  <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.55, ease: MOTION_EASE }}
                      className="flex flex-col justify-center lg:col-span-6"
                    >
                      <p className="mb-4 text-[15px] font-semibold text-[#e823df] text-center">
                        All-in-One Operations Suite · Built for Growing Teams
                      </p>
                      <h1
                        className="font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.08] tracking-tight text-[#2355d0] text-center"
                        style={{ textWrap: 'balance' }}
                      >
                        {siteSettings.heroTitle}
                      </h1>
                      <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
                        {siteSettings.heroSubtitle}
                      </p>

                      <div className="mt-8 flex flex-wrap items-center gap-3">
                        <motion.button
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.98 }}
                          type="button"
                          onClick={() => onStartTrial(selectedPlanId)}
                          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
                        >
                          Start 14-Day Free Trial
                          <ArrowRight className="h-4 w-4" />
                        </motion.button>
                        <motion.button
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.98 }}
                          type="button"
                          onClick={onLaunchDemo}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-[#3abc27] px-6 py-3 text-sm font-semibold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          Launch Live Demo
                        </motion.button>
                      </div>

                      <p className="mt-5 text-xs text-slate-500">
                        Direct support:{' '}
                        <button
                          type="button"
                          onClick={() => navigate('contact')}
                          className="font-mono font-medium text-slate-700 underline decoration-slate-300 underline-offset-2 hover:text-blue-700"
                        >
                          {contactEmail}
                        </button>
                      </p>
                    </motion.div>

                    <motion.div
                      initial={{ opacity: 0, scale: 0.96, y: 16 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      transition={{ duration: 0.65, delay: 0.12, ease: MOTION_EASE }}
                      className="lg:col-span-6"
                    >
                      <HeroMotionStage />
                    </motion.div>
                  </div>

                  {/* Full-width animated KPI counter row */}
                  <div className="mt-14 grid grid-cols-2 gap-6 border-t border-slate-200 pt-8 lg:grid-cols-4">
                    <div>
                      <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                        <AnimatedCounter value={14.2} decimals={1} suffix=" hrs" />
                      </p>
                      <p className="mt-1 text-xs text-slate-600">Average weekly admin time saved per team</p>
                    </div>
                    <div>
                      <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                        <AnimatedCounter value={15} prefix="< " suffix=" sec" />
                      </p>
                      <p className="mt-1 text-xs text-slate-600">First response time via Gemini AI Inbox</p>
                    </div>
                    <div>
                      <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                        <AnimatedCounter value={38} prefix="+" suffix="%" />
                      </p>
                      <p className="mt-1 text-xs text-slate-600">Faster invoice collection with reminders</p>
                    </div>
                    <div>
                      <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                        6 in 1
                      </p>
                      <p className="mt-1 text-xs text-slate-600">Modules included on every subscription tier</p>
                    </div>
                  </div>
                </div>
              </section>

              <SignalFlowLine />

              {/* Core Capabilities Bento Grid with Stagger Motion */}
              <section id="modules" className="mx-auto max-w-[1280px] px-6 py-20">
                <ScrollReveal className="max-w-2xl">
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
                </ScrollReveal>

                <StaggerContainer className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
                  {CAPABILITIES.map((cap) => {
                    const Icon = cap.icon;
                    return (
                      <StaggerItem
                        key={cap.num}
                        className={cap.wide ? 'md:col-span-2' : 'md:col-span-1'}
                      >
                        <motion.button
                          whileHover={{ y: -4 }}
                          transition={{ duration: 0.2, ease: MOTION_EASE }}
                          type="button"
                          onClick={() => onOpenModule(cap.module)}
                          className="group flex h-full w-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-7 text-left transition-colors hover:border-blue-300 hover:bg-slate-50/70"
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-xs font-medium text-slate-400 tabular-nums">
                                {cap.num}
                              </span>
                              <Icon className="h-5 w-5 text-blue-600 transition-transform duration-200 group-hover:scale-110" />
                            </div>
                            <h3 className="mt-4 font-display text-xl font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                              {cap.title}
                            </h3>
                            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                              {cap.description}
                            </p>
                          </div>
                          <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
                            <span className="font-medium text-emerald-700">{cap.outcome}</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-700 group-hover:text-blue-700">
                              Open module
                              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                            </span>
                          </div>
                        </motion.button>
                      </StaggerItem>
                    );
                  })}
                </StaggerContainer>
              </section>

              {/* Animated Dark Process Band */}
              <section className="relative overflow-hidden border-y border-slate-800 bg-slate-900 text-white">
                <AmbientMotionBackdrop tone="dark" />
                <div className="relative z-10 mx-auto max-w-[1280px] px-6 py-20">
                  <ScrollReveal className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
                    <div className="max-w-xl">
                      <p className="text-xs font-semibold text-emerald-400">End-to-End Automation Flow</p>
                      <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white">
                        From first inquiry to settled invoice in three rules
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('contact')}
                      className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-blue-50 whitespace-nowrap shrink-0 self-start lg:self-auto"
                    >
                      Schedule a Walkthrough
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </ScrollReveal>

                  <StaggerContainer className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
                    {[
                      {
                        step: 'Trigger',
                        title: 'Capture inquiries across every channel',
                        detail:
                          'Website Chat, WhatsApp, Contact Form, and Messenger feed directly into one inbox and pipeline without manual copy-paste.',
                      },
                      {
                        step: 'Condition',
                        title: 'Qualify and route with Gemini AI',
                        detail:
                          'Draft accurate, polite replies instantly, assign Hot, Warm, or Cold lead temperatures, and apply webhook scoring rules.',
                      },
                      {
                        step: 'Action',
                        title: 'Invoice, schedule, and follow up on autopilot',
                        detail:
                          'Confirm orders with auto-generated invoices, dispatch SMS reminders for Zoom calls, and follow up on overdue accounts.',
                      },
                    ].map((item, idx) => (
                      <StaggerItem key={item.step}>
                        <div className="h-full rounded-xl border border-slate-700/80 bg-slate-800/65 p-6 backdrop-blur-sm">
                          <p className="font-mono text-xs text-blue-300 tabular-nums">
                            0{idx + 1} · {item.step}
                          </p>
                          <h3 className="mt-3 font-display text-lg font-semibold text-white">
                            {item.title}
                          </h3>
                          <p className="mt-2 text-sm leading-relaxed text-slate-300">
                            {item.detail}
                          </p>
                        </div>
                      </StaggerItem>
                    ))}
                  </StaggerContainer>
                </div>
              </section>

              {/* Testimonials */}
              <section className="mx-auto max-w-[1280px] px-6 py-20">
                <StaggerContainer className="grid grid-cols-1 gap-8 lg:grid-cols-2">
                  <StaggerItem>
                    <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-8">
                      <p className="text-base leading-relaxed text-slate-800">
                        “Before consolidating onto Business Automation Software, our account managers juggled four separate subscriptions and still chased overdue invoices by hand. Within six weeks, automated WhatsApp greetings and payment reminders cut our weekly admin work by 16 hours.”
                      </p>
                      <div className="mt-8 flex items-center gap-4 border-t border-slate-200 pt-5">
                        <img
                          src={ASSETS.avatarElena}
                          alt="Elena Rostova"
                          referrerPolicy="no-referrer"
                          className="h-12 w-12 rounded-full border border-slate-200 object-cover"
                        />
                        <div>
                          <p className="font-display text-sm font-semibold text-slate-900">Elena Rostova</p>
                          <p className="text-xs text-slate-500">Managing Partner · Apex Growth Studio</p>
                        </div>
                      </div>
                    </div>
                  </StaggerItem>

                  <StaggerItem>
                    <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-8">
                      <p className="text-base leading-relaxed text-slate-800">
                        “Every clinic location used to miss at least ten appointments a week. Turning on the Appointment Booked workflow sent Zoom links and SMS reminders automatically, bringing our show-up rate from 71% to 92% inside the first quarter.”
                      </p>
                      <div className="mt-8 flex items-center gap-4 border-t border-slate-200 pt-5">
                        <img
                          src={ASSETS.avatarMarcus}
                          alt="Marcus Vance"
                          referrerPolicy="no-referrer"
                          className="h-12 w-12 rounded-full border border-slate-200 object-cover"
                        />
                        <div>
                          <p className="font-display text-sm font-semibold text-slate-900">Marcus Vance</p>
                          <p className="text-xs text-slate-500">Operations Director · Northstar Dental Group</p>
                        </div>
                      </div>
                    </div>
                  </StaggerItem>
                </StaggerContainer>
              </section>

              {/* Pricing Section */}
              <section id="pricing" className="border-t border-slate-200 bg-slate-50/80 py-20">
                <div className="mx-auto max-w-[1280px] px-6">
                  <ScrollReveal className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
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
                  </ScrollReveal>

                  <StaggerContainer className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
                    {PRICING_PLANS.map((plan) => {
                      const price = annualBilling ? plan.yearlyMonthlyPrice : plan.monthlyPrice;
                      const isSelected = plan.id === selectedPlanId;
                      return (
                        <StaggerItem key={plan.id}>
                          <div
                            className={`flex h-full flex-col justify-between rounded-2xl border p-8 transition-colors ${
                              plan.highlight
                                ? 'border-blue-600 bg-white ring-1 ring-blue-600/20'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-3">
                                <h3 className="font-display text-xl font-bold text-slate-900">
                                  {plan.name}
                                </h3>
                                {plan.highlight && (
                                  <span className="text-xs font-semibold text-blue-700">
                                    Most Popular
                                  </span>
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
                                <p className="font-normal text-slate-600">{plan.extraNote}</p>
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
                        </StaggerItem>
                      );
                    })}
                  </StaggerContainer>

                  {/* Comparison Matrix */}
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

              {/* Contact & FAQ Quick Strip */}
              <section className="border-t border-slate-200 bg-white py-16">
                <div className="mx-auto max-w-[1280px] px-6">
                  <ScrollReveal className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-slate-200 bg-slate-50/80 p-8 md:flex-row md:items-center">
                    <div>
                      <h2 className="font-display text-2xl font-bold text-slate-900">
                        Questions about onboarding or custom automations?
                      </h2>
                      <p className="mt-1.5 text-sm text-slate-600">
                        Explore our FAQ or message{' '}
                        <a
                          href={`mailto:${contactEmail}`}
                          className="font-mono font-medium text-slate-900 underline decoration-blue-400 underline-offset-4 hover:text-blue-700"
                        >
                          {contactEmail}
                        </a>
                        .
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => navigate('faq')}
                        className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        Visit FAQ
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('contact')}
                        className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-600 whitespace-nowrap shrink-0"
                      >
                        <Mail className="h-4 w-4" />
                        <span>Contact Us</span>
                      </button>
                    </div>
                  </ScrollReveal>
                </div>
              </section>
            </motion.div>
          )}

          {activePage === 'contact' && (
            <motion.div
              key="page-contact"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3, ease: MOTION_EASE }}
            >
              <ContactPage
                siteSettings={siteSettings}
                onNavigatePage={navigate}
                onContactLeadCaptured={onContactLeadCaptured}
              />
            </motion.div>
          )}

          {activePage === 'faq' && (
            <motion.div
              key="page-faq"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3, ease: MOTION_EASE }}
            >
              <FaqPage
                faqs={faqs}
                siteSettings={siteSettings}
                loading={faqsLoading}
                onNavigatePage={navigate}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-6 px-6 py-10 md:flex-row md:items-center">
          <div>
            <p className="font-display text-sm font-bold text-slate-900">
              {siteSettings.brandName}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Contact:{' '}
              <a
                href={`mailto:${contactEmail}`}
                className="font-mono text-slate-700 hover:text-blue-700"
              >
                {contactEmail}
              </a>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600">
            <button type="button" onClick={() => navigate('home')} className="hover:text-slate-900">
              Home
            </button>
            <button type="button" onClick={() => navigate('contact')} className="hover:text-slate-900">
              Contact
            </button>
            <button type="button" onClick={() => navigate('faq')} className="hover:text-slate-900">
              FAQ
            </button>
            <button type="button" onClick={onOpenAdmin} className="hover:text-blue-700">
              Admin Panel
            </button>
            <span className="text-slate-400">
              © {new Date().getFullYear()} {siteSettings.brandName}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
