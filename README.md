# DUO

DUO is a two-agent chat workspace: Alex focuses on logic and strategy; Nova focuses on creative alternatives.

## Current milestone

- React + Vite + TypeScript frontend
- Supabase email/password authentication
- Conversations and messages stored in Supabase
- A server-side `duo-chat` Edge Function saves clearly labelled demo replies from Alex and Nova
- The OpenAI API key is not required for this demo milestone

## Local setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env`.
3. Set `VITE_SUPABASE_URL` to the Supabase project URL.
4. Set `VITE_SUPABASE_ANON_KEY` to the project's publishable/anon key.
5. Run `npm run dev`.

Never put a Supabase service-role key or an OpenAI API key in a `VITE_*` variable or browser code.

## Backend

The signup trigger creates the user's profile, Alex, Nova, and starter conversations. The tracked migration `duo_allow_owner_conversation_creation` adds a user-scoped policy for creating additional conversations.

The Edge Function validates the signed-in user and conversation ownership before writing agent messages with server privileges. Its current replies are placeholders, not real AI output. The next AI milestone will connect OpenAI from the server only.

## Authentication

Supabase email confirmation is enabled. Set the Supabase Auth Site URL and allowed redirect URLs to the deployed app URL before production signup testing.
