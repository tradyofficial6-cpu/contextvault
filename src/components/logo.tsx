import React from "react";

interface LogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

export function ContextVaultLogo({
  size = 28,
  showWordmark = true,
  className = "",
}: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="30"
          height="30"
          rx="8"
          fill="#111114"
          stroke="#27272A"
          strokeWidth="1.5"
        />
        <path
          d="M16 7L24 11.5V20.5L16 25L8 20.5V11.5L16 7Z"
          stroke="#06B6D4"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M16 12L20 14.25V18.75L16 21L12 18.75V14.25L16 12Z"
          fill="#06B6D4"
          fillOpacity="0.22"
          stroke="#22D3EE"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <circle cx="16" cy="16.5" r="1.6" fill="#22D3EE" />
      </svg>
      {showWordmark && (
        <span className="text-[15px] font-semibold tracking-tight text-zinc-100">
          Context<span className="text-cyan-400">Vault</span>
        </span>
      )}
    </span>
  );
}
