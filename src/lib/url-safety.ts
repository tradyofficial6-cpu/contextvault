import dns from "node:dns/promises";
import net from "node:net";

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === "::" || normalized === "::1") return true;
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // ULA
  if (normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) {
    return true; // link-local
  }
  if (normalized.startsWith("::ffff:")) {
    const mapped = normalized.slice("::ffff:".length);
    if (net.isIPv4(mapped)) return isPrivateIPv4(mapped);
  }
  return false;
}

export function isBlockedIp(address: string): boolean {
  const ipType = net.isIP(address);
  if (ipType === 4) return isPrivateIPv4(address);
  if (ipType === 6) return isPrivateIPv6(address);
  return true;
}

/**
 * Validates that a user-supplied URL is safe to fetch server-side (SSRF guard).
 * Allows only http/https and rejects localhost, internal domains, and private IPs.
 */
export async function validateSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Please enter a valid URL starting with http:// or https://");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are supported.");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname === "metadata.google.internal"
  ) {
    throw new Error("Private and local network URLs cannot be indexed.");
  }

  // Direct IP literal check
  const bareHost = hostname.startsWith("[") && hostname.endsWith("]")
    ? hostname.slice(1, -1)
    : hostname;

  if (net.isIP(bareHost)) {
    if (isBlockedIp(bareHost)) {
      throw new Error("Private and reserved IP addresses cannot be indexed.");
    }
    return parsed;
  }

  // DNS resolution check
  const records = await dns.lookup(bareHost, { all: true }).catch(() => {
    throw new Error(`Could not resolve hostname "${bareHost}".`);
  });

  if (!records.length || records.some((r) => isBlockedIp(r.address))) {
    throw new Error("That URL resolves to a restricted or private network address.");
  }

  return parsed;
}
