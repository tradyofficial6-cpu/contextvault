"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FileUp,
  Globe,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  Type,
} from "lucide-react";
import type { KnowledgeSource, PlanTier } from "@/types/database";
import { FREE_SOURCE_LIMIT } from "@/lib/constants";
import { formatChars, formatRelativeTime } from "@/lib/format";

interface KnowledgeTabProps {
  vaultId: string;
  vaultName: string;
  sources: KnowledgeSource[];
  totalAccountSources: number;
  plan: PlanTier;
  byokActive: boolean;
  onSourcesChange: (sources: KnowledgeSource[]) => void;
  onUpgradeClick: () => void;
}

type IngestMode = "file" | "url" | "text";

export function KnowledgeTab({
  vaultId,
  vaultName,
  sources,
  totalAccountSources,
  plan,
  byokActive,
  onSourcesChange,
  onUpgradeClick,
}: KnowledgeTabProps) {
  const [mode, setMode] = useState<IngestMode>("file");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [rawText, setRawText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [resyncingId, setResyncingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const atFreeLimit =
    plan !== "pro" && !byokActive && totalAccountSources >= FREE_SOURCE_LIMIT;

  const handleFilePick = (picked: File | null) => {
    setError(null);
    if (!picked) {
      setFile(null);
      return;
    }
    const lower = picked.name.toLowerCase();
    if (!lower.endsWith(".txt") && !lower.endsWith(".md") && !lower.endsWith(".pdf")) {
      setError("Supported file types are .txt, .md, and .pdf.");
      return;
    }
    if (picked.size > 8 * 1024 * 1024) {
      setError("File must be smaller than 8 MB.");
      return;
    }
    setFile(picked);
    if (!title.trim()) {
      setTitle(picked.name.replace(/\.(txt|md|pdf)$/i, ""));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (atFreeLimit) {
      setError(
        `Free plan allows up to ${FREE_SOURCE_LIMIT} knowledge sources. Delete a source, enable BYOK, or upgrade to Pro.`
      );
      return;
    }

    setSubmitting(true);
    try {
      let res: Response;

      if (mode === "file") {
        if (!file) {
          setError("Please select a .txt, .md, or .pdf file to upload.");
          return;
        }
        const formData = new FormData();
        formData.append("file", file);
        formData.append("vaultId", vaultId);
        if (title.trim()) formData.append("title", title.trim());
        res = await fetch("/api/ingest", {
          method: "POST",
          body: formData,
        });
      } else if (mode === "url") {
        if (!url.trim()) {
          setError("Please paste a valid webpage or sitemap.xml URL.");
          return;
        }
        res = await fetch("/api/ingest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "url",
            vaultId,
            url: url.trim(),
            title: title.trim() || undefined,
          }),
        });
      } else {
        if (rawText.trim().length < 20) {
          setError("Please enter at least 20 characters of text to index.");
          return;
        }
        res = await fetch("/api/ingest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "text",
            vaultId,
            text: rawText.trim(),
            title: title.trim() || "Untitled Note",
          }),
        });
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to index knowledge source.");
      }

      const added: KnowledgeSource[] = Array.isArray(data.sources)
        ? data.sources
        : data.source
          ? [data.source]
          : [];

      if (added.length > 0) {
        onSourcesChange([...added, ...sources]);
      }

      if (data.sitemap) {
        const failedCount = data.sitemap.failed?.length ?? 0;
        setSuccess(
          `Crawled sitemap: indexed ${data.sitemap.indexed} of ${data.sitemap.discovered} page(s)${
            failedCount > 0 ? ` (${failedCount} skipped)` : ""
          } into ${vaultName}.`
        );
      } else {
        setSuccess(
          `Indexed "${data.source?.title ?? "source"}" into ${
            data.source?.chunk_count ?? 0
          } searchable vector chunks.`
        );
      }

      setTitle("");
      setUrl("");
      setRawText("");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ingestion failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResync = async (source: KnowledgeSource) => {
    setError(null);
    setSuccess(null);
    setResyncingId(source.id);
    try {
      const res = await fetch(`/api/sources/${source.id}/resync`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to re-sync URL.");
      }
      if (data.source) {
        onSourcesChange(
          sources.map((s) => (s.id === source.id ? data.source : s))
        );
        setSuccess(
          `Re-synced "${data.source.title}" (${data.source.chunk_count} fresh vector chunks).`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not re-sync source.");
    } finally {
      setResyncingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setSuccess(null);
    setDeletingId(id);
    try {
      const res = await fetch(`/api/sources/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Could not delete source.");
      }
      onSourcesChange(sources.filter((s) => s.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete source.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
            Knowledge Base · {vaultName}
          </h2>
          <p className="mt-0.5 text-sm text-zinc-400">
            Upload files, paste a single URL, or crawl a{" "}
            <code className="font-mono text-xs text-zinc-300">sitemap.xml</code>{" "}
            (up to 15 pages).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`rounded-full border px-3 py-1 text-xs font-medium ${
              atFreeLimit
                ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                : "border-zinc-700 bg-[#18181B] text-zinc-300"
            }`}
          >
            {plan === "pro" || byokActive
              ? `${sources.length} in vault · Unlimited`
              : `${totalAccountSources} / ${FREE_SOURCE_LIMIT} free sources`}
          </span>
          {atFreeLimit && (
            <button
              type="button"
              onClick={onUpgradeClick}
              className="inline-flex items-center gap-1 rounded-full bg-cyan-500 px-3 py-1 text-xs font-semibold text-zinc-950 hover:bg-cyan-400 cursor-pointer"
            >
              <Sparkles className="h-3 w-3" />
              Upgrade
            </button>
          )}
        </div>
      </div>

      {/* Ingest Card */}
      <div className="rounded-2xl border border-zinc-800 bg-[#18181B] p-5">
        <div className="mb-4 flex w-fit flex-wrap gap-1.5 rounded-xl border border-zinc-800 bg-[#09090B] p-1">
          {[
            { id: "file" as const, label: "Upload File", icon: FileUp },
            { id: "url" as const, label: "URL or Sitemap", icon: Globe },
            { id: "text" as const, label: "Paste Text", icon: Type },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setError(null);
                  setSuccess(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  mode === tab.id
                    ? "border border-cyan-500/30 bg-cyan-500/15 text-cyan-300"
                    : "border border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="source-title"
              className="mb-1.5 block text-xs font-medium text-zinc-300"
            >
              Display title <span className="text-zinc-500">(optional)</span>
            </label>
            <input
              id="source-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                mode === "url"
                  ? "Auto-detected from page title (ignored for sitemaps)"
                  : mode === "text"
                    ? "e.g., Company Brand Voice Notes"
                    : "Auto-filled from filename"
              }
              className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-cyan-500/60"
            />
          </div>

          {mode === "file" && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFilePick(e.dataTransfer.files?.[0] ?? null);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center transition-colors ${
                isDragging
                  ? "border-cyan-400 bg-cyan-500/10"
                  : "border-zinc-700 bg-[#09090B] hover:border-zinc-600"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.pdf,text/plain,text/markdown,application/pdf"
                onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
              <FileUp className="h-7 w-7 text-cyan-400" />
              {file ? (
                <div className="mt-2">
                  <p className="text-sm font-medium text-zinc-100">{file.name}</p>
                  <p className="text-xs text-zinc-500">
                    {(file.size / 1024).toFixed(1)} KB · Click to replace
                  </p>
                </div>
              ) : (
                <div className="mt-2">
                  <p className="text-sm font-medium text-zinc-200">
                    Drop a file here or click to browse
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Supports .txt, .md, and .pdf up to 8 MB
                  </p>
                </div>
              )}
            </div>
          )}

          {mode === "url" && (
            <div>
              <label
                htmlFor="source-url"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Webpage URL or sitemap.xml
              </label>
              <input
                id="source-url"
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com/docs or https://example.com/sitemap.xml"
                className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-cyan-500/60"
              />
              <p className="mt-1.5 text-[11px] text-zinc-500">
                Single pages scrape and index immediately. URLs ending in{" "}
                <code className="font-mono text-zinc-400">.xml</code> or containing{" "}
                <code className="font-mono text-zinc-400">sitemap</code> crawl up to 15 pages automatically.
              </p>
            </div>
          )}

          {mode === "text" && (
            <div>
              <label
                htmlFor="source-text"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Raw text or markdown notes
              </label>
              <textarea
                id="source-text"
                rows={6}
                required
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste docs, FAQs, specs, meeting notes, or reference guides..."
                className="w-full resize-y rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-cyan-500/60"
              />
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>{success}</span>
            </div>
          )}

          <div className="flex items-center justify-end">
            <button
              type="submit"
              disabled={submitting || atFreeLimit}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {mode === "url" ? "Crawling & embedding..." : "Chunking & embedding..."}
                </>
              ) : (
                <>
                  <FileUp className="h-4 w-4" />
                  {mode === "url" ? "Index URL / Sitemap" : "Index Source"}
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Indexed Sources List */}
      <div className="rounded-2xl border border-zinc-800 bg-[#18181B]">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-zinc-100">
            Indexed Sources ({sources.length})
          </h3>
          <span className="text-xs text-zinc-500">
            {sources.reduce((sum, s) => sum + s.chunk_count, 0)} total chunks
          </span>
        </div>

        {sources.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-800 bg-[#09090B] text-zinc-500">
              <FileText className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-medium text-zinc-200">
              No sources in {vaultName} yet
            </p>
            <p className="mt-1 max-w-sm text-xs text-zinc-500">
              Upload your first PDF, Markdown file, webpage URL, or sitemap above.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-zinc-800/80">
            {sources.map((source) => (
              <li
                key={source.id}
                className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-[#1E1E22]"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-500/20 bg-cyan-500/10 text-cyan-400">
                    {source.source_type === "url" ? (
                      <Globe className="h-4 w-4" />
                    ) : source.source_type === "text" ? (
                      <Type className="h-4 w-4" />
                    ) : (
                      <FileText className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-100">
                      {source.title}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-zinc-500">
                      <span className="uppercase">{source.source_type}</span>
                      <span>·</span>
                      <span>{source.chunk_count} chunks</span>
                      <span>·</span>
                      <span>{formatChars(source.char_count)}</span>
                      <span>·</span>
                      <span>
                        {source.last_synced_at
                          ? `Synced ${formatRelativeTime(source.last_synced_at)}`
                          : formatRelativeTime(source.created_at)}
                      </span>
                    </div>
                    {source.source_url && (
                      <a
                        href={source.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-0.5 block truncate text-[11px] text-cyan-400/90 hover:text-cyan-300"
                      >
                        {source.source_url}
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {source.source_type === "url" && source.source_url && (
                    <button
                      type="button"
                      onClick={() => void handleResync(source)}
                      disabled={resyncingId === source.id}
                      title="Re-sync live URL"
                      aria-label={`Re-sync ${source.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-zinc-400 transition-colors hover:border-cyan-500/30 hover:bg-cyan-500/10 hover:text-cyan-300 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw
                        className={`h-4 w-4 ${
                          resyncingId === source.id ? "animate-spin text-cyan-400" : ""
                        }`}
                      />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleDelete(source.id)}
                    disabled={deletingId === source.id}
                    aria-label={`Delete ${source.title}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-zinc-500 transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50 cursor-pointer"
                  >
                    {deletingId === source.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
