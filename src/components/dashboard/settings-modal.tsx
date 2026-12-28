"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  ApiKeyRecord,
  ByokProvider,
  ByokSettingsSummary,
} from "@/types/database";
import { formatRelativeTime } from "@/lib/format";

interface SettingsModalProps {
  open: boolean;
  activeVaultId: string;
  initialTab?: "keys" | "byok";
  onClose: () => void;
  onByokChange: (summary: ByokSettingsSummary) => void;
}

export function SettingsModal({
  open,
  activeVaultId,
  initialTab = "keys",
  onClose,
  onByokChange,
}: SettingsModalProps) {
  const [tab, setTab] = useState<"keys" | "byok">(initialTab);

  // API Keys state
  const [keys, setKeys] = useState<ApiKeyRecord[]>([]);
  const [loadingKeys, setLoadingKeys] = useState(true);
  const [newKeyName, setNewKeyName] = useState("");
  const [creatingKey, setCreatingKey] = useState(false);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  // BYOK state
  const [byok, setByok] = useState<ByokSettingsSummary | null>(null);
  const [preferredProvider, setPreferredProvider] = useState<ByokProvider>("default");
  const [openaiKey, setOpenaiKey] = useState("");
  const [googleKey, setGoogleKey] = useState("");
  const [groqKey, setGroqKey] = useState("");
  const [savingByok, setSavingByok] = useState(false);
  const [byokNotice, setByokNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onByokChangeRef = React.useRef(onByokChange);
  useEffect(() => {
    onByokChangeRef.current = onByokChange;
  }, [onByokChange]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    Promise.all([fetch("/api/api-keys"), fetch("/api/settings/byok")])
      .then(async ([keysRes, byokRes]) => {
        if (!active) return;
        if (keysRes.ok) {
          const kData = await keysRes.json();
          if (active) setKeys(kData.keys ?? []);
        }
        if (byokRes.ok) {
          const bData = await byokRes.json();
          if (active) {
            setByok(bData.settings);
            setPreferredProvider(bData.settings.preferred_provider);
            onByokChangeRef.current(bData.settings);
          }
        }
      })
      .catch(() => {
        if (active) setError("Failed to load settings.");
      })
      .finally(() => {
        if (active) setLoadingKeys(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://contextvault-seven.vercel.app";

  const curlSnippet = `curl -X POST "${origin}/api/v1/query" \\
  -H "Authorization: Bearer cv_live_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"vault_id":"${activeVaultId}","message":"Summarize our onboarding docs"}'`;

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingKey(true);
    setError(null);
    setRevealedSecret(null);
    try {
      const res = await fetch("/api/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newKeyName.trim() || "Production Key" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not generate key.");
      setKeys((prev) => [data.key, ...prev]);
      setRevealedSecret(data.secret);
      setNewKeyName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create API key.");
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRevoke = async (id: string) => {
    const res = await fetch(`/api/api-keys/${id}`, { method: "PATCH" });
    if (res.ok) {
      const data = await res.json();
      setKeys((prev) => prev.map((k) => (k.id === id ? data.key : k)));
    }
  };

  const handleDeleteKey = async (id: string) => {
    const res = await fetch(`/api/api-keys/${id}`, { method: "DELETE" });
    if (res.ok) {
      setKeys((prev) => prev.filter((k) => k.id !== id));
    }
  };

  const handleSaveByok = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingByok(true);
    setError(null);
    setByokNotice(null);
    try {
      const payload: Record<string, string | boolean> = {
        preferred_provider: preferredProvider,
      };
      if (openaiKey.trim()) payload.openai_api_key = openaiKey.trim();
      if (googleKey.trim()) payload.google_api_key = googleKey.trim();
      if (groqKey.trim()) payload.groq_api_key = groqKey.trim();

      const res = await fetch("/api/settings/byok", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to save BYOK settings.");

      setByok(data.settings);
      onByokChange(data.settings);
      setOpenaiKey("");
      setGoogleKey("");
      setGroqKey("");
      setByokNotice(
        data.settings.byok_active
          ? `BYOK active (${data.settings.preferred_provider}) — monthly free quota bypassed.`
          : "AI provider settings saved."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save BYOK keys.");
    } finally {
      setSavingByok(false);
    }
  };

  const handleClearProviderKey = async (provider: "openai" | "google" | "groq") => {
    const res = await fetch("/api/settings/byok", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [`clear_${provider}`]: true }),
    });
    if (res.ok) {
      const data = await res.json();
      setByok(data.settings);
      onByokChange(data.settings);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Workspace Settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#18181B] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">Settings</h2>
            <p className="text-xs text-zinc-400">
              Manage Developer API keys and Bring Your Own Key (BYOK) providers.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="flex items-center gap-1 border-b border-zinc-800 bg-[#111114] px-5 py-2">
          <button
            type="button"
            onClick={() => {
              setTab("keys");
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === "keys"
                ? "border border-cyan-500/35 bg-cyan-500/15 text-cyan-300"
                : "border border-transparent text-zinc-400 hover:text-zinc-100"
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            API Keys
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("byok");
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === "byok"
                ? "border border-cyan-500/35 bg-cyan-500/15 text-cyan-300"
                : "border border-transparent text-zinc-400 hover:text-zinc-100"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            BYOK Providers
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
              {error}
            </div>
          )}

          {tab === "keys" && (
            <>
              <form
                onSubmit={handleCreateKey}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-800 bg-[#111114] p-3.5"
              >
                <input
                  type="text"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder="Key label (e.g., Docs Chatbot)"
                  maxLength={80}
                  className="flex-1 min-w-[180px] rounded-lg border border-zinc-800 bg-[#09090B] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-cyan-500/60"
                />
                <button
                  type="submit"
                  disabled={creatingKey}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-cyan-400 disabled:opacity-60 cursor-pointer"
                >
                  {creatingKey ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Generate cv_live key
                </button>
              </form>

              {revealedSecret && (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-2">
                  <p className="text-xs font-medium text-emerald-200">
                    Copy this secret key now — it won&apos;t be shown again:
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 overflow-x-auto rounded-lg border border-emerald-500/25 bg-[#09090B] px-3 py-2 font-mono text-xs text-emerald-300">
                      {revealedSecret}
                    </code>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(revealedSecret);
                        setCopiedSecret(true);
                        window.setTimeout(() => setCopiedSecret(false), 2000);
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
                    >
                      {copiedSecret ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedSecret ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
              )}

              {/* Key list */}
              <div className="rounded-xl border border-zinc-800 bg-[#09090B]">
                {loadingKeys ? (
                  <p className="py-6 text-center text-xs text-zinc-500">
                    Loading API keys...
                  </p>
                ) : keys.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500">
                    No API keys yet. Generate one above to call{" "}
                    <code className="font-mono text-zinc-300">POST /api/v1/query</code>.
                  </p>
                ) : (
                  <ul className="divide-y divide-zinc-800/80">
                    {keys.map((k) => {
                      const revoked = Boolean(k.revoked_at);
                      return (
                        <li
                          key={k.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-zinc-100">
                                {k.name}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                  revoked
                                    ? "bg-red-500/10 text-red-300 border border-red-500/25"
                                    : "bg-emerald-500/10 text-emerald-300 border border-emerald-500/25"
                                }`}
                              >
                                {revoked ? "Revoked" : "Active"}
                              </span>
                            </div>
                            <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                              {k.key_prefix} · Created {formatRelativeTime(k.created_at)}
                              {k.last_used_at
                                ? ` · Used ${formatRelativeTime(k.last_used_at)}`
                                : ""}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {!revoked && (
                              <button
                                type="button"
                                onClick={() => void handleRevoke(k.id)}
                                className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                              >
                                Revoke
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteKey(k.id)}
                              aria-label={`Delete ${k.name}`}
                              className="rounded-lg p-1.5 text-zinc-500 hover:bg-red-500/10 hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Example curl */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-300">
                    REST API quickstart
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(curlSnippet);
                      setCopiedCurl(true);
                      window.setTimeout(() => setCopiedCurl(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 cursor-pointer"
                  >
                    {copiedCurl ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedCurl ? "Copied!" : "Copy curl"}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-xl border border-zinc-800 bg-[#09090B] p-3.5 font-mono text-[11px] leading-relaxed text-cyan-200/90">
                  <code>{curlSnippet}</code>
                </pre>
              </div>
            </>
          )}

          {tab === "byok" && (
            <form onSubmit={handleSaveByok} className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-xl border border-cyan-500/25 bg-cyan-500/10 p-3.5 text-xs text-cyan-100">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
                <span>
                  Keys are encrypted with AES-256-GCM on the server and never sent back
                  to the browser. When a custom provider key is active, your workspace
                  and embeds bypass the 50-message monthly free quota limit.
                </span>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Active Completion Provider
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      { id: "default", label: "Platform Default" },
                      { id: "google", label: "Gemini (BYOK)" },
                      { id: "openai", label: "OpenAI (BYOK)" },
                      { id: "groq", label: "Groq (BYOK)" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPreferredProvider(opt.id)}
                      className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        preferredProvider === opt.id
                          ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-200"
                          : "border-zinc-800 bg-[#09090B] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Provider Key Inputs */}
              {(
                [
                  {
                    id: "google" as const,
                    label: "Google Gemini API Key",
                    placeholder: "AIza... or AQ...",
                    value: googleKey,
                    onChange: setGoogleKey,
                    hint: byok?.google_key_hint,
                  },
                  {
                    id: "openai" as const,
                    label: "OpenAI API Key",
                    placeholder: "sk-...",
                    value: openaiKey,
                    onChange: setOpenaiKey,
                    hint: byok?.openai_key_hint,
                  },
                  {
                    id: "groq" as const,
                    label: "Groq API Key",
                    placeholder: "gsk_...",
                    value: groqKey,
                    onChange: setGroqKey,
                    hint: byok?.groq_key_hint,
                  },
                ]
              ).map((field) => (
                <div key={field.id}>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <label
                      htmlFor={`byok-${field.id}`}
                      className="font-medium text-zinc-300"
                    >
                      {field.label}
                    </label>
                    {field.hint ? (
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-emerald-400">
                          Saved: {field.hint}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleClearProviderKey(field.id)}
                          className="text-[11px] text-red-400 hover:text-red-300 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-zinc-500">Not set</span>
                    )}
                  </div>
                  <input
                    id={`byok-${field.id}`}
                    type="password"
                    autoComplete="off"
                    value={field.value}
                    onChange={(e) => field.onChange(e.target.value)}
                    placeholder={
                      field.hint
                        ? "Enter a new key to replace the saved one"
                        : field.placeholder
                    }
                    className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-cyan-500/60"
                  />
                </div>
              ))}

              {byokNotice && (
                <p className="text-xs text-emerald-400">{byokNotice}</p>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingByok}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-cyan-400 disabled:opacity-60 cursor-pointer"
                >
                  {savingByok && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save BYOK Settings
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
