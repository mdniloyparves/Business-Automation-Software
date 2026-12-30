import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const DEFAULT_ADMIN_EMAIL = 'mdniloyparves76@gmail.com';

export interface FaqEntry {
  id: string;
  category: 'General' | 'Automation & AI' | 'Billing & Plans' | 'Security & Support';
  question: string;
  answer: string;
  published: boolean;
  updatedAt: string;
}

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'unread' | 'read' | 'replied';
  createdAt: string;
}

export interface PublicSiteSettings {
  brandName: string;
  contactEmail: string;
  heroTitle: string;
  heroSubtitle: string;
  supportHours: string;
  responseSla: string;
  locationLabel: string;
  announcement: string;
}

export interface ServerStoreData {
  adminEmail: string;
  adminPasswordHash: string | null; // format: salt:derivedKeyHex
  tokenVersion: number;
  siteSettings: PublicSiteSettings;
  faqs: FaqEntry[];
  messages: ContactSubmission[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'site-store.json');

// Session signing key from env or ephemeral in-memory random bytes (never written to disk/.env.example)
const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

// Track revoked token JTIs in memory
const revokedTokens = new Set<string>();

// Simple sliding-window rate limiter per IP
interface AttemptBucket {
  timestamps: number[];
}
const loginBuckets = new Map<string, AttemptBucket>();
const contactBuckets = new Map<string, AttemptBucket>();

export function checkRateLimit(
  bucketMap: Map<string, AttemptBucket>,
  key: string,
  maxRequests: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const bucket = bucketMap.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < windowMs);
  if (bucket.timestamps.length >= maxRequests) {
    bucketMap.set(key, bucket);
    return false;
  }
  bucket.timestamps.push(now);
  bucketMap.set(key, bucket);
  return true;
}

export function getLoginRateLimit(ip: string): boolean {
  return checkRateLimit(loginBuckets, ip, 12, 15 * 60 * 1000);
}

export function getContactRateLimit(ip: string): boolean {
  return checkRateLimit(contactBuckets, ip, 10, 10 * 60 * 1000);
}

export function getConfiguredAdminEmail(): string {
  const raw = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return raw || DEFAULT_ADMIN_EMAIL;
}

export function hasEnvAdminPassword(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0);
}

const DEFAULT_SITE_SETTINGS: PublicSiteSettings = {
  brandName: 'Business Automation Software',
  contactEmail: DEFAULT_ADMIN_EMAIL,
  heroTitle: 'Automate Your Entire Business in One Motion-Driven Platform',
  heroSubtitle:
    'Connect visual workflows, an AI-powered omnichannel inbox, CRM pipeline, social scheduler, auto-invoicing, and appointment reminders in one crisp workspace.',
  supportHours: 'Sun – Fri · 9:00 AM – 7:00 PM (GMT+6)',
  responseSla: 'Replies within 4 business hours',
  locationLabel: 'Remote-first · Global support',
  announcement: 'All 6 automation modules are included on every plan with zero hidden add-ons.',
};

const DEFAULT_FAQS: FaqEntry[] = [
  {
    id: 'faq-1',
    category: 'General',
    question: 'What is included in Business Automation Software?',
    answer:
      'Every plan includes all six connected modules: Visual Workflow Builder with Yes/No branching, Omnichannel AI Inbox, CRM & Lead Pipeline, Social Media Campaign Generator, Auto-Invoicing, and Appointment Bookings.',
    published: true,
    updatedAt: '2026-12-20',
  },
  {
    id: 'faq-2',
    category: 'General',
    question: 'How quickly can I reach the admin or support team?',
    answer:
      'Use our Contact page form or email mdniloyparves76@gmail.com directly. Every message submitted through the Contact page lands straight in our Admin Panel inbox and typically receives a response within 4 business hours.',
    published: true,
    updatedAt: '2026-12-21',
  },
  {
    id: 'faq-3',
    category: 'Automation & AI',
    question: 'Can I build automated workflows without writing code?',
    answer:
      'Yes. Describe your automation in plain English inside the AI Workflow Builder or start from pre-built SaaS templates like E-Commerce Cart Recovery and Smart Lead Routing. You can inspect, edit, and run animated live test runs right on the visual canvas.',
    published: true,
    updatedAt: '2026-12-22',
  },
  {
    id: 'faq-4',
    category: 'Automation & AI',
    question: 'How does lead scoring work with incoming webhooks?',
    answer:
      'The CRM includes an automated lead scoring rule engine. Define conditions on webhook payloads to promote or demote lead temperatures (Hot, Warm, Cold) and adjust estimated deal values automatically, with a full event log and live simulator.',
    published: true,
    updatedAt: '2026-12-23',
  },
  {
    id: 'faq-5',
    category: 'Billing & Plans',
    question: 'Are any features locked behind higher pricing tiers?',
    answer:
      'No. Starter, Growth, and Agency plans all unlock 100% of platform modules. Plans differ strictly by contact capacity, monthly automation runs, team seats, and AI queue priority.',
    published: true,
    updatedAt: '2026-12-24',
  },
  {
    id: 'faq-6',
    category: 'Security & Support',
    question: 'How is the Admin Panel secured?',
    answer:
      'Admin access requires email and password authentication verified strictly on the server using salted scrypt password hashing and time-limited signed Bearer session tokens kept in memory rather than browser local storage.',
    published: true,
    updatedAt: '2026-12-25',
  },
  {
    id: 'faq-7',
    category: 'Security & Support',
    question: 'Where are Gemini API keys stored?',
    answer:
      'All AI API keys remain strictly inside server-side environment variables and are never sent to the browser or exposed in client source code.',
    published: true,
    updatedAt: '2026-12-26',
  },
  {
    id: 'faq-8',
    category: 'Automation & AI',
    question: 'Can I embed an AI chat widget on my external website?',
    answer:
      'Yes. Open Settings & Team inside the dashboard and navigate to AI Chat Widget to customize colors, greeting message, and lead capture fields. It generates a copyable script snippet that feeds leads straight into your CRM and AI Inbox.',
    published: true,
    updatedAt: '2026-12-27',
  },
];

const DEFAULT_MESSAGES: ContactSubmission[] = [
  {
    id: 'msg-seed-1',
    name: 'Sarah Rahman',
    email: 'sarah@brightpath.io',
    subject: 'Enterprise Automation Onboarding',
    message:
      'Hi team, we want to automate lead routing from our landing page forms into CRM and trigger WhatsApp follow-ups. Could we schedule a quick walkthrough this week?',
    status: 'unread',
    createdAt: new Date(Date.now() - 1000 * 60 * 95).toISOString(),
  },
  {
    id: 'msg-seed-2',
    name: 'David Morales',
    email: 'david@northpointstudio.com',
    subject: 'Custom Invoice Branding Question',
    message:
      'Loving the workflow canvas and cold proposal generator. Does the Growth plan support custom tax rates across multiple client regions?',
    status: 'read',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
  },
];

function createDefaultStore(): ServerStoreData {
  return {
    adminEmail: getConfiguredAdminEmail(),
    adminPasswordHash: null,
    tokenVersion: 1,
    siteSettings: {
      ...DEFAULT_SITE_SETTINGS,
      contactEmail: getConfiguredAdminEmail(),
    },
    faqs: DEFAULT_FAQS,
    messages: DEFAULT_MESSAGES,
  };
}

function assertSafeStorePath(target: string): void {
  const resolvedBase = path.resolve(DATA_DIR);
  const resolvedTarget = path.resolve(target);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Unsafe storage path detected.');
  }
}

export function readStore(): ServerStoreData {
  try {
    assertSafeStorePath(STORE_PATH);
    if (!fs.existsSync(STORE_PATH)) {
      const initial = createDefaultStore();
      writeStore(initial);
      return initial;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerStoreData>;
    const adminEmail = getConfiguredAdminEmail();
    return {
      adminEmail,
      adminPasswordHash: typeof parsed.adminPasswordHash === 'string' ? parsed.adminPasswordHash : null,
      tokenVersion: typeof parsed.tokenVersion === 'number' ? parsed.tokenVersion : 1,
      siteSettings: {
        ...DEFAULT_SITE_SETTINGS,
        ...(parsed.siteSettings ?? {}),
        contactEmail:
          typeof parsed.siteSettings?.contactEmail === 'string' && parsed.siteSettings.contactEmail.trim()
            ? parsed.siteSettings.contactEmail.trim()
            : adminEmail,
      },
      faqs: Array.isArray(parsed.faqs) ? parsed.faqs : DEFAULT_FAQS,
      messages: Array.isArray(parsed.messages) ? parsed.messages : DEFAULT_MESSAGES,
    };
  } catch {
    return createDefaultStore();
  }
}

export function writeStore(data: ServerStoreData): void {
  assertSafeStorePath(STORE_PATH);
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = path.resolve(DATA_DIR, `site-store.${crypto.randomBytes(6).toString('hex')}.tmp`);
  assertSafeStorePath(tmpPath);
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, STORE_PATH);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

export function verifyAdminPassword(password: string, store: ServerStoreData): boolean {
  const envPw = process.env.ADMIN_PASSWORD?.trim();
  if (envPw && envPw.length > 0) {
    const a = Buffer.from(password, 'utf8');
    const b = Buffer.from(envPw, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  if (!store.adminPasswordHash) return false;
  return verifyPasswordHash(password, store.adminPasswordHash);
}

export function needsAdminSetup(store: ServerStoreData): boolean {
  return !hasEnvAdminPassword() && !store.adminPasswordHash;
}

interface SessionPayload {
  email: string;
  role: 'admin';
  ver: number;
  jti: string;
  iat: number;
  exp: number;
}

function signHmac(data: string): string {
  return crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
}

export function createAdminSessionToken(email: string, tokenVersion: number): {
  token: string;
  expiresAt: string;
} {
  const now = Date.now();
  const payload: SessionPayload = {
    email,
    role: 'admin',
    ver: tokenVersion,
    jti: crypto.randomBytes(12).toString('hex'),
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signHmac(encoded);
  return {
    token: `${encoded}.${signature}`,
    expiresAt: new Date(payload.exp).toISOString(),
  };
}

export function verifyAdminSessionToken(
  token: string,
  store: ServerStoreData
): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expected = signHmac(encoded);
  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload || payload.role !== 'admin') return null;
    if (typeof payload.exp !== 'number' || Date.now() > payload.exp) return null;
    if (payload.ver !== store.tokenVersion) return null;
    if (revokedTokens.has(payload.jti)) return null;
    if (payload.email.toLowerCase() !== store.adminEmail.toLowerCase()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function revokeToken(jti: string): void {
  revokedTokens.add(jti);
  if (revokedTokens.size > 500) {
    const first = revokedTokens.values().next().value;
    if (first) revokedTokens.delete(first);
  }
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function sanitizePlainText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}
