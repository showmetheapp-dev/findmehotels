"use client";

import { useSession, signOut } from "next-auth/react";
import { redirect } from "next/navigation";
import { useState, useRef, useEffect, useCallback } from "react";
import MessageBubble from "@/components/chat/MessageBubble";
import SearchParamsCard from "@/components/chat/SearchParamsCard";
import RecommendationsCard from "@/components/chat/RecommendationsCard";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  contentType: "text" | "search-params-card" | "recommendations-card";
  metadata?: Record<string, unknown>;
}

export default function Home() {
  const { data: session, status } = useSession();
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatSessionId, setChatSessionId] = useState<string | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [isStreaming, setIsStreaming] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [curateLoading, setCurateLoading] = useState(false);
  const [retryMessage, setRetryMessage] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    if (status !== "authenticated") return;
    let active = true;

    (async () => {
      try {
        const res = await fetch("/api/chat/session");
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;
        setChatSessionId(data.chatSessionId);
        setMessages(
          (data.messages || []).map(
            (m: {
              id: string;
              role: "user" | "assistant";
              content: string;
              contentType: "text" | "search-params-card" | "recommendations-card";
              metadata?: Record<string, unknown>;
            }) => ({
              id: m.id,
              role: m.role,
              content: m.content,
              contentType: m.contentType || "text",
              metadata: m.metadata,
            })
          )
        );
      } catch (err) {
        console.error("Failed to load chat history:", err);
      } finally {
        if (active) setLoadingHistory(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [status]);

  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-gray-500">Loading...</div>
      </div>
    );
  }

  if (!session) {
    redirect("/login");
  }

  async function sendMessageText(text: string) {
    if (!text || isStreaming) return;

    setMessage("");
    setIsStreaming(true);
    setRetryMessage(null);

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: "user",
      content: text,
      contentType: "text",
    };
    setMessages((prev) => [...prev, userMsg]);

    const assistantId = (Date.now() + 1).toString();
    setMessages((prev) => [
      ...prev,
      { id: assistantId, role: "assistant", content: "", contentType: "text" },
    ]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, chatSessionId }),
      });

      if (!res.ok) throw new Error("Chat request failed");

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let fullText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const data = JSON.parse(line.slice(6));

          if (data.type === "session") {
            setChatSessionId(data.chatSessionId);
          } else if (data.type === "text") {
            fullText += data.content;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: fullText } : m
              )
            );
          } else if (data.type === "error") {
            setRetryMessage(text);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      content: data.message || "Sorry, something went wrong. Please try again.",
                    }
                  : m
              )
            );
          } else if (data.type === "done") {
            try {
              let parsed = null;
              const trimmed = fullText.trim();
              if (trimmed.startsWith("{") && trimmed.includes("params_ready")) {
                try { parsed = JSON.parse(trimmed); } catch { /* fall through */ }
              }
              if (!parsed) {
                const jsonMatch = fullText.match(
                  /\{"action"\s*:\s*"params_ready"[^}]*"params"\s*:\s*\{[^}]*\}\s*\}/
                );
                if (jsonMatch) parsed = JSON.parse(jsonMatch[0]);
              }
              if (parsed?.action === "params_ready") {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId
                      ? {
                          ...m,
                          content: fullText,
                          contentType: "search-params-card" as const,
                          metadata: parsed.params,
                        }
                      : m
                  )
                );
              }
            } catch {
              // Not JSON
            }
          }
        }
      }
    } catch (err) {
      console.error("Chat error:", err);
      setRetryMessage(text);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: "Sorry, something went wrong. Please try again." }
            : m
        )
      );
    } finally {
      setIsStreaming(false);
    }
  }

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    await sendMessageText(message.trim());
  }

  async function handleSearch(params: Record<string, unknown>) {
    if (!chatSessionId) return;
    setSearchLoading(true);

    try {
      const res = await fetch("/api/search-hotels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatSessionId, params }),
      });
      if (!res.ok) throw new Error("Search failed");

      setCurateLoading(true);
      const curateRes = await fetch("/api/curate-hotels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatSessionId }),
      });
      if (!curateRes.ok) throw new Error("Curation failed");

      const curation = await curateRes.json();
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          role: "assistant",
          content: "",
          contentType: "recommendations-card",
          metadata: curation,
        },
      ]);
    } catch (err) {
      console.error("Search/curate error:", err);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          role: "assistant",
          content: "Sorry, the hotel search failed. Please try again.",
          contentType: "text",
        },
      ]);
    } finally {
      setSearchLoading(false);
      setCurateLoading(false);
    }
  }

  function handleNewChat() {
    setMessages([]);
    setChatSessionId(null);
    setMessage("");
    setRetryMessage(null);
    setSidebarOpen(false);
  }

  return (
    <div className="flex h-screen bg-white">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/30 z-30 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 w-64 border-r border-gray-200 flex flex-col bg-white transform transition-transform duration-200 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } md:translate-x-0`}
      >
        <div className="p-4 border-b border-gray-200 flex items-center justify-between">
          <h1 className="text-lg font-semibold text-gray-900">Find Me Hotels</h1>
          <button
            onClick={() => setSidebarOpen(false)}
            className="md:hidden text-gray-500 hover:text-gray-700"
          >
            ✕
          </button>
        </div>
        <div className="p-3">
          <button
            onClick={handleNewChat}
            className="w-full px-3 py-2 text-sm text-left rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
          >
            + New Chat
          </button>
        </div>
        <div className="flex-1" />
        <div className="p-4 border-t border-gray-200 flex items-center gap-3">
          {session.user?.image && (
            <img
              src={session.user.image}
              alt=""
              className="w-8 h-8 rounded-full"
            />
          )}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">
              {session.user?.name}
            </p>
          </div>
          <button
            onClick={() => signOut()}
            className="text-xs text-gray-500 hover:text-gray-700"
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* Main chat area */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Mobile header */}
        <div className="md:hidden flex items-center gap-3 px-4 py-3 border-b border-gray-200">
          <button
            onClick={() => setSidebarOpen(true)}
            className="text-gray-600 hover:text-gray-900"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <h1 className="text-base font-semibold text-gray-900">Find Me Hotels</h1>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-2xl mx-auto space-y-4">
            {loadingHistory && messages.length === 0 && (
              <div className="text-center text-gray-500 mt-16 sm:mt-32">
                Loading chat history...
              </div>
            )}
            {!loadingHistory && messages.length === 0 && (
              <div className="text-center text-gray-500 mt-16 sm:mt-32">
                <h2 className="text-xl font-medium text-gray-900 mb-2">
                  Where would you like to stay?
                </h2>
                <p className="text-sm">
                  Tell me about your trip and I&apos;ll find the perfect hotel
                  for you.
                </p>
              </div>
            )}
            {messages.map((msg) => {
              if (msg.contentType === "search-params-card" && msg.metadata) {
                return (
                  <div key={msg.id} className="space-y-3">
                    {msg.content && (
                      <MessageBubble
                        role={msg.role}
                        content={msg.content.replace(
                          /\{"action"\s*:\s*"params_ready"[\s\S]*\}/,
                          ""
                        ).trim()}
                      />
                    )}
                    <SearchParamsCard
                      params={msg.metadata as Record<string, unknown> as {
                        destination: string;
                        checkIn: string;
                        checkOut: string;
                        adults: number;
                        children: number;
                        rooms: number;
                        preferences: string[];
                      }}
                      onSearch={() => handleSearch(msg.metadata!)}
                      loading={searchLoading}
                    />
                  </div>
                );
              }
              if (msg.contentType === "recommendations-card" && msg.metadata) {
                return (
                  <RecommendationsCard
                    key={msg.id}
                    curation={msg.metadata as Record<string, unknown>}
                    chatSessionId={chatSessionId!}
                  />
                );
              }
              if (!msg.content) return null;
              return (
                <MessageBubble
                  key={msg.id}
                  role={msg.role}
                  content={msg.content}
                  loading={isStreaming && msg.role === "assistant" && !msg.content}
                />
              );
            })}
            {(searchLoading || curateLoading) && (
              <div className="flex justify-start">
                <div className="bg-gray-100 rounded-2xl rounded-bl-md px-4 py-2.5 text-sm text-gray-600">
                  {curateLoading
                    ? "Selecting the best hotels for you..."
                    : "Searching hotels..."}
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        <div className="border-t border-gray-200 p-3 sm:p-4">
          <div className="max-w-2xl mx-auto">
            <form onSubmit={sendMessage} className="flex gap-2">
              <input
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell me about your ideal hotel stay..."
                className="flex-1 px-3 sm:px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                disabled={isStreaming}
              />
              <button
                type="submit"
                disabled={!message.trim() || isStreaming}
                className="px-3 sm:px-4 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Send
              </button>
            </form>
            {retryMessage && !isStreaming && (
              <button
                onClick={() => sendMessageText(retryMessage)}
                className="mt-2 text-sm text-blue-600 hover:text-blue-700 font-medium"
              >
                Try again
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
