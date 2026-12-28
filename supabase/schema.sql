-- =============================================================================
-- ContextVault Database Schema (Supabase PostgreSQL + pgvector)
-- =============================================================================
-- Run this in the Supabase SQL Editor (or apply via Supabase CLI / MCP).
-- Designed for multi-tenant isolation with Row-Level Security (RLS),
-- HNSW cosine vector search, atomic quota consumption, and strict
-- column-level UPDATE grants on profiles.
-- =============================================================================

-- 1. Enable pgvector inside the dedicated `extensions` schema
create extension if not exists vector with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- 2. Profiles (extends auth.users)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  messages_used integer not null default 0 check (messages_used >= 0),
  message_limit integer not null default 50 check (message_limit > 0),
  is_admin boolean not null default false,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  widget_title text not null default 'ContextVault Assistant',
  widget_greeting text not null default 'Ask me anything based on my knowledge base.',
  widget_system_prompt text not null default 'You are a helpful AI assistant grounded strictly in the provided knowledge base context. Answer concisely, be accurate, and cite source titles like [Source Title]. If the context does not contain the answer, say so clearly.',
  widget_brand_label boolean not null default true,
  quota_reset_at timestamptz not null default (date_trunc('month', now()) + interval '1 month'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_plan_idx on public.profiles (plan);
create index if not exists profiles_created_at_idx on public.profiles (created_at desc);

alter table public.profiles enable row level security;

-- Lock down direct column writes from browser/authenticated clients so users
-- can never self-upgrade `plan`, `message_limit`, `is_admin`, or reset usage.
revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant update (
  full_name,
  widget_title,
  widget_greeting,
  widget_system_prompt,
  widget_brand_label,
  updated_at
) on public.profiles to authenticated;
grant all on public.profiles to service_role;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Users can update own editable profile fields" on public.profiles;
create policy "Users can update own editable profile fields"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Prevent non-Pro users from hiding branding even via direct Data API PATCH
create or replace function public.enforce_profile_widget_constraints()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.plan <> 'pro' then
    new.widget_brand_label := true;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_widget_constraints on public.profiles;
create trigger trg_profiles_widget_constraints
  before update on public.profiles
  for each row
  execute function public.enforce_profile_widget_constraints();

-- Auto-create profile row on auth.users signup (ignores user-supplied metadata
-- for privileged columns — always starts on free tier with is_admin = false).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (
    id,
    email,
    full_name,
    plan,
    messages_used,
    message_limit,
    is_admin
  )
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''),
    'free',
    0,
    50,
    false
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 3. Knowledge Sources (documents, URLs, pasted snippets)
-- -----------------------------------------------------------------------------
create table if not exists public.knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  source_type text not null check (source_type in ('file', 'url', 'text')),
  source_url text,
  file_name text,
  char_count integer not null default 0 check (char_count >= 0),
  chunk_count integer not null default 0 check (chunk_count >= 0),
  embedding_model text not null default 'gemini-embedding-2',
  created_at timestamptz not null default now()
);

create index if not exists knowledge_sources_user_created_idx
  on public.knowledge_sources (user_id, created_at desc);

alter table public.knowledge_sources enable row level security;

revoke all on public.knowledge_sources from public, anon, authenticated;
grant select, insert, delete on public.knowledge_sources to authenticated;
grant all on public.knowledge_sources to service_role;

drop policy if exists "Users can view own knowledge sources" on public.knowledge_sources;
create policy "Users can view own knowledge sources"
  on public.knowledge_sources
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own knowledge sources" on public.knowledge_sources;
create policy "Users can insert own knowledge sources"
  on public.knowledge_sources
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own knowledge sources" on public.knowledge_sources;
create policy "Users can delete own knowledge sources"
  on public.knowledge_sources
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- 4. Context Chunks (vector embeddings for RAG)
-- -----------------------------------------------------------------------------
create table if not exists public.context_chunks (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.knowledge_sources(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  chunk_index integer not null check (chunk_index >= 0),
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  embedding extensions.vector(1536) not null,
  created_at timestamptz not null default now()
);

create index if not exists context_chunks_user_idx on public.context_chunks (user_id);
create index if not exists context_chunks_source_idx on public.context_chunks (source_id);
create index if not exists context_chunks_embedding_hnsw_idx
  on public.context_chunks
  using hnsw (embedding extensions.vector_cosine_ops);

alter table public.context_chunks enable row level security;

revoke all on public.context_chunks from public, anon, authenticated;
grant select, insert, delete on public.context_chunks to authenticated;
grant all on public.context_chunks to service_role;

drop policy if exists "Users can view own context chunks" on public.context_chunks;
create policy "Users can view own context chunks"
  on public.context_chunks
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own context chunks" on public.context_chunks;
create policy "Users can insert own context chunks"
  on public.context_chunks
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own context chunks" on public.context_chunks;
create policy "Users can delete own context chunks"
  on public.context_chunks
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- 5. Conversations & Messages
-- -----------------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New Conversation',
  system_prompt text not null default 'You are a helpful AI assistant grounded in the user''s personal ContextVault knowledge base. Cite your sources clearly using [Source Title] when drawing on retrieved context. If the retrieved context does not contain the answer, acknowledge that transparently.',
  is_embed boolean not null default false,
  visitor_session_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists conversations_user_updated_idx
  on public.conversations (user_id, updated_at desc);

alter table public.conversations enable row level security;

revoke all on public.conversations from public, anon, authenticated;
grant select, insert, update, delete on public.conversations to authenticated;
grant all on public.conversations to service_role;

drop policy if exists "Users can view own conversations" on public.conversations;
create policy "Users can view own conversations"
  on public.conversations
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own conversations" on public.conversations;
create policy "Users can insert own conversations"
  on public.conversations
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own conversations" on public.conversations;
create policy "Users can update own conversations"
  on public.conversations
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own conversations" on public.conversations;
create policy "Users can delete own conversations"
  on public.conversations
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  sources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at asc);
create index if not exists messages_user_created_idx
  on public.messages (user_id, created_at desc);

alter table public.messages enable row level security;

revoke all on public.messages from public, anon, authenticated;
grant select, insert, delete on public.messages to authenticated;
grant all on public.messages to service_role;

drop policy if exists "Users can view own messages" on public.messages;
create policy "Users can view own messages"
  on public.messages
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own messages" on public.messages;
create policy "Users can insert own messages"
  on public.messages
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own messages" on public.messages;
create policy "Users can delete own messages"
  on public.messages
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- 6. Saved Prompts Library
-- -----------------------------------------------------------------------------
create table if not exists public.saved_prompts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  prompt text not null,
  category text not null default 'General',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists saved_prompts_user_updated_idx
  on public.saved_prompts (user_id, updated_at desc);

alter table public.saved_prompts enable row level security;

revoke all on public.saved_prompts from public, anon, authenticated;
grant select, insert, update, delete on public.saved_prompts to authenticated;
grant all on public.saved_prompts to service_role;

drop policy if exists "Users can view own saved prompts" on public.saved_prompts;
create policy "Users can view own saved prompts"
  on public.saved_prompts
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own saved prompts" on public.saved_prompts;
create policy "Users can insert own saved prompts"
  on public.saved_prompts
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own saved prompts" on public.saved_prompts;
create policy "Users can update own saved prompts"
  on public.saved_prompts
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own saved prompts" on public.saved_prompts;
create policy "Users can delete own saved prompts"
  on public.saved_prompts
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- 7. Stripe Webhook Idempotency Ledger (service_role only)
-- -----------------------------------------------------------------------------
create table if not exists public.stripe_webhook_events (
  id text primary key,
  type text not null,
  processed_at timestamptz not null default now()
);

alter table public.stripe_webhook_events enable row level security;
revoke all on public.stripe_webhook_events from public, anon, authenticated;
grant all on public.stripe_webhook_events to service_role;

-- -----------------------------------------------------------------------------
-- 8. Vector Similarity RPC: match_context (SECURITY INVOKER)
-- -----------------------------------------------------------------------------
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

revoke all on function public.match_context(extensions.vector(1536), float, int, uuid) from public, anon;
grant execute on function public.match_context(extensions.vector(1536), float, int, uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 9. Atomic Monthly Quota Enforcement RPC (service_role only)
-- -----------------------------------------------------------------------------
create or replace function public.consume_message_quota(p_user_id uuid)
returns table (
  allowed boolean,
  messages_used integer,
  message_limit integer,
  plan text
)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
begin
  select * into v_profile
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    return query select false, 0, 0, 'free'::text;
    return;
  end if;

  -- Automatically reset monthly usage counter when billing period rolls over
  if v_profile.quota_reset_at <= now() then
    update public.profiles
    set
      messages_used = 1,
      quota_reset_at = date_trunc('month', now()) + interval '1 month',
      updated_at = now()
    where id = p_user_id
    returning * into v_profile;

    return query select true, v_profile.messages_used, v_profile.message_limit, v_profile.plan;
    return;
  end if;

  if v_profile.messages_used >= v_profile.message_limit then
    return query select false, v_profile.messages_used, v_profile.message_limit, v_profile.plan;
    return;
  end if;

  update public.profiles
  set
    messages_used = public.profiles.messages_used + 1,
    updated_at = now()
  where id = p_user_id
  returning * into v_profile;

  return query select true, v_profile.messages_used, v_profile.message_limit, v_profile.plan;
end;
$$;

revoke all on function public.consume_message_quota(uuid) from public, anon, authenticated;
grant execute on function public.consume_message_quota(uuid) to service_role;

-- Self-scoped quota consumption for authenticated workspace chats
-- (works with the user's session JWT even without a service_role key).
create or replace function public.consume_my_message_quota()
returns table (
  allowed boolean,
  messages_used integer,
  message_limit integer,
  plan text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  return query select * from public.consume_message_quota(v_uid);
end;
$$;

revoke all on function public.consume_my_message_quota() from public, anon;
grant execute on function public.consume_my_message_quota() to authenticated;

-- -----------------------------------------------------------------------------
-- 10. Updated-at triggers for conversations & saved_prompts
-- -----------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_conversations_touch on public.conversations;
create trigger trg_conversations_touch
  before update on public.conversations
  for each row
  execute function public.touch_updated_at();

drop trigger if exists trg_saved_prompts_touch on public.saved_prompts;
create trigger trg_saved_prompts_touch
  before update on public.saved_prompts
  for each row
  execute function public.touch_updated_at();

-- =============================================================================
-- ContextVault v2.0 Additions (Multi-Vault, API Keys, Analytics, Leads, BYOK)
-- =============================================================================

create table if not exists public.vaults (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Default Vault',
  description text,
  is_default boolean not null default false,
  widget_title text not null default 'ContextVault Assistant',
  widget_greeting text not null default 'Ask me anything based on my knowledge base.',
  widget_system_prompt text not null default 'You are a helpful AI assistant grounded strictly in the provided knowledge base context. Answer concisely, be accurate, and cite source titles like [Source Title]. If the context does not contain the answer, say so clearly.',
  widget_brand_label boolean not null default true,
  require_email_gate boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists vaults_user_created_idx on public.vaults (user_id, created_at asc);
alter table public.vaults enable row level security;
revoke all on public.vaults from public, anon, authenticated;
grant select, insert, update, delete on public.vaults to authenticated;
grant all on public.vaults to service_role;

drop policy if exists "Users can view own vaults" on public.vaults;
create policy "Users can view own vaults" on public.vaults for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can insert own vaults" on public.vaults;
create policy "Users can insert own vaults" on public.vaults for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update own vaults" on public.vaults;
create policy "Users can update own vaults" on public.vaults for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete own vaults" on public.vaults;
create policy "Users can delete own vaults" on public.vaults for delete to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  key_prefix text not null,
  key_hash text not null unique,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists api_keys_user_created_idx on public.api_keys (user_id, created_at desc);
alter table public.api_keys enable row level security;
revoke all on public.api_keys from public, anon, authenticated;
grant select (id, user_id, name, key_prefix, last_used_at, revoked_at, created_at) on public.api_keys to authenticated;
grant insert (user_id, name, key_prefix, key_hash) on public.api_keys to authenticated;
grant update (revoked_at) on public.api_keys to authenticated;
grant delete on public.api_keys to authenticated;
grant all on public.api_keys to service_role;

create table if not exists public.vault_query_logs (
  id uuid primary key default gen_random_uuid(),
  vault_id uuid not null references public.vaults(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  source text not null default 'embed' check (source in ('embed', 'api', 'dashboard')),
  query text not null,
  top_similarity float,
  visitor_email text,
  created_at timestamptz not null default now()
);

create index if not exists vault_query_logs_vault_created_idx on public.vault_query_logs (vault_id, created_at desc);
alter table public.vault_query_logs enable row level security;

create table if not exists public.vault_leads (
  id uuid primary key default gen_random_uuid(),
  vault_id uuid not null references public.vaults(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  session_id text,
  created_at timestamptz not null default now()
);

create unique index if not exists vault_leads_vault_email_uniq on public.vault_leads (vault_id, lower(email));
alter table public.vault_leads enable row level security;

create table if not exists public.user_ai_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferred_provider text not null default 'default' check (preferred_provider in ('default', 'openai', 'google', 'groq')),
  openai_api_key_enc text,
  google_api_key_enc text,
  groq_api_key_enc text,
  openai_key_hint text,
  google_key_hint text,
  groq_key_hint text,
  updated_at timestamptz not null default now()
);

alter table public.user_ai_settings enable row level security;
