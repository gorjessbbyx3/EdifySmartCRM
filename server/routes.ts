import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertLeadSchema, insertActivitySchema, insertCallLogSchema, insertAgentSchema, leadStatusEnum, leadSourceEnum, agentStatusEnum } from "@shared/schema";
import { z } from "zod";

const updateLeadSchema = z.object({
  businessName: z.string().optional(),
  address: z.string().optional(),
  industry: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email().optional().nullable(),
  website: z.string().url().optional().nullable(),
  ownerName: z.string().optional(),
  source: z.enum(leadSourceEnum).optional(),
  sourceUrl: z.string().optional(),
  status: z.enum(leadStatusEnum).optional(),
  confidenceScore: z.number().min(0).max(100).optional(),
  hasWebsite: z.boolean().optional(),
  hasSocialMedia: z.boolean().optional(),
  hasGoogleBusiness: z.boolean().optional(),
  dncRisk: z.boolean().optional(),
  notes: z.string().optional(),
  assignedAgentId: z.string().optional(),
});

const updateAgentSchema = z.object({
  name: z.string().optional(),
  type: z.string().optional(),
  status: z.enum(agentStatusEnum).optional(),
  currentTask: z.string().optional().nullable(),
  leadsProcessed: z.number().optional(),
  successRate: z.number().min(0).max(100).optional(),
  metadata: z.any().optional(),
});

const EDIFY_API_BASE = "https://edifylimited.tech";

async function fetchFromEdifyAPI(endpoint: string) {
  const apiKey = process.env.AGENT_API_KEY;
  if (!apiKey) {
    throw new Error("AGENT_API_KEY not configured");
  }

  const response = await fetch(`${EDIFY_API_BASE}${endpoint}`, {
    headers: {
      "X-Edify-Api-Key": apiKey,
    },
  });

  if (!response.ok) {
    throw new Error(`Edify API error: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  // ============================================================
  // LEADS ENDPOINTS
  // ============================================================

  app.get("/api/leads", async (req, res) => {
    try {
      const leads = await storage.getAllLeads();
      res.json(leads);
    } catch (error) {
      console.error("Error fetching leads:", error);
      res.status(500).json({ error: "Failed to fetch leads" });
    }
  });

  app.get("/api/leads/:id", async (req, res) => {
    try {
      const lead = await storage.getLead(req.params.id);
      if (!lead) {
        return res.status(404).json({ error: "Lead not found" });
      }
      res.json(lead);
    } catch (error) {
      console.error("Error fetching lead:", error);
      res.status(500).json({ error: "Failed to fetch lead" });
    }
  });

  app.post("/api/leads", async (req, res) => {
    try {
      const parsed = insertLeadSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid lead data", details: parsed.error.errors });
      }

      const lead = await storage.createLead(parsed.data);

      await storage.createActivity({
        type: "lead_created",
        description: `New lead created: ${lead.businessName}`,
        leadId: lead.id,
        agentId: null,
        metadata: null,
      });

      res.status(201).json(lead);
    } catch (error) {
      console.error("Error creating lead:", error);
      res.status(500).json({ error: "Failed to create lead" });
    }
  });

  app.patch("/api/leads/:id", async (req, res) => {
    try {
      const parsed = updateLeadSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid lead data", details: parsed.error.errors });
      }

      const existing = await storage.getLead(req.params.id);
      if (!existing) {
        return res.status(404).json({ error: "Lead not found" });
      }

      const updated = await storage.updateLead(req.params.id, parsed.data);

      if (parsed.data.status && parsed.data.status !== existing.status) {
        await storage.createActivity({
          type: "status_changed",
          description: `Lead status changed to ${parsed.data.status}: ${existing.businessName}`,
          leadId: req.params.id,
          agentId: null,
          metadata: { oldStatus: existing.status, newStatus: parsed.data.status },
        });
      }

      res.json(updated);
    } catch (error) {
      console.error("Error updating lead:", error);
      res.status(500).json({ error: "Failed to update lead" });
    }
  });

  app.delete("/api/leads/:id", async (req, res) => {
    try {
      const success = await storage.deleteLead(req.params.id);
      if (!success) {
        return res.status(404).json({ error: "Lead not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting lead:", error);
      res.status(500).json({ error: "Failed to delete lead" });
    }
  });

  // ============================================================
  // AGENTS ENDPOINTS
  // ============================================================

  app.get("/api/agents", async (req, res) => {
    try {
      const agents = await storage.getAllAgents();
      res.json(agents);
    } catch (error) {
      console.error("Error fetching agents:", error);
      res.status(500).json({ error: "Failed to fetch agents" });
    }
  });

  app.get("/api/agents/:id", async (req, res) => {
    try {
      const agent = await storage.getAgent(req.params.id);
      if (!agent) {
        return res.status(404).json({ error: "Agent not found" });
      }
      res.json(agent);
    } catch (error) {
      console.error("Error fetching agent:", error);
      res.status(500).json({ error: "Failed to fetch agent" });
    }
  });

  app.patch("/api/agents/:id", async (req, res) => {
    try {
      const parsed = updateAgentSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid agent data", details: parsed.error.errors });
      }

      const updated = await storage.updateAgent(req.params.id, parsed.data);
      if (!updated) {
        return res.status(404).json({ error: "Agent not found" });
      }

      await storage.createActivity({
        type: "agent_action",
        description: `Agent ${updated.name} status changed to ${updated.status}`,
        agentId: updated.id,
        leadId: null,
        metadata: null,
      });

      res.json(updated);
    } catch (error) {
      console.error("Error updating agent:", error);
      res.status(500).json({ error: "Failed to update agent" });
    }
  });

  app.post("/api/agents", async (req, res) => {
    try {
      const parsed = insertAgentSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid agent data", details: parsed.error.errors });
      }

      const agent = await storage.createAgent(parsed.data);
      res.status(201).json(agent);
    } catch (error) {
      console.error("Error creating agent:", error);
      res.status(500).json({ error: "Failed to create agent" });
    }
  });

  app.delete("/api/agents/:id", async (req, res) => {
    try {
      const success = await storage.deleteAgent(req.params.id);
      if (!success) {
        return res.status(404).json({ error: "Agent not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting agent:", error);
      res.status(500).json({ error: "Failed to delete agent" });
    }
  });

  app.post("/api/agents/:id/run", async (req, res) => {
    try {
      const agent = await storage.getAgent(req.params.id);
      if (!agent) {
        return res.status(404).json({ error: "Agent not found" });
      }

      const updated = await storage.updateAgent(req.params.id, {
        status: "busy",
        currentTask: `Processing leads - started at ${new Date().toLocaleTimeString()}`,
      });

      await storage.createActivity({
        type: "agent_action",
        description: `Agent ${agent.name} started processing leads`,
        agentId: agent.id,
        leadId: null,
        metadata: null,
      });

      setTimeout(async () => {
        const leadsProcessed = Math.floor(Math.random() * 10) + 5;
        await storage.updateAgent(req.params.id, {
          status: "online",
          currentTask: null,
          leadsProcessed: (agent.leadsProcessed || 0) + leadsProcessed,
          successRate: Math.min(100, (agent.successRate || 0) + Math.floor(Math.random() * 5)),
        });

        await storage.createActivity({
          type: "agent_action",
          description: `Agent ${agent.name} completed processing ${leadsProcessed} leads`,
          agentId: agent.id,
          leadId: null,
          metadata: { leadsProcessed },
        });
      }, 5000);

      res.json(updated);
    } catch (error) {
      console.error("Error running agent:", error);
      res.status(500).json({ error: "Failed to run agent" });
    }
  });

  // ============================================================
  // ACTIVITIES ENDPOINTS
  // ============================================================

  app.get("/api/activities", async (req, res) => {
    try {
      const activities = await storage.getAllActivities();
      res.json(activities);
    } catch (error) {
      console.error("Error fetching activities:", error);
      res.status(500).json({ error: "Failed to fetch activities" });
    }
  });

  app.post("/api/activities", async (req, res) => {
    try {
      const parsed = insertActivitySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid activity data" });
      }

      const activity = await storage.createActivity(parsed.data);
      res.status(201).json(activity);
    } catch (error) {
      console.error("Error creating activity:", error);
      res.status(500).json({ error: "Failed to create activity" });
    }
  });

  app.delete("/api/activities/:id", async (req, res) => {
    try {
      const success = await storage.deleteActivity(req.params.id);
      if (!success) {
        return res.status(404).json({ error: "Activity not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting activity:", error);
      res.status(500).json({ error: "Failed to delete activity" });
    }
  });

  // ============================================================
  // CALL LOGS ENDPOINTS
  // ============================================================

  app.get("/api/call-logs", async (req, res) => {
    try {
      const callLogs = await storage.getAllCallLogs();
      res.json(callLogs);
    } catch (error) {
      console.error("Error fetching call logs:", error);
      res.status(500).json({ error: "Failed to fetch call logs" });
    }
  });

  app.post("/api/call-logs", async (req, res) => {
    try {
      const parsed = insertCallLogSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid call log data" });
      }

      const callLog = await storage.createCallLog(parsed.data);

      await storage.createActivity({
        type: "call_made",
        description: `Call made with outcome: ${callLog.outcome || "unknown"}`,
        leadId: callLog.leadId,
        agentId: callLog.agentId,
        metadata: { duration: callLog.duration, sentiment: callLog.sentiment },
      });

      res.status(201).json(callLog);
    } catch (error) {
      console.error("Error creating call log:", error);
      res.status(500).json({ error: "Failed to create call log" });
    }
  });

  app.delete("/api/call-logs/:id", async (req, res) => {
    try {
      const success = await storage.deleteCallLog(req.params.id);
      if (!success) {
        return res.status(404).json({ error: "Call log not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting call log:", error);
      res.status(500).json({ error: "Failed to delete call log" });
    }
  });

  // ============================================================
  // ANALYTICS ENDPOINTS
  // ============================================================

  app.get("/api/analytics/summary", async (req, res) => {
    try {
      const summary = await storage.getAnalyticsSummary();
      res.json(summary);
    } catch (error) {
      console.error("Error fetching analytics:", error);
      res.status(500).json({ error: "Failed to fetch analytics" });
    }
  });

  app.get("/api/analytics/page-views", async (req, res) => {
    try {
      const stats = await fetchFromEdifyAPI("/api/crm/analytics/stats");
      res.json(stats);
    } catch (error) {
      console.error("Error fetching page views:", error);
      res.json([]);
    }
  });

  // ============================================================
  // EXTERNAL CRM SYNC ENDPOINTS
  // ============================================================

  app.get("/api/external/contacts", async (req, res) => {
    try {
      const contacts = await storage.getAllExternalContacts();
      res.json(contacts);
    } catch (error) {
      console.error("Error fetching external contacts:", error);
      res.status(500).json({ error: "Failed to fetch external contacts" });
    }
  });

  app.get("/api/external/conversations", async (req, res) => {
    try {
      const conversations = await storage.getAllExternalConversations();
      res.json(conversations);
    } catch (error) {
      console.error("Error fetching external conversations:", error);
      res.status(500).json({ error: "Failed to fetch external conversations" });
    }
  });

  app.get("/api/external/analytics/stats", async (req, res) => {
    try {
      const stats = await fetchFromEdifyAPI("/api/crm/analytics/stats");
      res.json(stats);
    } catch (error) {
      console.error("Error fetching external analytics:", error);
      res.json([]);
    }
  });

  app.post("/api/external/sync", async (req, res) => {
    try {
      let contactsCount = 0;
      let conversationsCount = 0;

      try {
        const contacts = await fetchFromEdifyAPI("/api/crm/contacts");
        if (Array.isArray(contacts)) {
          for (const contact of contacts) {
            await storage.upsertExternalContact({
              externalId: contact.id,
              name: contact.name,
              email: contact.email,
              message: contact.message,
              createdAt: contact.createdAt ? new Date(contact.createdAt) : null,
            });
            contactsCount++;
          }
        }
      } catch (e) {
        console.error("Error syncing contacts:", e);
      }

      try {
        const conversations = await fetchFromEdifyAPI("/api/crm/conversations");
        if (Array.isArray(conversations)) {
          for (const conv of conversations) {
            let messages = null;
            try {
              messages = await fetchFromEdifyAPI(`/api/crm/conversations/${conv.id}/messages`);
            } catch (e) {
              console.error(`Error fetching messages for conversation ${conv.id}:`, e);
            }

            await storage.upsertExternalConversation({
              externalId: conv.id,
              title: conv.title,
              messages: messages,
              createdAt: conv.createdAt ? new Date(conv.createdAt) : null,
            });
            conversationsCount++;
          }
        }
      } catch (e) {
        console.error("Error syncing conversations:", e);
      }

      await storage.createActivity({
        type: "agent_action",
        description: `Synced ${contactsCount} contacts and ${conversationsCount} conversations from Edify CRM`,
        agentId: null,
        leadId: null,
        metadata: { contactsCount, conversationsCount },
      });

      res.json({ success: true, contactsCount, conversationsCount });
    } catch (error) {
      console.error("Error syncing external data:", error);
      res.status(500).json({ error: "Failed to sync external data" });
    }
  });

  app.post("/api/external/contacts/:id/import", async (req, res) => {
    try {
      const contact = await storage.getExternalContact(req.params.id);
      if (!contact) {
        return res.status(404).json({ error: "Contact not found" });
      }

      const nameParts = contact.name.split(" ");
      const lead = await storage.createLead({
        businessName: contact.name,
        email: contact.email,
        ownerName: contact.name,
        source: "api",
        status: "new",
        notes: contact.message || undefined,
        confidenceScore: 50,
      });

      await storage.createActivity({
        type: "lead_created",
        description: `Lead imported from external contact: ${contact.name}`,
        leadId: lead.id,
        agentId: null,
        metadata: { externalContactId: contact.externalId },
      });

      res.json(lead);
    } catch (error) {
      console.error("Error importing contact:", error);
      res.status(500).json({ error: "Failed to import contact" });
    }
  });

  return httpServer;
}
