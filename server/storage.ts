import {
  type User,
  type InsertUser,
  type Lead,
  type InsertLead,
  type Agent,
  type InsertAgent,
  type Activity,
  type InsertActivity,
  type CallLog,
  type InsertCallLog,
  type ExternalContact,
  type InsertExternalContact,
  type ExternalConversation,
  type InsertExternalConversation,
  agentDefinitions,
} from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  // Users
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  // Leads
  getAllLeads(): Promise<Lead[]>;
  getLead(id: string): Promise<Lead | undefined>;
  createLead(lead: InsertLead): Promise<Lead>;
  updateLead(id: string, data: Partial<InsertLead>): Promise<Lead | undefined>;
  deleteLead(id: string): Promise<boolean>;

  // Agents
  getAllAgents(): Promise<Agent[]>;
  getAgent(id: string): Promise<Agent | undefined>;
  createAgent(agent: InsertAgent): Promise<Agent>;
  updateAgent(id: string, data: Partial<InsertAgent>): Promise<Agent | undefined>;
  deleteAgent(id: string): Promise<boolean>;

  // Activities
  getAllActivities(): Promise<Activity[]>;
  getActivitiesByLead(leadId: string): Promise<Activity[]>;
  createActivity(activity: InsertActivity): Promise<Activity>;
  deleteActivity(id: string): Promise<boolean>;

  // Call Logs
  getAllCallLogs(): Promise<CallLog[]>;
  getCallLogsByLead(leadId: string): Promise<CallLog[]>;
  createCallLog(callLog: InsertCallLog): Promise<CallLog>;
  deleteCallLog(id: string): Promise<boolean>;

  // External Contacts
  getAllExternalContacts(): Promise<ExternalContact[]>;
  getExternalContact(id: string): Promise<ExternalContact | undefined>;
  upsertExternalContact(contact: InsertExternalContact): Promise<ExternalContact>;
  deleteExternalContact(id: string): Promise<boolean>;

  // External Conversations
  getAllExternalConversations(): Promise<ExternalConversation[]>;
  getExternalConversation(id: string): Promise<ExternalConversation | undefined>;
  upsertExternalConversation(conversation: InsertExternalConversation): Promise<ExternalConversation>;
  deleteExternalConversation(id: string): Promise<boolean>;

  // Analytics
  getAnalyticsSummary(): Promise<{
    totalLeads: number;
    newLeadsToday: number;
    qualifiedLeads: number;
    wonLeads: number;
    conversionRate: number;
    callsMade: number;
  }>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private leads: Map<string, Lead>;
  private agents: Map<string, Agent>;
  private activities: Map<string, Activity>;
  private callLogs: Map<string, CallLog>;
  private externalContacts: Map<string, ExternalContact>;
  private externalConversations: Map<string, ExternalConversation>;

  constructor() {
    this.users = new Map();
    this.leads = new Map();
    this.agents = new Map();
    this.activities = new Map();
    this.callLogs = new Map();
    this.externalContacts = new Map();
    this.externalConversations = new Map();

    this.initializeAgents();
    this.seedSampleData();
  }

  private initializeAgents() {
    for (const def of agentDefinitions) {
      const agent: Agent = {
        id: def.id,
        name: def.name,
        type: def.type,
        status: "offline",
        currentTask: null,
        leadsProcessed: 0,
        successRate: 0,
        lastActive: null,
        metadata: null,
      };
      this.agents.set(def.id, agent);
    }
  }

  private seedSampleData() {
    const sampleLeads: InsertLead[] = [
      {
        businessName: "Aloha Surf Shop",
        address: "123 Beach Blvd, Honolulu, HI",
        industry: "Retail",
        phone: "(808) 555-0101",
        email: "contact@alohasurf.example",
        source: "google_maps",
        status: "new",
        confidenceScore: 85,
        hasWebsite: false,
        hasSocialMedia: true,
        hasGoogleBusiness: true,
      },
      {
        businessName: "Kona Coffee Roasters",
        address: "456 Coffee Lane, Kailua-Kona, HI",
        industry: "Food & Beverage",
        phone: "(808) 555-0202",
        email: "info@konacoffee.example",
        source: "yelp",
        status: "contacted",
        confidenceScore: 72,
        hasWebsite: true,
        hasSocialMedia: true,
        hasGoogleBusiness: true,
      },
      {
        businessName: "Maui Plumbing Co",
        address: "789 Pipe Street, Lahaina, HI",
        industry: "Home Services",
        phone: "(808) 555-0303",
        source: "directory",
        status: "qualified",
        confidenceScore: 90,
        hasWebsite: false,
        hasSocialMedia: false,
        hasGoogleBusiness: true,
      },
      {
        businessName: "Pacific Auto Repair",
        address: "321 Motor Ave, Hilo, HI",
        industry: "Automotive",
        phone: "(808) 555-0404",
        source: "registry",
        status: "proposal",
        confidenceScore: 65,
        hasWebsite: false,
        hasSocialMedia: false,
        hasGoogleBusiness: false,
        dncRisk: true,
      },
      {
        businessName: "Island Wedding Planners",
        address: "555 Romantic Way, Waikiki, HI",
        industry: "Events",
        phone: "(808) 555-0505",
        email: "events@islandweddings.example",
        source: "web_form",
        status: "won",
        confidenceScore: 95,
        hasWebsite: true,
        hasSocialMedia: true,
        hasGoogleBusiness: true,
      },
    ];

    for (const leadData of sampleLeads) {
      const id = randomUUID();
      const lead: Lead = {
        ...leadData,
        id,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.leads.set(id, lead);
    }

    const crawlerAgent = this.agents.get("crawler-agent");
    if (crawlerAgent) {
      crawlerAgent.status = "online";
      crawlerAgent.leadsProcessed = 127;
      crawlerAgent.successRate = 78;
    }

    const verifierAgent = this.agents.get("verifier-agent");
    if (verifierAgent) {
      verifierAgent.status = "online";
      verifierAgent.leadsProcessed = 98;
      verifierAgent.successRate = 92;
    }

    const sampleActivities: InsertActivity[] = [
      {
        type: "lead_created",
        description: "New lead discovered: Aloha Surf Shop",
        agentId: "crawler-agent",
      },
      {
        type: "agent_action",
        description: "Verification completed for Kona Coffee Roasters",
        agentId: "verifier-agent",
      },
      {
        type: "status_changed",
        description: "Lead status changed to Qualified: Maui Plumbing Co",
      },
    ];

    for (const actData of sampleActivities) {
      const id = randomUUID();
      const activity: Activity = {
        ...actData,
        id,
        leadId: null,
        createdAt: new Date(),
      };
      this.activities.set(id, activity);
    }
  }

  // Users
  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find((user) => user.username === username);
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  // Leads
  async getAllLeads(): Promise<Lead[]> {
    return Array.from(this.leads.values()).sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  }

  async getLead(id: string): Promise<Lead | undefined> {
    return this.leads.get(id);
  }

  async createLead(insertLead: InsertLead): Promise<Lead> {
    const id = randomUUID();
    const lead: Lead = {
      ...insertLead,
      id,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.leads.set(id, lead);
    return lead;
  }

  async updateLead(id: string, data: Partial<InsertLead>): Promise<Lead | undefined> {
    const existing = this.leads.get(id);
    if (!existing) return undefined;

    const updated: Lead = {
      ...existing,
      ...data,
      updatedAt: new Date(),
    };
    this.leads.set(id, updated);
    return updated;
  }

  async deleteLead(id: string): Promise<boolean> {
    return this.leads.delete(id);
  }

  // Agents
  async getAllAgents(): Promise<Agent[]> {
    return Array.from(this.agents.values());
  }

  async getAgent(id: string): Promise<Agent | undefined> {
    return this.agents.get(id);
  }

  async createAgent(insertAgent: InsertAgent): Promise<Agent> {
    const agent: Agent = {
      ...insertAgent,
      lastActive: null,
    };
    this.agents.set(agent.id, agent);
    return agent;
  }

  async updateAgent(id: string, data: Partial<InsertAgent>): Promise<Agent | undefined> {
    const existing = this.agents.get(id);
    if (!existing) return undefined;

    const updated: Agent = {
      ...existing,
      ...data,
      lastActive: new Date(),
    };
    this.agents.set(id, updated);
    return updated;
  }

  async deleteAgent(id: string): Promise<boolean> {
    return this.agents.delete(id);
  }

  // Activities
  async getAllActivities(): Promise<Activity[]> {
    return Array.from(this.activities.values()).sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  }

  async getActivitiesByLead(leadId: string): Promise<Activity[]> {
    return Array.from(this.activities.values())
      .filter((a) => a.leadId === leadId)
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  }

  async createActivity(insertActivity: InsertActivity): Promise<Activity> {
    const id = randomUUID();
    const activity: Activity = {
      ...insertActivity,
      id,
      createdAt: new Date(),
    };
    this.activities.set(id, activity);
    return activity;
  }

  async deleteActivity(id: string): Promise<boolean> {
    return this.activities.delete(id);
  }

  // Call Logs
  async getAllCallLogs(): Promise<CallLog[]> {
    return Array.from(this.callLogs.values()).sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  }

  async getCallLogsByLead(leadId: string): Promise<CallLog[]> {
    return Array.from(this.callLogs.values())
      .filter((c) => c.leadId === leadId)
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  }

  async createCallLog(insertCallLog: InsertCallLog): Promise<CallLog> {
    const id = randomUUID();
    const callLog: CallLog = {
      ...insertCallLog,
      id,
      createdAt: new Date(),
    };
    this.callLogs.set(id, callLog);
    return callLog;
  }

  async deleteCallLog(id: string): Promise<boolean> {
    return this.callLogs.delete(id);
  }

  // External Contacts
  async getAllExternalContacts(): Promise<ExternalContact[]> {
    return Array.from(this.externalContacts.values()).sort(
      (a, b) => new Date(b.syncedAt || 0).getTime() - new Date(a.syncedAt || 0).getTime()
    );
  }

  async getExternalContact(id: string): Promise<ExternalContact | undefined> {
    return this.externalContacts.get(id);
  }

  async upsertExternalContact(contact: InsertExternalContact): Promise<ExternalContact> {
    const existing = Array.from(this.externalContacts.values()).find(
      (c) => c.externalId === contact.externalId
    );

    if (existing) {
      const updated: ExternalContact = {
        ...existing,
        ...contact,
        syncedAt: new Date(),
      };
      this.externalContacts.set(existing.id, updated);
      return updated;
    }

    const id = randomUUID();
    const newContact: ExternalContact = {
      ...contact,
      id,
      syncedAt: new Date(),
    };
    this.externalContacts.set(id, newContact);
    return newContact;
  }

  async deleteExternalContact(id: string): Promise<boolean> {
    return this.externalContacts.delete(id);
  }

  // External Conversations
  async getAllExternalConversations(): Promise<ExternalConversation[]> {
    return Array.from(this.externalConversations.values()).sort(
      (a, b) => new Date(b.syncedAt || 0).getTime() - new Date(a.syncedAt || 0).getTime()
    );
  }

  async getExternalConversation(id: string): Promise<ExternalConversation | undefined> {
    return this.externalConversations.get(id);
  }

  async upsertExternalConversation(conversation: InsertExternalConversation): Promise<ExternalConversation> {
    const existing = Array.from(this.externalConversations.values()).find(
      (c) => c.externalId === conversation.externalId
    );

    if (existing) {
      const updated: ExternalConversation = {
        ...existing,
        ...conversation,
        syncedAt: new Date(),
      };
      this.externalConversations.set(existing.id, updated);
      return updated;
    }

    const id = randomUUID();
    const newConversation: ExternalConversation = {
      ...conversation,
      id,
      syncedAt: new Date(),
    };
    this.externalConversations.set(id, newConversation);
    return newConversation;
  }

  async deleteExternalConversation(id: string): Promise<boolean> {
    return this.externalConversations.delete(id);
  }

  // Analytics
  async getAnalyticsSummary(): Promise<{
    totalLeads: number;
    newLeadsToday: number;
    qualifiedLeads: number;
    wonLeads: number;
    conversionRate: number;
    callsMade: number;
  }> {
    const leads = Array.from(this.leads.values());
    const callLogs = Array.from(this.callLogs.values());

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const totalLeads = leads.length;
    const newLeadsToday = leads.filter((l) => l.createdAt && new Date(l.createdAt) >= today).length;
    const qualifiedLeads = leads.filter((l) => l.status === "qualified").length;
    const wonLeads = leads.filter((l) => l.status === "won").length;
    const conversionRate = totalLeads > 0 ? Math.round((wonLeads / totalLeads) * 100) : 0;
    const callsMade = callLogs.length;

    return {
      totalLeads,
      newLeadsToday,
      qualifiedLeads,
      wonLeads,
      conversionRate,
      callsMade,
    };
  }
}

export const storage = new MemStorage();
