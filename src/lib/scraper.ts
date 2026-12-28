import * as cheerio from "cheerio";
import { validateSafePublicUrl } from "@/lib/url-safety";
import { MAX_URL_BYTES } from "@/lib/constants";

export const MAX_SITEMAP_URLS = 15;

export interface ScrapedPage {
  text: string;
  pageTitle: string;
  finalUrl: string;
}

async function fetchPublicResource(rawUrl: string): Promise<{
  body: string;
  contentType: string;
  finalUrl: string;
}> {
  const safeUrl = await validateSafePublicUrl(rawUrl);

  const response = await fetch(safeUrl.toString(), {
    method: "GET",
    redirect: "manual",
    signal: AbortSignal.timeout(12000),
    headers: {
      "User-Agent": "ContextVaultBot/2.0 (+https://contextvault.app)",
      Accept:
        "text/html,application/xhtml+xml,application/xml,text/xml,text/plain,text/markdown;q=0.9,*/*;q=0.5",
    },
  });

  let targetRes = response;
  let finalUrl = safeUrl.toString();

  if (
    response.status >= 300 &&
    response.status < 400 &&
    response.headers.get("location")
  ) {
    const redirected = new URL(response.headers.get("location")!, safeUrl);
    const validatedRedirect = await validateSafePublicUrl(redirected.toString());
    finalUrl = validatedRedirect.toString();
    targetRes = await fetch(finalUrl, {
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        "User-Agent": "ContextVaultBot/2.0 (+https://contextvault.app)",
        Accept:
          "text/html,application/xhtml+xml,application/xml,text/xml,text/plain,text/markdown;q=0.9,*/*;q=0.5",
      },
    });
  }

  if (!targetRes.ok) {
    throw new Error(`URL returned HTTP ${targetRes.status}.`);
  }

  const contentType = (targetRes.headers.get("content-type") || "").toLowerCase();
  const arrayBuffer = await targetRes.arrayBuffer();
  if (arrayBuffer.byteLength > MAX_URL_BYTES) {
    throw new Error("The fetched resource exceeds the 2 MB size limit.");
  }

  const body = new TextDecoder("utf-8").decode(arrayBuffer);
  return { body, contentType, finalUrl };
}

export function isLikelySitemapUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl.trim());
    const p = u.pathname.toLowerCase();
    return p.endsWith(".xml") || p.includes("sitemap");
  } catch {
    return false;
  }
}

/**
 * Parses a sitemap.xml (or sitemap index) and returns up to `limit` unique HTTP(S) page URLs.
 */
export async function parseSitemapUrls(
  rawUrl: string,
  limit: number = MAX_SITEMAP_URLS
): Promise<string[]> {
  const { body, finalUrl } = await fetchPublicResource(rawUrl);
  const $ = cheerio.load(body, { xmlMode: true });

  const urlNodes = $("url > loc")
    .map((_, el) => $(el).text().trim())
    .get()
    .filter((u) => u.startsWith("http://") || u.startsWith("https://"));

  if (urlNodes.length > 0) {
    return Array.from(new Set(urlNodes)).slice(0, limit);
  }

  // Handle sitemapindex by reading child sitemaps sequentially until we gather `limit` URLs
  const childSitemaps = $("sitemap > loc")
    .map((_, el) => $(el).text().trim())
    .get()
    .filter((u) => u.startsWith("http://") || u.startsWith("https://"))
    .slice(0, 3);

  const collected: string[] = [];
  for (const childUrl of childSitemaps) {
    if (collected.length >= limit) break;
    try {
      const child = await fetchPublicResource(childUrl);
      const $child = cheerio.load(child.body, { xmlMode: true });
      const locs = $child("url > loc")
        .map((_, el) => $child(el).text().trim())
        .get()
        .filter((u) => u.startsWith("http://") || u.startsWith("https://"));
      for (const loc of locs) {
        if (!collected.includes(loc)) collected.push(loc);
        if (collected.length >= limit) break;
      }
    } catch {
      // Skip unreachable child sitemap and keep collecting from the rest
    }
  }

  if (collected.length === 0) {
    throw new Error(`No page URLs found inside sitemap "${finalUrl}".`);
  }

  return collected.slice(0, limit);
}

/**
 * Fetches and extracts clean readable text from a single public webpage URL.
 */
export async function extractTextFromUrl(rawUrl: string): Promise<ScrapedPage> {
  const { body, contentType, finalUrl } = await fetchPublicResource(rawUrl);

  if (
    !contentType.includes("text/") &&
    !contentType.includes("application/xhtml") &&
    !contentType.includes("application/json")
  ) {
    throw new Error(`Unsupported content type: ${contentType || "unknown"}.`);
  }

  if (contentType.includes("text/plain") || contentType.includes("text/markdown")) {
    return {
      text: body.trim(),
      pageTitle: new URL(finalUrl).hostname,
      finalUrl,
    };
  }

  const $ = cheerio.load(body);
  const pageTitle =
    $("title").first().text().replace(/\s+/g, " ").trim() ||
    $("h1").first().text().replace(/\s+/g, " ").trim() ||
    new URL(finalUrl).hostname;

  $(
    "script, style, noscript, iframe, svg, canvas, nav, footer, header, aside, form, button"
  ).remove();

  const mainContent = $("main, article, [role='main']").first();
  const root = mainContent.length > 0 ? mainContent : $("body");

  const blocks: string[] = [];
  root.find("h1, h2, h3, h4, p, li, pre, td, th, blockquote").each((_, el) => {
    const line = $(el).text().replace(/\s+/g, " ").trim();
    if (line.length >= 2) blocks.push(line);
  });

  const extracted =
    blocks.length > 0
      ? blocks.join("\n\n")
      : root.text().replace(/\s+/g, " ").trim();

  return { text: extracted, pageTitle, finalUrl };
}
