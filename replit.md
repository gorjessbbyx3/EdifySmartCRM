# Smart CRM - AI-Powered Sales Automation

## Overview

Smart CRM is an enterprise-grade customer relationship management platform powered by autonomous AI agents. The system is designed for lead discovery, verification, and automated outreach, with a focus on Hawaii small businesses. It features a modular, scalable architecture with web-based lead ingestion, CRM reporting, and analytics capabilities.

The platform consists of a React frontend with a sidebar-based navigation system, an Express backend API, and PostgreSQL database for persistent storage. AI agents handle autonomous tasks including web crawling for lead discovery, online presence verification, contact intelligence extraction, and automated calling.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter for lightweight client-side routing
- **State Management**: TanStack Query (React Query) for server state management and caching
- **UI Components**: shadcn/ui component library built on Radix UI primitives
- **Styling**: Tailwind CSS with CSS variables for theming (light/dark mode support)
- **Build Tool**: Vite for development and production builds

The frontend follows a page-based structure under `client/src/pages/` with shared components in `client/src/components/`. The application uses a sidebar layout with sections for Dashboard, Leads, AI Agents, Analytics, External Data, Conversations, Configuration, and Settings.

### Backend Architecture
- **Framework**: Express 5 on Node.js with TypeScript
- **API Pattern**: RESTful endpoints under `/api/` prefix
- **Storage**: PostgreSQL database with Drizzle ORM (DatabaseStorage class) for persistent storage
- **Schema Validation**: Zod for runtime type validation, drizzle-zod for schema generation

The server entry point is `server/index.ts` with routes defined in `server/routes.ts`. Storage abstraction is handled through `server/storage.ts` which provides an interface for CRUD operations on all entities.

### Data Models (Updated Schema)
Core entities defined in `shared/schema.ts`:

**Organization & User Management:**
- **Organization**: Multi-tenant support with name, industry, timezone
- **Role**: Permission-based roles (admin, sales, viewer)
- **User**: Authentication with organizationId, email, fullName, roleId, isActive

**Business & Lead Pipeline:**
- **Business**: Company records with name, industry, address, city, state, zip, source
- **Lead**: Sales pipeline tracking with businessId, status (new → verified → contacted → qualified → closed), score, assignedTo
- **OnlinePresenceCheck**: Verification data with websiteFound, googleBusinessFound, socialPresence, confidenceScore

**Contact Management:**
- **Contact**: People records with businessId, fullName, role, phone, email, isDnc (Do Not Call), verified

**Communication Tracking:**
- **Call**: Voice call records with leadId, contactId, agentId, callStatus, callStart/End, recordingUrl
- **CallTranscript**: Speech-to-text transcripts with sentiment analysis
- **CallOutcome**: Call results (interested, not_interested, callback) with notes and nextAction
- **WebFormSubmission**: Form submissions with leadId, endpoint, payload, responseStatus

**Agent System:**
- **Agent**: AI agent instances with type, name, status (active/paused/error), version
- **AgentTask**: Task queue with agentId, taskType, payload, status (pending/running/completed/failed)

**Activity & Audit:**
- **ActivityLog**: Event tracking with leadId, actorType (agent/user), actorId, action, metadata
- **AuditLog**: Change tracking with entityType, entityId, action, before/after JSON, performedBy

**External Integration:**
- **ExternalContact/ExternalConversation**: Data synced from Edify Limited CRM API

**Client Management (converted leads):**
- **Client**: Converted leads with businessId, leadId, status (active/inactive/churned), monthlyRevenue, contractStart/End
- **ClientAsset**: Track client assets - domains, hosting, subscriptions, email, SSL with provider, cost, billingCycle, renewalDate, expiryDate
- **ClientNote**: Notes and activity history for clients

### AI Agent System
Six predefined agent types orchestrate autonomous workflows:
1. **Crawler Agent**: Discovers REAL businesses from Google Places API and Yelp Fusion API → Creates Business and Lead with phone/website data
2. **Verification Agent**: Performs Online Presence Checks → Updates Lead status to verified
3. **Contact Agent**: Extracts and creates Contact records for businesses
4. **Caller Agent**: Makes AI-powered calls via Vapi → Creates Call, CallTranscript, CallOutcome (requires VAPI_API_KEY and VAPI_PHONE_NUMBER_ID)
5. **Reporter Agent**: Generates ActivityLogs and updates Lead status based on outcomes
6. **Form Agent**: Submits Web Form Submissions to business contact pages

### Development vs Production
- Development uses Vite dev server with HMR via `server/vite.ts`
- Production serves pre-built static files from `dist/public` via `server/static.ts`
- Build process handled by `script/build.ts` using esbuild for server bundling

## External Dependencies

### Database
- **In-Memory (MVP)**: MemStorage class in `server/storage.ts` - starts clean with NO sample data
- **PostgreSQL (Future)**: Schema ready with Drizzle ORM, migrations in `/migrations`

### External API Integration
- **Edify Limited API** (`https://edifylimited.tech`): External CRM data source
- Authenticated via `Authorization: Bearer` header using `AGENT_API_KEY` secret
- Endpoints: `/api/crm/contacts`, `/api/crm/conversations`, `/api/crm/analytics/stats`

### Key NPM Dependencies
- `@tanstack/react-query`: Async state management
- `drizzle-orm` / `drizzle-zod`: Database ORM and validation
- `express`: HTTP server framework
- `recharts`: Data visualization charts
- `wouter`: Client-side routing
- `zod`: Schema validation
- Radix UI primitives: Accessible UI components

## API Endpoints

### Businesses
- `GET /api/businesses` - List all businesses
- `GET /api/businesses/:id` - Get business details
- `POST /api/businesses` - Create business
- `PATCH /api/businesses/:id` - Update business
- `DELETE /api/businesses/:id` - Delete business

### Leads
- `GET /api/leads` - List leads with enriched business data
- `GET /api/leads/:id` - Get lead with business, contacts, onlinePresence
- `POST /api/leads` - Create lead (with nested business object)
- `PATCH /api/leads/:id` - Update lead status/score (auto-converts to client on "closed")
- `DELETE /api/leads/:id` - Delete lead
- `POST /api/leads/:id/convert` - Manually convert lead to client

### Clients
- `GET /api/clients` - List all clients with business, asset count, revenue
- `GET /api/clients/:id` - Get client with business, assets, notes, contacts
- `POST /api/clients` - Create client
- `PATCH /api/clients/:id` - Update client status/revenue
- `DELETE /api/clients/:id` - Delete client
- `GET /api/clients/:clientId/notes` - Get client notes
- `POST /api/clients/:clientId/notes` - Add client note

### Client Assets
- `GET /api/assets` - List all assets with client info
- `GET /api/assets/expiring` - List assets expiring within N days (query: ?days=30)
- `GET /api/clients/:clientId/assets` - Get assets for specific client
- `POST /api/assets` - Create asset (requires clientId)
- `PATCH /api/assets/:id` - Update asset
- `DELETE /api/assets/:id` - Delete asset

### Agents
- `GET /api/agents` - List all agents
- `GET /api/agents/:id` - Get agent with tasks
- `POST /api/agents` - Create agent
- `PATCH /api/agents/:id` - Update agent status
- `DELETE /api/agents/:id` - Delete agent
- `POST /api/agents/:id/run` - Run agent task

### Contacts
- `GET /api/contacts` - List all contacts
- `GET /api/businesses/:businessId/contacts` - Get contacts for business
- `POST /api/contacts` - Create contact
- `DELETE /api/contacts/:id` - Delete contact

### Calls
- `GET /api/calls` - List all calls
- `GET /api/leads/:leadId/calls` - Get calls for lead
- `POST /api/calls` - Create call
- `POST /api/calls/:callId/transcript` - Add transcript
- `POST /api/calls/:callId/outcome` - Add outcome

### Activity & Analytics
- `GET /api/activity-logs` - List activity logs
- `POST /api/activity-logs` - Create activity log
- `GET /api/analytics/summary` - Get analytics summary
- `GET /api/audit-logs` - List audit logs

### External CRM Sync
- `GET /api/external/contacts` - List synced contacts
- `POST /api/external/sync/contacts` - Sync from Edify API
- `GET /api/external/conversations` - List synced conversations
- `POST /api/external/sync/conversations` - Sync from Edify API

### Event System
- `GET /api/events` - List all events (supports ?type, ?correlationId, ?limit query params)
- `GET /api/events/types` - List available event types
- `GET /api/events/subscriptions` - Get agent event subscriptions
- `POST /api/events` - Publish new event
- `POST /api/events/:id/processed` - Mark event as processed
- `GET /api/events/correlation/:correlationId` - Get correlated events

### Caller Agent State
- `GET /api/caller-states/:callId` - Get caller agent state for a call
- `POST /api/caller-states` - Create caller agent state
- `PATCH /api/caller-states/:callId` - Update caller agent state

### Sales Psychology Framework
- `GET /api/psychology/principles` - Get sales psychology principles
- `GET /api/psychology/objections` - Get objection handling strategies
- `POST /api/psychology/analyze-objection` - Analyze objection and get response strategy

## Event System Design

### Event Types
- BUSINESS_DISCOVERED - Crawler finds new business
- ONLINE_PRESENCE_VERIFIED - Verifier checks online presence
- LEAD_CREATED - New lead created in CRM
- CONTACT_ENRICHED - Contact info extracted
- CALL_REQUESTED / CALL_STARTED / CALL_COMPLETED - Call lifecycle
- CALL_TRANSCRIPT_READY - Transcript generated
- CALL_OUTCOME_RECORDED - Call result logged
- MEETING_REQUESTED - Meeting scheduled
- WEB_FORM_SUBMITTED - Form submission
- LEAD_STATUS_UPDATED - Pipeline status change
- ACTIVITY_LOGGED - Generic activity
- AGENT_ERROR - Agent error occurred

### Caller Agent Psychology Framework
Sales psychology principles embedded in caller agent:
- **Trust First**: Credibility over persuasion, permission-based questions
- **Status Authority**: Subtle authority cues, local business references
- **Loss Aversion**: Frame opportunity cost without fear-mongering
- **Micro-Commitments**: Small questions before big asks
- **Social Proof**: Localized references to similar businesses
- **Soft Close**: "Would it be unreasonable to set up a short conversation?"

### Objection Handling
Each objection type maps to emotional root and response strategy:
- too_busy → respect + shorten
- not_interested → curiosity prompt
- already_have_someone → differentiation
- too_expensive → value reframe
- call_back_later → soft commitment
- no_need → gap identification

## Recent Changes

### January 29, 2026
- Integrated Vapi for AI-powered phone calling
- Created callerAgent.ts with Vapi API integration for outbound calls
- Added Vapi webhook endpoint at POST /api/vapi/webhook for call status updates
- Added POST /api/vapi/call endpoint for initiating calls
- Added GET /api/vapi/status endpoint to check Vapi configuration
- Updated Lead Detail page with Call button for contacts with phone numbers
- Extended callerAgentStates schema with vapiCallId, currentPhase, conversationHistory fields
- Added getContact, getCall, updateCall, getAgentByType, getCallerAgentStateByVapiCallId methods to storage

### January 28, 2026
- Migrated from in-memory storage (MemStorage) to PostgreSQL database for persistent storage
- Added DatabaseStorage class implementing all IStorage methods with Drizzle ORM
- Data now persists across server restarts
- Enhanced Lead Pipeline page with comprehensive filtering tabs (All, Discovered, Verified, Contacted, Qualified, Closed, Has Contact, No Contact)
- Added stats cards showing lead counts by status and contact availability
- Updated leads table to show contact info (phone/website) and contact status badges

### January 25, 2026
- Implemented comprehensive schema based on user recommendations
- Added new entities: Organization, Role, Business (separate from Lead), OnlinePresenceCheck, Contact, Call/CallTranscript/CallOutcome, WebFormSubmission, Meeting, ActivityLog, AuditLog, AgentTask
- Updated Lead to reference Business via businessId with simplified status pipeline (new → verified → contacted → qualified → closed)
- Updated Agent status values from online/busy/offline/error to active/paused/error
- Added full CRUD endpoints for all entities
- Updated frontend to work with new Business/Lead separation
- All endpoints have Zod validation for request bodies
