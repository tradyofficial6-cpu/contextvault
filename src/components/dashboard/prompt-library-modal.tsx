"use client";

import React, { useState } from "react";
import {
  ArrowDownLeft,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { SavedPrompt } from "@/types/database";

interface PromptLibraryModalProps {
  open: boolean;
  prompts: SavedPrompt[];
  onClose: () => void;
  onPromptsChange: (prompts: SavedPrompt[]) => void;
  onInsertPrompt: (promptText: string) => void;
}

export function PromptLibraryModal({
  open,
  prompts,
  onClose,
  onPromptsChange,
  onInsertPrompt,
}: PromptLibraryModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("General");
  const [promptText, setPromptText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setCategory("General");
    setPromptText("");
    setError(null);
  };

  const handleEdit = (p: SavedPrompt) => {
    setEditingId(p.id);
    setTitle(p.title);
    setCategory(p.category || "General");
    setPromptText(p.prompt);
    setError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !promptText.trim()) {
      setError("Title and prompt text are both required.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch(
        editingId ? `/api/prompts/${editingId}` : "/api/prompts",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            category: category.trim() || "General",
            prompt: promptText.trim(),
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to save prompt.");
      }

      if (editingId) {
        onPromptsChange(
          prompts.map((item) => (item.id === editingId ? data.prompt : item))
        );
      } else {
        onPromptsChange([data.prompt, ...prompts]);
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save prompt.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/prompts/${id}`, { method: "DELETE" });
    if (res.ok) {
      onPromptsChange(prompts.filter((item) => item.id !== id));
      if (editingId === id) resetForm();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Saved Prompts Library"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-zinc-800 bg-[#18181B] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              Saved Prompts Library
            </h2>
            <p className="text-xs text-zinc-400">
              Save, edit, and insert reusable prompts into chat in one click.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close prompt library"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Form */}
          <form
            onSubmit={handleSave}
            className="space-y-3 rounded-xl border border-zinc-800 bg-[#111114] p-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200">
                {editingId ? "Edit Saved Prompt" : "New Saved Prompt"}
              </span>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_150px]">
              <input
                type="text"
                placeholder="Prompt title (e.g., Executive Summary)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="rounded-lg border border-zinc-800 bg-[#09090B] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-cyan-500/60"
              />
              <input
                type="text"
                placeholder="Category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="rounded-lg border border-zinc-800 bg-[#09090B] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-cyan-500/60"
              />
            </div>

            <textarea
              rows={3}
              placeholder="Write a reusable prompt template..."
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              className="w-full resize-y rounded-lg border border-zinc-800 bg-[#09090B] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-cyan-500/60"
            />

            {error && <p className="text-xs text-red-400">{error}</p>}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-cyan-400 disabled:opacity-60 cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                {editingId ? "Update Prompt" : "Save Prompt"}
              </button>
            </div>
          </form>

          {/* List */}
          <div className="space-y-2.5">
            {prompts.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-500">
                No saved prompts yet. Create one above to reuse it anytime.
              </p>
            ) : (
              prompts.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-zinc-800 bg-[#09090B] p-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-zinc-100">
                          {item.title}
                        </span>
                        <span className="rounded-full border border-zinc-700 px-2 py-0.5 text-[10px] text-zinc-400">
                          {item.category}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-zinc-400">
                        {item.prompt}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onInsertPrompt(item.prompt);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
                      >
                        <ArrowDownLeft className="h-3 w-3" />
                        Insert
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEdit(item)}
                        aria-label={`Edit ${item.title}`}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        aria-label={`Delete ${item.title}`}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
