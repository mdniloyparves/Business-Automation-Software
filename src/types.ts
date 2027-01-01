export type AppViewMode = 'landing' | 'dashboard' | 'admin';

export type PublicPage = 'home' | 'contact' | 'faq';

export type DashboardModule =
  | 'overview'
  | 'workflows'
  | 'inbox'
  | 'crm'
  | 'marketing'
  | 'billing'
  | 'settings';

export type SubscriptionPlanId = 'starter' | 'growth' | 'agency';

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'CAD';

export type ChannelType = 'Website Chat' | 'WhatsApp' | 'Facebook Messenger';

export type LeadStage = 'New Lead' | 'Contacted' | 'Proposal Sent' | 'Closed Won';

export type LeadScore = 'Hot' | 'Warm' | 'Cold';

export type SocialPlatform = 'Facebook' | 'LinkedIn' | 'Instagram';

export type InvoiceStatus = 'Paid' | 'Pending' | 'Overdue';

export type AppointmentStatus = 'Confirmed' | 'Completed' | 'Rescheduled' | 'Cancelled';

export type ReminderStatus = 'SMS + Email Sent' | 'Scheduled' | 'Follow-up Sent' | 'Manual Only';

export interface Organization {
  id: string;
  name: string;
  industry: string;
  planId: SubscriptionPlanId;
  initials: string;
  ownerName: string;
  ownerEmail: string;
  ownerAvatar: string;
}

export type WorkflowNodeType = 'trigger' | 'condition' | 'action';

export type WorkflowWireStyle = 'bezier' | 'orthogonal' | 'straight';

export type WorkflowWireColor = 'blue' | 'emerald' | 'amber' | 'slate' | 'rose';

export interface WorkflowConnection {
  id: string;
  sourceId: string;
  targetId: string;
  sourcePort?: 'main' | 'yes' | 'no';
  label?: string;
  style?: WorkflowWireStyle;
  bendOffset?: number;
  color?: WorkflowWireColor;
  dashed?: boolean;
}

export interface WorkflowStep {
  id: string;
  type: WorkflowNodeType;
  category: string;
  title: string;
  description: string;
  configSummary: string;
  yesBranch?: WorkflowStep[];
  noBranch?: WorkflowStep[];
}

export interface Workflow {
  id: string;
  name: string;
  category: string;
  description: string;
  active: boolean;
  runsThisMonth: number;
  hoursSavedPerRun: number;
  revenueImpact: number;
  lastRun: string;
  steps: WorkflowStep[];
  wireStyle?: WorkflowWireStyle;
  customConnections?: WorkflowConnection[];
}

export interface WorkflowTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  hoursSavedPerRun: number;
  estimatedRevenueImpact: number;
  steps: WorkflowStep[];
}

export type WorkflowAnalyticsTimeframe = '7d' | '30d' | '90d';

export interface WorkflowHistoryPoint {
  label: string;
  runs: number;
  failedRuns: number;
  successRate: number;
  avgDurationMs: number;
  p95DurationMs: number;
}

export interface WorkflowErrorLog {
  id: string;
  timestamp: string;
  stepTitle: string;
  errorCode: string;
  message: string;
  severity: 'Error' | 'Warning';
  resolved: boolean;
}

export interface ChatMessage {
  id: string;
  sender: 'customer' | 'agent' | 'ai';
  text: string;
  timestamp: string;
  leadScoreHint?: LeadScore;
  intentHint?: string;
}

export interface InboxSummaryAction {
  title: string;
  detail: string;
  priority: 'High' | 'Medium' | 'Low';
  completed?: boolean;
}

export interface InboxThreadSummary {
  summary: string;
  sentiment: 'Positive' | 'Buying Ready' | 'Neutral' | 'Frustrated';
  intent: string;
  keyPoints: string[];
  openQuestions: string[];
  nextSteps: InboxSummaryAction[];
  recommendedLeadScore: LeadScore;
  suggestedReplyOpener: string;
  generatedAt: string;
  model?: string;
}

export interface InboxDailyBriefingChannel {
  channel: ChannelType;
  threadCount: number;
  highlight: string;
}

export interface InboxDailyBriefingPriority {
  conversationId: string;
  customerName: string;
  channel: ChannelType;
  urgency: 'High' | 'Medium' | 'Low';
  reason: string;
  suggestedNextStep: string;
}

export interface InboxDailyBriefing {
  headline: string;
  executiveSummary: string;
  overallSentiment: 'Positive' | 'Mixed' | 'Urgent' | 'Neutral';
  channelBreakdown: InboxDailyBriefingChannel[];
  priorityThreads: InboxDailyBriefingPriority[];
  keyThemes: string[];
  quickWins: string[];
  channelScope: string;
  conversationCount: number;
  generatedDate: string; // YYYY-MM-DD
  generatedAt: string;
  model?: string;
}

export interface InboxConversation {
  id: string;
  customerName: string;
  company: string;
  email: string;
  channel: ChannelType;
  avatar?: string;
  initials: string;
  leadScore: LeadScore;
  unread: boolean;
  lastMessageTime: string;
  linkedLeadId?: string;
  suggestedAction?: string;
  tags?: string[];
  archived?: boolean;
  messages: ChatMessage[];
  aiSummary?: InboxThreadSummary;
}

export type LeadTagColor =
  | 'slate'
  | 'blue'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'violet'
  | 'cyan'
  | 'indigo';

export interface LeadTag {
  id: string;
  name: string;
  color: LeadTagColor;
}

export interface LeadBriefingAction {
  title: string;
  detail: string;
  urgency: 'High' | 'Medium' | 'Low';
  completed?: boolean;
}

export interface LeadBriefing {
  executiveSummary: string;
  dealHealth: 'Strong' | 'Early Stage' | 'Needs Attention' | 'At Risk';
  keyInsights: string[];
  interactionHighlights: string[];
  risks: string[];
  nextBestActions: LeadBriefingAction[];
  recommendedStage: LeadStage;
  generatedAt: string;
  model?: string;
}

export type LeadSequenceType =
  | 'Cold Email Sequence'
  | 'Follow-Up Sequence'
  | 'Proposal Nudge'
  | 'Re-Engagement';

export interface LeadSequenceStep {
  stepNumber: number;
  dayOffset: number;
  timingLabel: string;
  goal: string;
  subject: string;
  body: string;
  cta: string;
  completed?: boolean;
}

export interface LeadEmailSequence {
  sequenceType: LeadSequenceType;
  tone: string;
  strategySummary: string;
  steps: LeadSequenceStep[];
  generatedAt: string;
  model?: string;
}

export interface CrmLead {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  value: number;
  stage: LeadStage;
  score: LeadScore;
  source: ChannelType | 'Website Form' | 'Referral' | 'LinkedIn Ad';
  owner: string;
  createdAt?: string; // ISO YYYY-MM-DD
  lastActivity: string;
  notes: string;
  tags?: string[]; // LeadTag IDs
  avatar?: string;
  aiReasoning?: string;
  aiRecommendedStage?: LeadStage;
  aiOutreachSubject?: string;
  aiOutreachMessage?: string;
  aiBriefing?: LeadBriefing;
  aiEmailSequence?: LeadEmailSequence;
}

export interface SocialPost {
  id: string;
  headline: string;
  platform: SocialPlatform;
  caption: string;
  hashtags: string[];
  scheduledDate: string; // ISO YYYY-MM-DD
  scheduledTime: string;
  status: 'Scheduled' | 'Published' | 'Draft';
  aiGenerated?: boolean;
}

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  clientName: string;
  clientEmail: string;
  issueDate: string;
  dueDate: string;
  taxRate: number; // percent e.g. 8
  items: InvoiceLineItem[];
  status: InvoiceStatus;
  remindersSent: number;
  lastReminderAt?: string;
  linkedLeadId?: string;
}

export interface Appointment {
  id: string;
  clientName: string;
  clientEmail: string;
  company: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string;
  durationMinutes: number;
  meetingLink: string;
  reminderStatus: ReminderStatus;
  status: AppointmentStatus;
}

export interface ActivityEvent {
  id: string;
  module: 'Workflow' | 'AI Inbox' | 'CRM' | 'Marketing' | 'Invoicing' | 'Bookings' | 'Settings';
  title: string;
  detail: string;
  timestamp: string;
  createdAtIso?: string;
  outcome: 'Success' | 'Updated' | 'AI Reply';
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: 'Owner' | 'Admin' | 'Agent';
  status: 'Active' | 'Invited';
  avatar?: string;
  initials: string;
  joinedDate: string;
}

export interface IntegrationItem {
  id: string;
  name: string;
  category: string;
  description: string;
  connected: boolean;
  lastSynced: string;
}

export interface WebhookEndpoint {
  id: string;
  name: string;
  url: string;
  event: string;
  active: boolean;
  lastPing?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  timestamp: string;
  createdAtIso?: string;
  read: boolean;
  module: DashboardModule;
  category?: 'workflow' | 'crm' | 'inbox' | 'billing' | 'system';
}

export interface MonthlyMetricPoint {
  month: string;
  runs: number;
  hoursSaved: number;
  costSaved: number;
  manualHours: number;
}

export interface PlanDefinition {
  id: SubscriptionPlanId;
  name: string;
  audience: string;
  monthlyPrice: number;
  yearlyMonthlyPrice: number;
  contactsLimit: string;
  runsLimit: string;
  seatsLimit: string;
  highlight?: boolean;
  extraNote: string;
  features: string[];
}

export interface ChatWidgetConfig {
  widgetId: string;
  widgetTitle: string;
  greetingMessage: string;
  accentColor: string;
  position: 'bottom-right' | 'bottom-left';
  captureFields: {
    name: boolean;
    email: boolean;
    phone: boolean;
    company: boolean;
  };
  defaultStage: Extract<LeadStage, 'New Lead' | 'Contacted'>;
  autoAiReply: boolean;
  allowedDomain: string;
}

export type ScoringConditionOperator = 'gte' | 'lte' | 'equals' | 'contains';

export type ScoringTemperatureAction =
  | 'promote'
  | 'demote'
  | 'set_hot'
  | 'set_warm'
  | 'set_cold'
  | 'unchanged';

export interface LeadScoringRule {
  id: string;
  name: string;
  eventType: string;
  active: boolean;
  conditionField: string;
  conditionOperator: ScoringConditionOperator;
  conditionValue: string;
  scoreAction: ScoringTemperatureAction;
  valueDelta: number;
  matchesCount: number;
  lastTriggered?: string;
}

export interface ScoringEventLog {
  id: string;
  timestamp: string;
  eventType: string;
  leadId: string;
  leadName: string;
  leadCompany: string;
  ruleName: string;
  previousScore: LeadScore;
  nextScore: LeadScore;
  previousValue: number;
  nextValue: number;
}

export type FaqCategory = 'General' | 'Automation & AI' | 'Billing & Plans' | 'Security & Support';

export interface FaqItem {
  id: string;
  category: FaqCategory;
  question: string;
  answer: string;
  published: boolean;
  updatedAt: string;
}

export interface ContactMessage {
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

export type EmailTemplateCategory =
  | 'Follow-Up'
  | 'Proposal'
  | 'Pricing'
  | 'Meeting'
  | 'Onboarding'
  | 'Custom';

export interface EmailTemplate {
  id: string;
  name: string;
  category: EmailTemplateCategory;
  subject: string;
  body: string;
  updatedAt: string;
}

export type PitchDifficulty = 'Warm & Curious' | 'Skeptical Buyer' | 'Tough Procurement';

export type PitchScenario =
  | 'Discovery Call'
  | 'Cold Call Opener'
  | 'Pricing Objection'
  | 'Closing Call';

export type PitchProspectMood =
  | 'Interested'
  | 'Neutral'
  | 'Skeptical'
  | 'Guarded'
  | 'Convinced';

export type PitchObjectionStatus = 'Resolved' | 'Open' | 'Escalated';

export interface PitchTurnFeedback {
  score: number; // 1-10
  tone: string;
  tip: string;
  objectionStatus: PitchObjectionStatus;
}

export interface PitchCoachMessage {
  id: string;
  role: 'prospect' | 'rep';
  text: string;
  timestamp: string;
  mood?: PitchProspectMood;
  objectionTag?: string;
  liveFeedback?: PitchTurnFeedback;
}

export interface PitchScoreDimension {
  category: string;
  score: number; // 0-100
  note: string;
}

export type PitchOutcome =
  | 'Meeting Booked'
  | 'Follow-Up Agreed'
  | 'Needs Work'
  | 'Lost Interest';

export interface PitchScorecard {
  overallScore: number; // 0-100
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  outcome: PitchOutcome;
  summary: string;
  dimensions: PitchScoreDimension[];
  strengths: string[];
  improvements: string[];
  rewrittenBestLine: string;
  recommendedNextAction: string;
  generatedAt: string;
  model?: string;
}

export interface PitchSessionRecord {
  id: string;
  leadId?: string;
  leadName: string;
  company: string;
  scenario: PitchScenario;
  difficulty: PitchDifficulty;
  overallScore: number;
  grade: PitchScorecard['grade'];
  outcome: PitchOutcome;
  turnCount: number;
  createdAt: string;
  scorecard: PitchScorecard;
}
