import { redis } from "./redis";

const PAGE_TTL = 60 * 60 * 2; // 2 hours

export async function storePage(
  sessionId: string,
  tier: string,
  html: string
) {
  await redis.set(`page:${sessionId}:${tier}`, html, "EX", PAGE_TTL);
}

export async function getPage(
  sessionId: string,
  tier: string
): Promise<string | null> {
  const html = await redis.get(`page:${sessionId}:${tier}`);
  if (html) await redis.expire(`page:${sessionId}:${tier}`, PAGE_TTL);
  return html;
}
