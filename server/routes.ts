import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { eventBus } from "./eventBus";
import { runCrawlerAgent, runVerifierAgent, runContactAgent, runCallerAgent, isVapiConfigured, handleVapiWebhook, runNurturerAgent, processScheduledMessages, handleMessageEngagement, handleEmailReply, isNurturingConfigured } from "./ai/agents";
import { isAIConfigured } from "./ai/client";
import { generateSampleSite, getSampleSiteBySlug, recordSampleSiteView, generateSampleSiteHTML } from "./services/sampleSiteGenerator";
import { 
  insertLeadSchema, insertBusinessSchema, insertContactSchema, 
  insertCallSchema, insertCallTranscriptSchema, insertCallOutcomeSchema,
  insertWebFormSubmissionSchema, insertMeetingSchema, insertActivityLogSchema,
  insertAgentSchema, insertAgentTaskSchema, insertEventSchema,
  insertCallerAgentStateSchema, insertClientSchema, insertClientAssetSchema, insertClientNoteSchema,
  leadStatusEnum, agentStatusEnum, businessSourceEnum, eventTypeEnum,
  clientStatusEnum, assetTypeEnum, assetStatusEnum,
  salesPsychologyPrinciples, objectionStrategies, eventSubscriptions,
} from "@shared/schema";
import { z } from "zod";

const updateBusinessSchema = z.object({
  name: z.string().optional(),
  industry: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  zip: z.string().optional(),
  country: z.string().optional(),
  source: z.enum(businessSourceEnum).optional(),
});

const updateLeadSchema = z.object({
  businessId: z.string().optional(),
  organizationId: z.string().optional(),
  status: z.enum(leadStatusEnum).optional(),
  score: z.number().min(0).max(100).optional(),
  assignedTo: z.string().optional().nullable(),
});

const updateAgentSchema = z.object({
  name: z.string().optional(),
  type: z.string().optional(),
  status: z.enum(agentStatusEnum).optional(),
  version: z.string().optional(),
});

const EDIFY_API_BASE = "https://edifylimited.tech";

async function fetchFromEdifyAPI(endpoint: string) {
  try {
    const apiKey = process.env.AGENT_API_KEY;
    const response = await fetch(`${EDIFY_API_BASE}${endpoint}`, {
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
    });
    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error(`Edify API error for ${endpoint}:`, error);
    throw error;
  }
}

export async function registerRoutes(server: Server, app: Express): Promise<void> {
  
  // ============================================================
  // BUSINESS ENDPOINTS
  // ============================================================
  
  app.get("/api/businesses", async (req, res) => {
    try {
      const businesses = await storage.getAllBusinesses();
      res.json(businesses);
    } catch (error) {
      console.error("Error fetching businesses:", error);
      res.status(500).json({ error: "Failed to fetch businesses" });
    }
  });

  app.get("/api/businesses/:id", async (req, res) => {
    try {
      const business = await storage.getBusiness(req.params.id);
      if (!business) {
        return res.status(404).json({ error: "Business not found" });
      }
      res.json(business);
    } catch (error) {
      console.error("Error fetching business:", error);
      res.status(500).json({ error: "Failed to fetch business" });
    }
  });

  app.post("/api/businesses", async (req, res) => {
    try {
      const parsed = insertBusinessSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid business data", details: parsed.error.errors });
      }

      const business = await storage.createBusiness(parsed.data);
      
      await storage.createActivityLog({
        actorType: "user",
        actorId: null,
        action: "business_created",
        metadata: { businessName: business.name },
      });

      res.status(201).json(business);
    } catch (error) {
      console.error("Error creating business:", error);
      res.status(500).json({ error: "Failed to create business" });
    }
  });

  app.patch("/api/businesses/:id", async (req, res) => {
    try {
      const parsed = updateBusinessSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid business data", details: parsed.error.errors });
      }

      const updated = await storage.updateBusiness(req.params.id, parsed.data);
      if (!updated) {
        return res.status(404).json({ error: "Business not found" });
      }
      res.json(updated);
    } catch (error) {
      console.error("Error updating business:", error);
      res.status(500).json({ error: "Failed to update business" });
    }
  });

  app.delete("/api/businesses/:id", async (req, res) => {
    try {
      const success = await storage.deleteBusiness(req.params.id);
      if (!success) {
        return res.status(404).json({ error: "Business not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting business:", error);
      res.status(500).json({ error: "Failed to delete business" });
    }
  });

  // ============================================================
  // LEAD ENDPOINTS
  // ============================================================

  app.get("/api/leads", async (req, res) => {
    try {
      const leads = await storage.getAllLeads();
      const businesses = await storage.getAllBusinesses();
      const businessMap = new Map(businesses.map(b => [b.id, b]));
      
      const enrichedLeads = leads.map(lead => ({
        ...lead,
        business: businessMap.get(lead.businessId) || null,
      }));
      
      res.json(enrichedLeads);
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
      
      const business = await storage.getBusiness(lead.businessId);
      const contacts = await storage.getContactsByBusiness(lead.businessId);
      const onlinePresence = await storage.getOnlinePresenceByBusiness(lead.businessId);
      
      res.json({ ...lead, business, contacts, onlinePresence });
    } catch (error) {
      console.error("Error fetching lead:", error);
      res.status(500).json({ error: "Failed to fetch lead" });
    }
  });

  app.post("/api/leads", async (req, res) => {
    try {
      const { business: businessData, ...leadData } = req.body;
      
      let businessId = leadData.businessId;
      
      if (businessData && !businessId) {
        const parsedBusiness = insertBusinessSchema.safeParse(businessData);
        if (!parsedBusiness.success) {
          return res.status(400).json({ error: "Invalid business data", details: parsedBusiness.error.errors });
        }
        const business = await storage.createBusiness(parsedBusiness.data);
        businessId = business.id;
      }
      
      if (!businessId) {
        return res.status(400).json({ error: "businessId or business data is required" });
      }
      
      const leadPayload = { ...leadData, businessId };
      const parsed = insertLeadSchema.safeParse(leadPayload);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid lead data", details: parsed.error.errors });
      }

      const lead = await storage.createLead(parsed.data);
      
      // Emit LEAD_CREATED event
      await eventBus.publish("LEAD_CREATED", {
        lead_id: lead.id,
        business_id: lead.businessId,
        organization_id: lead.organizationId,
        initial_score: lead.score,
      }, { sourceAgent: "user-ui" });

      await storage.createActivityLog({
        actorType: "user",
        actorId: null,
        leadId: lead.id,
        action: "lead_created",
        metadata: { businessId },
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
        // Emit LEAD_STATUS_UPDATED event
        await eventBus.publish("LEAD_STATUS_UPDATED", {
          lead_id: req.params.id,
          previous_status: existing.status,
          new_status: parsed.data.status,
          reason: "User manual update",
        }, { sourceAgent: "user-ui" });

        await storage.createActivityLog({
          actorType: "user",
          actorId: null,
          leadId: req.params.id,
          action: "lead_status_changed",
          metadata: { oldStatus: existing.status, newStatus: parsed.data.status },
        });

        // Auto-convert to client when lead is closed (won)
        if (parsed.data.status === "closed") {
          const existingClient = await storage.getClientByLead(req.params.id);
          if (!existingClient) {
            const client = await storage.createClient({
              businessId: existing.businessId,
              leadId: existing.id,
              organizationId: existing.organizationId,
              status: "active",
              monthlyRevenue: 0,
              contractStart: new Date(),
            });

            await storage.createActivityLog({
              actorType: "system",
              actorId: "auto-convert",
              leadId: req.params.id,
              action: "lead_auto_converted_to_client",
              metadata: { clientId: client.id },
            });
          }
        }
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
  // CONTACT ENDPOINTS
  // ============================================================

  app.get("/api/contacts", async (req, res) => {
    try {
      const contacts = await storage.getAllContacts();
      res.json(contacts);
    } catch (error) {
      console.error("Error fetching contacts:", error);
      res.status(500).json({ error: "Failed to fetch contacts" });
    }
  });

  app.get("/api/businesses/:businessId/contacts", async (req, res) => {
    try {
      const contacts = await storage.getContactsByBusiness(req.params.businessId);
      res.json(contacts);
    } catch (error) {
      console.error("Error fetching contacts:", error);
      res.status(500).json({ error: "Failed to fetch contacts" });
    }
  });

  app.post("/api/contacts", async (req, res) => {
    try {
      const parsed = insertContactSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid contact data", details: parsed.error.errors });
      }

      const contact = await storage.createContact(parsed.data);
      
      await storage.createActivityLog({
        actorType: "agent",
        actorId: "contact-agent",
        action: "contact_created",
        metadata: { contactName: contact.fullName, businessId: contact.businessId },
      });

      res.status(201).json(contact);
    } catch (error) {
      console.error("Error creating contact:", error);
      res.status(500).json({ error: "Failed to create contact" });
    }
  });

  app.delete("/api/contacts/:id", async (req, res) => {
    try {
      const success = await storage.deleteContact(req.params.id);
      if (!success) {
        return res.status(404).json({ error: "Contact not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting contact:", error);
      res.status(500).json({ error: "Failed to delete contact" });
    }
  });

  // ============================================================
  // AGENT ENDPOINTS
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
      
      const tasks = await storage.getAgentTasksByAgent(req.params.id);
      res.json({ ...agent, tasks });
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

      await storage.createActivityLog({
        actorType: "user",
        actorId: null,
        action: "agent_status_changed",
        metadata: { agentId: updated.id, status: updated.status },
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

      if (["crawler", "verifier", "contact"].includes(agent.type) && !isAIConfigured()) {
        return res.status(400).json({ 
          error: "AI integration not configured",
          message: "Please ensure Replit AI Integrations is set up before running AI-powered agents."
        });
      }

      const updated = await storage.updateAgent(req.params.id, { status: "active" });
      
      const task = await storage.createAgentTask({
        agentId: req.params.id,
        taskType: `${agent.type}_run`,
        payload: req.body.payload || {},
        status: "running",
        startedAt: new Date(),
        completedAt: null,
      });

      await storage.createActivityLog({
        actorType: "agent",
        actorId: agent.id,
        action: "agent_task_started",
        metadata: { taskId: task.id, taskType: task.taskType },
      });

      const runAgentAsync = async () => {
        try {
          let result: unknown = null;
          const payload = req.body.payload || {};

          switch (agent.type) {
            case "crawler":
              result = await runCrawlerAgent(agent.id, payload);
              break;
            case "verifier":
              if (payload.businessId) {
                result = await runVerifierAgent(agent.id, payload);
              } else {
                const businesses = await storage.getAllBusinesses();
                for (const biz of businesses.slice(0, 5)) {
                  await runVerifierAgent(agent.id, { businessId: biz.id });
                }
                result = { processed: Math.min(businesses.length, 5) };
              }
              break;
            case "contact":
              if (payload.businessId) {
                result = await runContactAgent(agent.id, payload);
              } else {
                const businesses = await storage.getAllBusinesses();
                for (const biz of businesses.slice(0, 5)) {
                  await runContactAgent(agent.id, { businessId: biz.id });
                }
                result = { processed: Math.min(businesses.length, 5) };
              }
              break;
            case "caller":
              if (!isVapiConfigured()) {
                throw new Error("Vapi not configured. Set VAPI_API_KEY and VAPI_PHONE_NUMBER_ID environment variables.");
              }
              if (payload.leadId && payload.contactId) {
                result = await runCallerAgent(agent.id, { leadId: payload.leadId, contactId: payload.contactId });
              } else {
                throw new Error("Caller agent requires leadId and contactId in payload");
              }
              break;
            case "nurturer":
              if (payload.businessId) {
                result = await runNurturerAgent(agent.id, { businessId: payload.businessId, contactId: payload.contactId });
              } else {
                // Process any pending scheduled messages
                const sentCount = await processScheduledMessages(agent.id);
                result = { processed: sentCount, message: "Processed scheduled nurturing messages" };
              }
              break;
            default:
              result = { message: `Agent type ${agent.type} not yet implemented` };
          }

          await storage.updateAgentTask(task.id, { 
            status: "completed", 
            completedAt: new Date(),
            payload: result as any,
          });
          
          await storage.createActivityLog({
            actorType: "agent",
            actorId: agent.id,
            action: "agent_task_completed",
            metadata: { taskId: task.id, result },
          });
        } catch (error) {
          console.error(`Agent ${agent.id} error:`, error);
          await storage.updateAgentTask(task.id, { 
            status: "failed",
            completedAt: new Date(),
          });

          await eventBus.publish("AGENT_ERROR", {
            agent_id: agent.id,
            task_id: task.id,
            error: error instanceof Error ? error.message : "Unknown error",
          }, { sourceAgent: agent.id });
        } finally {
          await storage.updateAgent(req.params.id, { status: "paused" });
        }
      };

      runAgentAsync();

      res.json({ ...updated, currentTask: task });
    } catch (error) {
      console.error("Error running agent:", error);
      res.status(500).json({ error: "Failed to run agent" });
    }
  });

  // ============================================================
  // AGENT TASKS ENDPOINTS
  // ============================================================

  app.get("/api/agent-tasks", async (req, res) => {
    try {
      const tasks = await storage.getAllAgentTasks();
      res.json(tasks);
    } catch (error) {
      console.error("Error fetching agent tasks:", error);
      res.status(500).json({ error: "Failed to fetch agent tasks" });
    }
  });

  // ============================================================
  // CALL ENDPOINTS
  // ============================================================

  app.get("/api/calls", async (req, res) => {
    try {
      const calls = await storage.getAllCalls();
      res.json(calls);
    } catch (error) {
      console.error("Error fetching calls:", error);
      res.status(500).json({ error: "Failed to fetch calls" });
    }
  });

  app.get("/api/leads/:leadId/calls", async (req, res) => {
    try {
      const calls = await storage.getCallsByLead(req.params.leadId);
      res.json(calls);
    } catch (error) {
      console.error("Error fetching calls:", error);
      res.status(500).json({ error: "Failed to fetch calls" });
    }
  });

  app.post("/api/calls", async (req, res) => {
    try {
      const parsed = insertCallSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid call data", details: parsed.error.errors });
      }

      const call = await storage.createCall(parsed.data);

      await storage.createActivityLog({
        actorType: "agent",
        actorId: call.agentId || "caller-agent",
        leadId: call.leadId,
        action: "call_made",
        metadata: { callId: call.id, status: call.callStatus },
      });

      res.status(201).json(call);
    } catch (error) {
      console.error("Error creating call:", error);
      res.status(500).json({ error: "Failed to create call" });
    }
  });

  app.post("/api/calls/:callId/transcript", async (req, res) => {
    try {
      const parsed = insertCallTranscriptSchema.safeParse({ ...req.body, callId: req.params.callId });
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid transcript data", details: parsed.error.errors });
      }

      const transcript = await storage.createCallTranscript(parsed.data);
      res.status(201).json(transcript);
    } catch (error) {
      console.error("Error creating transcript:", error);
      res.status(500).json({ error: "Failed to create transcript" });
    }
  });

  app.post("/api/calls/:callId/outcome", async (req, res) => {
    try {
      const parsed = insertCallOutcomeSchema.safeParse({ ...req.body, callId: req.params.callId });
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid outcome data", details: parsed.error.errors });
      }

      const outcome = await storage.createCallOutcome(parsed.data);
      res.status(201).json(outcome);
    } catch (error) {
      console.error("Error creating outcome:", error);
      res.status(500).json({ error: "Failed to create outcome" });
    }
  });

  // ============================================================
  // VAPI CALLING ENDPOINTS
  // ============================================================

  app.get("/api/vapi/status", async (req, res) => {
    res.json({ 
      configured: isVapiConfigured(),
      message: isVapiConfigured() 
        ? "Vapi is configured and ready for calls" 
        : "Vapi not configured. Set VAPI_API_KEY and VAPI_PHONE_NUMBER_ID."
    });
  });

  app.post("/api/vapi/call", async (req, res) => {
    try {
      if (!isVapiConfigured()) {
        return res.status(400).json({ 
          error: "Vapi not configured",
          message: "Set VAPI_API_KEY and VAPI_PHONE_NUMBER_ID environment variables." 
        });
      }

      const { leadId, contactId } = req.body;
      if (!leadId || !contactId) {
        return res.status(400).json({ error: "leadId and contactId are required" });
      }

      const caller = await storage.getAgentByType("caller");
      if (!caller) {
        return res.status(404).json({ error: "Caller agent not found" });
      }

      const result = await runCallerAgent(caller.id, { leadId, contactId });
      res.status(201).json(result);
    } catch (error) {
      console.error("Error initiating call:", error);
      res.status(500).json({ 
        error: "Failed to initiate call", 
        message: error instanceof Error ? error.message : "Unknown error" 
      });
    }
  });

  app.post("/api/vapi/webhook", async (req, res) => {
    try {
      console.log("Vapi webhook received:", req.body.type);
      await handleVapiWebhook(req.body);
      res.status(200).send("OK");
    } catch (error) {
      console.error("Vapi webhook error:", error);
      res.status(500).json({ error: "Webhook processing failed" });
    }
  });

  // ============================================================
  // WEB FORM SUBMISSION ENDPOINTS
  // ============================================================

  app.get("/api/web-form-submissions", async (req, res) => {
    try {
      const submissions = await storage.getAllWebFormSubmissions();
      res.json(submissions);
    } catch (error) {
      console.error("Error fetching submissions:", error);
      res.status(500).json({ error: "Failed to fetch submissions" });
    }
  });

  app.post("/api/web-form-submissions", async (req, res) => {
    try {
      const parsed = insertWebFormSubmissionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid submission data", details: parsed.error.errors });
      }

      const submission = await storage.createWebFormSubmission(parsed.data);

      await storage.createActivityLog({
        actorType: "agent",
        actorId: "form-agent",
        leadId: submission.leadId,
        action: "web_form_submitted",
        metadata: { endpoint: submission.endpoint, status: submission.responseStatus },
      });

      res.status(201).json(submission);
    } catch (error) {
      console.error("Error creating submission:", error);
      res.status(500).json({ error: "Failed to create submission" });
    }
  });

  // ============================================================
  // MEETING ENDPOINTS
  // ============================================================

  app.get("/api/meetings", async (req, res) => {
    try {
      const meetings = await storage.getAllMeetings();
      res.json(meetings);
    } catch (error) {
      console.error("Error fetching meetings:", error);
      res.status(500).json({ error: "Failed to fetch meetings" });
    }
  });

  app.post("/api/meetings", async (req, res) => {
    try {
      const parsed = insertMeetingSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid meeting data", details: parsed.error.errors });
      }

      const meeting = await storage.createMeeting(parsed.data);

      await storage.createActivityLog({
        actorType: "user",
        actorId: null,
        leadId: meeting.leadId,
        action: "meeting_scheduled",
        metadata: { meetingId: meeting.id, scheduledAt: meeting.scheduledAt },
      });

      res.status(201).json(meeting);
    } catch (error) {
      console.error("Error creating meeting:", error);
      res.status(500).json({ error: "Failed to create meeting" });
    }
  });

  // ============================================================
  // ACTIVITY LOG ENDPOINTS
  // ============================================================

  app.get("/api/activity-logs", async (req, res) => {
    try {
      const { agentId, limit } = req.query;
      let logs = await storage.getAllActivityLogs();
      
      // Filter by agentId if provided
      if (agentId && typeof agentId === "string") {
        logs = logs.filter(log => log.actorType === "agent" && log.actorId === agentId);
      }
      
      // Limit results if provided
      if (limit && typeof limit === "string") {
        const limitNum = parseInt(limit, 10);
        if (!isNaN(limitNum) && limitNum > 0) {
          logs = logs.slice(0, limitNum);
        }
      }
      
      res.json(logs);
    } catch (error) {
      console.error("Error fetching activity logs:", error);
      res.status(500).json({ error: "Failed to fetch activity logs" });
    }
  });

  // Get activity logs for a specific agent
  app.get("/api/agents/:id/logs", async (req, res) => {
    try {
      const agentId = req.params.id;
      const logs = await storage.getAllActivityLogs();
      const agentLogs = logs.filter(log => log.actorType === "agent" && log.actorId === agentId);
      res.json(agentLogs);
    } catch (error) {
      console.error("Error fetching agent logs:", error);
      res.status(500).json({ error: "Failed to fetch agent logs" });
    }
  });

  app.post("/api/activity-logs", async (req, res) => {
    try {
      const parsed = insertActivityLogSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid activity log data", details: parsed.error.errors });
      }

      const log = await storage.createActivityLog(parsed.data);
      res.status(201).json(log);
    } catch (error) {
      console.error("Error creating activity log:", error);
      res.status(500).json({ error: "Failed to create activity log" });
    }
  });

  app.delete("/api/activity-logs/:id", async (req, res) => {
    try {
      const success = await storage.deleteActivityLog(req.params.id);
      if (!success) {
        return res.status(404).json({ error: "Activity log not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting activity log:", error);
      res.status(500).json({ error: "Failed to delete activity log" });
    }
  });

  // ============================================================
  // AUDIT LOG ENDPOINTS
  // ============================================================

  app.get("/api/audit-logs", async (req, res) => {
    try {
      const logs = await storage.getAllAuditLogs();
      res.json(logs);
    } catch (error) {
      console.error("Error fetching audit logs:", error);
      res.status(500).json({ error: "Failed to fetch audit logs" });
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

  app.post("/api/external/sync/contacts", async (req, res) => {
    try {
      const externalContacts = await fetchFromEdifyAPI("/api/crm/contacts");
      const synced = [];
      
      for (const contact of externalContacts) {
        const savedContact = await storage.upsertExternalContact({
          externalId: contact.id,
          name: contact.name,
          email: contact.email,
          message: contact.message,
          createdAt: contact.createdAt ? new Date(contact.createdAt) : null,
        });
        synced.push(savedContact);
      }

      await storage.createActivityLog({
        actorType: "user",
        actorId: null,
        action: "external_contacts_synced",
        metadata: { count: synced.length },
      });

      res.json({ synced: synced.length, contacts: synced });
    } catch (error) {
      console.error("Error syncing contacts:", error);
      res.status(500).json({ error: "Failed to sync contacts from Edify API" });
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

  app.post("/api/external/sync/conversations", async (req, res) => {
    try {
      const externalConversations = await fetchFromEdifyAPI("/api/crm/conversations");
      const synced = [];
      
      for (const conv of externalConversations) {
        const savedConv = await storage.upsertExternalConversation({
          externalId: conv.id,
          title: conv.title,
          messages: conv.messages,
          createdAt: conv.createdAt ? new Date(conv.createdAt) : null,
        });
        synced.push(savedConv);
      }

      await storage.createActivityLog({
        actorType: "user",
        actorId: null,
        action: "external_conversations_synced",
        metadata: { count: synced.length },
      });

      res.json({ synced: synced.length, conversations: synced });
    } catch (error) {
      console.error("Error syncing conversations:", error);
      res.status(500).json({ error: "Failed to sync conversations from Edify API" });
    }
  });

  // ============================================================
  // EVENT SYSTEM ENDPOINTS
  // ============================================================
  
  eventBus.setPersistFunction(async (event) => {
    return await storage.createEvent(event);
  });

  app.get("/api/events", async (req, res) => {
    try {
      const { type, correlationId, limit } = req.query;
      let events;
      
      if (correlationId && typeof correlationId === "string") {
        events = await storage.getEventsByCorrelation(correlationId);
      } else if (type && typeof type === "string") {
        events = await storage.getEventsByType(type);
      } else {
        events = await storage.getAllEvents();
      }
      
      if (limit && typeof limit === "string") {
        events = events.slice(0, parseInt(limit, 10));
      }
      
      res.json(events);
    } catch (error) {
      console.error("Error fetching events:", error);
      res.status(500).json({ error: "Failed to fetch events" });
    }
  });

  app.get("/api/events/types", async (req, res) => {
    res.json(eventTypeEnum);
  });

  app.get("/api/events/subscriptions", async (req, res) => {
    res.json(eventSubscriptions);
  });

  app.post("/api/events", async (req, res) => {
    try {
      const parsed = insertEventSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid event data", details: parsed.error.errors });
      }

      const event = await eventBus.publish(
        parsed.data.eventType as any,
        parsed.data.payload as Record<string, any>,
        {
          sourceAgent: parsed.data.sourceAgent || undefined,
          correlationId: parsed.data.correlationId || undefined,
        }
      );
      
      res.status(201).json(event);
    } catch (error) {
      console.error("Error publishing event:", error);
      res.status(500).json({ error: "Failed to publish event" });
    }
  });

  app.post("/api/events/:id/processed", async (req, res) => {
    try {
      const event = await storage.markEventProcessed(req.params.id);
      if (!event) {
        return res.status(404).json({ error: "Event not found" });
      }
      res.json(event);
    } catch (error) {
      console.error("Error marking event processed:", error);
      res.status(500).json({ error: "Failed to mark event processed" });
    }
  });

  app.get("/api/events/correlation/:correlationId", async (req, res) => {
    try {
      const events = await storage.getEventsByCorrelation(req.params.correlationId);
      res.json(events);
    } catch (error) {
      console.error("Error fetching correlated events:", error);
      res.status(500).json({ error: "Failed to fetch correlated events" });
    }
  });

  // ============================================================
  // CALLER AGENT STATE ENDPOINTS
  // ============================================================

  app.get("/api/caller-states/:callId", async (req, res) => {
    try {
      const state = await storage.getCallerAgentState(req.params.callId);
      if (!state) {
        return res.status(404).json({ error: "Caller state not found" });
      }
      res.json(state);
    } catch (error) {
      console.error("Error fetching caller state:", error);
      res.status(500).json({ error: "Failed to fetch caller state" });
    }
  });

  app.post("/api/caller-states", async (req, res) => {
    try {
      const parsed = insertCallerAgentStateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid caller state data", details: parsed.error.errors });
      }

      const state = await storage.createCallerAgentState(parsed.data);
      res.status(201).json(state);
    } catch (error) {
      console.error("Error creating caller state:", error);
      res.status(500).json({ error: "Failed to create caller state" });
    }
  });

  app.patch("/api/caller-states/:callId", async (req, res) => {
    try {
      const state = await storage.updateCallerAgentState(req.params.callId, req.body);
      if (!state) {
        return res.status(404).json({ error: "Caller state not found" });
      }
      res.json(state);
    } catch (error) {
      console.error("Error updating caller state:", error);
      res.status(500).json({ error: "Failed to update caller state" });
    }
  });

  // ============================================================
  // SALES PSYCHOLOGY FRAMEWORK ENDPOINTS
  // ============================================================

  app.get("/api/psychology/principles", async (req, res) => {
    res.json(salesPsychologyPrinciples);
  });

  app.get("/api/psychology/objections", async (req, res) => {
    res.json(objectionStrategies);
  });

  app.post("/api/psychology/analyze-objection", async (req, res) => {
    try {
      const { objectionType, context } = req.body;
      
      if (!objectionType || !(objectionType in objectionStrategies)) {
        return res.status(400).json({ 
          error: "Invalid objection type",
          validTypes: Object.keys(objectionStrategies),
        });
      }
      
      const strategy = objectionStrategies.find(s => s.type === objectionType);
      
      if (!strategy) {
        return res.status(400).json({ error: "Unknown objection type" });
      }
      
      res.json({
        objectionType,
        root: strategy.root,
        strategy: strategy.strategy,
        suggestedResponse: strategy.strategy,
        context,
      });
    } catch (error) {
      console.error("Error analyzing objection:", error);
      res.status(500).json({ error: "Failed to analyze objection" });
    }
  });

  // ============================================================
  // CLIENT ENDPOINTS
  // ============================================================

  app.get("/api/clients", async (req, res) => {
    try {
      const clients = await storage.getAllClients();
      const enrichedClients = await Promise.all(
        clients.map(async (client) => {
          const business = await storage.getBusiness(client.businessId);
          const assets = await storage.getAssetsByClient(client.id);
          return {
            ...client,
            business,
            assetCount: assets.length,
            totalAssetCost: assets.reduce((sum, a) => sum + (a.cost || 0), 0),
          };
        })
      );
      res.json(enrichedClients);
    } catch (error) {
      console.error("Error fetching clients:", error);
      res.status(500).json({ error: "Failed to fetch clients" });
    }
  });

  app.get("/api/clients/:id", async (req, res) => {
    try {
      const client = await storage.getClient(req.params.id);
      if (!client) {
        return res.status(404).json({ error: "Client not found" });
      }
      const business = await storage.getBusiness(client.businessId);
      const assets = await storage.getAssetsByClient(client.id);
      const notes = await storage.getNotesByClient(client.id);
      const contacts = business ? await storage.getContactsByBusiness(business.id) : [];
      res.json({ ...client, business, assets, notes, contacts });
    } catch (error) {
      console.error("Error fetching client:", error);
      res.status(500).json({ error: "Failed to fetch client" });
    }
  });

  const createClientSchema = insertClientSchema.extend({
    status: z.enum(clientStatusEnum).optional(),
  });

  app.post("/api/clients", async (req, res) => {
    try {
      const parsed = createClientSchema.parse(req.body);
      const client = await storage.createClient(parsed);
      res.status(201).json(client);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Validation error", details: error.errors });
      }
      console.error("Error creating client:", error);
      res.status(500).json({ error: "Failed to create client" });
    }
  });

  const updateClientSchema = z.object({
    status: z.enum(clientStatusEnum).optional(),
    monthlyRevenue: z.number().optional(),
    contractStart: z.string().datetime().optional().nullable(),
    contractEnd: z.string().datetime().optional().nullable(),
    notes: z.string().optional().nullable(),
  });

  app.patch("/api/clients/:id", async (req, res) => {
    try {
      const parsed = updateClientSchema.parse(req.body);
      const updated = await storage.updateClient(req.params.id, {
        ...parsed,
        contractStart: parsed.contractStart ? new Date(parsed.contractStart) : undefined,
        contractEnd: parsed.contractEnd ? new Date(parsed.contractEnd) : undefined,
      });
      if (!updated) {
        return res.status(404).json({ error: "Client not found" });
      }
      res.json(updated);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Validation error", details: error.errors });
      }
      console.error("Error updating client:", error);
      res.status(500).json({ error: "Failed to update client" });
    }
  });

  app.delete("/api/clients/:id", async (req, res) => {
    try {
      const deleted = await storage.deleteClient(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: "Client not found" });
      }
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting client:", error);
      res.status(500).json({ error: "Failed to delete client" });
    }
  });

  // Convert lead to client
  const convertLeadSchema = z.object({
    monthlyRevenue: z.number().optional().default(0),
    contractStart: z.string().datetime().optional(),
    notes: z.string().optional().nullable(),
  });

  app.post("/api/leads/:id/convert", async (req, res) => {
    try {
      const parsed = convertLeadSchema.parse(req.body);
      
      const lead = await storage.getLead(req.params.id);
      if (!lead) {
        return res.status(404).json({ error: "Lead not found" });
      }

      // Check if client already exists for this lead
      const existingClient = await storage.getClientByLead(lead.id);
      if (existingClient) {
        return res.status(400).json({ error: "Lead already converted to client", clientId: existingClient.id });
      }

      // Create client from lead
      const client = await storage.createClient({
        businessId: lead.businessId,
        leadId: lead.id,
        organizationId: lead.organizationId,
        status: "active",
        monthlyRevenue: parsed.monthlyRevenue || 0,
        contractStart: parsed.contractStart ? new Date(parsed.contractStart) : new Date(),
        notes: parsed.notes || null,
      });

      // Update lead status to closed
      await storage.updateLead(lead.id, { status: "closed" });

      await storage.createActivityLog({
        actorType: "user",
        actorId: "system",
        leadId: lead.id,
        action: "lead_converted_to_client",
        metadata: { clientId: client.id },
      });

      res.status(201).json(client);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Validation error", details: error.errors });
      }
      console.error("Error converting lead to client:", error);
      res.status(500).json({ error: "Failed to convert lead to client" });
    }
  });

  // ============================================================
  // CLIENT ASSET ENDPOINTS
  // ============================================================

  app.get("/api/assets", async (req, res) => {
    try {
      const assets = await storage.getAllClientAssets();
      const enrichedAssets = await Promise.all(
        assets.map(async (asset) => {
          const client = await storage.getClient(asset.clientId);
          const business = client ? await storage.getBusiness(client.businessId) : null;
          return { ...asset, client, clientName: business?.name };
        })
      );
      res.json(enrichedAssets);
    } catch (error) {
      console.error("Error fetching assets:", error);
      res.status(500).json({ error: "Failed to fetch assets" });
    }
  });

  app.get("/api/assets/expiring", async (req, res) => {
    try {
      const days = parseInt(req.query.days as string) || 30;
      const assets = await storage.getExpiringAssets(days);
      const enrichedAssets = await Promise.all(
        assets.map(async (asset) => {
          const client = await storage.getClient(asset.clientId);
          const business = client ? await storage.getBusiness(client.businessId) : null;
          return { ...asset, client, clientName: business?.name };
        })
      );
      res.json(enrichedAssets);
    } catch (error) {
      console.error("Error fetching expiring assets:", error);
      res.status(500).json({ error: "Failed to fetch expiring assets" });
    }
  });

  app.get("/api/clients/:clientId/assets", async (req, res) => {
    try {
      const assets = await storage.getAssetsByClient(req.params.clientId);
      res.json(assets);
    } catch (error) {
      console.error("Error fetching client assets:", error);
      res.status(500).json({ error: "Failed to fetch client assets" });
    }
  });

  const createAssetSchema = insertClientAssetSchema.extend({
    type: z.enum(assetTypeEnum),
    status: z.enum(assetStatusEnum).optional(),
    renewalDate: z.string().datetime().optional().nullable(),
    expiryDate: z.string().datetime().optional().nullable(),
  });

  app.post("/api/assets", async (req, res) => {
    try {
      const parsed = createAssetSchema.parse(req.body);
      const asset = await storage.createClientAsset({
        ...parsed,
        renewalDate: parsed.renewalDate ? new Date(parsed.renewalDate) : null,
        expiryDate: parsed.expiryDate ? new Date(parsed.expiryDate) : null,
      });
      res.status(201).json(asset);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Validation error", details: error.errors });
      }
      console.error("Error creating asset:", error);
      res.status(500).json({ error: "Failed to create asset" });
    }
  });

  const updateAssetSchema = z.object({
    name: z.string().optional(),
    type: z.enum(assetTypeEnum).optional(),
    provider: z.string().optional().nullable(),
    status: z.enum(assetStatusEnum).optional(),
    cost: z.number().optional(),
    billingCycle: z.string().optional().nullable(),
    renewalDate: z.string().datetime().optional().nullable(),
    expiryDate: z.string().datetime().optional().nullable(),
    loginUrl: z.string().optional().nullable(),
    username: z.string().optional().nullable(),
    notes: z.string().optional().nullable(),
  });

  app.patch("/api/assets/:id", async (req, res) => {
    try {
      const parsed = updateAssetSchema.parse(req.body);
      const updated = await storage.updateClientAsset(req.params.id, {
        ...parsed,
        renewalDate: parsed.renewalDate ? new Date(parsed.renewalDate) : undefined,
        expiryDate: parsed.expiryDate ? new Date(parsed.expiryDate) : undefined,
      });
      if (!updated) {
        return res.status(404).json({ error: "Asset not found" });
      }
      res.json(updated);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Validation error", details: error.errors });
      }
      console.error("Error updating asset:", error);
      res.status(500).json({ error: "Failed to update asset" });
    }
  });

  app.delete("/api/assets/:id", async (req, res) => {
    try {
      const deleted = await storage.deleteClientAsset(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: "Asset not found" });
      }
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting asset:", error);
      res.status(500).json({ error: "Failed to delete asset" });
    }
  });

  // ============================================================
  // CLIENT NOTES ENDPOINTS
  // ============================================================

  app.get("/api/clients/:clientId/notes", async (req, res) => {
    try {
      const notes = await storage.getNotesByClient(req.params.clientId);
      res.json(notes);
    } catch (error) {
      console.error("Error fetching client notes:", error);
      res.status(500).json({ error: "Failed to fetch client notes" });
    }
  });

  app.post("/api/clients/:clientId/notes", async (req, res) => {
    try {
      const parsed = insertClientNoteSchema.parse({
        ...req.body,
        clientId: req.params.clientId,
      });
      const note = await storage.createClientNote(parsed);
      res.status(201).json(note);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Validation error", details: error.errors });
      }
      console.error("Error creating note:", error);
      res.status(500).json({ error: "Failed to create note" });
    }
  });

  app.delete("/api/notes/:id", async (req, res) => {
    try {
      const deleted = await storage.deleteClientNote(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: "Note not found" });
      }
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting note:", error);
      res.status(500).json({ error: "Failed to delete note" });
    }
  });

  // ============================================================
  // NURTURING ENDPOINTS
  // ============================================================

  // Nurturing status
  app.get("/api/nurturing/status", async (req, res) => {
    res.json({
      configured: isNurturingConfigured(),
      message: isNurturingConfigured()
        ? "Nurturing service is configured and ready"
        : "Email/SMS services not configured. Set SENDGRID_API_KEY or TWILIO credentials.",
    });
  });

  // Nurturing sequences
  app.get("/api/nurturing/sequences", async (req, res) => {
    try {
      const sequences = await storage.getAllNurturingSequences();
      const enrichedSequences = await Promise.all(
        sequences.map(async (seq) => {
          const steps = await storage.getStepsBySequence(seq.id);
          const enrollments = await storage.getEnrollmentsBySequence(seq.id);
          return {
            ...seq,
            stepCount: steps.length,
            activeEnrollments: enrollments.filter(e => e.status === "active").length,
            totalEnrollments: enrollments.length,
          };
        })
      );
      res.json(enrichedSequences);
    } catch (error) {
      console.error("Error fetching nurturing sequences:", error);
      res.status(500).json({ error: "Failed to fetch nurturing sequences" });
    }
  });

  app.get("/api/nurturing/sequences/:id", async (req, res) => {
    try {
      const sequence = await storage.getNurturingSequence(req.params.id);
      if (!sequence) {
        return res.status(404).json({ error: "Sequence not found" });
      }
      const steps = await storage.getStepsBySequence(sequence.id);
      const enrollments = await storage.getEnrollmentsBySequence(sequence.id);
      res.json({ ...sequence, steps, enrollments });
    } catch (error) {
      console.error("Error fetching nurturing sequence:", error);
      res.status(500).json({ error: "Failed to fetch nurturing sequence" });
    }
  });

  app.post("/api/nurturing/sequences", async (req, res) => {
    try {
      const { name, description, triggerEvent, status } = req.body;
      if (!name || !triggerEvent) {
        return res.status(400).json({ error: "name and triggerEvent are required" });
      }
      const sequence = await storage.createNurturingSequence({
        name,
        description,
        triggerEvent,
        status: status || "draft",
      });
      res.status(201).json(sequence);
    } catch (error) {
      console.error("Error creating nurturing sequence:", error);
      res.status(500).json({ error: "Failed to create nurturing sequence" });
    }
  });

  app.patch("/api/nurturing/sequences/:id", async (req, res) => {
    try {
      const updated = await storage.updateNurturingSequence(req.params.id, req.body);
      if (!updated) {
        return res.status(404).json({ error: "Sequence not found" });
      }
      res.json(updated);
    } catch (error) {
      console.error("Error updating nurturing sequence:", error);
      res.status(500).json({ error: "Failed to update nurturing sequence" });
    }
  });

  app.delete("/api/nurturing/sequences/:id", async (req, res) => {
    try {
      const deleted = await storage.deleteNurturingSequence(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: "Sequence not found" });
      }
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting nurturing sequence:", error);
      res.status(500).json({ error: "Failed to delete nurturing sequence" });
    }
  });

  // Nurturing steps
  app.get("/api/nurturing/sequences/:sequenceId/steps", async (req, res) => {
    try {
      const steps = await storage.getStepsBySequence(req.params.sequenceId);
      res.json(steps);
    } catch (error) {
      console.error("Error fetching nurturing steps:", error);
      res.status(500).json({ error: "Failed to fetch nurturing steps" });
    }
  });

  app.post("/api/nurturing/sequences/:sequenceId/steps", async (req, res) => {
    try {
      const { name, channel, delayMinutes, emailSubject, emailBody, smsBody, isEngagementCheck, stepOrder } = req.body;
      if (!name) {
        return res.status(400).json({ error: "name is required" });
      }

      // Get existing steps to determine order
      const existingSteps = await storage.getStepsBySequence(req.params.sequenceId);
      const order = stepOrder || (existingSteps.length + 1);

      const step = await storage.createNurturingStep({
        sequenceId: req.params.sequenceId,
        stepOrder: order,
        name,
        channel: channel || "email",
        delayMinutes: delayMinutes || 0,
        emailSubject,
        emailBody,
        smsBody,
        isEngagementCheck: isEngagementCheck || false,
      });
      res.status(201).json(step);
    } catch (error) {
      console.error("Error creating nurturing step:", error);
      res.status(500).json({ error: "Failed to create nurturing step" });
    }
  });

  app.patch("/api/nurturing/steps/:id", async (req, res) => {
    try {
      const updated = await storage.updateNurturingStep(req.params.id, req.body);
      if (!updated) {
        return res.status(404).json({ error: "Step not found" });
      }
      res.json(updated);
    } catch (error) {
      console.error("Error updating nurturing step:", error);
      res.status(500).json({ error: "Failed to update nurturing step" });
    }
  });

  app.delete("/api/nurturing/steps/:id", async (req, res) => {
    try {
      const deleted = await storage.deleteNurturingStep(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: "Step not found" });
      }
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting nurturing step:", error);
      res.status(500).json({ error: "Failed to delete nurturing step" });
    }
  });

  // Lead enrollments
  app.get("/api/nurturing/enrollments", async (req, res) => {
    try {
      const { status, leadId, sequenceId } = req.query;
      let enrollments;

      if (leadId && typeof leadId === "string") {
        enrollments = await storage.getEnrollmentsByLead(leadId);
      } else if (sequenceId && typeof sequenceId === "string") {
        enrollments = await storage.getEnrollmentsBySequence(sequenceId);
      } else if (status === "active") {
        enrollments = await storage.getActiveEnrollments();
      } else {
        enrollments = await storage.getActiveEnrollments();
      }

      res.json(enrollments);
    } catch (error) {
      console.error("Error fetching enrollments:", error);
      res.status(500).json({ error: "Failed to fetch enrollments" });
    }
  });

  app.get("/api/leads/:leadId/nurturing", async (req, res) => {
    try {
      const enrollments = await storage.getEnrollmentsByLead(req.params.leadId);
      const messages = await storage.getScheduledMessagesByLead(req.params.leadId);
      const engagements = await storage.getEngagementsByLead(req.params.leadId);
      const tags = await storage.getTagsByLead(req.params.leadId);
      res.json({ enrollments, messages, engagements, tags });
    } catch (error) {
      console.error("Error fetching lead nurturing data:", error);
      res.status(500).json({ error: "Failed to fetch lead nurturing data" });
    }
  });

  // Manually enroll a lead in nurturing
  app.post("/api/leads/:leadId/nurturing/enroll", async (req, res) => {
    try {
      const lead = await storage.getLead(req.params.leadId);
      if (!lead) {
        return res.status(404).json({ error: "Lead not found" });
      }

      const business = await storage.getBusiness(lead.businessId);
      if (!business) {
        return res.status(404).json({ error: "Business not found" });
      }

      const agent = await storage.getAgentByType("nurturer");
      const agentId = agent?.id || "nurturer-agent";

      const result = await runNurturerAgent(agentId, {
        businessId: business.id,
        contactId: req.body.contactId,
      });

      res.json(result);
    } catch (error) {
      console.error("Error enrolling lead in nurturing:", error);
      res.status(500).json({ error: "Failed to enroll lead in nurturing" });
    }
  });

  // Pause/resume enrollment
  app.patch("/api/nurturing/enrollments/:id", async (req, res) => {
    try {
      const { status } = req.body;
      if (!["active", "paused", "completed", "unsubscribed"].includes(status)) {
        return res.status(400).json({ error: "Invalid status" });
      }

      const updateData: any = { status };
      if (status === "paused") {
        updateData.pausedAt = new Date();
      } else if (status === "completed") {
        updateData.completedAt = new Date();
      }

      const updated = await storage.updateEnrollment(req.params.id, updateData);
      if (!updated) {
        return res.status(404).json({ error: "Enrollment not found" });
      }
      res.json(updated);
    } catch (error) {
      console.error("Error updating enrollment:", error);
      res.status(500).json({ error: "Failed to update enrollment" });
    }
  });

  // Scheduled messages
  app.get("/api/nurturing/messages", async (req, res) => {
    try {
      const { leadId, status } = req.query;
      let messages;

      if (leadId && typeof leadId === "string") {
        messages = await storage.getScheduledMessagesByLead(leadId);
      } else if (status === "pending") {
        messages = await storage.getPendingScheduledMessages();
      } else {
        // Return all pending messages by default
        messages = await storage.getPendingScheduledMessages();
      }

      res.json(messages);
    } catch (error) {
      console.error("Error fetching scheduled messages:", error);
      res.status(500).json({ error: "Failed to fetch scheduled messages" });
    }
  });

  // Process pending messages manually
  app.post("/api/nurturing/process", async (req, res) => {
    try {
      const agent = await storage.getAgentByType("nurturer");
      const agentId = agent?.id || "nurturer-agent";

      const sentCount = await processScheduledMessages(agentId);

      await storage.createActivityLog({
        actorType: "user",
        actorId: null,
        action: "nurturing_process_triggered",
        metadata: { sentCount },
      });

      res.json({ success: true, messagesSent: sentCount });
    } catch (error) {
      console.error("Error processing nurturing messages:", error);
      res.status(500).json({ error: "Failed to process nurturing messages" });
    }
  });

  // Email tracking endpoints
  app.get("/api/nurturing/track/open/:messageId", async (req, res) => {
    try {
      const agent = await storage.getAgentByType("nurturer");
      const agentId = agent?.id || "nurturer-agent";

      await handleMessageEngagement(agentId, req.params.messageId, "open");

      // Return a 1x1 transparent pixel
      const pixel = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
      res.setHeader("Content-Type", "image/gif");
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.send(pixel);
    } catch (error) {
      console.error("Error tracking email open:", error);
      res.status(200).send(); // Still return 200 to not break email
    }
  });

  app.get("/api/nurturing/track/click/:messageId", async (req, res) => {
    try {
      const agent = await storage.getAgentByType("nurturer");
      const agentId = agent?.id || "nurturer-agent";

      await handleMessageEngagement(agentId, req.params.messageId, "click");

      const redirectUrl = req.query.url as string;
      if (redirectUrl) {
        res.redirect(decodeURIComponent(redirectUrl));
      } else {
        res.redirect("/");
      }
    } catch (error) {
      console.error("Error tracking email click:", error);
      const redirectUrl = req.query.url as string;
      res.redirect(redirectUrl ? decodeURIComponent(redirectUrl) : "/");
    }
  });

  // Unsubscribe endpoint
  app.get("/api/nurturing/unsubscribe/:messageId", async (req, res) => {
    try {
      const agent = await storage.getAgentByType("nurturer");
      const agentId = agent?.id || "nurturer-agent";

      await handleMessageEngagement(agentId, req.params.messageId, "unsubscribe");

      res.send(`
        <html>
          <head><title>Unsubscribed</title></head>
          <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
            <h1>You've been unsubscribed</h1>
            <p>You will no longer receive emails from this sequence.</p>
            <p>Mahalo for your time.</p>
          </body>
        </html>
      `);
    } catch (error) {
      console.error("Error processing unsubscribe:", error);
      res.status(500).send("Error processing unsubscribe request");
    }
  });

  // Email reply handling with AI intent detection
  app.post("/api/nurturing/reply/:messageId", async (req, res) => {
    try {
      const { replyText } = req.body;
      if (!replyText) {
        return res.status(400).json({ error: "replyText is required" });
      }

      const agent = await storage.getAgentByType("nurturer");
      const agentId = agent?.id || "nurturer-agent";

      const result = await handleEmailReply(agentId, req.params.messageId, replyText);

      await storage.createActivityLog({
        actorType: "system",
        actorId: "email-reply-handler",
        action: "email_reply_processed",
        metadata: {
          messageId: req.params.messageId,
          intent: result.intent,
          action: result.action,
        },
      });

      res.json(result);
    } catch (error) {
      console.error("Error processing email reply:", error);
      res.status(500).json({ error: "Failed to process email reply" });
    }
  });

  // Webhook endpoint for incoming emails (e.g., from SendGrid Inbound Parse)
  app.post("/api/webhooks/email/inbound", async (req, res) => {
    try {
      const { from, to, subject, text, html } = req.body;
      console.log("[Email Inbound] Received email from:", from, "subject:", subject);

      // Extract message ID from reply email (looking for tracking ID in headers or body)
      const trackingIdMatch = (text || html || "").match(/message-id:\s*([a-f0-9-]+)/i)
        || to?.match(/reply\+([a-f0-9-]+)@/i);

      if (trackingIdMatch) {
        const messageId = trackingIdMatch[1];
        const agent = await storage.getAgentByType("nurturer");
        const agentId = agent?.id || "nurturer-agent";

        const result = await handleEmailReply(agentId, messageId, text || html || "");

        // If AI suggests auto-response and lead asked a question
        if (result.action === "auto_respond" && result.suggestedResponse) {
          // Queue auto-response (would integrate with email service)
          await eventBus.publish("AUTO_RESPONSE_QUEUED", {
            original_message_id: messageId,
            response: result.suggestedResponse,
            intent: result.intent,
          });
        }

        res.json({ received: true, processed: true, result });
      } else {
        // Log unknown inbound email
        console.log("[Email Inbound] Could not match to existing message");
        res.json({ received: true, processed: false, reason: "no_matching_message" });
      }
    } catch (error) {
      console.error("Error processing inbound email webhook:", error);
      res.status(500).json({ error: "Failed to process inbound email" });
    }
  });

  // Lead nurturing tags
  app.get("/api/leads/:leadId/tags", async (req, res) => {
    try {
      const tags = await storage.getTagsByLead(req.params.leadId);
      res.json(tags);
    } catch (error) {
      console.error("Error fetching lead tags:", error);
      res.status(500).json({ error: "Failed to fetch lead tags" });
    }
  });

  app.post("/api/leads/:leadId/tags", async (req, res) => {
    try {
      const { tag, source } = req.body;
      if (!tag) {
        return res.status(400).json({ error: "tag is required" });
      }

      const newTag = await storage.createLeadNurturingTag({
        leadId: req.params.leadId,
        tag,
        source: source || "manual",
      });

      res.status(201).json(newTag);
    } catch (error) {
      console.error("Error creating lead tag:", error);
      res.status(500).json({ error: "Failed to create lead tag" });
    }
  });

  app.delete("/api/tags/:id", async (req, res) => {
    try {
      const deleted = await storage.deleteLeadNurturingTag(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: "Tag not found" });
      }
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting tag:", error);
      res.status(500).json({ error: "Failed to delete tag" });
    }
  });

  // ============================================================
  // SAMPLE SITES (Mock websites for leads)
  // ============================================================

  // Generate a sample site for a lead
  app.post("/api/leads/:leadId/sample-site", async (req, res) => {
    try {
      const lead = await storage.getLead(req.params.leadId);
      if (!lead) {
        return res.status(404).json({ error: "Lead not found" });
      }

      const baseUrl = process.env.BASE_URL || "https://edifylimited.tech";
      const result = await generateSampleSite(req.params.leadId, lead.businessId, baseUrl);

      if (!result) {
        return res.status(500).json({ error: "Failed to generate sample site" });
      }

      await storage.createActivityLog({
        actorType: "system",
        actorId: "sample-site-generator",
        leadId: req.params.leadId,
        action: "sample_site_generated",
        metadata: {
          sampleSiteId: result.sampleSiteId,
          url: result.url,
        },
      });

      res.status(201).json(result);
    } catch (error) {
      console.error("Error generating sample site:", error);
      res.status(500).json({ error: "Failed to generate sample site" });
    }
  });

  // Get sample sites for a lead
  app.get("/api/leads/:leadId/sample-sites", async (req, res) => {
    try {
      const sites = await storage.getSampleSitesByLead(req.params.leadId);
      res.json(sites);
    } catch (error) {
      console.error("Error fetching sample sites:", error);
      res.status(500).json({ error: "Failed to fetch sample sites" });
    }
  });

  // Get sample site by ID
  app.get("/api/sample-sites/:id", async (req, res) => {
    try {
      const site = await storage.getSampleSite(req.params.id);
      if (!site) {
        return res.status(404).json({ error: "Sample site not found" });
      }
      res.json(site);
    } catch (error) {
      console.error("Error fetching sample site:", error);
      res.status(500).json({ error: "Failed to fetch sample site" });
    }
  });

  // Update sample site
  app.patch("/api/sample-sites/:id", async (req, res) => {
    try {
      const site = await storage.getSampleSite(req.params.id);
      if (!site) {
        return res.status(404).json({ error: "Sample site not found" });
      }

      const {
        tagline,
        aboutText,
        servicesJson,
        testimonials,
        contactInfo,
        colorScheme,
        heroImageUrl,
        galleryImages,
        hasOnlineBooking,
        hasContactForm,
        hasGoogleMap,
        hasSocialLinks,
        status,
        expiresAt,
      } = req.body;

      const updates: Record<string, unknown> = {};
      if (tagline !== undefined) updates.tagline = tagline;
      if (aboutText !== undefined) updates.aboutText = aboutText;
      if (servicesJson !== undefined) updates.servicesJson = servicesJson;
      if (testimonials !== undefined) updates.testimonials = testimonials;
      if (contactInfo !== undefined) updates.contactInfo = contactInfo;
      if (colorScheme !== undefined) updates.colorScheme = colorScheme;
      if (heroImageUrl !== undefined) updates.heroImageUrl = heroImageUrl;
      if (galleryImages !== undefined) updates.galleryImages = galleryImages;
      if (hasOnlineBooking !== undefined) updates.hasOnlineBooking = hasOnlineBooking;
      if (hasContactForm !== undefined) updates.hasContactForm = hasContactForm;
      if (hasGoogleMap !== undefined) updates.hasGoogleMap = hasGoogleMap;
      if (hasSocialLinks !== undefined) updates.hasSocialLinks = hasSocialLinks;
      if (status !== undefined) updates.status = status;
      if (expiresAt !== undefined) updates.expiresAt = new Date(expiresAt);

      const updatedSite = await storage.updateSampleSite(req.params.id, updates as any);

      await storage.createActivityLog({
        actorType: "user",
        actorId: "dashboard-user",
        leadId: site.leadId,
        action: "sample_site_updated",
        metadata: {
          sampleSiteId: site.id,
          fieldsUpdated: Object.keys(updates),
        },
      });

      res.json(updatedSite);
    } catch (error) {
      console.error("Error updating sample site:", error);
      res.status(500).json({ error: "Failed to update sample site" });
    }
  });

  // Delete sample site
  app.delete("/api/sample-sites/:id", async (req, res) => {
    try {
      const success = await storage.deleteSampleSite(req.params.id);
      if (!success) {
        return res.status(404).json({ error: "Sample site not found" });
      }
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting sample site:", error);
      res.status(500).json({ error: "Failed to delete sample site" });
    }
  });

  // Public route to view sample site (this would be served at edifylimited.tech/sample/:slug)
  app.get("/sample/:slug", async (req, res) => {
    try {
      const site = await getSampleSiteBySlug(req.params.slug);

      if (!site) {
        return res.status(404).send(`
          <html>
            <head><title>Page Not Found</title></head>
            <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
              <h1>Sample Site Not Found</h1>
              <p>This preview may have expired or the link is incorrect.</p>
              <a href="https://edifylimited.tech">Visit Edify Limited</a>
            </body>
          </html>
        `);
      }

      // Check if expired
      if (site.expiresAt && new Date(site.expiresAt) < new Date()) {
        return res.status(410).send(`
          <html>
            <head><title>Preview Expired</title></head>
            <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
              <h1>Preview Expired</h1>
              <p>This sample website preview has expired.</p>
              <a href="https://edifylimited.tech">Contact us to see an updated preview</a>
            </body>
          </html>
        `);
      }

      // Record the view
      await recordSampleSiteView(req.params.slug);

      // Generate and serve the HTML
      const html = generateSampleSiteHTML(site as any);
      res.setHeader("Content-Type", "text/html");
      res.send(html);
    } catch (error) {
      console.error("Error serving sample site:", error);
      res.status(500).send("Error loading preview");
    }
  });

  // Get sample site QR code image
  app.get("/api/sample-sites/:id/qrcode", async (req, res) => {
    try {
      const site = await storage.getSampleSite(req.params.id);
      if (!site || !site.qrCodeDataUrl) {
        return res.status(404).json({ error: "QR code not found" });
      }

      // Return QR code as image
      const base64Data = site.qrCodeDataUrl.replace(/^data:image\/png;base64,/, "");
      const imgBuffer = Buffer.from(base64Data, "base64");

      res.setHeader("Content-Type", "image/png");
      res.setHeader("Content-Length", imgBuffer.length);
      res.send(imgBuffer);
    } catch (error) {
      console.error("Error fetching QR code:", error);
      res.status(500).json({ error: "Failed to fetch QR code" });
    }
  });

  // ============================================================
  // APPROVAL QUEUE ENDPOINTS
  // ============================================================

  // Get all items in approval queue
  app.get("/api/approval-queue", async (req, res) => {
    try {
      const { status, itemType } = req.query;
      let items = await storage.getApprovalQueue();

      // Filter by status if provided
      if (status && typeof status === "string") {
        items = items.filter((item) => item.status === status);
      }

      // Filter by item type if provided
      if (itemType && typeof itemType === "string") {
        items = items.filter((item) => item.itemType === itemType);
      }

      // Enrich with additional data
      const enrichedItems = await Promise.all(
        items.map(async (item) => {
          let itemData = null;
          if (item.itemType === "sample_site") {
            itemData = await storage.getSampleSite(item.itemId);
          } else if (item.itemType === "scheduled_message") {
            itemData = await storage.getScheduledMessage(item.itemId);
          }

          const lead = await storage.getLead(item.leadId);
          const editRequests = await storage.getEditRequestsByItem(item.itemType, item.itemId);

          return {
            ...item,
            itemData,
            lead,
            editRequestCount: editRequests.length,
          };
        })
      );

      res.json(enrichedItems);
    } catch (error) {
      console.error("Error fetching approval queue:", error);
      res.status(500).json({ error: "Failed to fetch approval queue" });
    }
  });

  // Get a single approval queue item
  app.get("/api/approval-queue/:id", async (req, res) => {
    try {
      const item = await storage.getApprovalQueueItem(req.params.id);
      if (!item) {
        return res.status(404).json({ error: "Approval queue item not found" });
      }

      let itemData = null;
      if (item.itemType === "sample_site") {
        itemData = await storage.getSampleSite(item.itemId);
      } else if (item.itemType === "scheduled_message") {
        itemData = await storage.getScheduledMessage(item.itemId);
      }

      const lead = await storage.getLead(item.leadId);
      const editRequests = await storage.getEditRequestsByItem(item.itemType, item.itemId);

      res.json({
        ...item,
        itemData,
        lead,
        editRequests,
      });
    } catch (error) {
      console.error("Error fetching approval queue item:", error);
      res.status(500).json({ error: "Failed to fetch approval queue item" });
    }
  });

  // Approve an item
  app.post("/api/approval-queue/:id/approve", async (req, res) => {
    try {
      const item = await storage.getApprovalQueueItem(req.params.id);
      if (!item) {
        return res.status(404).json({ error: "Approval queue item not found" });
      }

      const { approvedBy } = req.body;
      const now = new Date();

      // Update the approval queue item
      await storage.updateApprovalQueueItem(req.params.id, {
        status: "approved",
        reviewedAt: now,
        reviewedBy: approvedBy || "dashboard-user",
      });

      // Update the underlying item based on type
      if (item.itemType === "sample_site") {
        await storage.updateSampleSite(item.itemId, {
          status: "active",
          approvalStatus: "approved",
          approvedBy: approvedBy || "dashboard-user",
          approvedAt: now,
        });

        await storage.createActivityLog({
          actorType: "user",
          actorId: approvedBy || "dashboard-user",
          leadId: item.leadId,
          action: "sample_site_approved",
          metadata: { sampleSiteId: item.itemId },
        });
      } else if (item.itemType === "scheduled_message") {
        const message = await storage.getScheduledMessage(item.itemId);

        // Check if there's an associated sample site that needs to be linked
        if (message) {
          let updatedBody = message.body;

          // Check for an approved sample site for this lead
          const sampleSites = await storage.getSampleSitesByLead(item.leadId);
          const approvedSite = sampleSites.find((s) => s.approvalStatus === "approved" && s.status === "active");

          if (approvedSite && approvedSite.url) {
            // Inject sample site link into the email if not already present
            if (!updatedBody?.includes(approvedSite.url)) {
              const siteLink = `\n\n---\nCheck out a preview of what your website could look like: ${approvedSite.url}`;
              updatedBody = (updatedBody || "") + siteLink;
            }
          }

          await storage.updateScheduledMessage(item.itemId, {
            status: "pending", // Now ready to be sent
            approvalStatus: "approved",
            approvedBy: approvedBy || "dashboard-user",
            approvedAt: now,
            body: updatedBody,
          });
        }

        await storage.createActivityLog({
          actorType: "user",
          actorId: approvedBy || "dashboard-user",
          leadId: item.leadId,
          action: "scheduled_message_approved",
          metadata: { messageId: item.itemId },
        });
      }

      // Emit approval event
      await eventBus.publish("CONTENT_APPROVED", {
        item_type: item.itemType,
        item_id: item.itemId,
        lead_id: item.leadId,
        approved_by: approvedBy || "dashboard-user",
      }, { sourceAgent: "approval-system" });

      res.json({ success: true, message: `${item.itemType} approved successfully` });
    } catch (error) {
      console.error("Error approving item:", error);
      res.status(500).json({ error: "Failed to approve item" });
    }
  });

  // Reject an item
  app.post("/api/approval-queue/:id/reject", async (req, res) => {
    try {
      const item = await storage.getApprovalQueueItem(req.params.id);
      if (!item) {
        return res.status(404).json({ error: "Approval queue item not found" });
      }

      const { rejectedBy, reason } = req.body;
      const now = new Date();

      // Update the approval queue item
      await storage.updateApprovalQueueItem(req.params.id, {
        status: "rejected",
        reviewedAt: now,
        reviewedBy: rejectedBy || "dashboard-user",
      });

      // Update the underlying item based on type
      if (item.itemType === "sample_site") {
        await storage.updateSampleSite(item.itemId, {
          status: "rejected",
          approvalStatus: "rejected",
          rejectionReason: reason || "Rejected by user",
        });

        await storage.createActivityLog({
          actorType: "user",
          actorId: rejectedBy || "dashboard-user",
          leadId: item.leadId,
          action: "sample_site_rejected",
          metadata: { sampleSiteId: item.itemId, reason },
        });
      } else if (item.itemType === "scheduled_message") {
        await storage.updateScheduledMessage(item.itemId, {
          status: "rejected",
          approvalStatus: "rejected",
          rejectionReason: reason || "Rejected by user",
        });

        await storage.createActivityLog({
          actorType: "user",
          actorId: rejectedBy || "dashboard-user",
          leadId: item.leadId,
          action: "scheduled_message_rejected",
          metadata: { messageId: item.itemId, reason },
        });
      }

      // Emit rejection event
      await eventBus.publish("CONTENT_REJECTED", {
        item_type: item.itemType,
        item_id: item.itemId,
        lead_id: item.leadId,
        rejected_by: rejectedBy || "dashboard-user",
        reason,
      }, { sourceAgent: "approval-system" });

      res.json({ success: true, message: `${item.itemType} rejected` });
    } catch (error) {
      console.error("Error rejecting item:", error);
      res.status(500).json({ error: "Failed to reject item" });
    }
  });

  // Get edit requests/chat history for an item
  app.get("/api/approval-queue/:id/edit-requests", async (req, res) => {
    try {
      const item = await storage.getApprovalQueueItem(req.params.id);
      if (!item) {
        return res.status(404).json({ error: "Approval queue item not found" });
      }

      const editRequests = await storage.getEditRequestsByItem(item.itemType, item.itemId);
      res.json(editRequests);
    } catch (error) {
      console.error("Error fetching edit requests:", error);
      res.status(500).json({ error: "Failed to fetch edit requests" });
    }
  });

  // Submit an edit request (chat message for AI editing)
  app.post("/api/approval-queue/:id/edit-request", async (req, res) => {
    try {
      const item = await storage.getApprovalQueueItem(req.params.id);
      if (!item) {
        return res.status(404).json({ error: "Approval queue item not found" });
      }

      const { message } = req.body;
      if (!message) {
        return res.status(400).json({ error: "message is required" });
      }

      // Save the user's edit request
      const userRequest = await storage.createEditRequest({
        itemType: item.itemType,
        itemId: item.itemId,
        leadId: item.leadId,
        role: "user",
        message,
        status: "pending",
      });

      // Process with AI and apply changes
      const { processEditRequest } = await import("./services/approvalProcessor");
      const result = await processEditRequest(item, message);

      // Save the AI's response
      const aiResponse = await storage.createEditRequest({
        itemType: item.itemType,
        itemId: item.itemId,
        leadId: item.leadId,
        role: "assistant",
        message: result.response,
        appliedChanges: result.appliedChanges,
        status: result.success ? "applied" : "failed",
      });

      await storage.createActivityLog({
        actorType: "user",
        actorId: "dashboard-user",
        leadId: item.leadId,
        action: "edit_request_submitted",
        metadata: {
          itemType: item.itemType,
          itemId: item.itemId,
          requestMessage: message,
          changesApplied: result.success,
        },
      });

      res.json({
        userRequest,
        aiResponse,
        success: result.success,
        updatedItem: result.updatedItem,
      });
    } catch (error) {
      console.error("Error processing edit request:", error);
      res.status(500).json({ error: "Failed to process edit request" });
    }
  });

  // Delete an approval queue item
  app.delete("/api/approval-queue/:id", async (req, res) => {
    try {
      const success = await storage.deleteApprovalQueueItem(req.params.id);
      if (!success) {
        return res.status(404).json({ error: "Approval queue item not found" });
      }
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting approval queue item:", error);
      res.status(500).json({ error: "Failed to delete approval queue item" });
    }
  });

  // ============================================================
  // EVENT SUBSCRIPTIONS FOR NURTURING
  // ============================================================

  // Subscribe nurturer agent to CONTACT_ENRICHED events
  eventBus.subscribe("CONTACT_ENRICHED", async (event) => {
    try {
      const agent = await storage.getAgentByType("nurturer");
      if (!agent || agent.status !== "active") {
        return; // Nurturer agent not active
      }

      const payload = event.payload as { business_id?: string; contact_id?: string };
      if (payload.business_id) {
        await runNurturerAgent(agent.id, {
          businessId: payload.business_id,
          contactId: payload.contact_id,
        });
      }
    } catch (error) {
      console.error("Error handling CONTACT_ENRICHED for nurturing:", error);
    }
  });
}
