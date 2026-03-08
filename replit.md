# Executive OS

## Overview

Executive OS is an AI-powered personal productivity system with a hyper-minimalist, Apple Intelligence-inspired interface. The application features a central conversational input that classifies user requests into four categories (schedule, news, resell, memo) using OpenAI's GPT-4o-mini model, then logs and routes them appropriately.

The system follows a "Zero UI" philosophy with center-focused design, glassmorphism effects, animated glowing input fields, and a premium tech aesthetic emphasizing soft shadows and blur effects over harsh borders.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter (lightweight React router)
- **State Management**: TanStack React Query for server state
- **Styling**: Tailwind CSS with custom design tokens for the Apple Intelligence aesthetic
- **Component Library**: Shadcn/ui (New York style) with extensive Radix UI primitives
- **Animations**: Framer Motion for "living interface" effects
- **Build Tool**: Vite with hot module replacement

### Backend Architecture
- **Runtime**: Node.js with Express
- **Language**: TypeScript (ESM modules)
- **API Pattern**: RESTful JSON API under `/api/*` prefix
- **Build**: esbuild for production bundling with selective dependency bundling

### Data Layer
- **ORM**: Drizzle ORM with PostgreSQL dialect
- **Schema Location**: `shared/schema.ts` (shared between frontend and backend)
- **Validation**: Zod schemas generated from Drizzle schemas via drizzle-zod
- **Migrations**: Drizzle Kit with `db:push` command

### AI Integration
- **Provider**: OpenAI API (gpt-4o-mini model)
- **Purpose**: Natural language classification of user input into categories
- **Output**: Structured JSON with category, extracted details, and summary

### Project Structure
```
├── client/           # React frontend
│   └── src/
│       ├── components/ui/  # Shadcn components
│       ├── pages/          # Route pages
│       ├── hooks/          # Custom React hooks
│       └── lib/            # Utilities and query client
├── server/           # Express backend
│   ├── routes.ts     # API endpoints
│   ├── storage.ts    # Database operations
│   └── db.ts         # Database connection
├── shared/           # Shared types and schemas
│   └── schema.ts     # Drizzle schema definitions
└── migrations/       # Database migrations
```

## Project Status & Next Steps

### Recent Updates
- **Study Page**: Added a new study management page with Apple Intelligence aesthetics.
- **Navigation**: Integrated 'Study' link into sidebars of Home and Calendar pages.
- **AI Improvements**: Refined KST-based date parsing logic for better natural language processing.

### Pending Integrations
- **Stopwatch (Drill Counter)**: 
  - Source: `drill-counter.tsx` from external project.
  - Dependencies: `lucide-react`, `wouter`, `shadcn/ui`.
  - Integration Note: Needs DB adjustment (Supabase -> Local Postgres/Drizzle) or mock if persistence isn't required.
  - Placement: To be added below the current home screen components.

## External Dependencies

### Database
- **PostgreSQL**: Primary database via `DATABASE_URL` environment variable
- **Connection**: pg (node-postgres) with connection pooling

### AI Services
- **OpenAI API**: Requires `AI_INTEGRATIONS_OPENAI_API_KEY` and `AI_INTEGRATIONS_OPENAI_BASE_URL` environment variables

### Key Runtime Dependencies
- **express**: Web server framework
- **drizzle-orm**: Database ORM
- **openai**: OpenAI API client
- **@tanstack/react-query**: Async state management
- **framer-motion**: Animation library
- **tailwindcss**: Utility-first CSS framework
- **zod**: Runtime type validation