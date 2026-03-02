import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions, FAKE_USER } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { anthropic } from "@/lib/anthropic";

async function ensureUser(userId: string) {
  await prisma.user.upsert({
    where: { id: userId },
    create: { id: FAKE_USER.id, name: FAKE_USER.name, email: FAKE_USER.email },
    update: {},
  });
}

const SYSTEM_PROMPT = `You are a friendly hotel booking concierge. Your job is to collect all required booking details from the user through natural conversation.

Required fields: destination, checkIn (YYYY-MM-DD), checkOut (YYYY-MM-DD), adults (number), children (number), rooms (number), preferences (array of strings).

Rules:
- Ask one clarifying question at a time. Never ask multiple questions at once.
- When you have all fields AND the user has confirmed them, respond ONLY with:
  {"action": "params_ready", "params": { ...all fields }}
- Do not output that JSON until the user explicitly confirms.
- Be warm, concise, and conversational.
- Today's date is ${new Date().toISOString().split("T")[0]}.`;

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const userId = (session.user as { id: string }).id;
  await ensureUser(userId);
  const { message, chatSessionId } = await req.json();

  // Get or create chat session
  let chatSession;
  if (chatSessionId) {
    chatSession = await prisma.chatSession.findFirst({
      where: { id: chatSessionId, userId },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!chatSession) {
      return new Response("Chat session not found", { status: 404 });
    }
  } else {
    chatSession = await prisma.chatSession.create({
      data: { userId },
      include: { messages: true },
    });
  }

  // Save user message
  await prisma.message.create({
    data: {
      chatSessionId: chatSession.id,
      role: "user",
      content: message,
    },
  });

  // Build conversation history for Claude
  const messages = [
    ...chatSession.messages.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    { role: "user" as const, content: message },
  ];

  const encoder = new TextEncoder();
  let fullResponse = "";
  const LLM_TIMEOUT_MS = 45_000;

  const readableStream = new ReadableStream({
    async start(controller) {
      // Send chat session ID first
      controller.enqueue(
        encoder.encode(
          `data: ${JSON.stringify({ type: "session", chatSessionId: chatSession.id })}\n\n`
        )
      );

      try {
        const stream = await anthropic.messages.stream({
          model: "claude-sonnet-4-6",
          max_tokens: 1024,
          system: SYSTEM_PROMPT,
          messages,
        });

        await Promise.race([
          (async () => {
            for await (const event of stream) {
              if (
                event.type === "content_block_delta" &&
                event.delta.type === "text_delta"
              ) {
                const text = event.delta.text;
                fullResponse += text;
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({ type: "text", content: text })}\n\n`
                  )
                );
              }
            }
          })(),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("LLM_TIMEOUT")), LLM_TIMEOUT_MS)
          ),
        ]);
      } catch (err) {
        const isTimeout =
          err instanceof Error && err.message === "LLM_TIMEOUT";
        const fallbackMessage = isTimeout
          ? "I'm taking too long to respond right now. Please try again."
          : "Sorry, something went wrong. Please try again.";

        await prisma.message.create({
          data: {
            chatSessionId: chatSession.id,
            role: "assistant",
            content: fallbackMessage,
            contentType: "text",
            metadata: { errorType: isTimeout ? "timeout" : "llm_error" },
          },
        });

        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              type: "error",
              errorType: isTimeout ? "timeout" : "llm_error",
              message: fallbackMessage,
              retryable: true,
            })}\n\n`
          )
        );
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ type: "done" })}\n\n`)
        );
        controller.close();
        return;
      }

      if (!fullResponse.trim()) {
        const fallbackMessage = "Sorry, I couldn't generate a response. Please try again.";
        await prisma.message.create({
          data: {
            chatSessionId: chatSession.id,
            role: "assistant",
            content: fallbackMessage,
            contentType: "text",
            metadata: { errorType: "empty_response" },
          },
        });
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              type: "error",
              errorType: "empty_response",
              message: fallbackMessage,
              retryable: true,
            })}\n\n`
          )
        );
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ type: "done" })}\n\n`)
        );
        controller.close();
        return;
      }

      // Save assistant message
      // Check if the response contains params_ready JSON
      let contentType = "text";
      let metadata = null;
      try {
        // Try to parse the whole response as JSON first
        const trimmed = fullResponse.trim();
        if (trimmed.startsWith("{") && trimmed.includes("params_ready")) {
          const parsed = JSON.parse(trimmed);
          if (parsed.action === "params_ready") {
            contentType = "search-params-card";
            metadata = parsed.params;
          }
        }
      } catch {
        // Fall back to regex extraction
        try {
          const jsonMatch = fullResponse.match(
            /\{"action"\s*:\s*"params_ready"[^}]*"params"\s*:\s*\{[^}]*\}\s*\}/
          );
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            contentType = "search-params-card";
            metadata = parsed.params;
          }
        } catch {
          // Not JSON, keep as text
        }
      }

      await prisma.message.create({
        data: {
          chatSessionId: chatSession.id,
          role: "assistant",
          content: fullResponse,
          contentType,
          metadata,
        },
      });

      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify({ type: "done" })}\n\n`)
      );
      controller.close();
    },
  });

  return new Response(readableStream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
