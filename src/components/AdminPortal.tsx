import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Globe,
  HelpCircle,
  Inbox,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Menu,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  AmbientMotionBackdrop,
  AnimatedCounter,
  MOTION_EASE,
} from './MotionGraphics';
import type {
  ContactMessage,
  FaqCategory,
  FaqItem,
  PublicPage,
  PublicSiteSettings,
} from '../types';

type AdminTab = 'overview' | 'messages' | 'faqs' | 'content' | 'security';

interface AdminPortalProps {
  adminToken: string | null;
  adminEmail: string | null;
  onAuthChange: (token: string | null, email: string | null) => void;
  onPublicContentUpdated: (faqs: FaqItem[], settings: PublicSiteSettings) => void;
  onBackToSite: (page?: PublicPage) => void;
  onOpenWorkspace: () => void;
}

const FAQ_CATEGORIES: FaqCategory[] = [
  'General',
  'Automation & AI',
  'Billing & Plans',
  'Security & Support',
];

function formatRelativeDate(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  adminToken,
  adminEmail,
  onAuthChange,
  onPublicContentUpdated,
  onBackToSite,
  onOpenWorkspace,
}) => {
  // Auth check / form states
  const [authStatusLoading, setAuthStatusLoading] = useState(true);
  const [configuredEmail, setConfiguredEmail] = useState('mdniloyparves76@gmail.com');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [managedByEnv, setManagedByEnv] = useState(false);

  const [emailInput, setEmailInput] = useState('mdniloyparves76@gmail.com');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Dashboard states
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [siteSettings, setSiteSettings] = useState<PublicSiteSettings>({
    brandName: 'Business Automation Software',
    contactEmail: 'mdniloyparves76@gmail.com',
    heroTitle: 'Automate Your Entire Business in One Motion-Driven Platform',
    heroSubtitle:
      'Connect visual workflows, an AI-powered omnichannel inbox, CRM pipeline, social scheduler, auto-invoicing, and appointment reminders in one crisp workspace.',
    supportHours: 'Sun – Fri · 9:00 AM – 7:00 PM (GMT+6)',
    responseSla: 'Replies within 4 business hours',
    locationLabel: 'Remote-first · Global support',
    announcement: 'All 6 automation modules are included on every plan with zero hidden add-ons.',
  });

  // Messages filter state
  const [messageFilter, setMessageFilter] = useState<'all' | 'unread' | 'read' | 'replied'>('all');
  const [messageQuery, setMessageQuery] = useState('');
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);

  // FAQ editor state
  const [faqModalOpen, setFaqModalOpen] = useState(false);
  const [editingFaq, setEditingFaq] = useState<FaqItem | null>(null);
  const [faqQuestion, setFaqQuestion] = useState('');
  const [faqAnswer, setFaqAnswer] = useState('');
  const [faqCategory, setFaqCategory] = useState<FaqCategory>('General');
  const [faqPublished, setFaqPublished] = useState(true);
  const [faqSaving, setFaqSaving] = useState(false);
  const [confirmDeleteFaqId, setConfirmDeleteFaqId] = useState<string | null>(null);

  // Site settings saving state
  const [settingsSaving, setSettingsSaving] = useState(false);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
    }),
    [adminToken]
  );

  // Check server admin setup status
  useEffect(() => {
    let active = true;
    const loadStatus = async () => {
      setAuthStatusLoading(true);
      try {
        const res = await fetch('/api/admin/auth-status');
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;
        const email = data.adminEmail || 'mdniloyparves76@gmail.com';
        setConfiguredEmail(email);
        setEmailInput(email);
        setNeedsSetup(Boolean(data.needsSetup));
        setManagedByEnv(Boolean(data.managedByEnv));
      } finally {
        if (active) setAuthStatusLoading(false);
      }
    };
    loadStatus();
    return () => {
      active = false;
    };
  }, []);

  // Load protected admin dashboard data when signed in
  const loadDashboard = useCallback(async () => {
    if (!adminToken) return;
    setDashboardLoading(true);
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401) {
        onAuthChange(null, null);
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setMessages(Array.isArray(data.messages) ? data.messages : []);
      setFaqs(Array.isArray(data.faqs) ? data.faqs : []);
      if (data.siteSettings) setSiteSettings(data.siteSettings);
      if (typeof data.managedByEnv === 'boolean') setManagedByEnv(data.managedByEnv);
      if (Array.isArray(data.messages) && data.messages.length > 0) {
        setSelectedMessageId((prev) => prev || data.messages[0].id);
      }
    } finally {
      setDashboardLoading(false);
    }
  }, [adminToken, onAuthChange]);

  useEffect(() => {
    if (adminToken) {
      loadDashboard();
    }
  }, [adminToken, loadDashboard]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);

    try {
      if (needsSetup) {
        if (passwordInput.length < 8) {
          setAuthError('Choose a password with at least 8 characters.');
          return;
        }
        if (passwordInput !== confirmPasswordInput) {
          setAuthError('Passwords do not match.');
          return;
        }
        const res = await fetch('/api/admin/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: emailInput.trim(),
            password: passwordInput,
            confirmPassword: confirmPasswordInput,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setAuthError(data?.error || 'Could not complete admin setup.');
          return;
        }
        setNeedsSetup(false);
        setPasswordInput('');
        setConfirmPasswordInput('');
        onAuthChange(data.token, data.adminEmail);
        showToast('Admin password configured and signed in.');
      } else {
        const res = await fetch('/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: emailInput.trim(),
            password: passwordInput,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setAuthError(data?.error || 'Invalid email or password.');
          return;
        }
        setPasswordInput('');
        onAuthChange(data.token, data.adminEmail);
      }
    } catch {
      setAuthError('Unable to reach server. Please try again.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (adminToken) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      } catch {
        // Proceed with local sign-out
      }
    }
    onAuthChange(null, null);
    setActiveTab('overview');
  };

  const handleUpdateMessageStatus = async (id: string, status: ContactMessage['status']) => {
    const res = await fetch(`/api/admin/messages/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, status } : m)));
      showToast(`Marked message as ${status}.`);
    }
  };

  const handleDeleteMessage = async (id: string) => {
    const res = await fetch(`/api/admin/messages/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      setMessages((prev) => {
        const next = prev.filter((m) => m.id !== id);
        if (selectedMessageId === id) {
          setSelectedMessageId(next[0]?.id ?? null);
        }
        return next;
      });
      setConfirmDeleteMsgId(null);
      showToast('Message deleted.');
    }
  };

  const openAddFaq = () => {
    setEditingFaq(null);
    setFaqQuestion('');
    setFaqAnswer('');
    setFaqCategory('General');
    setFaqPublished(true);
    setFaqModalOpen(true);
  };

  const openEditFaq = (item: FaqItem) => {
    setEditingFaq(item);
    setFaqQuestion(item.question);
    setFaqAnswer(item.answer);
    setFaqCategory(item.category);
    setFaqPublished(item.published);
    setFaqModalOpen(true);
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (faqQuestion.trim().length < 5 || faqAnswer.trim().length < 10) return;
    setFaqSaving(true);
    try {
      const url = editingFaq
        ? `/api/admin/faqs/${encodeURIComponent(editingFaq.id)}`
        : '/api/admin/faqs';
      const method = editingFaq ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: authHeaders,
        body: JSON.stringify({
          question: faqQuestion.trim(),
          answer: faqAnswer.trim(),
          category: faqCategory,
          published: faqPublished,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const saved: FaqItem = data.faq;
        const nextFaqs = editingFaq
          ? faqs.map((f) => (f.id === saved.id ? saved : f))
          : [saved, ...faqs];
        setFaqs(nextFaqs);
        onPublicContentUpdated(
          nextFaqs.filter((f) => f.published),
          siteSettings
        );
        setFaqModalOpen(false);
        showToast(editingFaq ? 'FAQ updated.' : 'FAQ published.');
      }
    } finally {
      setFaqSaving(false);
    }
  };

  const handleToggleFaqPublish = async (item: FaqItem) => {
    const res = await fetch(`/api/admin/faqs/${encodeURIComponent(item.id)}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ published: !item.published }),
    });
    if (res.ok) {
      const data = await res.json();
      const nextFaqs = faqs.map((f) => (f.id === item.id ? data.faq : f));
      setFaqs(nextFaqs);
      onPublicContentUpdated(
        nextFaqs.filter((f) => f.published),
        siteSettings
      );
      showToast(data.faq.published ? 'FAQ is now live.' : 'FAQ moved to draft.');
    }
  };

  const handleDeleteFaq = async (id: string) => {
    const res = await fetch(`/api/admin/faqs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      const nextFaqs = faqs.filter((f) => f.id !== id);
      setFaqs(nextFaqs);
      setConfirmDeleteFaqId(null);
      onPublicContentUpdated(
        nextFaqs.filter((f) => f.published),
        siteSettings
      );
      showToast('FAQ deleted.');
    }
  };

  const handleSaveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsSaving(true);
    try {
      const res = await fetch('/api/admin/site-settings', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify(siteSettings),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || 'Could not save site settings.');
        return;
      }
      setSiteSettings(data.siteSettings);
      onPublicContentUpdated(
        faqs.filter((f) => f.published),
        data.siteSettings
      );
      showToast('Public site content updated.');
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwFeedback(null);
    if (newPassword.length < 8) {
      setPwFeedback({ type: 'error', text: 'New password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwFeedback({ type: 'error', text: 'New passwords do not match.' });
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwFeedback({ type: 'error', text: data?.error || 'Password update failed.' });
        return;
      }
      onAuthChange(data.token, data.adminEmail);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwFeedback({ type: 'success', text: 'Admin password updated successfully.' });
    } finally {
      setPwSaving(false);
    }
  };

  const filteredMessages = useMemo(() => {
    const q = messageQuery.trim().toLowerCase();
    return messages.filter((m) => {
      const matchesStatus = messageFilter === 'all' || m.status === messageFilter;
      const matchesQuery =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.subject.toLowerCase().includes(q) ||
        m.message.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [messageFilter, messageQuery, messages]);

  const selectedMessage = useMemo(
    () => messages.find((m) => m.id === selectedMessageId) ?? null,
    [messages, selectedMessageId]
  );

  const unreadCount = useMemo(() => messages.filter((m) => m.status === 'unread').length, [messages]);
  const publishedFaqsCount = useMemo(() => faqs.filter((f) => f.published).length, [faqs]);

  // =========================================================================
  // Unauthenticated View: Admin Sign-In / First-Run Claim Screen
  // =========================================================================
  if (!adminToken) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#0b1120] px-4 py-12 text-white">
        <AmbientMotionBackdrop tone="dark" />

        <div className="relative z-10 w-full max-w-md">
          <button
            type="button"
            onClick={() => onBackToSite('home')}
            className="mb-6 inline-flex items-center gap-2 text-xs font-medium text-slate-300 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </button>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: MOTION_EASE }}
            className="rounded-2xl border border-slate-700/80 bg-slate-900/90 p-8 shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/20 text-blue-300 ring-1 ring-blue-500/30">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-display text-xl font-bold text-white">
                  {needsSetup ? 'Set Up Admin Access' : 'Admin Panel Sign In'}
                </h1>
                <p className="text-xs text-slate-400">
                  {needsSetup
                    ? 'First-run password setup for the site admin'
                    : 'Protected management console'}
                </p>
              </div>
            </div>

            {authStatusLoading ? (
              <div className="flex items-center justify-center py-12 text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : (
              <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
                {needsSetup && (
                  <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-blue-100">
                    No admin password is saved yet. Choose a strong password (8+ characters) for{' '}
                    <span className="font-mono font-semibold text-white">{configuredEmail}</span>{' '}
                    to lock and activate the Admin Panel.
                  </div>
                )}

                {authError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200"
                  >
                    {authError}
                  </div>
                )}

                <div>
                  <label htmlFor="admin-email" className="block text-xs font-medium text-slate-300">
                    Admin Email
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      id="admin-email"
                      type="email"
                      autoComplete="username"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      readOnly={needsSetup}
                      required
                      className="w-full rounded-lg border border-slate-700 bg-slate-950/70 py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="admin-password" className="block text-xs font-medium text-slate-300">
                    {needsSetup ? 'Create Admin Password' : 'Password'}
                  </label>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      id="admin-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={needsSetup ? 'new-password' : 'current-password'}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder={needsSetup ? 'Minimum 8 characters' : 'Enter your password'}
                      required
                      className="w-full rounded-lg border border-slate-700 bg-slate-950/70 py-2.5 pl-10 pr-10 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {needsSetup && (
                  <div>
                    <label
                      htmlFor="admin-password-confirm"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Confirm Password
                    </label>
                    <div className="relative mt-1.5">
                      <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        id="admin-password-confirm"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPasswordInput}
                        onChange={(e) => setConfirmPasswordInput(e.target.value)}
                        placeholder="Re-enter password"
                        required
                        className="w-full rounded-lg border border-slate-700 bg-slate-950/70 py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
                >
                  {authSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{needsSetup ? 'Activating Admin...' : 'Verifying...'}</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      <span>{needsSetup ? 'Claim Admin Account' : 'Sign In to Admin Panel'}</span>
                    </>
                  )}
                </button>

                <p className="pt-2 text-center text-[11px] text-slate-400">
                  Server-verified session kept in memory · Primary admin:{' '}
                  <span className="font-mono text-slate-200">{configuredEmail}</span>
                </p>
              </form>
            )}
          </motion.div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // Authenticated Admin Panel Layout
  // =========================================================================
  const navItems: {
    id: AdminTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'messages', label: 'Contact Messages', icon: Inbox, badge: unreadCount },
    { id: 'faqs', label: 'FAQ Manager', icon: HelpCircle, badge: faqs.length },
    { id: 'content', label: 'Site Content', icon: Settings2 },
    { id: 'security', label: 'Security & Account', icon: ShieldCheck },
  ];

  const renderSidebar = (mobile: boolean) => (
    <aside className="flex h-full w-[256px] flex-col bg-[#0f172a] text-slate-200">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-800 px-5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <span className="truncate font-display text-sm font-bold text-white">Admin Panel</span>
        </div>
        {mobile && (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close admin menu"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-1 p-3" aria-label="Admin sections">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                if (mobile) setMobileNavOpen(false);
              }}
              className={`relative flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active ? 'text-white' : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId={mobile ? 'adminActiveMobile' : 'adminActiveDesktop'}
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-lg bg-blue-600"
                />
              )}
              <span className="relative z-10 flex items-center gap-2.5">
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span
                  className={`relative z-10 font-mono text-xs tabular-nums ${
                    active ? 'text-blue-100' : 'text-slate-400'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="space-y-2 border-t border-slate-800 p-3">
        <button
          type="button"
          onClick={() => onBackToSite('home')}
          className="flex w-full items-center gap-2.5 rounded-lg border border-slate-700/80 bg-slate-800/50 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
        >
          <Globe className="h-4 w-4 text-emerald-400" />
          <span>View Public Site</span>
        </button>
        <button
          type="button"
          onClick={onOpenWorkspace}
          className="flex w-full items-center gap-2.5 rounded-lg border border-slate-700/80 bg-slate-800/50 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
        >
          <LayoutDashboard className="h-4 w-4 text-blue-400" />
          <span>Automation Dashboard</span>
        </button>
        <div className="pt-2 px-2">
          <p className="truncate font-mono text-[11px] text-slate-300">
            {adminEmail || configuredEmail}
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-300 hover:text-rose-200"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <div className="hidden lg:flex h-screen sticky top-0 shrink-0">{renderSidebar(false)}</div>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 h-full">{renderSidebar(true)}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 lg:hidden"
              aria-label="Open admin menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-base font-bold text-slate-900">
                {navItems.find((n) => n.id === activeTab)?.label}
              </h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block">
                Signed in as {adminEmail || configuredEmail}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onBackToSite('contact')}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Contact Page
            </button>
            <button
              type="button"
              onClick={() => onBackToSite('faq')}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              FAQ Page
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 p-4 lg:p-6">
          <AnimatePresence>
            {toast && (
              <motion.div
                initial={{ opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{toast}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {dashboardLoading && messages.length === 0 && faqs.length === 0 ? (
            <div className="flex items-center justify-center py-20 text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : (
            <AnimatePresence mode="wait">
              {/* OVERVIEW TAB */}
              {activeTab === 'overview' && (
                <motion.div
                  key="overview"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25, ease: MOTION_EASE }}
                  className="space-y-6"
                >
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Total Inquiries</p>
                      <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                        <AnimatedCounter value={messages.length} />
                      </p>
                      <p className="mt-1 text-xs text-slate-500">From Contact page</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Unread Messages</p>
                      <p className="mt-2 font-mono text-3xl font-semibold text-blue-700 tabular-nums">
                        <AnimatedCounter value={unreadCount} />
                      </p>
                      <p className="mt-1 text-xs text-slate-500">Awaiting admin review</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Published FAQs</p>
                      <p className="mt-2 font-mono text-3xl font-semibold text-emerald-700 tabular-nums">
                        <AnimatedCounter value={publishedFaqsCount} />
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {faqs.length - publishedFaqsCount} in draft
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Primary Contact Email</p>
                      <p className="mt-3 truncate font-mono text-xs font-semibold text-slate-900">
                        {siteSettings.contactEmail}
                      </p>
                      <p className="mt-2 text-xs text-slate-500">{siteSettings.responseSla}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
                      <div className="flex items-center justify-between">
                        <h2 className="font-display text-base font-bold text-slate-900">
                          Recent Contact Submissions
                        </h2>
                        <button
                          type="button"
                          onClick={() => setActiveTab('messages')}
                          className="text-xs font-semibold text-blue-600 hover:text-blue-800"
                        >
                          View all
                        </button>
                      </div>
                      <div className="mt-4 divide-y divide-slate-100">
                        {messages.slice(0, 5).map((msg) => (
                          <button
                            key={msg.id}
                            type="button"
                            onClick={() => {
                              setSelectedMessageId(msg.id);
                              setActiveTab('messages');
                            }}
                            className="flex w-full items-start justify-between gap-4 py-3 text-left hover:bg-slate-50/70 rounded-lg px-2 transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {msg.subject}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-slate-500">
                                {msg.name} · {msg.email}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-xs text-slate-500">
                                {formatRelativeDate(msg.createdAt)}
                              </p>
                              <p
                                className={`mt-0.5 text-[11px] font-semibold capitalize ${
                                  msg.status === 'unread'
                                    ? 'text-blue-700'
                                    : msg.status === 'replied'
                                      ? 'text-emerald-700'
                                      : 'text-slate-500'
                                }`}
                              >
                                {msg.status}
                              </p>
                            </div>
                          </button>
                        ))}
                        {messages.length === 0 && (
                          <p className="py-8 text-center text-sm text-slate-500">
                            No messages submitted yet.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 space-y-4">
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Quick Management Actions
                      </h2>
                      <div className="space-y-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('faqs');
                            openAddFaq();
                          }}
                          className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-4 py-3 text-sm font-medium text-slate-800 hover:border-blue-300 hover:bg-blue-50/40"
                        >
                          <span className="flex items-center gap-2.5">
                            <Plus className="h-4 w-4 text-blue-600" />
                            <span>Add new FAQ entry</span>
                          </span>
                          <span className="text-xs text-slate-400">Live sync</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('content')}
                          className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-4 py-3 text-sm font-medium text-slate-800 hover:border-blue-300 hover:bg-blue-50/40"
                        >
                          <span className="flex items-center gap-2.5">
                            <Settings2 className="h-4 w-4 text-slate-600" />
                            <span>Edit Home & Contact copy</span>
                          </span>
                          <span className="text-xs text-slate-400">Instant</span>
                        </button>
                        <button
                          type="button"
                          onClick={onOpenWorkspace}
                          className="flex w-full items-center justify-between rounded-lg bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-600 transition-colors"
                        >
                          <span className="flex items-center gap-2.5">
                            <LayoutDashboard className="h-4 w-4" />
                            <span>Open Business Automation App</span>
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* CONTACT MESSAGES TAB */}
              {activeTab === 'messages' && (
                <motion.div
                  key="messages"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25, ease: MOTION_EASE }}
                  className="grid grid-cols-1 gap-5 lg:grid-cols-12"
                >
                  <div className="rounded-xl border border-slate-200 bg-white lg:col-span-5">
                    <div className="space-y-3 border-b border-slate-100 p-4">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="search"
                          value={messageQuery}
                          onChange={(e) => setMessageQuery(e.target.value)}
                          placeholder="Search messages..."
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-blue-600 focus:bg-white"
                        />
                      </div>
                      <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                        {(['all', 'unread', 'read', 'replied'] as const).map((status) => (
                          <button
                            key={status}
                            type="button"
                            onClick={() => setMessageFilter(status)}
                            className={`flex-1 rounded-md py-1.5 text-xs font-semibold capitalize transition-colors ${
                              messageFilter === status
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {status}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="max-h-[540px] divide-y divide-slate-100 overflow-y-auto">
                      {filteredMessages.length === 0 ? (
                        <p className="px-4 py-12 text-center text-xs text-slate-500">
                          No matching messages.
                        </p>
                      ) : (
                        filteredMessages.map((msg) => {
                          const active = msg.id === selectedMessageId;
                          return (
                            <button
                              key={msg.id}
                              type="button"
                              onClick={() => setSelectedMessageId(msg.id)}
                              className={`block w-full p-4 text-left transition-colors ${
                                active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-xs font-semibold text-slate-900">
                                  {msg.name}
                                </span>
                                <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                                  {formatRelativeDate(msg.createdAt)}
                                </span>
                              </div>
                              <p className="mt-1 truncate text-xs font-medium text-slate-800">
                                {msg.subject}
                              </p>
                              <p className="mt-1 truncate text-[11px] text-slate-500">
                                {msg.status.toUpperCase()} · {msg.email}
                              </p>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
                    {!selectedMessage ? (
                      <div className="flex h-64 items-center justify-center text-sm text-slate-500">
                        Select a message to read details.
                      </div>
                    ) : (
                      <div className="space-y-5">
                        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                          <div>
                            <p className="text-xs font-medium text-slate-500">
                              Status: <span className="capitalize text-slate-900">{selectedMessage.status}</span>
                              <span className="mx-1.5">·</span>
                              {new Date(selectedMessage.createdAt).toLocaleString()}
                            </p>
                            <h2 className="mt-1 font-display text-xl font-bold text-slate-900">
                              {selectedMessage.subject}
                            </h2>
                            <p className="mt-1 text-sm text-slate-600">
                              From <span className="font-semibold text-slate-900">{selectedMessage.name}</span>{' '}
                              &lt;{selectedMessage.email}&gt;
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={`mailto:${encodeURIComponent(selectedMessage.email)}?subject=${encodeURIComponent(`Re: ${selectedMessage.subject}`)}`}
                              onClick={() => handleUpdateMessageStatus(selectedMessage.id, 'replied')}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                            >
                              <Mail className="h-3.5 w-3.5" />
                              <span>Reply via Email</span>
                            </a>
                            {confirmDeleteMsgId === selectedMessage.id ? (
                              <button
                                type="button"
                                onClick={() => handleDeleteMessage(selectedMessage.id)}
                                className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                              >
                                Confirm Delete
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMsgId(selectedMessage.id)}
                                className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                                aria-label="Delete message"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="rounded-xl bg-slate-50 p-5 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">
                          {selectedMessage.message}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2">
                          <span className="text-xs text-slate-500 mr-1">Set status:</span>
                          {(['unread', 'read', 'replied'] as const).map((status) => (
                            <button
                              key={status}
                              type="button"
                              onClick={() => handleUpdateMessageStatus(selectedMessage.id, status)}
                              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                                selectedMessage.status === status
                                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {status}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}

              {/* FAQ MANAGER TAB */}
              {activeTab === 'faqs' && (
                <motion.div
                  key="faqs"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25, ease: MOTION_EASE }}
                  className="space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-900">
                        Manage Live FAQ Entries
                      </h2>
                      <p className="text-xs text-slate-500">
                        Published items appear immediately on the public FAQ page.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openAddFaq}
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Add FAQ</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    {faqs.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-start"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-slate-500">
                            {item.category}
                            <span className="mx-1.5">·</span>
                            <span className={item.published ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                              {item.published ? 'Published' : 'Draft'}
                            </span>
                            <span className="mx-1.5">·</span>
                            <span className="tabular-nums">Updated {item.updatedAt}</span>
                          </p>
                          <h3 className="mt-1 font-display text-base font-semibold text-slate-900">
                            {item.question}
                          </h3>
                          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                            {item.answer}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleFaqPublish(item)}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {item.published ? 'Unpublish' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditFaq(item)}
                            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                            aria-label="Edit FAQ"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          {confirmDeleteFaqId === item.id ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteFaq(item.id)}
                              className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
                            >
                              Delete
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteFaqId(item.id)}
                              className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                              aria-label="Delete FAQ"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* SITE CONTENT TAB */}
              {activeTab === 'content' && (
                <motion.div
                  key="content"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25, ease: MOTION_EASE }}
                >
                  <form
                    onSubmit={handleSaveSiteSettings}
                    className="max-w-3xl space-y-5 rounded-xl border border-slate-200 bg-white p-6"
                  >
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-900">
                        Public Site Content & Contact Details
                      </h2>
                      <p className="text-xs text-slate-500">
                        Changes sync immediately to Home, Contact, and FAQ pages.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Brand Name
                        </label>
                        <input
                          type="text"
                          value={siteSettings.brandName}
                          onChange={(e) =>
                            setSiteSettings((s) => ({ ...s, brandName: e.target.value }))
                          }
                          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Official Contact Email
                        </label>
                        <input
                          type="email"
                          value={siteSettings.contactEmail}
                          onChange={(e) =>
                            setSiteSettings((s) => ({ ...s, contactEmail: e.target.value }))
                          }
                          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm outline-none focus:border-blue-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Home Hero Headline
                      </label>
                      <input
                        type="text"
                        value={siteSettings.heroTitle}
                        onChange={(e) =>
                          setSiteSettings((s) => ({ ...s, heroTitle: e.target.value }))
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Home Hero Subheadline
                      </label>
                      <textarea
                        rows={3}
                        value={siteSettings.heroSubtitle}
                        onChange={(e) =>
                          setSiteSettings((s) => ({ ...s, heroSubtitle: e.target.value }))
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Support Hours
                        </label>
                        <input
                          type="text"
                          value={siteSettings.supportHours}
                          onChange={(e) =>
                            setSiteSettings((s) => ({ ...s, supportHours: e.target.value }))
                          }
                          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Response SLA
                        </label>
                        <input
                          type="text"
                          value={siteSettings.responseSla}
                          onChange={(e) =>
                            setSiteSettings((s) => ({ ...s, responseSla: e.target.value }))
                          }
                          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Location / Mode
                        </label>
                        <input
                          type="text"
                          value={siteSettings.locationLabel}
                          onChange={(e) =>
                            setSiteSettings((s) => ({ ...s, locationLabel: e.target.value }))
                          }
                          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
                        />
                      </div>
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={settingsSaving}
                        className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                      >
                        {settingsSaving ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Check className="h-4 w-4" />
                        )}
                        <span>Save Site Content</span>
                      </button>
                    </div>
                  </form>
                </motion.div>
              )}

              {/* SECURITY TAB */}
              {activeTab === 'security' && (
                <motion.div
                  key="security"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25, ease: MOTION_EASE }}
                  className="max-w-xl space-y-6"
                >
                  <div className="rounded-xl border border-slate-200 bg-white p-6">
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Admin Account Details
                    </h2>
                    <dl className="mt-4 space-y-3 text-sm">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                        <dt className="text-slate-500">Admin Email</dt>
                        <dd className="font-mono font-medium text-slate-900">
                          {adminEmail || configuredEmail}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                        <dt className="text-slate-500">Credential Source</dt>
                        <dd className="text-xs font-semibold text-emerald-700">
                          {managedByEnv ? 'Server Environment (ADMIN_PASSWORD)' : 'Salted scrypt Hash'}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between">
                        <dt className="text-slate-500">Session Storage</dt>
                        <dd className="text-xs text-slate-700">Signed Bearer token (in memory)</dd>
                      </div>
                    </dl>
                  </div>

                  {!managedByEnv && (
                    <form
                      onSubmit={handleChangePassword}
                      className="space-y-4 rounded-xl border border-slate-200 bg-white p-6"
                    >
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Change Admin Password
                      </h2>
                      {pwFeedback && (
                        <div
                          className={`rounded-lg px-3.5 py-2.5 text-xs font-medium ${
                            pwFeedback.type === 'success'
                              ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border border-rose-200 bg-rose-50 text-rose-700'
                          }`}
                        >
                          {pwFeedback.text}
                        </div>
                      )}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Current Password
                        </label>
                        <input
                          type="password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          required
                          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          New Password (8+ characters)
                        </label>
                        <input
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          required
                          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Confirm New Password
                        </label>
                        <input
                          type="password"
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          required
                          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={pwSaving}
                        className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-60"
                      >
                        {pwSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        <span>Update Password</span>
                      </button>
                    </form>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </main>
      </div>

      {/* Add / Edit FAQ Modal */}
      <AnimatePresence>
        {faqModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setFaqModalOpen(false)}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            />
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.2, ease: MOTION_EASE }}
              onSubmit={handleSaveFaq}
              className="relative z-10 w-full max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {editingFaq ? 'Edit FAQ Entry' : 'Add FAQ Entry'}
                </h2>
                <button
                  type="button"
                  onClick={() => setFaqModalOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Category</label>
                <select
                  value={faqCategory}
                  onChange={(e) => setFaqCategory(e.target.value as FaqCategory)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
                >
                  {FAQ_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Question</label>
                <input
                  type="text"
                  value={faqQuestion}
                  onChange={(e) => setFaqQuestion(e.target.value)}
                  required
                  minLength={5}
                  placeholder="Enter a clear customer question..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Answer</label>
                <textarea
                  rows={4}
                  value={faqAnswer}
                  onChange={(e) => setFaqAnswer(e.target.value)}
                  required
                  minLength={10}
                  placeholder="Write a helpful, clear answer..."
                  className="mt-1.5 w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={faqPublished}
                  onChange={(e) => setFaqPublished(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>Publish immediately on public FAQ page</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFaqModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={faqSaving}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {faqSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingFaq ? 'Save Changes' : 'Publish FAQ'}</span>
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
