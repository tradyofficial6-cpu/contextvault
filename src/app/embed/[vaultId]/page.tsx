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

export default async function EmbedVaultWidgetPage({
  params,
}: {
  params: Promise<{ vaultId: string }>;
}) {
  const { vaultId } = await params;

  if (!isValidUuid(vaultId)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#09090B] p-6 text-center text-zinc-300">
        <AlertCircle className="h-8 w-8 text-zinc-500" />
        <p className="mt-3 text-sm font-medium text-zinc-100">
          Invalid vault ID
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          Verify the embed snippet URL points to a valid ContextVault vault ID.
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
          your environment variables to activate public visitor chat on this vault.
        </p>
      </div>
    );
  }

  const admin = createAdminClient();

  // Look up by vault ID first; fall back to legacy user_id default vault
  let { data: vault } = await admin
    .from("vaults")
    .select(
      "id, user_id, widget_title, widget_greeting, widget_brand_label, require_email_gate"
    )
    .eq("id", vaultId)
    .maybeSingle();

  if (!vault) {
    const legacy = await admin
      .from("vaults")
      .select(
        "id, user_id, widget_title, widget_greeting, widget_brand_label, require_email_gate"
      )
      .eq("user_id", vaultId)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    vault = legacy.data;
  }

  if (!vault) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#09090B] p-6 text-center text-zinc-300">
        <AlertCircle className="h-8 w-8 text-zinc-500" />
        <p className="mt-3 text-sm font-medium text-zinc-100">
          Vault assistant not found
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          This embed widget does not exist or has been removed.
        </p>
      </div>
    );
  }

  const [{ data: profile }, { count: sourceCount }] = await Promise.all([
    admin.from("profiles").select("plan").eq("id", vault.user_id).maybeSingle(),
    admin
      .from("knowledge_sources")
      .select("id", { count: "exact", head: true })
      .eq("vault_id", vault.id),
  ]);

  const plan = profile?.plan === "pro" ? "pro" : "free";
  const showBranding = plan === "pro" ? Boolean(vault.widget_brand_label) : true;

  return (
    <EmbedChat
      config={{
        vaultId: vault.id,
        title: vault.widget_title || "ContextVault Assistant",
        greeting:
          vault.widget_greeting ||
          "Ask me anything based on my knowledge base.",
        showBranding,
        requireEmailGate: Boolean(vault.require_email_gate),
        plan,
        hasKnowledge: (sourceCount ?? 0) > 0,
      }}
    />
  );
}
