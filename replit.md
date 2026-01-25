# Smart CRM - AI-Powered Sales Automation

## Overview

Smart CRM is an enterprise-grade customer relationship management platform powered by autonomous AI agents. The system is designed for lead discovery, verification, and automated outreach, with a focus on Hawaii small businesses. It features a modular, scalable architecture with web-based lead ingestion, CRM reporting, and analytics capabilities.

The platform consists of a React frontend with a sidebar-based navigation system, an Express backend API, and in-memory storage (MemStorage) for the MVP. AI agents handle autonomous tasks including web crawling for lead discovery, online presence verification, contact intelligence extraction, and automated calling.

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
- **Storage**: In-memory storage (MemStorage class) for MVP - can be migrated to PostgreSQL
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

### AI Agent System
Six predefined agent types orchestrate autonomous workflows:
1. **Crawler Agent**: Discovers businesses from Google Maps, Yelp, registries → Creates Business and Lead
2. **Verification Agent**: Performs Online Presence Checks → Updates Lead status to verified
3. **Contact Agent**: Extracts and creates Contact records for businesses
4. **Caller Agent**: Makes AI-powered calls → Creates Call, CallTranscript, CallOutcome
5. **Reporter Agent**: Generates ActivityLogs and updates Lead status based on outcomes
6. **Form Agent**: Submits Web Form Submissions to business contact pages

### Development vs Production
- Development uses Vite dev server with HMR via `server/vite.ts`
- Production serves pre-built static files from `dist/public` via `server/static.ts`
- Build process handled by `script/build.ts` using esbuild for server bundling

## External Dependencies

### Database
- **In-Memory (MVP)**: MemStorage class in `server/storage.ts` with sample Hawaii business data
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
- `PATCH /api/leads/:id` - Update lead status/score
- `DELETE /api/leads/:id` - Delete lead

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

## Recent Changes

### January 25, 2026
- Implemented comprehensive schema based on user recommendations
- Added new entities: Organization, Role, Business (separate from Lead), OnlinePresenceCheck, Contact, Call/CallTranscript/CallOutcome, WebFormSubmission, Meeting, ActivityLog, AuditLog, AgentTask
- Updated Lead to reference Business via businessId with simplified status pipeline (new → verified → contacted → qualified → closed)
- Updated Agent status values from online/busy/offline/error to active/paused/error
- Added full CRUD endpoints for all entities
- Updated frontend to work with new Business/Lead separation
- All endpoints have Zod validation for request bodies
