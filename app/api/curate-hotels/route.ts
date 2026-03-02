import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { anthropic } from "@/lib/anthropic";
import { Hotel } from "@/lib/ota/adapter";

const CURATION_PROMPT = `You are selecting the best 3 hotels from a list for a specific traveler.

Tier definitions:
- premium: highest overall quality regardless of price
- balanced: best value — strong quality at a reasonable price point
- budget: lowest price that still meets: min 3 stars, review score >= 7.0

For each tier, also write a "whyForYou" — one sentence personalized to this specific traveler's party and preferences (e.g. mention the pool for kids, the walkability for a solo traveler, etc.)

Respond ONLY with valid JSON:
{
  "premium":  { "hotelId": "...", "rationale": "...", "whyForYou": "..." },
  "balanced": { "hotelId": "...", "rationale": "...", "whyForYou": "..." },
  "budget":   { "hotelId": "...", "rationale": "...", "whyForYou": "..." }
}`;

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = (session.user as { id: string }).id;
  const { chatSessionId } = await req.json();

  const chatSession = await prisma.chatSession.findFirst({
    where: { id: chatSessionId, userId },
    include: { hotelSearch: true },
  });
  if (!chatSession?.hotelSearch) {
    return NextResponse.json({ error: "No search found" }, { status: 404 });
  }

  const search = chatSession.hotelSearch;
  const hotels = search.rawResults as unknown as Hotel[];
  const nights = Math.ceil(
    (new Date(search.checkOut).getTime() - new Date(search.checkIn).getTime()) /
      (1000 * 60 * 60 * 24)
  );

  const userContext = `Party: ${search.adults} adult(s)${search.children > 0 ? `, ${search.children} child(ren)` : ""}, ${search.rooms} room(s), ${nights} night(s) in ${search.destination}. Preferences: ${(search.preferences as string[] || []).join(", ") || "none specified"}.`;

  const hotelSummary = hotels
    .map(
      (h) =>
        `ID: ${h.id} | ${h.name} | ${h.stars}★ | $${h.pricePerNight}/night ($${h.totalPrice} total) | Score: ${h.reviewScore}/10 (${h.reviewCount} reviews) | ${h.distanceFromCenter} from center | Amenities: ${h.amenities.join(", ")} | Highlights: ${h.highlights.join(", ")}`
    )
    .join("\n");

  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 1024,
    system: CURATION_PROMPT,
    messages: [
      {
        role: "user",
        content: `TRAVELER: ${userContext}\n\nHOTELS:\n${hotelSummary}`,
      },
    ],
  });

  const text =
    response.content[0].type === "text" ? response.content[0].text : "";

  // Extract the outermost JSON object — non-greedy matching for inner content
  // to avoid grabbing trailing text after the closing brace
  let curation;
  try {
    // Try parsing the whole text first (Claude often returns pure JSON)
    curation = JSON.parse(text.trim());
  } catch {
    // Fall back to extracting JSON from markdown/text wrapping
    const jsonMatch = text.match(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/);
    if (!jsonMatch) {
      console.error("Curation response not parseable:", text);
      return NextResponse.json({ error: "Curation failed" }, { status: 500 });
    }
    curation = JSON.parse(jsonMatch[0]);
  }

  if (!curation.premium?.hotelId || !curation.balanced?.hotelId || !curation.budget?.hotelId) {
    console.error("Curation missing tier data:", curation);
    return NextResponse.json({ error: "Curation response incomplete" }, { status: 500 });
  }

  // Find full hotel data for each tier
  const hotelMap = new Map(hotels.map((h) => [h.id, h]));
  const premiumHotel = hotelMap.get(curation.premium.hotelId);
  const balancedHotel = hotelMap.get(curation.balanced.hotelId);
  const budgetHotel = hotelMap.get(curation.budget.hotelId);

  if (!premiumHotel || !balancedHotel || !budgetHotel) {
    return NextResponse.json(
      { error: "Hotel ID mismatch in curation" },
      { status: 500 }
    );
  }

  // Save curation result
  await prisma.curationResult.upsert({
    where: { chatSessionId },
    create: {
      chatSessionId,
      searchId: search.id,
      premiumId: curation.premium.hotelId,
      balancedId: curation.balanced.hotelId,
      budgetId: curation.budget.hotelId,
      premiumData: premiumHotel as unknown as Prisma.InputJsonValue,
      balancedData: balancedHotel as unknown as Prisma.InputJsonValue,
      budgetData: budgetHotel as unknown as Prisma.InputJsonValue,
      rationale: curation,
    },
    update: {
      searchId: search.id,
      premiumId: curation.premium.hotelId,
      balancedId: curation.balanced.hotelId,
      budgetId: curation.budget.hotelId,
      premiumData: premiumHotel as unknown as Prisma.InputJsonValue,
      balancedData: balancedHotel as unknown as Prisma.InputJsonValue,
      budgetData: budgetHotel as unknown as Prisma.InputJsonValue,
      rationale: curation,
    },
  });

  // Persist as a message so it reloads correctly
  const enrichedCuration = {
    premium: {
      ...curation.premium,
      hotel: premiumHotel,
    },
    balanced: {
      ...curation.balanced,
      hotel: balancedHotel,
    },
    budget: {
      ...curation.budget,
      hotel: budgetHotel,
    },
  };

  await prisma.message.create({
    data: {
      chatSessionId,
      role: "assistant",
      content: "",
      contentType: "recommendations-card",
      metadata: enrichedCuration as unknown as Prisma.InputJsonValue,
    },
  });

  return NextResponse.json(enrichedCuration);
}
