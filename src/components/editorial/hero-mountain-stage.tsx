"use client";

import React, { useEffect, useRef, useState } from "react";
import { CairnVaultLogo } from "@/components/editorial/cairn-logo";
import { FileText, Globe, Sparkles } from "lucide-react";

interface Scenario {
  id: string;
  label: string;
  statusText: string;
  prompt: string;
  reply: string;
  sourceLabel: string;
  sourceType: "file" | "url";
  matchScore: string;
  promptMeta: string;
}

const SCENARIOS: Scenario[] = [
  {
    id: "docs",
    label: "Product specs",
    statusText: "455 chunks live",
    prompt:
      "We're shipping v2.4 tonight. What changed in the rate-limiting policy and retry headers?",
    reply:
      "Pro plans move to 2,000 req/mo with sliding-window backoff and Retry-After headers included automatically.",
    sourceLabel: "Product Specs.md",
    sourceType: "file",
    matchScore: "95%",
    promptMeta: "Concise engineer · strict citations",
  },
  {
    id: "onboarding",
    label: "Team handbook",
    statusText: "184 docs synced",
    prompt:
      "New hire starting Monday — can you summarize our security onboarding checklist and VPN setup?",
    reply:
      "Complete SSO setup, rotate local .env tokens, and review Row-Level Security guidelines before your first PR.",
    sourceLabel: "Security Handbook.pdf",
    sourceType: "file",
    matchScore: "92%",
    promptMeta: "Warm guide · bullet summary",
  },
  {
    id: "embed",
    label: "Live URL docs",
    statusText: "12 sites indexed",
    prompt:
      "How do I drop our ContextVault assistant into Notion or Webflow without making visitors log in?",
    reply:
      "Paste the one-line iframe pointing to /embed/[userId]. Visitors chat immediately while counting against your quota.",
    sourceLabel: "docs.contextvault.app/embed",
    sourceType: "url",
    matchScore: "97%",
    promptMeta: "Support specialist · one-line steps",
  },
];

export function HeroMountainStage() {
  const [activeId, setActiveId] = useState<string>("docs");
  const [showReply, setShowReply] = useState<boolean>(false);

  const sectionRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const floatPromptRef = useRef<HTMLDivElement | null>(null);
  const floatReplyRef = useRef<HTMLDivElement | null>(null);
  const floatBadgeRef = useRef<HTMLDivElement | null>(null);

  const active = SCENARIOS.find((s) => s.id === activeId) ?? SCENARIOS[0];

  // Auto-cycle typing bubble -> grounded reply preview on scenario switch
  useEffect(() => {
    const timer = window.setTimeout(() => setShowReply(true), 1400);
    return () => window.clearTimeout(timer);
  }, [activeId]);

  const handleSelectScenario = (id: string) => {
    if (id === activeId) return;
    setShowReply(false);
    setActiveId(id);
  };

  // Scroll-linked 60fps parallax on stage frame, mountain image & floating bubbles
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let rafId = 0;

    const render = () => {
      rafId = 0;
      const rect = section.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      // Normalized progress from entering bottom (0) to leaving top (1)
      const raw = (vh - rect.top) / (vh + rect.height);
      const p = Math.min(1, Math.max(0, raw));
      const centered = p - 0.5; // -0.5 .. +0.5

      if (frameRef.current) {
        const scale = 0.965 + Math.min(1, p * 1.45) * 0.035;
        frameRef.current.style.transform = `translate3d(0, 0, 0) scale(${scale.toFixed(4)})`;
      }
      if (imgRef.current) {
        const imgY = centered * 64;
        const imgScale = 1.12 - Math.abs(centered) * 0.04;
        imgRef.current.style.transform = `translate3d(0, ${imgY.toFixed(1)}px, 0) scale(${imgScale.toFixed(4)})`;
      }
      if (floatPromptRef.current) {
        floatPromptRef.current.style.transform = `translate3d(0, ${(centered * -34).toFixed(1)}px, 0)`;
      }
      if (floatReplyRef.current) {
        floatReplyRef.current.style.transform = `translate3d(0, ${(centered * -18).toFixed(1)}px, 0)`;
      }
      if (floatBadgeRef.current) {
        floatBadgeRef.current.style.transform = `translate3d(0, ${(centered * -26).toFixed(1)}px, 0)`;
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(render);
    };

    render();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div ref={sectionRef} className="mx-auto mt-10 w-full max-w-[1160px] px-2 sm:mt-12">
      <div
        ref={frameRef}
        className="relative h-[460px] sm:h-[520px] lg:h-[560px] w-full overflow-hidden rounded-[26px] border border-black/[0.06] shadow-[0_32px_90px_-30px_rgba(20,20,20,0.28)] will-change-transform bg-[#2c2530]"
      >
        {/* Parallax misty mountain sunrise image */}
        <img
          ref={imgRef}
          src="/images/alpine-sunrise.jpg"
          alt="Serene misty mountain ridges at sunrise"
          className="absolute inset-0 h-full w-full object-cover object-center will-change-transform select-none"
        />

        {/* Soft atmospheric edge veil so floating bubbles stay crisp */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/[0.04] via-transparent to-black/40"
        />

        {/* Top-right floating live status pill */}
        <div
          ref={floatBadgeRef}
          className="absolute right-4 top-4 sm:right-7 sm:top-6 will-change-transform"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-[#4B4440]/55 px-3.5 py-1.5 text-[12px] font-medium text-white backdrop-blur-md shadow-sm">
            <span className="cv-live-dot h-2 w-2 rounded-full bg-emerald-400" />
            <span className="tabular-nums">{active.statusText}</span>
          </div>
        </div>

        {/* Center floating conversation scene */}
        <div className="relative z-10 flex h-full flex-col items-center justify-center px-5 pb-20 pt-12">
          {/* Dark user question bubble */}
          <div
            ref={floatPromptRef}
            className="w-full max-w-[440px] sm:ml-24 will-change-transform"
          >
            <div className="rounded-[20px] rounded-br-md border border-white/10 bg-[#141414]/92 px-5 py-4 text-[14px] sm:text-[15px] leading-relaxed text-[#F5F4F0] shadow-[0_24px_60px_-16px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all duration-500">
              <div className="flex items-start gap-3">
                <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#E86F51]" />
                <span>{active.prompt}</span>
              </div>
            </div>
          </div>

          {/* Typing / Grounded AI reply bubble */}
          <div
            ref={floatReplyRef}
            className="mt-5 w-full max-w-[430px] sm:mr-20 will-change-transform"
          >
            {!showReply ? (
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-3 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.28)]">
                <span className="cv-typing-dot h-2 w-2 rounded-full bg-[#9CA3AF]" />
                <span className="cv-typing-dot cv-typing-dot-2 h-2 w-2 rounded-full bg-[#9CA3AF]" />
                <span className="cv-typing-dot cv-typing-dot-3 h-2 w-2 rounded-full bg-[#9CA3AF]" />
              </div>
            ) : (
              <div className="cv-blur-in rounded-[20px] rounded-bl-md border border-black/[0.06] bg-white/95 px-5 py-4 text-[#1A1A1A] shadow-[0_24px_60px_-16px_rgba(0,0,0,0.28)] backdrop-blur-md">
                <div className="flex items-start gap-2.5">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#B4634D]" />
                  <p className="text-[14px] leading-relaxed text-[#27272A]">
                    {active.reply}
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-2.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3F0EA] px-2.5 py-0.5 text-[11px] font-medium text-[#3F3F46]">
                    {active.sourceType === "url" ? (
                      <Globe className="h-3 w-3 text-[#8C584C]" />
                    ) : (
                      <FileText className="h-3 w-3 text-[#8C584C]" />
                    )}
                    {active.sourceLabel}
                    <span className="font-mono text-[10px] text-[#71717A]">
                      {active.matchScore}
                    </span>
                  </span>
                  <span className="text-[10px] text-[#71717A]">
                    {active.promptMeta}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Subtle watermark */}
          <div className="mt-8 flex items-center gap-1.5 text-[12px] font-medium text-white/80 drop-shadow-sm">
            <span>Powered by</span>
            <CairnVaultLogo tone="light" size={14} className="gap-1.5 [&_span]:text-[12px]" />
          </div>
        </div>

        {/* Bottom centered scenario switcher pills */}
        <div className="absolute inset-x-0 bottom-5 z-20 flex justify-center px-4">
          <div className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/[0.16] p-1 backdrop-blur-xl shadow-lg">
            {SCENARIOS.map((scenario) => {
              const isActive = scenario.id === activeId;
              return (
                <button
                  key={scenario.id}
                  type="button"
                  onClick={() => handleSelectScenario(scenario.id)}
                  className={`relative rounded-full px-4 py-1.5 text-[12px] font-medium transition-all cursor-pointer ${
                    isActive
                      ? "bg-white/20 text-white shadow-sm"
                      : "text-white/75 hover:text-white"
                  }`}
                >
                  {scenario.label}
                  {isActive && (
                    <span className="absolute inset-x-3.5 bottom-1 h-[1.5px] rounded-full bg-white" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
