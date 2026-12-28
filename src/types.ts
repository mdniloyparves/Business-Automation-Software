export type AppViewMode = 'landing' | 'dashboard';

export type DashboardModule =
  | 'overview'
  | 'workflows'
  | 'inbox'
  | 'crm'
  | 'marketing'
  | 'billing'
  | 'settings';

export type SubscriptionPlanId = 'starter' | 'growth' | 'agency';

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
  messages: ChatMessage[];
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
  lastActivity: string;
  notes: string;
  avatar?: string;
  aiReasoning?: string;
  aiRecommendedStage?: LeadStage;
  aiOutreachSubject?: string;
  aiOutreachMessage?: string;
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
  read: boolean;
  module: DashboardModule;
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
