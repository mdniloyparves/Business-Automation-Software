import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  Loader2,
  Mail,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  AmbientMotionBackdrop,
  MOTION_EASE,
  ScrollReveal,
  SignalFlowLine,
} from './MotionGraphics';
import type { PublicPage, PublicSiteSettings } from '../types';

interface ContactPageProps {
  siteSettings: PublicSiteSettings;
  onNavigatePage: (page: PublicPage) => void;
  onContactLeadCaptured?: (payload: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }) => void;
}

const TOPICS = [
  'General Inquiry',
  'Workflow Automation Setup',
  'Pricing & Custom Plan',
  'Technical Support',
  'Partnership',
];

export const ContactPage: React.FC<ContactPageProps> = ({
  siteSettings,
  onNavigatePage,
  onContactLeadCaptured,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState(TOPICS[0]);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedInfo, setSubmittedInfo] = useState<{
    id: string;
    recipientEmail: string;
  } | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const contactEmail = siteSettings.contactEmail || 'mdniloyparves76@gmail.com';

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(contactEmail);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      setCopiedEmail(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (subject.trim().length < 3) {
      setError('Please choose or enter a subject.');
      return;
    }
    if (message.trim().length < 10) {
      setError('Please write at least 10 characters in your message.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data?.error || 'Could not send your message. Please try again.');
        return;
      }

      setSubmittedInfo({
        id: data.id,
        recipientEmail: data.recipientEmail || contactEmail,
      });

      onContactLeadCaptured?.({
        name: name.trim(),
        email: email.trim(),
        subject: subject.trim(),
        message: message.trim(),
      });

      setName('');
      setEmail('');
      setMessage('');
    } catch {
      setError('Network error while sending message. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white">
      {/* Animated Header Banner */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-slate-50/75">
        <AmbientMotionBackdrop tone="light" />
        <div className="relative z-10 mx-auto max-w-[1280px] px-6 py-16 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: MOTION_EASE }}
            className="max-w-2xl"
          >
            <p className="text-xs font-semibold text-blue-700">Contact & Support</p>
            <h1
              className="mt-3 font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.08] tracking-tight text-slate-900"
              style={{ textWrap: 'balance' }}
            >
              Talk directly with our automation team
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600">
              Send us your workflow requirements, onboarding questions, or custom pricing requests. Messages go directly into our Admin Panel inbox monitored by{' '}
              <a
                href={`mailto:${contactEmail}`}
                className="font-semibold text-slate-900 underline decoration-blue-400 underline-offset-4 hover:text-blue-700"
              >
                {contactEmail}
              </a>
              .
            </p>
          </motion.div>
        </div>
      </section>

      <SignalFlowLine />

      {/* Main Contact Grid */}
      <section className="mx-auto max-w-[1280px] px-6 py-16 lg:py-20">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Direct Contact Info Column */}
          <ScrollReveal className="lg:col-span-5">
            <div className="flex h-full flex-col justify-between gap-8 rounded-2xl border border-slate-800 bg-[#0f172a] p-8 text-white relative overflow-hidden">
              <AmbientMotionBackdrop tone="dark" />
              <div className="relative z-10 space-y-6">
                <div>
                  <p className="text-xs font-semibold text-emerald-400">Direct Contact</p>
                  <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-white">
                    Reach the desk without automated loops
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">
                    Whether you need help connecting webhooks, configuring the AI Chat Widget, or rolling out an agency workspace, every inquiry is reviewed directly.
                  </p>
                </div>

                {/* Primary Email Block */}
                <div className="rounded-xl border border-slate-700/80 bg-slate-800/70 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600/20 text-blue-300">
                        <Mail className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs text-slate-400">Official Contact & Admin Email</p>
                        <a
                          href={`mailto:${contactEmail}`}
                          className="block truncate font-mono text-sm font-medium text-white hover:text-blue-300"
                        >
                          {contactEmail}
                        </a>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyEmail}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-600 px-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
                    >
                      {copiedEmail ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Operational Details */}
                <div className="space-y-4 border-t border-slate-800 pt-6 text-sm text-slate-300">
                  <div className="flex items-center gap-3">
                    <Clock className="h-4 w-4 shrink-0 text-blue-400" />
                    <span>{siteSettings.supportHours}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                    <span>{siteSettings.responseSla}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Globe className="h-4 w-4 shrink-0 text-slate-400" />
                    <span>{siteSettings.locationLabel}</span>
                  </div>
                </div>
              </div>

              <div className="relative z-10 border-t border-slate-800 pt-6">
                <p className="text-xs text-slate-400">Looking for a quick answer first?</p>
                <button
                  type="button"
                  onClick={() => onNavigatePage('faq')}
                  className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-white transition-colors hover:text-blue-300"
                >
                  Browse Frequently Asked Questions
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </ScrollReveal>

          {/* Contact Form Column */}
          <ScrollReveal delay={0.08} className="lg:col-span-7">
            <div className="rounded-2xl border border-slate-200 bg-white p-8">
              {submittedInfo ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.4, ease: MOTION_EASE }}
                  className="flex flex-col items-center justify-center py-14 text-center"
                >
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/60">
                    <CheckCircle2 className="h-7 w-7" />
                  </div>
                  <h3 className="mt-6 font-display text-2xl font-bold text-slate-900">
                    Message received
                  </h3>
                  <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600">
                    Your inquiry has been delivered to our Admin Panel inbox and queued for{' '}
                    <span className="font-mono font-medium text-slate-900">
                      {submittedInfo.recipientEmail}
                    </span>
                    . We will follow up shortly.
                  </p>
                  <p className="mt-3 font-mono text-xs text-slate-400 tabular-nums">
                    Reference: {submittedInfo.id}
                  </p>
                  <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSubmittedInfo(null)}
                      className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-600"
                    >
                      Send another message
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigatePage('faq')}
                      className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      Read FAQ
                    </button>
                  </div>
                </motion.div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-900">
                      Send a message
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      All fields are required. Your message is stored securely for admin follow-up.
                    </p>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
                    >
                      {error}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="contact-name" className="block text-xs font-semibold text-slate-700">
                        Full Name
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Tanvir Ahmed"
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-email" className="block text-xs font-semibold text-slate-700">
                        Email Address
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-topic" className="block text-xs font-semibold text-slate-700">
                      Subject
                    </label>
                    <select
                      id="contact-topic"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                    >
                      {TOPICS.map((topic) => (
                        <option key={topic} value={topic}>
                          {topic}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="contact-message" className="block text-xs font-semibold text-slate-700">
                      Message
                    </label>
                    <textarea
                      id="contact-message"
                      rows={5}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Tell us about your team, workflow goals, or question..."
                      className="mt-1.5 w-full resize-none rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                      required
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                    <p className="text-xs text-slate-500">
                      Routed directly to{' '}
                      <span className="font-mono text-slate-700">{contactEmail}</span>
                    </p>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Sending...</span>
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" />
                          <span>Send Message</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </ScrollReveal>
        </div>
      </section>
    </div>
  );
};
