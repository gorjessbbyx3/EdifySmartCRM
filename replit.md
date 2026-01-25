# Smart CRM - AI-Powered Sales Automation

## Overview

Smart CRM is an enterprise-grade customer relationship management platform powered by autonomous AI agents. The system is designed for lead discovery, verification, and automated outreach, with a focus on Hawaii small businesses. It features a modular, scalable architecture with web-based lead ingestion, CRM reporting, and analytics capabilities.

The platform consists of a React frontend with a sidebar-based navigation system, an Express backend API, and PostgreSQL for data persistence. AI agents handle autonomous tasks including web crawling for lead discovery, online presence verification, contact intelligence extraction, and automated calling.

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
- **Database ORM**: Drizzle ORM with PostgreSQL dialect
- **Schema Validation**: Zod for runtime type validation, drizzle-zod for schema-to-validator generation

The server entry point is `server/index.ts` with routes defined in `server/routes.ts`. Storage abstraction is handled through `server/storage.ts` which provides an interface for CRUD operations on all entities.

### Data Models
Core entities defined in `shared/schema.ts`:
- **Users**: Authentication with role-based access (admin, sales, viewer)
- **Leads**: Business contacts with status pipeline (new → contacted → qualified → proposal → negotiation → won/lost)
- **Agents**: AI agent definitions with status tracking (active, paused, error)
- **Activities**: Lead interaction history
- **Call Logs**: Voice call records with transcripts
- **External Contacts/Conversations**: Data synced from external CRM API

### AI Agent System
Six predefined agent types orchestrate autonomous workflows:
1. **Web Crawler**: Discovers leads from Google Maps, Yelp, directories
2. **Presence Verifier**: Validates online presence and assigns confidence scores
3. **Contact Enricher**: Extracts owner names, emails, and contact details
4. **Voice Caller**: Executes automated outreach calls
5. **Analytics Reporter**: Generates performance reports
6. **Form Agent**: Processes inbound web form submissions

### Development vs Production
- Development uses Vite dev server with HMR via `server/vite.ts`
- Production serves pre-built static files from `dist/public` via `server/static.ts`
- Build process handled by `script/build.ts` using esbuild for server bundling

## External Dependencies

### Database
- **PostgreSQL**: Primary data store accessed via `DATABASE_URL` environment variable
- **Drizzle Kit**: Schema migrations stored in `/migrations` directory
- Push migrations with `npm run db:push`

### External API Integration
- **Edify Limited API** (`https://edifylimited.tech`): External CRM data source
- Authenticated via `X-Edify-Api-Key` header using `AGENT_API_KEY` secret
- Endpoints for syncing contacts and conversation history

### Key NPM Dependencies
- `@tanstack/react-query`: Async state management
- `drizzle-orm` / `drizzle-zod`: Database ORM and validation
- `express`: HTTP server framework
- `recharts`: Data visualization charts
- `wouter`: Client-side routing
- `zod`: Schema validation
- Radix UI primitives: Accessible UI components