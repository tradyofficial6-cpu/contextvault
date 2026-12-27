"use client";

import React, { useEffect, useRef } from "react";

interface AmbientBackgroundProps {
  variant?: "landing" | "auth";
}

interface SwarmNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
}

export function AmbientBackground({
  variant = "landing",
}: AmbientBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let prefersReduced = motionQuery.matches;

    let width = 0;
    let height = 0;
    let rafId = 0;
    let startTime = performance.now();

    const pointer = { x: -9999, y: -9999, active: false };

    // Floating swarm nodes evoke both Swarm AI clusters and vector embeddings
    const nodeCount = variant === "landing" ? 18 : 10;
    const nodes: SwarmNode[] = Array.from({ length: nodeCount }, (_, idx) => {
      const seed = (idx + 1) * 9301 + 49297;
      const rx = ((seed * 37) % 1000) / 1000;
      const ry = ((seed * 73) % 1000) / 1000;
      const angle = ((seed * 19) % 628) / 100;
      const speed = 0.14 + ((seed * 11) % 100) / 600;
      return {
        x: rx,
        y: ry,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 1.6 + (idx % 3) * 0.7,
        phase: idx * 0.85,
      };
    });

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (now: number) => {
      const elapsed = (now - startTime) * 0.001;
      ctx.clearRect(0, 0, width, height);

      // 1. Subtle interactive dot-matrix grid (Swarm AI aesthetic)
      const spacing = width < 640 ? 32 : 38;
      const cols = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;
      const heroX = width * 0.5;
      const heroY = variant === "landing" ? Math.min(height * 0.34, 300) : height * 0.42;
      const orbInfluence = Math.min(width, height) * 0.48;

      const activePoints: Array<{ x: number; y: number; energy: number }> = [];

      for (let row = 0; row < rows; row++) {
        const y = row * spacing;
        for (let col = 0; col < cols; col++) {
          const x = col * spacing;

          const dxOrb = x - heroX;
          const dyOrb = y - heroY;
          const distOrb = Math.hypot(dxOrb, dyOrb);

          // Harmonic radial pulse flowing outward from the central orb
          const wave =
            prefersReduced
              ? 0.35
              : Math.sin(distOrb * 0.018 - elapsed * 1.45) * 0.5 + 0.5;
          const drift =
            prefersReduced
              ? 0.5
              : Math.sin(col * 0.35 + elapsed * 0.7) *
                  Math.cos(row * 0.3 - elapsed * 0.55) *
                  0.5 +
                0.5;

          const orbFalloff = Math.max(0, 1 - distOrb / orbInfluence);
          let energy = orbFalloff * (0.28 + wave * 0.45) + drift * 0.14;

          // Cursor proximity magnetic glow
          if (pointer.active) {
            const distCursor = Math.hypot(x - pointer.x, y - pointer.y);
            if (distCursor < 190) {
              const boost = 1 - distCursor / 190;
              energy = Math.min(1, energy + boost * boost * 0.95);
              if (boost > 0.48 && activePoints.length < 40) {
                activePoints.push({ x, y, energy: boost });
              }
            }
          }

          const isCyan = energy > 0.42;
          const radius = isCyan ? 1.05 + energy * 1.15 : 0.95;

          if (isCyan) {
            const alpha = Math.min(0.68, (energy - 0.3) * 0.78);
            ctx.fillStyle = `rgba(34, 211, 238, ${alpha.toFixed(3)})`;
          } else {
            const alpha = 0.07 + energy * 0.12;
            ctx.fillStyle = `rgba(161, 161, 170, ${alpha.toFixed(3)})`;
          }

          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2. Crisp vector-mesh links around the pointer
      for (let i = 0; i < activePoints.length; i++) {
        const a = activePoints[i];
        for (let j = i + 1; j < activePoints.length; j++) {
          const b = activePoints[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 86) {
            const alpha = (1 - d / 86) * Math.min(a.energy, b.energy) * 0.35;
            ctx.strokeStyle = `rgba(6, 182, 212, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // 3. Drifting autonomous swarm / embedding nodes with soft halos
      const pxNodes = nodes.map((n) => {
        if (!prefersReduced) {
          n.x += (n.vx / Math.max(width, 600)) * 1.1;
          n.y += (n.vy / Math.max(height, 600)) * 1.1;
          if (n.x < -0.05) n.x = 1.05;
          if (n.x > 1.05) n.x = -0.05;
          if (n.y < -0.05) n.y = 1.05;
          if (n.y > 1.05) n.y = -0.05;
        }
        return {
          x: n.x * width,
          y: n.y * height,
          radius: n.radius,
          pulse: prefersReduced ? 0.7 : 0.65 + Math.sin(elapsed * 2 + n.phase) * 0.35,
        };
      });

      const linkDist = variant === "landing" ? 210 : 170;
      for (let i = 0; i < pxNodes.length; i++) {
        for (let j = i + 1; j < pxNodes.length; j++) {
          const a = pxNodes[i];
          const b = pxNodes[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < linkDist) {
            const alpha = (1 - d / linkDist) * 0.18;
            ctx.strokeStyle = `rgba(34, 211, 238, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      for (const node of pxNodes) {
        const halo = ctx.createRadialGradient(
          node.x,
          node.y,
          0,
          node.x,
          node.y,
          node.radius * 9
        );
        halo.addColorStop(0, `rgba(34, 211, 238, ${(0.24 * node.pulse).toFixed(3)})`);
        halo.addColorStop(1, "rgba(6, 182, 212, 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius * 9, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(165, 243, 252, ${(0.65 * node.pulse).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const handlePointerLeave = () => {
      pointer.active = false;
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      prefersReduced = e.matches;
      window.cancelAnimationFrame(rafId);
      startTime = performance.now();
      drawFrame(startTime);
    };

    resize();
    drawFrame(startTime);

    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("pointerleave", handlePointerLeave, { passive: true });
    motionQuery.addEventListener("change", handleMotionChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerleave", handlePointerLeave);
      motionQuery.removeEventListener("change", handleMotionChange);
    };
  }, [variant]);

  const isLanding = variant === "landing";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#09090B]"
    >
      {/* Volumetric ambient aurora orbs (Voice Agent AI atmosphere) */}
      <div
        className={`cv-orb-primary absolute left-1/2 -translate-x-1/2 rounded-full blur-[110px] ${
          isLanding
            ? "-top-40 h-[520px] w-[780px] opacity-40"
            : "-top-32 h-[420px] w-[580px] opacity-30"
        }`}
      />
      <div className="cv-orb-secondary absolute -left-32 top-[28%] h-[380px] w-[380px] rounded-full blur-[120px] opacity-25" />
      <div className="cv-orb-tertiary absolute -right-32 top-[52%] h-[420px] w-[420px] rounded-full blur-[120px] opacity-20" />

      {/* Central harmonic voice/vector orb rings */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 flex items-center justify-center ${
          isLanding ? "top-[70px] h-[520px] w-[520px]" : "top-[10%] h-[440px] w-[440px]"
        }`}
      >
        <div className="cv-ring-outer absolute inset-0 rounded-full border border-cyan-500/[0.09]" />
        <div className="cv-ring-mid absolute inset-12 rounded-full border border-dashed border-cyan-400/[0.11]" />
        <div className="cv-ring-inner absolute inset-24 rounded-full border border-cyan-300/[0.12] bg-[radial-gradient(circle,rgba(6,182,212,0.12)_0%,rgba(6,182,212,0.02)_55%,transparent_75%)]" />
      </div>

      {/* Drifting subtle frosted geometric glass accents */}
      {isLanding && (
        <>
          <div className="cv-glass-float absolute left-[8%] top-[24%] hidden h-20 w-20 rotate-12 rounded-2xl border border-white/[0.06] bg-white/[0.015] backdrop-blur-[2px] lg:block" />
          <div className="cv-glass-float-slow absolute right-[9%] top-[32%] hidden h-24 w-24 -rotate-12 rounded-full border border-cyan-400/[0.1] bg-cyan-500/[0.02] backdrop-blur-[2px] lg:block" />
        </>
      )}

      {/* Interactive dot-matrix & swarm node canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Edge & depth vignette so typography pops with crisp contrast */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_90%_65%_at_50%_20%,transparent_22%,rgba(9,9,11,0.72)_78%,#09090B_100%)]" />

      {/* Fine film grain overlay to eliminate gradient banding */}
      <div className="cv-grain absolute inset-0 opacity-[0.03]" />
    </div>
  );
}
