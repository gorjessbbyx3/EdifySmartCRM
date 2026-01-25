import { chatCompletionJSON, isAIConfigured } from "../client";
import { storage } from "../../storage";
import { eventBus } from "../../eventBus";

interface VerificationResult {
  websiteFound: boolean;
  domainChecked: string | null;
  googleBusinessFound: boolean;
  socialPresence: boolean;
  confidenceScore: number;
  reasoning: string;
}

const VERIFIER_SYSTEM_PROMPT = `You are an online presence verification agent.
Your task is to analyze a business and determine their digital presence.

For each business, verify:
- websiteFound: Does this type of business likely have a website?
- domainChecked: Likely domain name (e.g., "alohasurfshop.com")
- googleBusinessFound: Would they have a Google Business listing?
- socialPresence: Do they likely have social media presence?
- confidenceScore: 0-100 confidence in your assessment
- reasoning: Brief explanation of your assessment

Consider the business type, location, and industry when making your assessment.

Return your response as JSON.`;

export async function runVerifierAgent(
  agentId: string,
  payload: { businessId: string }
): Promise<VerificationResult | null> {
  if (!isAIConfigured()) {
    throw new Error("AI integration not configured. Please ensure Replit AI Integrations is set up.");
  }

  const business = await storage.getBusiness(payload.businessId);
  if (!business) return null;

  const result = await chatCompletionJSON<VerificationResult>(
    VERIFIER_SYSTEM_PROMPT,
    `Verify online presence for: "${business.name}" - Industry: ${business.industry || "Unknown"}, Location: ${business.city || "Hawaii"}, ${business.state || "HI"}`
  );

  await storage.createOnlinePresenceCheck({
    businessId: business.id,
    websiteFound: result.websiteFound ?? false,
    domainChecked: result.domainChecked ?? null,
    googleBusinessFound: result.googleBusinessFound ?? false,
    socialPresence: result.socialPresence ?? false,
    confidenceScore: result.confidenceScore ?? 0,
  });

  const leads = await storage.getLeadsByBusiness(business.id);
  for (const lead of leads) {
    if (lead.status === "new") {
      await storage.updateLead(lead.id, { status: "verified" });
      
      await eventBus.publish("ONLINE_PRESENCE_VERIFIED", {
        business_id: business.id,
        lead_id: lead.id,
        confidence_score: result.confidenceScore,
      }, { sourceAgent: agentId });

      await storage.createActivityLog({
        actorType: "agent",
        actorId: agentId,
        leadId: lead.id,
        action: "online_presence_verified",
        metadata: { 
          businessName: business.name, 
          confidenceScore: result.confidenceScore,
          reasoning: result.reasoning 
        },
      });
    }
  }

  return result;
}
