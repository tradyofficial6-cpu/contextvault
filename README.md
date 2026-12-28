# ContextVault

**Give every AI agent your personal context.**

ContextVault is a full-stack, multi-tenant SaaS RAG (Retrieval-Augmented Generation) platform built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Supabase (`Auth` + `pgvector` + RLS)**, the **Vercel AI SDK**, and **Stripe Checkout**.

Users upload `.txt`, `.md`, or `.pdf` files — or paste any public URL or raw notes — once. ContextVault chunks, embeds, and isolates those vectors per user so they can chat with grounded citations, customize system prompts, manage reusable prompt libraries, and embed a standalone AI widget anywhere in a single `<iframe>` tag.

---

## Features

- **Landing Page (`/`)**: Hero with interactive live RAG preview, 3-column feature breakdown, 1-line embed snippet preview, and Free (`$0/mo`) vs. Pro (`$19/mo`) pricing comparison.
- **Auth (`/login`, `/signup`, `/auth/callback`)**: Email/password sign-up and sign-in wired to Supabase Auth (`@supabase/ssr` with Next.js 16 `proxy.ts` and `getClaims()` JWT verification). Automatic `profiles` provisioning via Postgres trigger (`plan: 'free'`, `messages_used: 0`, `message_limit: 50`, `is_admin: false`).
- **Workspace (`/dashboard`)**:
  - **Left Sidebar**: `+ New Chat`, multi-conversation history stored in Postgres, Saved Prompts quick-insert + management modal, monthly usage meter (`messages_used / message_limit`), and `Upgrade to Pro` checkout button.
  - **Chat Tab**: Real-time token-by-token streaming responses with GFM markdown rendering, expandable source citation badges (cosine similarity % + chunk excerpt), and a collapsible **System Prompt Editor** drawer persisted per conversation.
  - **Knowledge Base Tab**: Upload `.txt`/`.md`/`.pdf`, scrape public URLs (`cheerio` + SSRF protection), or paste text notes. Chunks into 800-character overlapping segments, embeds into 1536-dim vectors, and stores in Supabase `context_chunks`. Enforces the Free tier 5-source cap.
  - **Embed Widget Tab**: Customize header title, greeting, embed system prompt, and Pro white-label branding toggle, with a live `<iframe>` preview and copyable embed snippet.
- **Public Embed Widget (`/embed/[userId]`)**: Borderless standalone chat route that queries only the owner's `context_chunks` without requiring visitor login, while counting against the owner's monthly quota.
- **Admin Dashboard (`/admin`)**: Strictly gated to `profiles.is_admin = true`. Displays total users, active Pro subscriptions, estimated MRR, total conversations, searchable/filterable user table, and recent conversation activity.
- **Billing (`/api/stripe/checkout`, `/api/stripe/webhook`)**: Stripe Test Mode subscription checkout with idempotent webhook handling (`stripe_webhook_events` ledger) that upgrades `profiles.plan` to `'pro'` (`message_limit = 2000`) on `checkout.session.completed` and downgrades on `customer.subscription.deleted`.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack, `proxy.ts`) + React 19 + TypeScript |
| Styling | Tailwind CSS v4 dark theme (`#09090B` bg, `#18181B` cards, `#27272A` borders, `#06B6D4` cyan accent) + Lucide Icons |
| Database & Auth | Supabase (Email/Password Auth, PostgreSQL 17, `pgvector` HNSW index, Row-Level Security) |
| AI & Embeddings | Vercel AI SDK (`ai` v7) + Google Gemini (`gemini-3.6-flash` + `gemini-embedding-2` @ 1536 dims) with optional OpenAI (`gpt-4o-mini` + `text-embedding-3-small`) switch |
| Document Parsing | `unpdf` (`.pdf`), UTF-8 decoder (`.txt`/`.md`), `cheerio` (URL scraping with SSRF guard) |
| Billing | Stripe Checkout & Webhooks (Test Mode) |

---

## Local Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

```env
# App URL (used for Stripe Checkout redirects & embed snippet generation)
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Supabase Configuration (Project Settings -> API Keys)
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
# Server-side secret key (or legacy service_role JWT) — NEVER expose to the client!
# Required for /embed/[userId] visitor chat, /admin metrics, and Stripe webhooks.
SUPABASE_SECRET_KEY=sb_secret_your_key_here

# AI Provider — Google Gemini (default)
AI_PROVIDER=google
GOOGLE_GENERATIVE_AI_API_KEY=your_gemini_api_key_here
GEMINI_CHAT_MODEL=gemini-3.6-flash
GEMINI_EMBEDDING_MODEL=gemini-embedding-2

# Optional OpenAI Provider (set AI_PROVIDER=openai to switch)
OPENAI_API_KEY=
OPENAI_CHAT_MODEL=gpt-4o-mini
OPENAI_EMBEDDING_MODEL=text-embedding-3-small

# Stripe Billing (Test Mode)
STRIPE_SECRET_KEY=sk_test_your_key_here
STRIPE_WEBHOOK_SECRET=whsec_your_webhook_secret_here
STRIPE_PRO_PRICE_ID=price_your_19_mo_price_id_here
```

> **Note:** Legacy variable names `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are also recognized automatically as fallbacks.

### 3. Apply the Supabase SQL schema

Open your Supabase project's **SQL Editor** and run [`supabase/schema.sql`](./supabase/schema.sql).

That script sets up:
1. `pgvector` inside the `extensions` schema.
2. `public.profiles` (with column-level `UPDATE` grants preventing clients from mutating `plan`, `message_limit`, `messages_used`, or `is_admin`).
3. `on_auth_user_created` trigger (`handle_new_user`) that automatically creates a free-tier profile row on signup.
4. `public.knowledge_sources` and `public.context_chunks` (`extensions.vector(1536)` + HNSW cosine index).
5. `public.conversations`, `public.messages`, and `public.saved_prompts` with strict tenant RLS policies (`(select auth.uid()) = user_id`).
6. `public.stripe_webhook_events` idempotency ledger (`service_role` only).
7. `public.match_context` vector similarity RPC (`SECURITY INVOKER`, cosine distance).
8. `public.consume_message_quota` and `public.consume_my_message_quota` atomic monthly quota RPCs.

### 4. Promote your admin account (optional)

After signing up with your own email, run this in the Supabase SQL Editor to grant `/admin` access:

```sql
update public.profiles
set is_admin = true
where email = 'you@example.com';
```

### 5. Run the development server

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000).

---

## Testing Stripe Webhooks Locally (Test Mode)

Install the [Stripe CLI](https://docs.stripe.com/stripe-cli), authenticate, and forward events to your local webhook route:

```bash
stripe login
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

Copy the printed signing secret (`whsec_...`) into `STRIPE_WEBHOOK_SECRET` in `.env.local`, restart `npm run dev`, and click **Upgrade to Pro ($19/mo)** in the dashboard sidebar.

> If `STRIPE_PRO_PRICE_ID` is omitted, `/api/stripe/checkout` automatically creates an inline `$19/month` USD recurring price item in Test Mode.

---

## API Routes

| Route | Method | Auth | Description |
| --- | --- | --- | --- |
| `/api/chat` | `POST` | Required (`getClaims()`) | Checks/increments monthly quota atomically, embeds query, runs `match_context` top-5 pgvector search, injects chunks into system prompt, streams response, persists messages + citations. |
| `/api/embed/chat` | `POST` | Public (rate-limited) | Streams grounded replies for `/embed/[userId]`, counts against owner's quota, exposes only non-sensitive citation titles & scores. Requires `SUPABASE_SECRET_KEY`. |
| `/api/ingest` | `POST` | Required | Accepts `.txt`/`.md`/`.pdf` multipart upload, public URL JSON (`cheerio` + SSRF guard), or raw text JSON. Splits into 800-char overlapping chunks, embeds in batches, inserts into `context_chunks`. |
| `/api/sources` | `GET` | Required | Lists the user's indexed knowledge sources. |
| `/api/sources/[id]` | `DELETE` | Required | Deletes a source and cascades its `context_chunks`. |
| `/api/conversations` | `GET`, `POST` | Required | Lists or creates workspace conversations. |
| `/api/conversations/[id]` | `GET`, `PATCH`, `DELETE` | Required | Fetches messages, updates title/system prompt, or deletes a conversation. |
| `/api/prompts` | `GET`, `POST` | Required | Lists or creates reusable saved prompts. |
| `/api/prompts/[id]` | `PATCH`, `DELETE` | Required | Updates or deletes a saved prompt. |
| `/api/profile` | `GET`, `PATCH` | Required | Reads/updates safe profile and widget settings (Pro check enforced for white-label toggle). |
| `/api/stripe/checkout` | `POST` | Required | Creates a Stripe Checkout subscription session (`$19/mo`). |
| `/api/stripe/webhook` | `POST` | Stripe Signature | Verifies webhook signature, checks idempotency ledger, upgrades/downgrades user plan. |

---

## Complete Supabase SQL Schema

The full, authoritative SQL schema lives in [`supabase/schema.sql`](./supabase/schema.sql). Key highlights:

```sql
create extension if not exists vector with schema extensions;

create or replace function public.match_context(
  query_embedding extensions.vector(1536),
  match_threshold float default 0.25,
  match_count int default 5,
  p_user_id uuid default null
)
returns table (
  id uuid,
  source_id uuid,
  content text,
  metadata jsonb,
  similarity float
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    cc.id,
    cc.source_id,
    cc.content,
    cc.metadata,
    1 - (cc.embedding operator(extensions.<=>) query_embedding) as similarity
  from public.context_chunks cc
  where cc.user_id = coalesce(p_user_id, (select auth.uid()))
    and 1 - (cc.embedding operator(extensions.<=>) query_embedding) >= match_threshold
  order by cc.embedding operator(extensions.<=>) query_embedding asc
  limit least(greatest(match_count, 1), 20);
$$;
```

---

## Deploying to Vercel

1. Push this repository to GitHub (`.env.local` is already ignored by `.gitignore`).
2. Import the repository in the [Vercel Dashboard](https://vercel.com/new).
3. Add all environment variables from `.env.local` in **Project Settings → Environment Variables**, setting `NEXT_PUBLIC_APP_URL` to your production domain (`https://your-app.vercel.app`).
4. In **Supabase → Authentication → URL Configuration**, add your production domain to **Site URL** and **Redirect URLs** (`https://your-app.vercel.app/auth/callback`).
5. In **Stripe Dashboard → Developers → Webhooks**, add an endpoint pointing to `https://your-app.vercel.app/api/stripe/webhook` listening to:
   - `checkout.session.completed`
   - `customer.subscription.deleted`
   Paste its signing secret into `STRIPE_WEBHOOK_SECRET` on Vercel and redeploy.

---

## Security Notes

- **Row-Level Security** is enabled on every table in `public`.
- **Column-level grants** on `profiles` prevent clients from self-modifying `plan`, `message_limit`, `messages_used`, or `is_admin`.
- **URL scraper SSRF protection** validates protocol (`http`/`https`), blocks private/loopback/metadata IP ranges, checks DNS resolution before fetching, and re-validates redirects.
- **Framing headers** set `Content-Security-Policy: frame-ancestors *;` exclusively on `/embed/:path*` while enforcing `X-Frame-Options: DENY` on all authenticated SaaS routes.
- **Important**: Do not mix vectors generated by different embedding models in the same `context_chunks` table; pick either Gemini (`gemini-embedding-2`, 1536 dims) or OpenAI (`text-embedding-3-small`, 1536 dims) consistently per project.

---

## What's New in v2.0

1. **Multi-Vault Architecture (`public.vaults`)**: Create, switch between, and delete multiple isolated Vaults from the dashboard sidebar. All uploaded documents, URLs, `context_chunks`, conversations, embed settings, analytics, and leads are strictly scoped by `vault_id`. Public embeds now use `/embed/[vaultId]` (with seamless legacy fallback for default vaults).
2. **Developer REST API & API Keys (`public.api_keys`, `POST /api/v1/query`)**: Generate and revoke `cv_live_...` API keys in **Settings → API Keys** (only SHA-256 hashes are stored in Postgres; plaintext is displayed once). Call `POST /api/v1/query` with `Authorization: Bearer cv_live_...` and `{ "vault_id": "...", "message": "..." }` to receive `{ "answer": "...", "citations": [...] }` JSON.
3. **Sitemap Crawler & URL Re-Sync (`src/lib/scraper.ts`, `POST /api/sources/[id]/resync`)**: Paste either a single webpage URL or a `sitemap.xml` URL (extracts and indexes up to 15 pages, SSRF-guarded). Every indexed URL source now includes a **Re-sync** button that re-scrapes the live page and embeds fresh chunks *before* replacing old ones.
4. **Embed Analytics & Lead Capture (`public.vault_query_logs`, `public.vault_leads`)**: Each Vault now has an **Analytics** tab tracking total embed messages, API queries, captured leads (CSV export), top visitor questions, and **Knowledge Gaps** flagging queries where top vector similarity was below `0.72`. Toggle **Require visitor email before chatting** in Embed settings to gate `/embed/[vaultId]` behind an email form.
5. **Bring Your Own Key (`public.user_ai_settings`, `src/lib/crypto.ts`)**: Store your own **OpenAI**, **Google Gemini**, or **Groq** API key in **Settings → BYOK Providers** (AES-256-GCM encrypted at rest via `BYOK_ENCRYPTION_KEY`). When active, chat, embed, and REST API completions route through your key and bypass the 50-message monthly free quota limit.
