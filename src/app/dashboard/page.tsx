import React from "react";
import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { getVerifiedUser } from "@/lib/supabase/server";
import {
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/env";
import { DEFAULT_SYSTEM_PROMPT } from "@/lib/constants";
import type { ChatMessage, Profile } from "@/types/database";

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

  const [profileRes, convRes, sourceRes, promptRes] = await Promise.all([
    auth.supabase
      .from("profiles")
      .select(
        "id, email, full_name, plan, messages_used, message_limit, is_admin, stripe_customer_id, stripe_subscription_id, widget_title, widget_greeting, widget_system_prompt, widget_brand_label, quota_reset_at, created_at, updated_at"
      )
      .eq("id", auth.id)
      .single(),
    auth.supabase
      .from("conversations")
      .select("*")
      .eq("user_id", auth.id)
      .eq("is_embed", false)
      .order("updated_at", { ascending: false })
      .limit(100),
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
  ]);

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

  const conversations = convRes.data ?? [];
  const firstConvId = conversations[0]?.id;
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

  return (
    <DashboardShell
      initialProfile={(profileRes.data as Profile | null) ?? fallbackProfile}
      initialConversations={conversations}
      initialMessages={initialMessages}
      initialSources={sourceRes.data ?? []}
      initialPrompts={promptRes.data ?? []}
      adminConfigured={isSupabaseAdminConfigured()}
      banner={banner}
    />
  );
}
