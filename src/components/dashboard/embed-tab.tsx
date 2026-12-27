"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Lock,
  Save,
  Sparkles,
} from "lucide-react";
import type { Profile } from "@/types/database";

interface EmbedTabProps {
  profile: Profile;
  adminConfigured: boolean;
  onProfileUpdate: (profile: Profile) => void;
  onUpgradeClick: () => void;
}

export function EmbedTab({
  profile,
  adminConfigured,
  onProfileUpdate,
  onUpgradeClick,
}: EmbedTabProps) {
  const [widgetTitle, setWidgetTitle] = useState(profile.widget_title);
  const [widgetGreeting, setWidgetGreeting] = useState(profile.widget_greeting);
  const [widgetSystemPrompt, setWidgetSystemPrompt] = useState(
    profile.widget_system_prompt
  );
  const [showBranding, setShowBranding] = useState(profile.widget_brand_label);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState(0);

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  const embedUrl = `${origin}/embed/${profile.id}`;

  const iframeSnippet = useMemo(
    () =>
      `<iframe src="${embedUrl}" width="100%" height="580" style="border:0;border-radius:16px;overflow:hidden;" title="${widgetTitle.replace(
        /"/g,
        "&quot;"
      )}" allow="clipboard-write"></iframe>`,
    [embedUrl, widgetTitle]
  );

  const handleCopy = async () => {
    await navigator.clipboard.writeText(iframeSnippet);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(false);

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          widget_title: widgetTitle,
          widget_greeting: widgetGreeting,
          widget_system_prompt: widgetSystemPrompt,
          widget_brand_label: profile.plan === "pro" ? showBranding : true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to save widget settings.");
      }
      if (data.profile) {
        onProfileUpdate(data.profile);
      }
      setPreviewKey((k) => k + 1);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
            Embed Widget
          </h2>
          <p className="mt-0.5 text-sm text-zinc-400">
            Share a standalone chat assistant grounded in your vault with one{" "}
            <code className="font-mono text-xs text-zinc-300">&lt;iframe&gt;</code> tag.
          </p>
        </div>
        <a
          href={`/embed/${profile.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-[#18181B] px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-cyan-500/40 hover:text-cyan-200"
        >
          Open standalone
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {!adminConfigured && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200">
          Public visitor chat on <code className="font-mono">/embed/[userId]</code>{" "}
          requires <code className="font-mono">SUPABASE_SECRET_KEY</code> in{" "}
          <code className="font-mono">.env.local</code> so the server can safely query
          your indexed chunks and enforce your quota without exposing private tables.
        </div>
      )}

      {/* Snippet Box */}
      <div className="rounded-2xl border border-zinc-800 bg-[#18181B] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Copyable iframe snippet
            </h3>
            <p className="text-xs text-zinc-500">
              Paste into Notion, Webflow, Framer, WordPress, or any HTML page.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-300 transition-colors hover:bg-cyan-500/25 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy snippet
              </>
            )}
          </button>
        </div>
        <pre className="overflow-x-auto rounded-xl border border-zinc-800 bg-[#09090B] p-3.5 font-mono text-xs leading-relaxed text-cyan-200/90">
          <code>{iframeSnippet}</code>
        </pre>
      </div>

      {/* Settings + Live Preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_400px]">
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-2xl border border-zinc-800 bg-[#18181B] p-5"
        >
          <h3 className="text-sm font-semibold text-zinc-100">
            Widget Customization
          </h3>

          <div>
            <label
              htmlFor="widget-title"
              className="mb-1.5 block text-xs font-medium text-zinc-300"
            >
              Header title
            </label>
            <input
              id="widget-title"
              type="text"
              required
              maxLength={80}
              value={widgetTitle}
              onChange={(e) => setWidgetTitle(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-cyan-500/60"
            />
          </div>

          <div>
            <label
              htmlFor="widget-greeting"
              className="mb-1.5 block text-xs font-medium text-zinc-300"
            >
              Welcome greeting
            </label>
            <textarea
              id="widget-greeting"
              rows={2}
              required
              maxLength={300}
              value={widgetGreeting}
              onChange={(e) => setWidgetGreeting(e.target.value)}
              className="w-full resize-none rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-cyan-500/60"
            />
          </div>

          <div>
            <label
              htmlFor="widget-prompt"
              className="mb-1.5 block text-xs font-medium text-zinc-300"
            >
              Embed system prompt
            </label>
            <textarea
              id="widget-prompt"
              rows={4}
              required
              maxLength={4000}
              value={widgetSystemPrompt}
              onChange={(e) => setWidgetSystemPrompt(e.target.value)}
              className="w-full resize-y rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-cyan-500/60"
            />
          </div>

          {/* White-label toggle */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-[#09090B] p-3.5">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-zinc-200">
                  Show &ldquo;Powered by ContextVault&rdquo; badge
                </span>
                {profile.plan !== "pro" && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-cyan-300">
                    <Lock className="h-2.5 w-2.5" />
                    Pro
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                {profile.plan === "pro"
                  ? "Turn off to ship a fully white-label embed widget."
                  : "Upgrade to Pro ($19/mo) to remove branding."}
              </p>
            </div>

            {profile.plan === "pro" ? (
              <button
                type="button"
                role="switch"
                aria-checked={showBranding}
                onClick={() => setShowBranding((prev) => !prev)}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
                  showBranding ? "bg-cyan-500" : "bg-zinc-700"
                }`}
              >
                <span
                  className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                    showBranding ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            ) : (
              <button
                type="button"
                onClick={onUpgradeClick}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-cyan-500 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-950 hover:bg-cyan-400 cursor-pointer"
              >
                <Sparkles className="h-3 w-3" />
                Unlock
              </button>
            )}
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-emerald-400">
              {savedNotice ? "Widget settings saved!" : ""}
            </span>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-cyan-400 disabled:opacity-60 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save & Refresh Preview
            </button>
          </div>
        </form>

        {/* Live Iframe Preview */}
        <div className="flex flex-col rounded-2xl border border-zinc-800 bg-[#111114] overflow-hidden">
          <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2.5 text-xs text-zinc-400">
            <span className="font-medium text-zinc-200">Live Preview</span>
            <span className="font-mono text-[10px] text-zinc-500">
              /embed/{profile.id.slice(0, 8)}…
            </span>
          </div>
          <div className="h-[520px] w-full bg-[#09090B]">
            <iframe
              key={previewKey}
              src={`/embed/${profile.id}`}
              title="ContextVault Widget Live Preview"
              className="h-full w-full border-0"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
