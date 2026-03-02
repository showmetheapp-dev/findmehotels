import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { MockOTAAdapter } from "@/lib/ota/mock";
import { SearchParams } from "@/lib/ota/adapter";

const adapter = new MockOTAAdapter();

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = (session.user as { id: string }).id;
  const { chatSessionId, params } = await req.json();

  // Verify ownership
  const chatSession = await prisma.chatSession.findFirst({
    where: { id: chatSessionId, userId },
  });
  if (!chatSession) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const searchParams: SearchParams = {
    destination: params.destination,
    checkIn: params.checkIn,
    checkOut: params.checkOut,
    adults: params.adults,
    children: params.children,
    rooms: params.rooms,
    preferences: params.preferences,
  };

  const hotels = await adapter.searchHotels(searchParams);

  // Save search results
  await prisma.hotelSearch.upsert({
    where: { chatSessionId },
    create: {
      chatSessionId,
      destination: searchParams.destination,
      checkIn: new Date(searchParams.checkIn),
      checkOut: new Date(searchParams.checkOut),
      adults: searchParams.adults,
      children: searchParams.children,
      rooms: searchParams.rooms,
      preferences: searchParams.preferences || [],
      rawResults: hotels as unknown as Prisma.InputJsonValue,
    },
    update: {
      destination: searchParams.destination,
      checkIn: new Date(searchParams.checkIn),
      checkOut: new Date(searchParams.checkOut),
      adults: searchParams.adults,
      children: searchParams.children,
      rooms: searchParams.rooms,
      preferences: searchParams.preferences || [],
      rawResults: hotels as unknown as Prisma.InputJsonValue,
    },
  });

  return NextResponse.json(hotels);
}
