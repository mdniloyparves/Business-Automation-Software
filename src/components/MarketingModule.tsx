import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { SocialPlatform, SocialPost } from '../types';

interface MarketingModuleProps {
  organizationName: string;
  posts: SocialPost[];
  onAddPost: (post: SocialPost) => void;
  onUpdatePostStatus: (id: string, status: SocialPost['status']) => void;
  onDeletePost: (id: string) => void;
}

const PLATFORMS: SocialPlatform[] = ['LinkedIn', 'Facebook', 'Instagram'];

const SAMPLE_TOPICS = [
  'How automated SMS reminders cut client no-shows by 30%',
  '3 reasons to replace scattered business tools with one platform',
  'Sending automatic PDF invoices immediately after closing a deal',
];

function getNextSevenDays(): { iso: string; dayLabel: string; dateNum: string }[] {
  const days: { iso: string; dayLabel: string; dateNum: string }[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    days.push({
      iso: d.toISOString().split('T')[0],
      dayLabel: d.toLocaleDateString('en-US', { weekday: 'short' }),
      dateNum: String(d.getDate()),
    });
  }
  return days;
}

export const MarketingModule: React.FC<MarketingModuleProps> = ({
  organizationName,
  posts,
  onAddPost,
  onUpdatePostStatus,
  onDeletePost,
}) => {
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

  const sevenDays = useMemo(() => getNextSevenDays(), []);

  const filteredPosts = useMemo(() => {
    return posts
      .filter((p) => platformFilter === 'All' || p.platform === platformFilter)
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  }, [posts, platformFilter]);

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
  };

  return (
    <div className="space-y-6">
      {/* AI Content Generator */}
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

      {/* Visual 7-Day Content Calendar Strip */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center mb-5">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Visual Content Calendar (Next 7 Days)
            </h2>
            <p className="text-xs text-slate-500">Upcoming automated posts across your connected social profiles</p>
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

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {sevenDays.map((day) => {
            const dayPosts = filteredPosts.filter((p) => p.scheduledDate === day.iso);
            return (
              <div
                key={day.iso}
                className="min-h-[126px] rounded-lg border border-slate-200 bg-slate-50/60 p-3 flex flex-col"
              >
                <div className="flex items-baseline justify-between border-b border-slate-200/70 pb-1.5 mb-2">
                  <span className="text-[11px] font-medium text-slate-500">{day.dayLabel}</span>
                  <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {day.dateNum}
                  </span>
                </div>
                <div className="space-y-1.5 flex-1">
                  {dayPosts.length === 0 ? (
                    <p className="text-[11px] text-slate-400">Open slot</p>
                  ) : (
                    dayPosts.map((p) => (
                      <div
                        key={p.id}
                        className="rounded border border-blue-200 bg-white p-2 text-[11px]"
                      >
                        <p className="font-semibold text-blue-700">{p.platform}</p>
                        <p className="line-clamp-2 text-slate-700 mt-0.5">{p.headline}</p>
                        <p className="text-[10px] text-slate-400 mt-1">{p.scheduledTime}</p>
                      </div>
                    ))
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
