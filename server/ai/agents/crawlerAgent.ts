import { chatCompletionJSON, isAIConfigured } from "../client";
import { storage } from "../../storage";
import { eventBus } from "../../eventBus";
import { businessSourceEnum } from "@shared/schema";

interface DiscoveredBusiness {
  name: string;
  industry: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  source: string;
}

interface CrawlerResult {
  businesses: DiscoveredBusiness[];
  searchQuery: string;
  totalFound: number;
}

const CRAWLER_SYSTEM_PROMPT = `You are a business discovery agent for a CRM system focused on Hawaii small businesses.
Your task is to analyze search parameters and generate realistic business discovery results.

Given a search query or target criteria, generate a list of businesses that would be found.
For each business, provide:
- name: Business name
- industry: Industry category
- address: Street address (if available)
- city: City name
- state: State abbreviation (typically HI for Hawaii)
- zip: ZIP code
- source: Where this business was found (google_maps, yelp, registry, directory)

Return your response as JSON with this structure:
{
  "businesses": [...],
  "searchQuery": "the query used",
  "totalFound": number
}`;

function normalizeSource(source: string): typeof businessSourceEnum[number] {
  const normalized = source.toLowerCase().replace(/[^a-z_]/g, "_");
  const validSources: typeof businessSourceEnum[number][] = ["google_maps", "yelp", "registry", "directory", "web_form", "api", "manual"];
  return validSources.find(s => normalized.includes(s.replace("_", ""))) || "directory";
}

export async function runCrawlerAgent(
  agentId: string,
  payload: { query?: string; location?: string; industry?: string }
): Promise<CrawlerResult> {
  if (!isAIConfigured()) {
    throw new Error("AI integration not configured. Please ensure Replit AI Integrations is set up.");
  }

  const query = payload.query || `${payload.industry || "small businesses"} in ${payload.location || "Hawaii"}`;
  
  const result = await chatCompletionJSON<CrawlerResult>(
    CRAWLER_SYSTEM_PROMPT,
    `Search query: "${query}". Find and list relevant businesses.`
  );

  for (const bizData of result.businesses) {
    const business = await storage.createBusiness({
      name: bizData.name || "Unknown Business",
      industry: bizData.industry || null,
      address: bizData.address || null,
      city: bizData.city || null,
      state: bizData.state || "HI",
      zip: bizData.zip || null,
      source: normalizeSource(bizData.source || "directory"),
    });

    await eventBus.publish("BUSINESS_DISCOVERED", {
      business_id: business.id,
      business_name: business.name,
      source: business.source,
    }, { sourceAgent: agentId });

    const lead = await storage.createLead({
      businessId: business.id,
      organizationId: "org-default",
      status: "new",
      score: Math.floor(Math.random() * 30) + 50,
    });

    await eventBus.publish("LEAD_CREATED", {
      lead_id: lead.id,
      business_id: business.id,
      initial_score: lead.score,
    }, { sourceAgent: agentId });

    await storage.createActivityLog({
      actorType: "agent",
      actorId: agentId,
      leadId: lead.id,
      action: "business_discovered",
      metadata: { businessName: business.name, source: business.source },
    });
  }

  return result;
}
