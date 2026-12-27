import React from "react";
import { AuthForm } from "@/components/auth-form";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata = {
  title: "Sign In",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; setup?: string }>;
}) {
  const params = await searchParams;

  return (
    <AuthForm
      mode="login"
      supabaseConfigured={isSupabaseConfigured()}
      nextPath={params.next}
      setupNotice={params.setup === "required"}
    />
  );
}
