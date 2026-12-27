import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowLeft, ShieldAlert } from "lucide-react";
import {
  AdminDashboard,
  type AdminConversationRow,
  type AdminUserRow,
} from "@/components/admin/admin-dashboard";
import { createAdminClient, getVerifiedUser } from "@/lib/supabase/server";
import {
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/env";

export const metadata = {
  title: "Admin Dashboard",
};

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!isSupabaseConfigured()) {
    redirect("/login?setup=required");
  }

  const auth = await getVerifiedUser();
  if (!auth) {
    redirect("/login?next=/admin");
  }

  // Strictly verify is_admin on the authenticated user's profile row
  const { data: callerProfile } = await auth.supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", auth.id)
    .single();

  if (!callerProfile?.is_admin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#09090B] px-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/10 text-red-400">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-semibold text-zinc-100">
          Admin Access Required
        </h1>
        <p className="mt-2 max-w-md text-sm text-zinc-400">
          This route is restricted to accounts with <code className="font-mono text-zinc-200">profiles.is_admin = true</code>.
        </p>
        <Link
          href="/dashboard"
          className="mt-6 inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-[#18181B] px-4 py-2 text-sm font-medium text-zinc-200 hover:border-zinc-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Workspace
        </Link>
      </div>
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#09090B] px-4 text-center">
        <AlertCircle className="h-10 w-10 text-amber-400" />
        <h1 className="mt-4 text-xl font-semibold text-zinc-100">
          Configure SUPABASE_SECRET_KEY
        </h1>
        <p className="mt-2 max-w-md text-sm text-zinc-400">
          Add <code className="font-mono text-amber-300">SUPABASE_SECRET_KEY</code> to{" "}
          <code className="font-mono">.env.local</code> so the admin dashboard can
          aggregate multi-tenant users and conversation metrics server-side.
        </p>
        <Link
          href="/dashboard"
          className="mt-6 inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-[#18181B] px-4 py-2 text-sm font-medium text-zinc-200 hover:border-zinc-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Workspace
        </Link>
      </div>
    );
  }

  const admin = createAdminClient();
  const [profilesRes, sourcesRes, conversationsRes] = await Promise.all([
    admin
      .from("profiles")
      .select(
        "id, email, full_name, plan, messages_used, message_limit, is_admin, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(500),
    admin.from("knowledge_sources").select("user_id"),
    admin
      .from("conversations")
      .select("id, user_id, title, is_embed, updated_at")
      .order("updated_at", { ascending: false })
      .limit(500),
  ]);

  const rawProfiles = profilesRes.data ?? [];
  const rawSources = sourcesRes.data ?? [];
  const rawConvs = conversationsRes.data ?? [];

  const sourceCounts = new Map<string, number>();
  for (const s of rawSources) {
    sourceCounts.set(s.user_id, (sourceCounts.get(s.user_id) ?? 0) + 1);
  }

  const convCounts = new Map<string, number>();
  for (const c of rawConvs) {
    convCounts.set(c.user_id, (convCounts.get(c.user_id) ?? 0) + 1);
  }

  const emailById = new Map<string, string>();
  for (const p of rawProfiles) {
    emailById.set(p.id, p.email);
  }

  const users: AdminUserRow[] = rawProfiles.map((p) => ({
    id: p.id,
    email: p.email,
    full_name: p.full_name,
    plan: p.plan === "pro" ? "pro" : "free",
    messages_used: p.messages_used,
    message_limit: p.message_limit,
    is_admin: Boolean(p.is_admin),
    created_at: p.created_at,
    source_count: sourceCounts.get(p.id) ?? 0,
    conversation_count: convCounts.get(p.id) ?? 0,
  }));

  const recentActivity: AdminConversationRow[] = rawConvs
    .slice(0, 20)
    .map((c) => ({
      id: c.id,
      title: c.title,
      user_email: emailById.get(c.user_id) ?? c.user_id.slice(0, 8),
      is_embed: Boolean(c.is_embed),
      updated_at: c.updated_at,
    }));

  const totalUsers = users.length;
  const proUsers = users.filter((u) => u.plan === "pro").length;
  const estimatedMrr = proUsers * 19;

  return (
    <AdminDashboard
      totalUsers={totalUsers}
      proUsers={proUsers}
      estimatedMrr={estimatedMrr}
      totalConversations={rawConvs.length}
      users={users}
      recentActivity={recentActivity}
    />
  );
}
