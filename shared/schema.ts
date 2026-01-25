import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, timestamp, boolean, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// ============================================================
// USERS
// ============================================================
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  role: text("role").notNull().default("sales"),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
  role: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// ============================================================
// LEADS
// ============================================================
export const leadStatusEnum = ["new", "contacted", "qualified", "proposal", "negotiation", "won", "lost"] as const;
export type LeadStatus = typeof leadStatusEnum[number];

export const leadSourceEnum = ["google_maps", "yelp", "directory", "registry", "web_form", "api", "manual"] as const;
export type LeadSource = typeof leadSourceEnum[number];

export const leads = pgTable("leads", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  businessName: text("business_name").notNull(),
  address: text("address"),
  industry: text("industry"),
  phone: text("phone"),
  email: text("email"),
  website: text("website"),
  ownerName: text("owner_name"),
  source: text("source").notNull().default("manual"),
  sourceUrl: text("source_url"),
  status: text("status").notNull().default("new"),
  confidenceScore: integer("confidence_score").default(0),
  hasWebsite: boolean("has_website").default(false),
  hasSocialMedia: boolean("has_social_media").default(false),
  hasGoogleBusiness: boolean("has_google_business").default(false),
  dncRisk: boolean("dnc_risk").default(false),
  notes: text("notes"),
  assignedAgentId: text("assigned_agent_id"),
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
// AI AGENTS
// ============================================================
export const agentTypeEnum = ["crawler", "verifier", "contact_intel", "voice_caller", "reporter", "web_form"] as const;
export type AgentType = typeof agentTypeEnum[number];

export const agentStatusEnum = ["online", "offline", "busy", "error"] as const;
export type AgentStatus = typeof agentStatusEnum[number];

export const agents = pgTable("agents", {
  id: varchar("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").notNull(),
  status: text("status").notNull().default("offline"),
  currentTask: text("current_task"),
  leadsProcessed: integer("leads_processed").default(0),
  successRate: integer("success_rate").default(0),
  lastActive: timestamp("last_active"),
  metadata: jsonb("metadata"),
});

export const insertAgentSchema = createInsertSchema(agents).omit({
  lastActive: true,
});

export type InsertAgent = z.infer<typeof insertAgentSchema>;
export type Agent = typeof agents.$inferSelect;

// ============================================================
// ACTIVITIES / AUDIT LOG
// ============================================================
export const activityTypeEnum = ["lead_created", "lead_updated", "call_made", "email_sent", "form_submitted", "status_changed", "agent_action"] as const;
export type ActivityType = typeof activityTypeEnum[number];

export const activities = pgTable("activities", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leadId: varchar("lead_id"),
  agentId: varchar("agent_id"),
  type: text("type").notNull(),
  description: text("description").notNull(),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertActivitySchema = createInsertSchema(activities).omit({
  id: true,
  createdAt: true,
});

export type InsertActivity = z.infer<typeof insertActivitySchema>;
export type Activity = typeof activities.$inferSelect;

// ============================================================
// CALL LOGS (Voice Agent)
// ============================================================
export const callOutcomeEnum = ["interested", "not_interested", "callback", "no_answer", "voicemail", "wrong_number"] as const;
export type CallOutcome = typeof callOutcomeEnum[number];

export const callLogs = pgTable("call_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leadId: varchar("lead_id").notNull(),
  agentId: varchar("agent_id").notNull(),
  duration: integer("duration").default(0),
  outcome: text("outcome"),
  sentiment: text("sentiment"),
  transcript: text("transcript"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertCallLogSchema = createInsertSchema(callLogs).omit({
  id: true,
  createdAt: true,
});

export type InsertCallLog = z.infer<typeof insertCallLogSchema>;
export type CallLog = typeof callLogs.$inferSelect;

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
  wonLeads: integer("won_leads").default(0),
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
  { id: "contacted", label: "Contacted", color: "yellow" },
  { id: "qualified", label: "Qualified", color: "purple" },
  { id: "proposal", label: "Proposal", color: "orange" },
  { id: "negotiation", label: "Negotiation", color: "pink" },
  { id: "won", label: "Won", color: "green" },
  { id: "lost", label: "Lost", color: "red" },
] as const;

// ============================================================
// AGENT DEFINITIONS
// ============================================================
export const agentDefinitions = [
  {
    id: "crawler-agent",
    name: "Web Crawler Agent",
    type: "crawler" as AgentType,
    description: "Discovers small businesses in Hawaii from Google Maps, Yelp, and directories",
    icon: "Globe",
  },
  {
    id: "verifier-agent",
    name: "Verification Agent",
    type: "verifier" as AgentType,
    description: "Verifies online presence, checks domains, social media, and Google Business",
    icon: "Shield",
  },
  {
    id: "contact-intel-agent",
    name: "Contact Intelligence Agent",
    type: "contact_intel" as AgentType,
    description: "Extracts and enriches contact information from public sources",
    icon: "UserSearch",
  },
  {
    id: "voice-caller-agent",
    name: "AI Voice Caller Agent",
    type: "voice_caller" as AgentType,
    description: "Makes AI-powered calls to qualified leads with TCPA compliance",
    icon: "Phone",
  },
  {
    id: "reporter-agent",
    name: "CRM Reporter Agent",
    type: "reporter" as AgentType,
    description: "Generates reports, dashboards, and conversion analytics",
    icon: "BarChart3",
  },
  {
    id: "web-form-agent",
    name: "Web Form Agent",
    type: "web_form" as AgentType,
    description: "Submits inquiries via contact forms and tracks responses",
    icon: "FileText",
  },
] as const;
