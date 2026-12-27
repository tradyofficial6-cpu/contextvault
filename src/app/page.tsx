import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Code2,
  Database,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { CairnVaultLogo } from "@/components/editorial/cairn-logo";
import { HeroMountainStage } from "@/components/editorial/hero-mountain-stage";
import { ScrollStory } from "@/components/editorial/scroll-story";
import { EditorialDemo } from "@/components/editorial/editorial-demo";
import {
  ScrollProgressBar,
  ScrollReveal,
} from "@/components/editorial/scroll-primitives";
import { PLANS } from "@/lib/constants";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#141414] selection:bg-[#E7D8CF] selection:text-[#141414]">
      {/* Sticky Minimal Editorial Header */}
      <header className="sticky top-0 z-40 border-b border-[#E8E4DC]/80 bg-[#FAF9F6]/85 backdrop-blur-md">
        <div className="mx-auto flex h-[68px] max-w-[1200px] items-center justify-between px-4 sm:px-6">
          <Link href="/" className="focus:outline-none">
            <CairnVaultLogo tone="dark" size={24} />
          </Link>

          <nav className="hidden items-center gap-8 text-[14px] text-[#525252] md:flex">
            <a href="#demo" className="transition-colors hover:text-[#141414]">
              Demo
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-[#141414]">
              Product
            </a>
            <a href="#features" className="transition-colors hover:text-[#141414]">
              Features
            </a>
            <a href="#pricing" className="transition-colors hover:text-[#141414]">
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-full px-3.5 py-2 text-[14px] font-medium text-[#3F3F46] transition-colors hover:text-[#141414]"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center rounded-full bg-[#141414] px-5 py-2.5 text-[14px] font-medium text-white transition-colors hover:bg-[#2A2A2A]"
            >
              Get Started Free
            </Link>
          </div>
        </div>
        <ScrollProgressBar />
      </header>

      <main>
        {/* Hero Section */}
        <section className="px-4 pb-14 pt-10 sm:px-6 sm:pt-14">
          <div className="mx-auto max-w-3xl text-center">
            <div className="cv-blur-in inline-flex items-center gap-2 rounded-full border border-[#E6E2DA] bg-white px-4 py-1.5 text-[12px] font-medium text-[#525252] shadow-[0_4px_20px_-10px_rgba(0,0,0,0.08)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#141414]" />
              <span>Multi-tenant RAG powered by pgvector &amp; streaming AI</span>
            </div>

            <h1 className="font-editorial cv-blur-in cv-blur-in-delay-1 mt-5 text-balance text-[48px] leading-[1.01] text-[#141414] sm:text-[68px] lg:text-[76px]">
              Give every AI agent
              <br />
              your personal context.
            </h1>

            <p className="cv-blur-in cv-blur-in-delay-2 mx-auto mt-4 max-w-xl text-pretty text-[15px] leading-relaxed text-[#57534E] sm:text-[17px]">
              Upload documents and URLs once. ContextVault indexes your knowledge
              base so you can chat with it, shape its voice, and embed it anywhere
              — with the patience of your best assistant and real citations.
            </p>

            <div className="cv-blur-in cv-blur-in-delay-3 mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/signup"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#141414] px-7 py-3.5 text-[15px] font-medium text-white shadow-[0_12px_30px_-14px_rgba(20,20,20,0.5)] transition-all hover:bg-[#2A2A2A] hover:-translate-y-0.5"
              >
                Get Started Free
              </Link>
              <a
                href="#demo"
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#DFDBD2] bg-white px-6 py-3.5 text-[15px] font-medium text-[#27272A] transition-colors hover:border-[#141414]/35"
              >
                Try interactive demo
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          </div>

          {/* Parallax Misty Mountain Sunrise Stage */}
          <HeroMountainStage />
        </section>

        {/* Scroll-Choreographed 3-Step Story */}
        <ScrollStory />

        {/* Interactive Demo Preview */}
        <section
          id="demo"
          className="border-y border-[#ECE8E0] bg-[#F3F0EA]/65 px-4 py-20 sm:px-6 sm:py-24 scroll-mt-16"
        >
          <div className="mx-auto max-w-[1160px]">
            <ScrollReveal className="mb-10 max-w-2xl">
              <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[#7D6C63]">
                Live sandbox
              </p>
              <h2 className="font-editorial mt-2.5 text-4xl leading-[1.06] text-[#141414] sm:text-5xl">
                Test retrieval &amp; system prompts before signing up.
              </h2>
              <p className="mt-3 text-[15px] text-[#57534E]">
                Switch personas, inspect indexed chunks, and see how every reply cites its exact source.
              </p>
            </ScrollReveal>

            <ScrollReveal delayMs={100}>
              <EditorialDemo />
            </ScrollReveal>
          </div>
        </section>

        {/* 3-Column Feature Breakdown */}
        <section
          id="features"
          className="mx-auto max-w-[1160px] px-4 py-20 sm:px-6 sm:py-28 scroll-mt-16"
        >
          <ScrollReveal className="max-w-2xl">
            <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[#7D6C63]">
              Capabilities
            </p>
            <h2 className="font-editorial mt-2.5 text-4xl leading-[1.06] text-[#141414] sm:text-5xl">
              Calm architecture under the hood.
            </h2>
          </ScrollReveal>

          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
            <ScrollReveal delayMs={0}>
              <div className="h-full rounded-[22px] border border-[#E6E2DA] bg-white p-7 transition-shadow hover:shadow-[0_20px_50px_-30px_rgba(20,20,20,0.2)]">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#ECE8E0] bg-[#FAF9F6] text-[#9B6353]">
                  <Database className="h-5 w-5" />
                </div>
                <h3 className="font-editorial mt-6 text-[28px] leading-tight text-[#141414]">
                  Knowledge Base RAG
                </h3>
                <p className="mt-2.5 text-[14px] leading-relaxed text-[#57534E]">
                  Upload <code className="font-mono text-xs text-[#141414]">.txt</code>,{" "}
                  <code className="font-mono text-xs text-[#141414]">.md</code>, or{" "}
                  <code className="font-mono text-xs text-[#141414]">.pdf</code> files, or
                  paste any public URL. Text is chunked into 800-char overlapping segments
                  and indexed in Supabase <code className="font-mono text-xs text-[#141414]">pgvector</code>.
                </p>
              </div>
            </ScrollReveal>

            <ScrollReveal delayMs={90}>
              <div className="h-full rounded-[22px] border border-[#E6E2DA] bg-white p-7 transition-shadow hover:shadow-[0_20px_50px_-30px_rgba(20,20,20,0.2)]">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#ECE8E0] bg-[#FAF9F6] text-[#9B6353]">
                  <SlidersHorizontal className="h-5 w-5" />
                </div>
                <h3 className="font-editorial mt-6 text-[28px] leading-tight text-[#141414]">
                  Editable System Prompts
                </h3>
                <p className="mt-2.5 text-[14px] leading-relaxed text-[#57534E]">
                  Shape tone, formatting, and grounding rules per conversation inside the
                  collapsible System Prompt Editor drawer. Save your favorite instructions
                  in your reusable Prompt Library.
                </p>
              </div>
            </ScrollReveal>

            <ScrollReveal delayMs={180}>
              <div className="h-full rounded-[22px] border border-[#E6E2DA] bg-white p-7 transition-shadow hover:shadow-[0_20px_50px_-30px_rgba(20,20,20,0.2)]">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#ECE8E0] bg-[#FAF9F6] text-[#9B6353]">
                  <Code2 className="h-5 w-5" />
                </div>
                <h3 className="font-editorial mt-6 text-[28px] leading-tight text-[#141414]">
                  1-Line Embed Widget
                </h3>
                <p className="mt-2.5 text-[14px] leading-relaxed text-[#57534E]">
                  Drop a standalone chat widget pointing to{" "}
                  <code className="font-mono text-xs text-[#141414]">/embed/[userId]</code>{" "}
                  anywhere. Visitors chat immediately with no login required while
                  counting toward your monthly quota.
                </p>
              </div>
            </ScrollReveal>
          </div>

          {/* Security & Embed callout */}
          <ScrollReveal delayMs={120} className="mt-6">
            <div className="grid grid-cols-1 gap-6 rounded-[24px] border border-[#E6E2DA] bg-white p-7 md:grid-cols-2 md:items-center md:p-9">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#7D6C63]">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" />
                  Multi-tenant RLS &amp; SSRF protection
                </div>
                <h3 className="font-editorial mt-2 text-3xl text-[#141414]">
                  Deploy your assistant anywhere in ten seconds.
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-[#57534E]">
                  Every account gets isolated Postgres rows, column-level update locks,
                  and a dedicated public embed route that never leaks private documents or
                  email metadata.
                </p>
              </div>

              <pre className="min-w-0 max-w-full overflow-x-auto rounded-[16px] bg-[#141414] p-5 font-mono text-[12px] leading-relaxed text-[#E7E5E0]">
                <code>{`<iframe
  src="https://your-app.vercel.app/embed/USER_ID"
  style="width:100%;height:560px;border:0;border-radius:16px;"
  title="ContextVault Assistant"
></iframe>`}</code>
              </pre>
            </div>
          </ScrollReveal>
        </section>

        {/* Pricing */}
        <section
          id="pricing"
          className="border-t border-[#ECE8E0] bg-[#F3F0EA]/55 px-4 py-20 sm:px-6 sm:py-28 scroll-mt-16"
        >
          <div className="mx-auto max-w-4xl">
            <ScrollReveal className="mx-auto max-w-xl text-center">
              <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[#7D6C63]">
                Pricing
              </p>
              <h2 className="font-editorial mt-2.5 text-4xl leading-[1.06] text-[#141414] sm:text-5xl">
                Simple plans that grow with your vault.
              </h2>
            </ScrollReveal>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
              {/* Free Tier */}
              <ScrollReveal delayMs={0}>
                <div className="flex h-full flex-col justify-between rounded-[24px] border border-[#E6E2DA] bg-white p-8">
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="font-editorial text-3xl text-[#141414]">
                        {PLANS.free.name}
                      </h3>
                      <span className="rounded-full border border-[#E6E2DA] bg-[#FAF9F6] px-3 py-0.5 text-[11px] font-medium text-[#57534E]">
                        Starter
                      </span>
                    </div>
                    <div className="mt-5 flex items-baseline gap-1">
                      <span className="text-4xl font-semibold tracking-tight text-[#141414]">
                        $0
                      </span>
                      <span className="text-sm text-[#7D6C63]">/month</span>
                    </div>
                    <p className="mt-2 text-[14px] text-[#57534E]">
                      {PLANS.free.description}
                    </p>
                    <ul className="mt-6 space-y-3 text-[14px] text-[#27272A]">
                      {PLANS.free.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2.5">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#9B6353]" />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href="/signup"
                    className="mt-8 inline-flex w-full items-center justify-center rounded-full border border-[#D8D3C9] bg-[#FAF9F6] px-5 py-3 text-[14px] font-medium text-[#141414] transition-colors hover:border-[#141414]"
                  >
                    Start Free
                  </Link>
                </div>
              </ScrollReveal>

              {/* Pro Tier */}
              <ScrollReveal delayMs={100}>
                <div className="flex h-full flex-col justify-between rounded-[24px] border border-[#141414] bg-[#141414] p-8 text-[#FAF9F6] shadow-[0_28px_70px_-30px_rgba(20,20,20,0.5)]">
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="font-editorial text-3xl text-white">
                        {PLANS.pro.name}
                      </h3>
                      <span className="rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-medium text-white">
                        Most Popular
                      </span>
                    </div>
                    <div className="mt-5 flex items-baseline gap-1">
                      <span className="text-4xl font-semibold tracking-tight text-white">
                        $19
                      </span>
                      <span className="text-sm text-white/60">/month</span>
                    </div>
                    <p className="mt-2 text-[14px] text-white/70">
                      {PLANS.pro.description}
                    </p>
                    <ul className="mt-6 space-y-3 text-[14px] text-white/90">
                      {PLANS.pro.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2.5">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#E7A994]" />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href="/signup?plan=pro"
                    className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-[14px] font-medium text-[#141414] transition-colors hover:bg-[#F3F0EA]"
                  >
                    Upgrade to Pro
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </ScrollReveal>
            </div>
          </div>
        </section>

        {/* Bottom Atmospheric Mountain CTA */}
        <section className="px-4 py-20 sm:px-6">
          <ScrollReveal className="mx-auto max-w-[1160px]">
            <div className="relative overflow-hidden rounded-[28px] px-6 py-20 text-center sm:px-12 sm:py-24 shadow-[0_30px_80px_-32px_rgba(20,20,20,0.3)]">
              <img
                src="/images/alpine-sunrise.jpg"
                alt="Misty sunrise mountains backdrop"
                className="absolute inset-0 h-full w-full object-cover object-bottom"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[#141414]/45 backdrop-blur-[1px]"
              />
              <div className="relative z-10 mx-auto max-w-xl">
                <h2 className="font-editorial text-4xl leading-[1.05] text-white sm:text-6xl">
                  Ready to ground every answer in what you know?
                </h2>
                <p className="mt-4 text-[15px] text-white/85">
                  Start free with 50 AI messages/month and up to 5 knowledge sources. No credit card required.
                </p>
                <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  <Link
                    href="/signup"
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-7 py-3.5 text-[15px] font-medium text-[#141414] transition-transform hover:-translate-y-0.5"
                  >
                    Get Started Free
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/login"
                    className="inline-flex items-center justify-center rounded-full border border-white/35 bg-white/10 px-6 py-3.5 text-[15px] font-medium text-white backdrop-blur-md transition-colors hover:bg-white/20"
                  >
                    Sign in
                  </Link>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#ECE8E0] bg-[#FAF9F6] py-10">
        <div className="mx-auto flex max-w-[1160px] flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <CairnVaultLogo tone="dark" size={20} />
          <p className="text-[12px] text-[#7D6C63]">
            © {new Date().getFullYear()} ContextVault. Personal context &amp; RAG platform.
          </p>
          <div className="flex items-center gap-5 text-[12px] text-[#57534E]">
            <Link href="/login" className="hover:text-[#141414]">
              Sign in
            </Link>
            <Link href="/signup" className="hover:text-[#141414]">
              Create account
            </Link>
            <Link href="/dashboard" className="hover:text-[#141414]">
              Dashboard
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
