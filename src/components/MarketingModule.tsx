import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarRange,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { SocialPlatform, SocialPost } from '../types';

interface MarketingModuleProps {
  organizationName: string;
  posts: SocialPost[];
  onAddPost: (post: SocialPost) => void;
  onBulkAddPosts?: (posts: SocialPost[], campaignTitle?: string) => void;
  onUpdatePostStatus: (id: string, status: SocialPost['status']) => void;
  onDeletePost: (id: string) => void;
}

interface CampaignDraftPost {
  id: string;
  dayOffset: number;
  scheduledDate: string;
  scheduledTime: string;
  platform: SocialPlatform;
  pillar: string;
  headline: string;
  caption: string;
  hashtags: string[];
}

interface CampaignDraft {
  campaignTitle: string;
  strategySummary: string;
  posts: CampaignDraftPost[];
}

const PLATFORMS: SocialPlatform[] = ['LinkedIn', 'Facebook', 'Instagram'];

const PLATFORM_STYLE: Record<SocialPlatform, { text: string; border: string; bg: string }> = {
  LinkedIn: { text: 'text-blue-700', border: 'border-blue-200', bg: 'bg-blue-50/50' },
  Facebook: { text: 'text-indigo-700', border: 'border-indigo-200', bg: 'bg-indigo-50/50' },
  Instagram: { text: 'text-rose-700', border: 'border-rose-200', bg: 'bg-rose-50/50' },
};

const SAMPLE_TOPICS = [
  'How automated SMS reminders cut client no-shows by 30%',
  '3 reasons to replace scattered business tools with one platform',
  'Sending automatic PDF invoices immediately after closing a deal',
];

const SAMPLE_CAMPAIGN_PROMPTS = [
  'All-in-one Business Automation Software for small agencies that replaces separate CRM, WhatsApp inbox, appointment scheduler, and invoicing tools starting at $79/mo with a 14-day free trial.',
  'Automated SMS and WhatsApp appointment reminder suite for dental and wellness clinics that cuts no-shows by 30% without extra front-desk calls.',
  'Done-for-you monthly social media and lead follow-up system built for local home service companies wanting predictable booked quotes.',
];

function addDaysIso(baseIso: string, offsetDays: number): string {
  const parts = baseIso.split('-').map(Number);
  const d =
    parts.length === 3 && parts.every((n) => Number.isFinite(n))
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getNextNDays(count: number): { iso: string; dayLabel: string; dateNum: string; monthShort: string }[] {
  const days: { iso: string; dayLabel: string; dateNum: string; monthShort: string }[] = [];
  for (let i = 0; i < count; i += 1) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    days.push({
      iso: `${y}-${m}-${day}`,
      dayLabel: d.toLocaleDateString('en-US', { weekday: 'short' }),
      dateNum: String(d.getDate()),
      monthShort: d.toLocaleDateString('en-US', { month: 'short' }),
    });
  }
  return days;
}

export const MarketingModule: React.FC<MarketingModuleProps> = ({
  organizationName,
  posts,
  onAddPost,
  onBulkAddPosts,
  onUpdatePostStatus,
  onDeletePost,
}) => {
  const [generatorMode, setGeneratorMode] = useState<'single' | 'campaign'>('campaign');
  const [calendarRange, setCalendarRange] = useState<7 | 30>(7);
  const [scheduleNotice, setScheduleNotice] = useState<string | null>(null);

  // Single post generator state
  const [topic, setTopic] = useState('');
  const [platform, setPlatform] = useState<SocialPlatform>('LinkedIn');
  const [tone, setTone] = useState('Authoritative & Helpful');
  const [callToAction, setCallToAction] = useState('Start your 14-day free trial');
  const [isGenerating, setIsGenerating] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const [draft, setDraft] = useState<{
    headline: string;
    caption: string;
    hashtags: string[];
    bestTime: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [scheduleDate, setScheduleDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [scheduleTime, setScheduleTime] = useState('09:30 AM');
  const [platformFilter, setPlatformFilter] = useState<'All' | SocialPlatform>('All');

  // 30-Day AI Campaign Calendar Generator state
  const [productDescription, setProductDescription] = useState('');
  const [campaignPlatforms, setCampaignPlatforms] = useState<SocialPlatform[]>([
    'LinkedIn',
    'Facebook',
    'Instagram',
  ]);
  const [campaignGoal, setCampaignGoal] = useState('Trial Conversions');
  const [campaignTone, setCampaignTone] = useState('Authoritative & Helpful');
  const [campaignStartDate, setCampaignStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [isGeneratingCampaign, setIsGeneratingCampaign] = useState(false);
  const [campaignError, setCampaignError] = useState<string | null>(null);
  const [campaignDraft, setCampaignDraft] = useState<CampaignDraft | null>(null);
  const [weekTab, setWeekTab] = useState<'all' | 1 | 2 | 3 | 4>('all');

  const calendarDays = useMemo(() => getNextNDays(calendarRange), [calendarRange]);

  const filteredPosts = useMemo(() => {
    return posts
      .filter((p) => platformFilter === 'All' || p.platform === platformFilter)
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  }, [posts, platformFilter]);

  const visibleCampaignPosts = useMemo(() => {
    if (!campaignDraft) return [];
    if (weekTab === 'all') return campaignDraft.posts;
    const minDay = (weekTab - 1) * 7 + 1;
    const maxDay = weekTab === 4 ? 30 : weekTab * 7;
    return campaignDraft.posts.filter((p) => p.dayOffset >= minDay && p.dayOffset <= maxDay);
  }, [campaignDraft, weekTab]);

  const campaignPlatformBreakdown = useMemo(() => {
    if (!campaignDraft) return [];
    return PLATFORMS.map((p) => ({
      platform: p,
      count: campaignDraft.posts.filter((post) => post.platform === p).length,
    })).filter((entry) => entry.count > 0);
  }, [campaignDraft]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setIsGenerating(true);
    setApiError(null);

    try {
      const response = await fetch('/api/ai/social-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic.trim(),
          platform,
          tone,
          organizationName,
          callToAction,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Server error (${response.status})`);
      }

      setDraft({
        headline: data.headline,
        caption: data.caption,
        hashtags: Array.isArray(data.hashtags) ? data.hashtags : [],
        bestTime: data.bestTime || 'Tue 9:30 AM',
      });
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to generate social content.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyDraft = async () => {
    if (!draft) return;
    const text = `${draft.caption}\n\n${draft.hashtags.join(' ')}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleScheduleDraft = () => {
    if (!draft) return;
    onAddPost({
      id: `post-${Date.now()}`,
      headline: draft.headline,
      platform,
      caption: draft.caption,
      hashtags: draft.hashtags,
      scheduledDate: scheduleDate,
      scheduledTime: scheduleTime,
      status: 'Scheduled',
      aiGenerated: true,
    });
    setDraft(null);
    setTopic('');
    setScheduleNotice(`Scheduled "${draft.headline}" on ${platform} for ${scheduleDate}.`);
    setTimeout(() => setScheduleNotice(null), 3500);
  };

  const handleToggleCampaignPlatform = (target: SocialPlatform) => {
    setCampaignPlatforms((prev) => {
      if (prev.includes(target)) {
        return prev.length <= 1 ? prev : prev.filter((p) => p !== target);
      }
      return [...prev, target];
    });
  };

  const requestCampaign = async () => {
    if (!productDescription.trim()) return;
    setIsGeneratingCampaign(true);
    setCampaignError(null);
    try {
      const response = await fetch('/api/ai/social-campaign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productDescription: productDescription.trim(),
          platforms: campaignPlatforms,
          goal: campaignGoal,
          tone: campaignTone,
          days: 30,
          organizationName,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Server error (${response.status})`);
      }

      const rawPosts = Array.isArray(data.posts) ? data.posts : [];
      const mapped: CampaignDraftPost[] = rawPosts.map(
        (
          item: {
            dayOffset: number;
            platform: SocialPlatform;
            pillar?: string;
            headline: string;
            caption: string;
            hashtags: string[];
            scheduledTime: string;
          },
          idx: number
        ) => {
          const offset = Math.max(1, Number(item.dayOffset) || idx + 1);
          return {
            id: `camp-${Date.now()}-${idx}`,
            dayOffset: offset,
            scheduledDate: addDaysIso(campaignStartDate, offset - 1),
            scheduledTime: item.scheduledTime || '09:30 AM',
            platform: PLATFORMS.includes(item.platform) ? item.platform : 'LinkedIn',
            pillar: item.pillar || 'Campaign',
            headline: item.headline || `Day ${offset} Post`,
            caption: item.caption || '',
            hashtags: Array.isArray(item.hashtags) ? item.hashtags : [],
          };
        }
      );

      setCampaignDraft({
        campaignTitle: data.campaignTitle || '30-Day Multi-Platform Campaign',
        strategySummary: data.strategySummary || '',
        posts: mapped.sort((a, b) => a.dayOffset - b.dayOffset),
      });
      setWeekTab('all');
    } catch (err) {
      setCampaignError(
        err instanceof Error ? err.message : 'Unable to generate 30-day campaign calendar.'
      );
    } finally {
      setIsGeneratingCampaign(false);
    }
  };

  const handleGenerateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    await requestCampaign();
  };

  const handleRemoveDraftPost = (postId: string) => {
    setCampaignDraft((prev) =>
      prev ? { ...prev, posts: prev.posts.filter((p) => p.id !== postId) } : null
    );
  };

  const handleScheduleEntireCampaign = () => {
    if (!campaignDraft || campaignDraft.posts.length === 0) return;
    const toSchedule: SocialPost[] = campaignDraft.posts.map((p, idx) => ({
      id: `post-camp-${Date.now()}-${idx}`,
      headline: p.headline,
      platform: p.platform,
      caption: p.caption,
      hashtags: p.hashtags,
      scheduledDate: p.scheduledDate,
      scheduledTime: p.scheduledTime,
      status: 'Scheduled',
      aiGenerated: true,
    }));

    if (onBulkAddPosts) {
      onBulkAddPosts(toSchedule, campaignDraft.campaignTitle);
    } else {
      toSchedule.forEach((post) => onAddPost(post));
    }

    setScheduleNotice(
      `Scheduled ${toSchedule.length} posts from "${campaignDraft.campaignTitle}" across your 30-day calendar.`
    );
    setCalendarRange(30);
    setCampaignDraft(null);
    setTimeout(() => setScheduleNotice(null), 5000);
  };

  return (
    <div className="space-y-6">
      {/* Generator Mode Toggle */}
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setGeneratorMode('campaign')}
            className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              generatorMode === 'campaign'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarRange className="h-3.5 w-3.5 text-blue-600" />
            30-Day Campaign Generator
          </button>
          <button
            type="button"
            onClick={() => setGeneratorMode('single')}
            className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              generatorMode === 'single'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Single Post Draft
          </button>
        </div>

        <p className="text-xs text-slate-500">
          Powered by Gemini 2.5 Flash · Multi-platform scheduling
        </p>
      </div>

      {scheduleNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{scheduleNotice}</span>
        </div>
      )}

      {/* 30-DAY AI CAMPAIGN CALENDAR GENERATOR */}
      {generatorMode === 'campaign' && (
        <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <form
            onSubmit={handleGenerateCampaign}
            className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-5 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                30-Day Campaign Calendar
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Describe your product once — Gemini drafts a full month of platform-tailored posts with hashtags and send times.
              </p>
            </div>

            <div>
              <label
                htmlFor="campaign-product-desc"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Product / Offer Description
              </label>
              <textarea
                id="campaign-product-desc"
                required
                rows={4}
                value={productDescription}
                onChange={(e) => setProductDescription(e.target.value)}
                placeholder="Describe who you serve, the problem you solve, key features, pricing, and desired call to action..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
              <div className="mt-2 space-y-1.5">
                <p className="text-[11px] font-medium text-slate-500">Quick sample prompts:</p>
                {SAMPLE_CAMPAIGN_PROMPTS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setProductDescription(sample)}
                    className="block w-full truncate rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-[11px] text-slate-600 transition-colors hover:border-blue-300 hover:text-blue-700"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Target Platforms
              </label>
              <div className="grid grid-cols-3 gap-2">
                {PLATFORMS.map((p) => {
                  const active = campaignPlatforms.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => handleToggleCampaignPlatform(p)}
                      aria-pressed={active}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Goal</label>
                <select
                  value={campaignGoal}
                  onChange={(e) => setCampaignGoal(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs focus:border-blue-500 focus:outline-none"
                >
                  <option>Trial Conversions</option>
                  <option>Lead Generation</option>
                  <option>Product Launch</option>
                  <option>Brand Awareness</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Tone</label>
                <select
                  value={campaignTone}
                  onChange={(e) => setCampaignTone(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs focus:border-blue-500 focus:outline-none"
                >
                  <option>Authoritative & Helpful</option>
                  <option>Conversational</option>
                  <option>Direct & Practical</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Start Date</label>
                <input
                  type="date"
                  value={campaignStartDate}
                  onChange={(e) => setCampaignStartDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            {campaignError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{campaignError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isGeneratingCampaign || !productDescription.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
            >
              {isGeneratingCampaign ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Drafting 30-Day Campaign...
                </>
              ) : (
                <>
                  <CalendarRange className="h-4 w-4" />
                  Generate 30-Day Campaign Calendar
                </>
              )}
            </button>
          </form>

          {/* Generated 30-Day Campaign Preview */}
          <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 xl:col-span-7">
            {!campaignDraft ? (
              <div className="flex h-full min-h-[380px] flex-col items-center justify-center text-center">
                <CalendarRange className="mb-3 h-9 w-9 text-blue-600" />
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Your 30-day multi-platform plan appears here
                </h3>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                  Gemini structures a 4-week arc across your selected channels — from pain-point awareness in Week 1 to conversion offers in Week 4. Review or trim individual posts before scheduling all 30 in one click.
                </p>
              </div>
            ) : (
              <div className="flex h-full flex-col space-y-4">
                <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600">
                      AI Campaign Draft · {campaignDraft.posts.length} posts
                    </p>
                    <h3 className="mt-0.5 font-display text-base font-bold text-slate-900">
                      {campaignDraft.campaignTitle}
                    </h3>
                    {campaignDraft.strategySummary && (
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {campaignDraft.strategySummary}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 font-mono tabular-nums">
                      {campaignPlatformBreakdown.map((entry) => (
                        <span key={entry.platform}>
                          <strong className={PLATFORM_STYLE[entry.platform].text}>
                            {entry.platform}:
                          </strong>{' '}
                          {entry.count}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={isGeneratingCampaign}
                      onClick={requestCampaign}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Regenerate
                    </button>
                    <button
                      type="button"
                      disabled={campaignDraft.posts.length === 0}
                      onClick={handleScheduleEntireCampaign}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      Schedule All {campaignDraft.posts.length} Posts
                    </button>
                  </div>
                </div>

                {/* Week filter tabs */}
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit">
                  {(
                    [
                      { id: 'all', label: `All (${campaignDraft.posts.length})` },
                      { id: 1, label: 'Week 1' },
                      { id: 2, label: 'Week 2' },
                      { id: 3, label: 'Week 3' },
                      { id: 4, label: 'Week 4' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={String(tab.id)}
                      type="button"
                      onClick={() => setWeekTab(tab.id)}
                      className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                        weekTab === tab.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Draft Posts List */}
                <div className="max-h-[430px] space-y-2.5 overflow-y-auto pr-1">
                  {visibleCampaignPosts.map((post) => {
                    const style = PLATFORM_STYLE[post.platform] ?? PLATFORM_STYLE.LinkedIn;
                    return (
                      <div
                        key={post.id}
                        className={`rounded-lg border ${style.border} ${style.bg} p-3.5`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="font-mono font-bold text-slate-900 tabular-nums">
                              Day {post.dayOffset}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono text-slate-600 tabular-nums">
                              {post.scheduledDate} at {post.scheduledTime}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className={`font-semibold ${style.text}`}>{post.platform}</span>
                            <span className="text-slate-400">·</span>
                            <span className="font-medium text-slate-600">{post.pillar}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveDraftPost(post.id)}
                            className="rounded p-1 text-slate-400 hover:bg-white hover:text-red-600"
                            aria-label={`Remove Day ${post.dayOffset} post`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="mt-1 font-display text-xs font-bold text-slate-900">
                          {post.headline}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">{post.caption}</p>
                        {post.hashtags.length > 0 && (
                          <p className="mt-1.5 text-[11px] font-medium text-blue-700">
                            {post.hashtags.join('  ')}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* SINGLE POST AI CONTENT GENERATOR */}
      {generatorMode === 'single' && (
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <form
          onSubmit={handleGenerate}
          className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-5 space-y-4"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              AI Content Generator
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Powered by Gemini 2.5 Flash — draft ready-to-publish captions and hashtags
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Platform</label>
            <div className="grid grid-cols-3 gap-2">
              {PLATFORMS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPlatform(p)}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    platform === p
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="social-topic" className="mb-1.5 block text-xs font-medium text-slate-700">
              Post Topic
            </label>
            <textarea
              id="social-topic"
              required
              rows={3}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., How automatic invoice reminders improve cash flow for service agencies"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SAMPLE_TOPICS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTopic(t)}
                  className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600 hover:border-blue-300 hover:text-blue-700"
                >
                  {t.slice(0, 38)}...
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Tone</label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
              >
                <option>Authoritative & Helpful</option>
                <option>Conversational</option>
                <option>Direct & Practical</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Call to Action</label>
              <input
                type="text"
                value={callToAction}
                onChange={(e) => setCallToAction(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {apiError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{apiError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isGenerating || !topic.trim()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating with Gemini AI...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Generate {platform} Post
              </>
            )}
          </button>
        </form>

        {/* Generated Preview & Schedule */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 xl:col-span-7">
          {!draft ? (
            <div className="flex h-full min-h-[300px] flex-col items-center justify-center text-center">
              <Sparkles className="mb-3 h-8 w-8 text-blue-600" />
              <h3 className="font-display text-base font-semibold text-slate-900">
                Your generated post preview appears here
              </h3>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Enter any business topic, select Facebook, LinkedIn, or Instagram, and Gemini AI will craft a caption, hashtags, and recommended posting window.
              </p>
            </div>
          ) : (
            <div className="flex h-full flex-col justify-between space-y-5">
              <div>
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <p className="text-xs font-medium text-blue-700">
                      {platform} Draft · Best window: {draft.bestTime}
                    </p>
                    <h3 className="mt-0.5 font-display text-base font-bold text-slate-900">
                      {draft.headline}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyDraft}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>

                <textarea
                  rows={6}
                  value={draft.caption}
                  onChange={(e) => setDraft({ ...draft, caption: e.target.value })}
                  className="mt-4 w-full rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
                />

                <p className="mt-3 text-xs font-medium text-blue-700">
                  {draft.hashtags.join('  ')}
                </p>
              </div>

              <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Schedule Date
                    </label>
                    <input
                      type="date"
                      value={scheduleDate}
                      onChange={(e) => setScheduleDate(e.target.value)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Time
                    </label>
                    <select
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                    >
                      <option>09:00 AM</option>
                      <option>09:30 AM</option>
                      <option>11:00 AM</option>
                      <option>02:15 PM</option>
                      <option>04:30 PM</option>
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleScheduleDraft}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  Add to Content Calendar
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
      )}

      {/* Visual Content Calendar (7 Days / 30 Days) */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center mb-5">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Visual Content Calendar (Next {calendarRange} Days)
            </h2>
            <p className="text-xs text-slate-500">
              Upcoming automated posts across your connected social profiles
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {([7, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setCalendarRange(days)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                    calendarRange === days
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {days} Days
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(['All', ...PLATFORMS] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPlatformFilter(p)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                    platformFilter === p
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {calendarDays.map((day) => {
            const dayPosts = filteredPosts.filter((p) => p.scheduledDate === day.iso);
            return (
              <div
                key={day.iso}
                className="min-h-[120px] rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 flex flex-col"
              >
                <div className="flex items-baseline justify-between border-b border-slate-200/70 pb-1.5 mb-2">
                  <span className="text-[11px] font-medium text-slate-500">
                    {calendarRange === 30 ? `${day.monthShort} ${day.dayLabel}` : day.dayLabel}
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {day.dateNum}
                  </span>
                </div>
                <div className="space-y-1.5 flex-1">
                  {dayPosts.length === 0 ? (
                    <p className="text-[11px] text-slate-400">Open slot</p>
                  ) : (
                    dayPosts.map((p) => {
                      const style = PLATFORM_STYLE[p.platform] ?? PLATFORM_STYLE.LinkedIn;
                      return (
                        <div
                          key={p.id}
                          className={`rounded border ${style.border} bg-white p-2 text-[11px]`}
                        >
                          <p className={`font-semibold ${style.text}`}>{p.platform}</p>
                          <p className="line-clamp-2 text-slate-700 mt-0.5">{p.headline}</p>
                          <p className="text-[10px] text-slate-400 mt-1">{p.scheduledTime}</p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Post Scheduler Queue Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-100 px-6 py-4 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Post Scheduler Queue
          </h2>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {filteredPosts.length} posts
          </span>
        </div>

        {filteredPosts.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-slate-500">
            No scheduled posts yet. Use the Gemini AI generator above to create your first post.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredPosts.map((post) => (
              <div
                key={post.id}
                className="flex flex-col justify-between gap-4 px-6 py-4 lg:flex-row lg:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-900">{post.platform}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {post.scheduledDate} at {post.scheduledTime}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        post.status === 'Published'
                          ? 'font-medium text-emerald-700'
                          : 'font-medium text-blue-700'
                      }
                    >
                      {post.status}
                    </span>
                    {post.aiGenerated && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-500">AI Generated</span>
                      </>
                    )}
                  </div>
                  <h3 className="mt-1 font-display text-sm font-semibold text-slate-900">
                    {post.headline}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">{post.caption}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {post.status !== 'Published' ? (
                    <button
                      type="button"
                      onClick={() => onUpdatePostStatus(post.id, 'Published')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                    >
                      <Send className="h-3 w-3" />
                      Publish Now
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 px-2">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Live
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeletePost(post.id)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                    aria-label="Delete post"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
