import { chatCompletionJSON, isAIConfigured } from "../client";
import { storage } from "../../storage";
import { eventBus } from "../../eventBus";

interface VerificationResult {
  hasWebsite: boolean;
  websiteActive: boolean;
  hasGoogleBusiness: boolean;
  hasSocialMedia: boolean;
  onlinePresenceStrength: "none" | "weak" | "moderate" | "strong";
  confidenceScore: number;
  reasoning: string;
  recommendation: "prospect" | "archive";
}

const VERIFIER_SYSTEM_PROMPT = `You are an online presence verification agent for a web services company.
Your job is to identify businesses that NEED help with their online presence.

For each business, analyze:
1. Do they have a website? Is it likely active and professional?
2. Do they have a Google Business listing?
3. Do they have active social media presence?

Based on this, determine their online presence strength:
- "none": No website, no social media, no Google Business
- "weak": Basic website or only social media, needs improvement
- "moderate": Decent website and some social presence
- "strong": Professional website, active social media, Google Business

IMPORTANT: We want to find businesses that NEED our help:
- If onlinePresenceStrength is "none" or "weak" → recommendation: "prospect" (they need us!)
- If onlinePresenceStrength is "moderate" or "strong" → recommendation: "archive" (they don't need us)

Consider:
- If website is just a Yelp page or Facebook page, that's WEAK (they need a real website)
- Small local businesses without their own domain are good prospects
- Businesses with only a phone number and no web presence are EXCELLENT prospects

Return JSON with these fields:
- hasWebsite: boolean
- websiteActive: boolean  
- hasGoogleBusiness: boolean
- hasSocialMedia: boolean
- onlinePresenceStrength: "none" | "weak" | "moderate" | "strong"
- confidenceScore: 0-100
- reasoning: brief explanation
- recommendation: "prospect" or "archive"`;

export async function runVerifierAgent(
  agentId: string,
  payload: { businessId: string }
): Promise<VerificationResult | null> {
  if (!isAIConfigured()) {
    throw new Error("AI integration not configured. Please ensure Replit AI Integrations is set up.");
  }

  const business = await storage.getBusiness(payload.businessId);
  if (!business) return null;

  const websiteInfo = business.website 
    ? `Website: ${business.website}` 
    : "No website on file";
  
  const phoneInfo = business.phone 
    ? `Phone: ${business.phone}` 
    : "No phone on file";

  const result = await chatCompletionJSON<VerificationResult>(
    VERIFIER_SYSTEM_PROMPT,
    `Analyze online presence for:
Business Name: "${business.name}"
Industry: ${business.industry || "Unknown"}
Location: ${business.city || "Hawaii"}, ${business.state || "HI"}
${websiteInfo}
${phoneInfo}

Determine if this business needs help with their online presence or if they already have strong digital presence.`
  );

  await storage.createOnlinePresenceCheck({
    businessId: business.id,
    websiteFound: result.hasWebsite ?? false,
    domainChecked: business.website ?? null,
    googleBusinessFound: result.hasGoogleBusiness ?? false,
    socialPresence: result.hasSocialMedia ?? false,
    confidenceScore: result.confidenceScore ?? 0,
  });

  const leads = await storage.getLeadsByBusiness(business.id);
  for (const lead of leads) {
    if (lead.status === "new") {
      const newStatus = result.recommendation === "archive" ? "archived" : "verified";
      
      const scoreBoost = result.recommendation === "prospect" 
        ? (result.onlinePresenceStrength === "none" ? 30 : 15)
        : -20;
      
      await storage.updateLead(lead.id, { 
        status: newStatus,
        score: Math.max(0, Math.min(100, (lead.score || 0) + scoreBoost))
      });
      
      if (newStatus === "verified") {
        await eventBus.publish("ONLINE_PRESENCE_VERIFIED", {
          business_id: business.id,
          lead_id: lead.id,
          confidence_score: result.confidenceScore,
          presence_strength: result.onlinePresenceStrength,
        }, { sourceAgent: agentId });
      }

      await storage.createActivityLog({
        actorType: "agent",
        actorId: agentId,
        leadId: lead.id,
        action: newStatus === "archived" ? "lead_archived" : "online_presence_verified",
        metadata: { 
          businessName: business.name, 
          onlinePresenceStrength: result.onlinePresenceStrength,
          recommendation: result.recommendation,
          reasoning: result.reasoning,
          confidenceScore: result.confidenceScore,
        },
      });
    }
  }

  return result;
}
