import React from "react";
import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { getVerifiedUser } from "@/lib/supabase/server";
import {
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/env";
import { DEFAULT_SYSTEM_PROMPT } from "@/lib/constants";
import type {
  ByokProvider,
  ByokSettingsSummary,
  ChatMessage,
  Profile,
  Vault,
} from "@/types/database";

export const metadata = {
  title: "Workspace",
};

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ upgraded?: string; upgrade?: string }>;
}) {
  if (!isSupabaseConfigured()) {
    redirect("/login?setup=required");
  }

  const auth = await getVerifiedUser();
  if (!auth) {
    redirect("/login?next=/dashboard");
  }

  const params = await searchParams;
  const banner =
    params.upgraded === "true"
      ? "upgraded"
      : params.upgrade === "canceled"
        ? "canceled"
        : null;

  const [profileRes, vaultsRes, convRes, sourceRes, promptRes, byokRes] =
    await Promise.all([
      auth.supabase
        .from("profiles")
        .select(
          "id, email, full_name, plan, messages_used, message_limit, is_admin, stripe_customer_id, stripe_subscription_id, widget_title, widget_greeting, widget_system_prompt, widget_brand_label, quota_reset_at, created_at, updated_at"
        )
        .eq("id", auth.id)
        .single(),
      auth.supabase
        .from("vaults")
        .select("*")
        .eq("user_id", auth.id)
        .order("created_at", { ascending: true }),
      auth.supabase
        .from("conversations")
        .select("*")
        .eq("user_id", auth.id)
        .eq("is_embed", false)
        .order("updated_at", { ascending: false })
        .limit(200),
      auth.supabase
        .from("knowledge_sources")
        .select("*")
        .eq("user_id", auth.id)
        .order("created_at", { ascending: false }),
      auth.supabase
        .from("saved_prompts")
        .select("*")
        .eq("user_id", auth.id)
        .order("updated_at", { ascending: false }),
      auth.supabase
        .from("user_ai_settings")
        .select("preferred_provider, openai_key_hint, google_key_hint, groq_key_hint")
        .eq("user_id", auth.id)
        .maybeSingle(),
    ]);

  let vaults: Vault[] = (vaultsRes.data as Vault[] | null) ?? [];

  // Ensure every user always has at least one Default Vault
  if (vaults.length === 0) {
    const { data: created } = await auth.supabase
      .from("vaults")
      .insert({
        user_id: auth.id,
        name: "Default Vault",
        is_default: true,
        widget_title: profileRes.data?.widget_title || "ContextVault Assistant",
        widget_greeting:
          profileRes.data?.widget_greeting ||
          "Ask me anything based on my knowledge base.",
        widget_system_prompt:
          profileRes.data?.widget_system_prompt || DEFAULT_SYSTEM_PROMPT,
        widget_brand_label: true,
        require_email_gate: false,
      })
      .select("*")
      .single();
    if (created) vaults = [created as Vault];
  }

  const firstVaultId = vaults[0]?.id;
  const conversations = convRes.data ?? [];
  const firstConvId = conversations.find((c) => c.vault_id === firstVaultId)?.id;
  const initialMessages: ChatMessage[] = firstConvId
    ? ((
        await auth.supabase
          .from("messages")
          .select("*")
          .eq("conversation_id", firstConvId)
          .eq("user_id", auth.id)
          .order("created_at", { ascending: true })
      ).data as ChatMessage[] | null) ?? []
    : [];

  const preferred = (byokRes.data?.preferred_provider as ByokProvider) || "default";
  const has_openai = Boolean(byokRes.data?.openai_key_hint);
  const has_google = Boolean(byokRes.data?.google_key_hint);
  const has_groq = Boolean(byokRes.data?.groq_key_hint);
  const initialByok: ByokSettingsSummary = {
    preferred_provider: preferred,
    has_openai,
    has_google,
    has_groq,
    openai_key_hint: byokRes.data?.openai_key_hint ?? null,
    google_key_hint: byokRes.data?.google_key_hint ?? null,
    groq_key_hint: byokRes.data?.groq_key_hint ?? null,
    byok_active:
      (preferred === "openai" && has_openai) ||
      (preferred === "google" && has_google) ||
      (preferred === "groq" && has_groq),
  };

  const fallbackProfile: Profile = {
    id: auth.id,
    email: auth.email,
    full_name: null,
    plan: "free",
    messages_used: 0,
    message_limit: 50,
    is_admin: false,
    stripe_customer_id: null,
    stripe_subscription_id: null,
    widget_title: "ContextVault Assistant",
    widget_greeting: "Ask me anything based on my knowledge base.",
    widget_system_prompt: DEFAULT_SYSTEM_PROMPT,
    widget_brand_label: true,
    quota_reset_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  return (
    <DashboardShell
      initialProfile={(profileRes.data as Profile | null) ?? fallbackProfile}
      initialVaults={vaults}
      initialConversations={conversations}
      initialMessages={initialMessages}
      initialSources={sourceRes.data ?? []}
      initialPrompts={promptRes.data ?? []}
      initialByok={initialByok}
      adminConfigured={isSupabaseAdminConfigured()}
      banner={banner}
    />
  );
}
