# DUO — Two AI Minds, One Conversation

DUO is a mobile-first workspace where two distinct AI agents, Alex and Nova, respond in the same conversation.

## Current milestone

The first frontend scaffold is a **demo-mode UI**. Alex and Nova return clearly labelled sample responses so the interface can be explored without an OpenAI API key. Demo messages currently live in React state and are not yet saved to a database.

## Stack

- React + TypeScript + Vite
- Supabase Auth and Database (integration is the next milestone)
- OpenAI through secure Supabase Edge Functions (planned; never expose a secret API key in browser code)
- Netlify deployment (planned)

## Run locally

1. Install Node.js 20 or later.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` when Supabase credentials are ready.
4. Run `npm run dev`.
5. Run `npm run build` to verify a production build.

## Environment variables

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Only the public anon key belongs in the browser. Never add a Supabase service-role key or OpenAI secret key to frontend environment variables.

## Roadmap

1. Finish the demo UI and verify the production build.
2. Connect Supabase authentication and persist conversations/messages using the existing project schema.
3. Add secure OpenAI calls through Supabase Edge Functions.
4. Add conversation history and reliable loading/error states.
5. Deploy the app to Netlify.

Future features: pause/resume and agent debate, activity feed and notifications, scheduled discussions, and long-term memory.
