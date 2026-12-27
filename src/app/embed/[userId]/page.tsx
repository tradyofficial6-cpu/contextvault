import React from "react";
import { AlertCircle, Sparkles } from "lucide-react";
import { EmbedChat } from "@/components/embed/embed-chat";
import { createAdminClient } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured } from "@/lib/supabase/env";
import { isValidUuid } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "ContextVault Assistant",
};

export default async function EmbedWidgetPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;

  if (!isValidUuid(userId)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#09090B] p-6 text-center text-zinc-300">
        <AlertCircle className="h-8 w-8 text-zinc-500" />
        <p className="mt-3 text-sm font-medium text-zinc-100">
          Invalid assistant ID
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          Verify the embed snippet URL points to a valid ContextVault user ID.
        </p>
      </div>
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#09090B] p-6 text-center text-zinc-300">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
          <Sparkles className="h-5 w-5" />
        </div>
        <p className="mt-3 text-sm font-medium text-zinc-100">
          Widget setup almost complete
        </p>
        <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-zinc-400">
          Add <code className="font-mono text-amber-300">SUPABASE_SECRET_KEY</code> to{" "}
          <code className="font-mono">.env.local</code> to activate public visitor chat
          on this embedded assistant.
        </p>
      </div>
    );
  }

  const admin = createAdminClient();
  const [{ data: profile }, { count: sourceCount }] = await Promise.all([
    admin
      .from("profiles")
      .select("id, plan, widget_title, widget_greeting, widget_brand_label")
      .eq("id", userId)
      .single(),
    admin
      .from("knowledge_sources")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId),
  ]);

  if (!profile) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#09090B] p-6 text-center text-zinc-300">
        <AlertCircle className="h-8 w-8 text-zinc-500" />
        <p className="mt-3 text-sm font-medium text-zinc-100">
          Assistant not found
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          This embed widget does not exist or has been removed.
        </p>
      </div>
    );
  }

  const showBranding =
    profile.plan === "pro" ? Boolean(profile.widget_brand_label) : true;

  return (
    <EmbedChat
      config={{
        userId: profile.id,
        title: profile.widget_title || "ContextVault Assistant",
        greeting:
          profile.widget_greeting ||
          "Ask me anything based on my knowledge base.",
        showBranding,
        plan: profile.plan === "pro" ? "pro" : "free",
        hasKnowledge: (sourceCount ?? 0) > 0,
      }}
    />
  );
}
