import React, { useEffect, useRef, useState } from 'react';
import {
  animate,
  motion,
  useInView,
} from 'framer-motion';
import {
  CalendarCheck2,
  GitBranch,
  Inbox,
  ReceiptText,
  Sparkles,
  TrendingUp,
} from 'lucide-react';

export const MOTION_EASE = [0.16, 1, 0.3, 1] as const;

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  className = '',
  delay = 0,
  y = 22,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.55, delay, ease: MOTION_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface StaggerContainerProps {
  children: React.ReactNode;
  className?: string;
  delayChildren?: number;
  stagger?: number;
}

export const StaggerContainer: React.FC<StaggerContainerProps> = ({
  children,
  className = '',
  delayChildren = 0.04,
  stagger = 0.07,
}) => {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.1 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            delayChildren,
            staggerChildren: stagger,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export const StaggerItem: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <motion.div
    variants={{
      hidden: { opacity: 0, y: 18 },
      visible: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.48, ease: MOTION_EASE },
      },
    }}
    className={className}
  >
    {children}
  </motion.div>
);

interface AnimatedCounterProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  className?: string;
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  duration = 1.25,
  className = '',
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });
  const [display, setDisplay] = useState(value.toFixed(decimals));

  useEffect(() => {
    if (!inView) return;
    const controls = animate(0, value, {
      duration,
      ease: MOTION_EASE,
      onUpdate: (latest) => {
        setDisplay(latest.toFixed(decimals));
      },
    });
    return () => controls.stop();
  }, [decimals, duration, inView, value]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {prefix}
      {display}
      {suffix}
    </span>
  );
};

/**
 * Ambient animated geometric backdrop (compositor-only transforms & opacity).
 */
export const AmbientMotionBackdrop: React.FC<{ tone?: 'light' | 'dark'; className?: string }> = ({
  tone = 'light',
  className = '',
}) => {
  const isDark = tone === 'dark';
  return (
    <div
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      aria-hidden="true"
    >
      {/* Subtle architectural dot matrix */}
      <div
        className={`absolute inset-0 ${
          isDark ? 'opacity-[0.18]' : 'opacity-[0.45]'
        }`}
        style={{
          backgroundImage: isDark
            ? 'radial-gradient(rgba(148,163,184,0.45) 1px, transparent 1px)'
            : 'radial-gradient(rgba(148,163,184,0.5) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />

      {/* Slowly drifting gradient fields */}
      <motion.div
        animate={{
          x: [0, 32, -16, 0],
          y: [0, -24, 18, 0],
          scale: [1, 1.08, 0.96, 1],
        }}
        transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
        className={`absolute -top-24 -right-24 h-[420px] w-[420px] rounded-full blur-3xl ${
          isDark ? 'bg-blue-600/20' : 'bg-blue-500/12'
        }`}
      />
      <motion.div
        animate={{
          x: [0, -28, 20, 0],
          y: [0, 22, -18, 0],
          scale: [1, 0.94, 1.06, 1],
        }}
        transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
        className={`absolute -bottom-28 -left-24 h-[380px] w-[380px] rounded-full blur-3xl ${
          isDark ? 'bg-emerald-500/15' : 'bg-emerald-500/10'
        }`}
      />

      {/* Rotating geometric hairline rings */}
      <motion.svg
        viewBox="0 0 400 400"
        className={`absolute -right-24 top-1/2 hidden h-[520px] w-[520px] -translate-y-1/2 lg:block ${
          isDark ? 'opacity-[0.14]' : 'opacity-[0.16]'
        }`}
        animate={{ rotate: 360 }}
        transition={{ duration: 60, repeat: Infinity, ease: 'linear' }}
      >
        <circle
          cx="200"
          cy="200"
          r="150"
          fill="none"
          stroke={isDark ? '#60a5fa' : '#2563eb'}
          strokeWidth="1"
          strokeDasharray="6 10"
        />
        <circle
          cx="200"
          cy="200"
          r="185"
          fill="none"
          stroke={isDark ? '#34d399' : '#0f172a'}
          strokeWidth="0.75"
          strokeDasharray="3 14"
        />
      </motion.svg>
    </div>
  );
};

/**
 * Interactive Hero Motion Graphics Stage illustrating live business automation flow.
 */
export const HeroMotionStage: React.FC = () => {
  const [activeStage, setActiveStage] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setActiveStage((prev) => (prev + 1) % 4);
    }, 2400);
    return () => window.clearInterval(id);
  }, []);

  const nodes = [
    {
      label: 'Lead Capture',
      meta: 'Web · WhatsApp · Form',
      icon: Inbox,
      pos: 'top-6 left-6',
    },
    {
      label: 'Gemini AI Router',
      meta: 'Score & Reply < 15s',
      icon: Sparkles,
      pos: 'top-6 right-6',
    },
    {
      label: 'CRM Pipeline',
      meta: 'Auto-stage & Follow-up',
      icon: TrendingUp,
      pos: 'bottom-6 left-6',
    },
    {
      label: 'Invoice & Booking',
      meta: 'Paid · Reminder Sent',
      icon: ReceiptText,
      pos: 'bottom-6 right-6',
    },
  ];

  const miniBars = [38, 62, 54, 78, 68, 92, 84, 96];

  return (
    <div className="relative flex h-full min-h-[380px] flex-col justify-between overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0b1120] p-6 text-white shadow-xl">
      <AmbientMotionBackdrop tone="dark" />

      {/* Header strip inside stage */}
      <div className="relative z-10 flex items-center justify-between border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/20 text-blue-300 ring-1 ring-blue-500/30">
            <GitBranch className="h-4 w-4" />
          </div>
          <div>
            <p className="font-display text-sm font-semibold text-white">Live Automation Engine</p>
            <p className="text-[11px] text-slate-400">Animated sequence · 4 connected stages</p>
          </div>
        </div>
        <span className="font-mono text-xs text-emerald-300 tabular-nums">
          Stage 0{activeStage + 1} / 04
        </span>
      </div>

      {/* Animated SVG Network Canvas */}
      <div className="relative z-10 my-4 flex-1 min-h-[220px]">
        <svg
          viewBox="0 0 460 220"
          className="h-full w-full"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {/* Base connectors */}
          <path
            d="M 155 56 C 210 56, 250 56, 305 56"
            fill="none"
            stroke="rgba(148,163,184,0.28)"
            strokeWidth="2"
          />
          <path
            d="M 360 88 C 360 120, 100 100, 100 132"
            fill="none"
            stroke="rgba(148,163,184,0.24)"
            strokeWidth="2"
            strokeDasharray="5 6"
          />
          <path
            d="M 155 166 C 210 166, 250 166, 305 166"
            fill="none"
            stroke="rgba(148,163,184,0.28)"
            strokeWidth="2"
          />

          {/* Animated glowing strokes */}
          <motion.path
            d="M 155 56 C 210 56, 250 56, 305 56"
            fill="none"
            stroke="#3b82f6"
            strokeWidth="2.5"
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0.3 }}
            animate={{ pathLength: [0, 1, 1], opacity: [0.3, 1, 0.25] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.path
            d="M 360 88 C 360 120, 100 100, 100 132"
            fill="none"
            stroke="#10b981"
            strokeWidth="2.2"
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0.25 }}
            animate={{ pathLength: [0, 1, 1], opacity: [0.25, 0.95, 0.2] }}
            transition={{ duration: 2.2, delay: 0.65, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.path
            d="M 155 166 C 210 166, 250 166, 305 166"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2.5"
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0.3 }}
            animate={{ pathLength: [0, 1, 1], opacity: [0.3, 1, 0.25] }}
            transition={{ duration: 2.2, delay: 1.25, repeat: Infinity, ease: 'easeInOut' }}
          />

          {/* Traveling energy packets */}
          <motion.circle
            r="4.5"
            fill="#60a5fa"
            animate={{ cx: [155, 305], cy: [56, 56], opacity: [0, 1, 1, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.circle
            r="4.5"
            fill="#34d399"
            animate={{ cx: [155, 305], cy: [166, 166], opacity: [0, 1, 1, 0] }}
            transition={{ duration: 1.8, delay: 0.9, repeat: Infinity, ease: 'easeInOut' }}
          />
        </svg>

        {/* Central orbiting pulse node */}
        <motion.div
          animate={{ scale: [1, 1.12, 1], opacity: [0.75, 1, 0.75] }}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-blue-400/40 bg-slate-900/95 text-blue-300 shadow-[0_0_24px_rgba(37,99,235,0.45)]"
        >
          <CalendarCheck2 className="h-4 w-4" />
        </motion.div>

        {/* 4 Interactive Stage Cards */}
        {nodes.map((node, idx) => {
          const Icon = node.icon;
          const isActive = activeStage === idx;
          return (
            <motion.button
              key={node.label}
              type="button"
              onClick={() => setActiveStage(idx)}
              animate={{
                scale: isActive ? 1.04 : 1,
                borderColor: isActive ? 'rgba(59,130,246,0.9)' : 'rgba(51,65,85,0.9)',
              }}
              transition={{ duration: 0.35, ease: MOTION_EASE }}
              className={`absolute ${node.pos} w-[42%] max-w-[190px] rounded-xl border bg-slate-900/95 p-3 text-left backdrop-blur-sm ${
                isActive ? 'shadow-[0_0_24px_rgba(37,99,235,0.32)]' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                />
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                  0{idx + 1}
                </span>
              </div>
              <p className="mt-2 truncate font-display text-xs font-semibold text-white">
                {node.label}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">{node.meta}</p>
            </motion.button>
          );
        })}
      </div>

      {/* Bottom animated throughput meter */}
      <div className="relative z-10 flex items-end justify-between gap-4 border-t border-slate-800 pt-4">
        <div>
          <p className="text-[11px] text-slate-400">Weekly workflow velocity</p>
          <p className="mt-0.5 font-mono text-lg font-semibold text-white tabular-nums">
            <AnimatedCounter value={2480} suffix=" runs" />
          </p>
        </div>
        <div className="flex h-10 items-end gap-1.5" aria-hidden="true">
          {miniBars.map((h, i) => (
            <motion.span
              key={i}
              initial={{ scaleY: 0.25 }}
              animate={{ scaleY: [0.35, h / 100, 0.5, h / 100] }}
              transition={{
                duration: 2.8,
                delay: i * 0.14,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              style={{ transformOrigin: 'bottom', height: '100%' }}
              className={`w-2 rounded-sm ${
                i >= 6 ? 'bg-emerald-400' : 'bg-blue-500/80'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

/**
 * Animated signal ribbon connecting workflow sections.
 */
export const SignalFlowLine: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`relative h-px w-full overflow-hidden bg-slate-200 ${className}`} aria-hidden="true">
    <motion.div
      animate={{ x: ['-30%', '130%'] }}
      transition={{ duration: 3.4, repeat: Infinity, ease: 'linear' }}
      className="h-full w-1/3 bg-gradient-to-r from-transparent via-blue-500 to-transparent"
    />
  </div>
);
