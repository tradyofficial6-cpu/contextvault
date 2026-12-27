import React from "react";

interface CairnLogoProps {
  tone?: "dark" | "light";
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

/**
 * Stacked geometric cairn mark echoing layered knowledge chunks + calm craft.
 */
export function CairnVaultLogo({
  tone = "dark",
  size = 24,
  showWordmark = true,
  className = "",
}: CairnLogoProps) {
  const fill = tone === "light" ? "#FFFFFF" : "#141414";
  const textColor = tone === "light" ? "text-white" : "text-[#141414]";

  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Top pebble / primary query */}
        <rect x="11" y="4" width="6" height="4.2" rx="2.1" fill={fill} />
        {/* Middle stone / retrieved chunk */}
        <rect x="7.5" y="10.2" width="13" height="5" rx="2.5" fill={fill} />
        {/* Base stone / indexed vault */}
        <rect x="4" y="17.2" width="20" height="6.2" rx="3.1" fill={fill} />
      </svg>
      {showWordmark && (
        <span className={`text-[17px] font-semibold tracking-[-0.02em] ${textColor}`}>
          ContextVault
        </span>
      )}
    </span>
  );
}
