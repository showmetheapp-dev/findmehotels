import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { storePage } from "@/lib/page-cache";
import { generatePageForTier } from "@/lib/page-generator";
import { Hotel } from "@/lib/ota/adapter";

const RATE_LIMIT_KEY = (userId: string) => `ratelimit:pagegen:${userId}`;
const RATE_LIMIT_MAX = 3;
const RATE_LIMIT_TTL = 300; // 5 minutes

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const userId = (session.user as { id: string }).id;
  const userName = session.user.name?.split(" ")[0] || "Traveler";
  const { chatSessionId } = await req.json();

  // Rate limiting: max 3 active jobs per user
  const activeJobs = await redis.incr(RATE_LIMIT_KEY(userId));
  if (activeJobs === 1) {
    await redis.expire(RATE_LIMIT_KEY(userId), RATE_LIMIT_TTL);
  }
  if (activeJobs > RATE_LIMIT_MAX) {
    await redis.decr(RATE_LIMIT_KEY(userId));
    return new Response(
      JSON.stringify({ error: "Too many active page generation requests. Please wait." }),
      { status: 429, headers: { "Content-Type": "application/json" } }
    );
  }

  const chatSession = await prisma.chatSession.findFirst({
    where: { id: chatSessionId, userId },
    include: { hotelSearch: true, curation: true },
  });
  if (!chatSession?.hotelSearch || !chatSession?.curation) {
    await redis.decr(RATE_LIMIT_KEY(userId));
    return new Response(JSON.stringify({ error: "Not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }

  const search = chatSession.hotelSearch;
  const curation = chatSession.curation;
  const checkIn = search.checkIn.toISOString().split("T")[0];
  const checkOut = search.checkOut.toISOString().split("T")[0];
  const partyDescription = `${search.adults} adult${search.adults !== 1 ? "s" : ""}${search.children > 0 ? ` and ${search.children} child${search.children !== 1 ? "ren" : ""}` : ""}`;

  const rationale = curation.rationale as Record<
    string,
    { rationale: string; whyForYou: string }
  >;

  const tiers = [
    {
      tier: "premium" as const,
      hotel: curation.premiumData as unknown as Hotel,
      whyForYou: rationale.premium.whyForYou,
      rationale: rationale.premium.rationale,
    },
    {
      tier: "balanced" as const,
      hotel: curation.balancedData as unknown as Hotel,
      whyForYou: rationale.balanced.whyForYou,
      rationale: rationale.balanced.rationale,
    },
    {
      tier: "budget" as const,
      hotel: curation.budgetData as unknown as Hotel,
      whyForYou: rationale.budget.whyForYou,
      rationale: rationale.budget.rationale,
    },
  ];

  // SSE stream for per-tier progress
  const stream = new ReadableStream({
    async start(controller) {
      try {
        const send = (data: Record<string, unknown>) => {
          controller.enqueue(
            new TextEncoder().encode(`data: ${JSON.stringify(data)}\n\n`)
          );
        };

        const urls: Record<string, string> = {};

        // Generate all 3 in parallel, streaming progress as each completes
        const promises = tiers.map(
          async ({ tier, hotel, whyForYou, rationale: tierRationale }) => {
            send({ type: "progress", tier, status: "generating" });
            try {
              const html = await generatePageForTier(
                tier,
                hotel,
                userName,
                partyDescription,
                whyForYou,
                tierRationale,
                checkIn,
                checkOut
              );
              await storePage(chatSessionId, tier, html);
              const url = `/booking/${chatSessionId}/${tier}`;
              urls[tier] = url;
              send({ type: "progress", tier, status: "done", url });
            } catch (err) {
              console.error(`Page gen failed for ${tier}:`, err);
              send({ type: "progress", tier, status: "error", error: "Generation failed" });
            }
          }
        );

        await Promise.allSettled(promises);
        send({ type: "complete", urls });
      } catch (err) {
        console.error("Page generation failed:", err);
        controller.enqueue(
          new TextEncoder().encode(
            `data: ${JSON.stringify({
              type: "error",
              message: "Page generation failed unexpectedly.",
            })}\n\n`
          )
        );
      } finally {
        controller.close();
        // Decrement rate limit counter when done
        await redis.decr(RATE_LIMIT_KEY(userId)).catch(() => {});
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
