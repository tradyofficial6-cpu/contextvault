import React from "react";
import { AuthForm } from "@/components/auth-form";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata = {
  title: "Sign Up",
};

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; plan?: string }>;
}) {
  const params = await searchParams;
  const nextPath =
    params.plan === "pro" ? "/dashboard?upgrade=prompt" : params.next;

  return (
    <AuthForm
      mode="signup"
      supabaseConfigured={isSupabaseConfigured()}
      nextPath={nextPath}
    />
  );
}
