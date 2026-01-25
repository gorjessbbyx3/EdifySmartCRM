import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, timestamp, boolean, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// ============================================================
// ORGANIZATION
// ============================================================
export const organizations = pgTable("organizations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  industry: text("industry"),
  timezone: text("timezone").default("Pacific/Honolulu"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertOrganizationSchema = createInsertSchema(organizations).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertOrganization = z.infer<typeof insertOrganizationSchema>;
export type Organization = typeof organizations.$inferSelect;

// ============================================================
// ROLE
// ============================================================
export const roleNameEnum = ["admin", "sales", "viewer"] as const;
export type RoleName = typeof roleNameEnum[number];

export const roles = pgTable("roles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  permissions: jsonb("permissions"),
});

export const insertRoleSchema = createInsertSchema(roles).omit({
  id: true,
});

export type InsertRole = z.infer<typeof insertRoleSchema>;
export type Role = typeof roles.$inferSelect;

// ============================================================
// USER
// ============================================================
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  organizationId: varchar("organization_id"),
  email: text("email").notNull().unique(),
  hashedPassword: text("hashed_password").notNull(),
  fullName: text("full_name").notNull(),
  roleId: varchar("role_id"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// ============================================================
// AI AGENTS
// ============================================================
export const agentTypeEnum = ["crawler", "verifier", "contact", "caller", "reporter", "form_agent"] as const;
export type AgentType = typeof agentTypeEnum[number];

export const agentStatusEnum = ["active", "paused", "error"] as const;
export type AgentStatus = typeof agentStatusEnum[number];

export const agents = pgTable("agents", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  type: text("type").notNull(),
  name: text("name").notNull(),
  status: text("status").notNull().default("paused"),
  version: text("version").default("1.0.0"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertAgentSchema = createInsertSchema(agents).omit({
  id: true,
  createdAt: true,
});

export type InsertAgent = z.infer<typeof insertAgentSchema>;
export type Agent = typeof agents.$inferSelect;

// ============================================================
// AGENT TASK
// ============================================================
export const taskStatusEnum = ["pending", "running", "completed", "failed"] as const;
export type TaskStatus = typeof taskStatusEnum[number];

export const agentTasks = pgTable("agent_tasks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  agentId: varchar("agent_id").notNull(),
  taskType: text("task_type").notNull(),
  payload: jsonb("payload"),
  status: text("status").notNull().default("pending"),
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
});

export const insertAgentTaskSchema = createInsertSchema(agentTasks).omit({
  id: true,
});

export type InsertAgentTask = z.infer<typeof insertAgentTaskSchema>;
export type AgentTask = typeof agentTasks.$inferSelect;

// ============================================================
// BUSINESS
// ============================================================
export const businessSourceEnum = ["google_maps", "yelp", "registry", "directory", "web_form", "api", "manual"] as const;
export type BusinessSource = typeof businessSourceEnum[number];

export const businesses = pgTable("businesses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  industry: text("industry"),
  address: text("address"),
  city: text("city"),
  state: text("state"),
  zip: text("zip"),
  country: text("country").default("USA"),
  source: text("source").notNull().default("manual"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertBusinessSchema = createInsertSchema(businesses).omit({
  id: true,
  createdAt: true,
});

export type InsertBusiness = z.infer<typeof insertBusinessSchema>;
export type Business = typeof businesses.$inferSelect;

// ============================================================
// LEAD
// ============================================================
export const leadStatusEnum = ["new", "verified", "contacted", "qualified", "closed"] as const;
export type LeadStatus = typeof leadStatusEnum[number];

export const leads = pgTable("leads", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  businessId: varchar("business_id").notNull(),
  organizationId: varchar("organization_id"),
  status: text("status").notNull().default("new"),
  score: integer("score").default(0),
  assignedTo: varchar("assigned_to"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertLeadSchema = createInsertSchema(leads).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertLead = z.infer<typeof insertLeadSchema>;
export type Lead = typeof leads.$inferSelect;

// ============================================================
// ONLINE PRESENCE CHECK
// ============================================================
export const onlinePresenceChecks = pgTable("online_presence_checks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  businessId: varchar("business_id").notNull(),
  websiteFound: boolean("website_found").default(false),
  domainChecked: text("domain_checked"),
  googleBusinessFound: boolean("google_business_found").default(false),
  socialPresence: boolean("social_presence").default(false),
  confidenceScore: integer("confidence_score").default(0),
  checkedAt: timestamp("checked_at").defaultNow(),
});

export const insertOnlinePresenceCheckSchema = createInsertSchema(onlinePresenceChecks).omit({
  id: true,
  checkedAt: true,
});

export type InsertOnlinePresenceCheck = z.infer<typeof insertOnlinePresenceCheckSchema>;
export type OnlinePresenceCheck = typeof onlinePresenceChecks.$inferSelect;

// ============================================================
// CONTACT
// ============================================================
export const contacts = pgTable("contacts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  businessId: varchar("business_id").notNull(),
  fullName: text("full_name").notNull(),
  role: text("role"),
  phone: text("phone"),
  email: text("email"),
  source: text("source"),
  isDnc: boolean("is_dnc").default(false),
  verified: boolean("verified").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertContactSchema = createInsertSchema(contacts).omit({
  id: true,
  createdAt: true,
});

export type InsertContact = z.infer<typeof insertContactSchema>;
export type Contact = typeof contacts.$inferSelect;

// ============================================================
// CALL
// ============================================================
export const callStatusEnum = ["completed", "failed", "no_answer"] as const;
export type CallStatus = typeof callStatusEnum[number];

export const calls = pgTable("calls", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leadId: varchar("lead_id").notNull(),
  contactId: varchar("contact_id"),
  agentId: varchar("agent_id"),
  callStatus: text("call_status").notNull().default("completed"),
  callStart: timestamp("call_start"),
  callEnd: timestamp("call_end"),
  recordingUrl: text("recording_url"),
});

export const insertCallSchema = createInsertSchema(calls).omit({
  id: true,
});

export type InsertCall = z.infer<typeof insertCallSchema>;
export type Call = typeof calls.$inferSelect;

// ============================================================
// CALL TRANSCRIPT
// ============================================================
export const sentimentEnum = ["positive", "neutral", "negative"] as const;
export type Sentiment = typeof sentimentEnum[number];

export const callTranscripts = pgTable("call_transcripts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  callId: varchar("call_id").notNull(),
  transcript: text("transcript"),
  sentiment: text("sentiment"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertCallTranscriptSchema = createInsertSchema(callTranscripts).omit({
  id: true,
  createdAt: true,
});

export type InsertCallTranscript = z.infer<typeof insertCallTranscriptSchema>;
export type CallTranscript = typeof callTranscripts.$inferSelect;

// ============================================================
// CALL OUTCOME
// ============================================================
export const callOutcomeEnum = ["interested", "not_interested", "callback"] as const;
export type CallOutcomeType = typeof callOutcomeEnum[number];

export const callOutcomes = pgTable("call_outcomes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  callId: varchar("call_id").notNull(),
  outcome: text("outcome").notNull(),
  notes: text("notes"),
  nextAction: text("next_action"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertCallOutcomeSchema = createInsertSchema(callOutcomes).omit({
  id: true,
  createdAt: true,
});

export type InsertCallOutcome = z.infer<typeof insertCallOutcomeSchema>;
export type CallOutcome = typeof callOutcomes.$inferSelect;

// ============================================================
// WEB FORM SUBMISSION
// ============================================================
export const webFormSubmissions = pgTable("web_form_submissions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leadId: varchar("lead_id").notNull(),
  endpoint: text("endpoint").notNull(),
  payload: jsonb("payload"),
  responseStatus: integer("response_status"),
  submittedAt: timestamp("submitted_at").defaultNow(),
});

export const insertWebFormSubmissionSchema = createInsertSchema(webFormSubmissions).omit({
  id: true,
  submittedAt: true,
});

export type InsertWebFormSubmission = z.infer<typeof insertWebFormSubmissionSchema>;
export type WebFormSubmission = typeof webFormSubmissions.$inferSelect;

// ============================================================
// MEETING
// ============================================================
export const meetingStatusEnum = ["scheduled", "completed", "cancelled"] as const;
export type MeetingStatus = typeof meetingStatusEnum[number];

export const meetings = pgTable("meetings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leadId: varchar("lead_id").notNull(),
  scheduledAt: timestamp("scheduled_at").notNull(),
  meetingLink: text("meeting_link"),
  status: text("status").notNull().default("scheduled"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertMeetingSchema = createInsertSchema(meetings).omit({
  id: true,
  createdAt: true,
});

export type InsertMeeting = z.infer<typeof insertMeetingSchema>;
export type Meeting = typeof meetings.$inferSelect;

// ============================================================
// ACTIVITY LOG
// ============================================================
export const actorTypeEnum = ["agent", "user"] as const;
export type ActorType = typeof actorTypeEnum[number];

export const activityLogs = pgTable("activity_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leadId: varchar("lead_id"),
  actorType: text("actor_type").notNull(),
  actorId: varchar("actor_id"),
  action: text("action").notNull(),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertActivityLogSchema = createInsertSchema(activityLogs).omit({
  id: true,
  createdAt: true,
});

export type InsertActivityLog = z.infer<typeof insertActivityLogSchema>;
export type ActivityLog = typeof activityLogs.$inferSelect;

// ============================================================
// AUDIT LOG
// ============================================================
export const auditLogs = pgTable("audit_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  entityType: text("entity_type").notNull(),
  entityId: varchar("entity_id").notNull(),
  action: text("action").notNull(),
  before: jsonb("before"),
  after: jsonb("after"),
  performedBy: varchar("performed_by"),
  performedAt: timestamp("performed_at").defaultNow(),
});

export const insertAuditLogSchema = createInsertSchema(auditLogs).omit({
  id: true,
  performedAt: true,
});

export type InsertAuditLog = z.infer<typeof insertAuditLogSchema>;
export type AuditLog = typeof auditLogs.$inferSelect;

// ============================================================
// EXTERNAL CRM SYNC (Edify API)
// ============================================================
export const externalContacts = pgTable("external_contacts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  externalId: integer("external_id").notNull(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  message: text("message"),
  syncedAt: timestamp("synced_at").defaultNow(),
  createdAt: timestamp("created_at"),
});

export const insertExternalContactSchema = createInsertSchema(externalContacts).omit({
  id: true,
  syncedAt: true,
});

export type InsertExternalContact = z.infer<typeof insertExternalContactSchema>;
export type ExternalContact = typeof externalContacts.$inferSelect;

export const externalConversations = pgTable("external_conversations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  externalId: integer("external_id").notNull(),
  title: text("title"),
  messages: jsonb("messages"),
  syncedAt: timestamp("synced_at").defaultNow(),
  createdAt: timestamp("created_at"),
});

export const insertExternalConversationSchema = createInsertSchema(externalConversations).omit({
  id: true,
  syncedAt: true,
});

export type InsertExternalConversation = z.infer<typeof insertExternalConversationSchema>;
export type ExternalConversation = typeof externalConversations.$inferSelect;

// ============================================================
// ANALYTICS
// ============================================================
export const analyticsSnapshots = pgTable("analytics_snapshots", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  totalLeads: integer("total_leads").default(0),
  newLeadsToday: integer("new_leads_today").default(0),
  qualifiedLeads: integer("qualified_leads").default(0),
  closedLeads: integer("closed_leads").default(0),
  conversionRate: integer("conversion_rate").default(0),
  callsMade: integer("calls_made").default(0),
  avgCallDuration: integer("avg_call_duration").default(0),
  pageViews: jsonb("page_views"),
  createdAt: timestamp("created_at").defaultNow(),
});

export type AnalyticsSnapshot = typeof analyticsSnapshots.$inferSelect;

// ============================================================
// PIPELINE STAGES CONFIG
// ============================================================
export const pipelineStages = [
  { id: "new", label: "New Leads", color: "blue" },
  { id: "verified", label: "Verified", color: "cyan" },
  { id: "contacted", label: "Contacted", color: "yellow" },
  { id: "qualified", label: "Qualified", color: "purple" },
  { id: "closed", label: "Closed", color: "green" },
] as const;

// ============================================================
// AGENT DEFINITIONS
// ============================================================
export const agentDefinitions = [
  {
    id: "crawler-agent",
    name: "Crawler Agent",
    type: "crawler" as AgentType,
    description: "Discovers businesses from Google Maps, Yelp, registries. Creates Business and Lead records.",
    icon: "Globe",
  },
  {
    id: "verifier-agent",
    name: "Verification Agent",
    type: "verifier" as AgentType,
    description: "Performs Online Presence Checks and updates Lead status to verified.",
    icon: "Shield",
  },
  {
    id: "contact-agent",
    name: "Contact Agent",
    type: "contact" as AgentType,
    description: "Extracts and creates Contact records for businesses.",
    icon: "UserSearch",
  },
  {
    id: "caller-agent",
    name: "Caller Agent",
    type: "caller" as AgentType,
    description: "Makes AI-powered calls. Creates Call, CallTranscript, and CallOutcome records.",
    icon: "Phone",
  },
  {
    id: "reporter-agent",
    name: "Reporting Agent",
    type: "reporter" as AgentType,
    description: "Generates Activity Logs and updates Lead status based on outcomes.",
    icon: "BarChart3",
  },
  {
    id: "form-agent",
    name: "Web Form Agent",
    type: "form_agent" as AgentType,
    description: "Submits Web Form Submissions to business contact pages.",
    icon: "FileText",
  },
] as const;

// ============================================================
// LEGACY COMPATIBILITY TYPES
// ============================================================
export const leadSourceEnum = businessSourceEnum;
export type LeadSource = BusinessSource;

export type Activity = ActivityLog;
export type InsertActivity = InsertActivityLog;
export const insertActivitySchema = insertActivityLogSchema;
export const activities = activityLogs;

export type CallLog = Call;
export type InsertCallLog = InsertCall;
export const insertCallLogSchema = insertCallSchema;
export const callLogs = calls;
