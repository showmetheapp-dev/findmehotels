"use client";

import { useState } from "react";

interface HotelData {
  name: string;
  stars: number;
  pricePerNight: number;
  reviewScore: number;
}

interface TierData {
  hotelId: string;
  rationale: string;
  whyForYou: string;
  hotel: HotelData;
}

interface CurationData {
  premium: TierData;
  balanced: TierData;
  budget: TierData;
}

type TierStatus = "idle" | "generating" | "done" | "error";

const TIER_STYLES = {
  premium: { label: "Premium", emoji: "🥇", color: "bg-amber-50 border-amber-300" },
  balanced: { label: "Balanced", emoji: "⚖️", color: "bg-blue-50 border-blue-300" },
  budget: { label: "Budget", emoji: "💰", color: "bg-emerald-50 border-emerald-300" },
} as const;

const STATUS_ICONS: Record<TierStatus, string> = {
  idle: "",
  generating: "⏳",
  done: "✅",
  error: "❌",
};

export default function RecommendationsCard({
  curation,
  chatSessionId,
}: {
  curation: Record<string, unknown>;
  chatSessionId: string;
}) {
  const data = curation as unknown as CurationData;
  const [generating, setGenerating] = useState(false);
  const [pageUrls, setPageUrls] = useState<Record<string, string>>({});
  const [tierStatuses, setTierStatuses] = useState<Record<string, TierStatus>>({
    premium: "idle",
    balanced: "idle",
    budget: "idle",
  });
  const [error, setError] = useState<string | null>(null);

  async function handleGeneratePages() {
    setGenerating(true);
    setError(null);
    setTierStatuses({ premium: "generating", balanced: "generating", budget: "generating" });

    try {
      const res = await fetch("/api/generate-pages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatSessionId }),
      });

      if (res.status === 429) {
        setError("Too many requests. Please wait a moment and try again.");
        setGenerating(false);
        setTierStatuses({ premium: "idle", balanced: "idle", budget: "idle" });
        return;
      }

      if (!res.ok) throw new Error("Page generation failed");

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const event = JSON.parse(line.slice(6));

            if (event.type === "progress") {
              setTierStatuses((prev) => ({
                ...prev,
                [event.tier]: event.status as TierStatus,
              }));
              if (event.status === "done" && event.url) {
                setPageUrls((prev) => ({ ...prev, [event.tier]: event.url }));
              }
            } else if (event.type === "complete") {
              if (Object.keys(event.urls).length === 0) {
                setError("All page generations failed. Please try again.");
              }
            } else if (event.type === "error") {
              setError(event.message || "Page generation failed. Please try again.");
              setTierStatuses((prev) => ({
                premium: prev.premium === "done" ? "done" : "error",
                balanced: prev.balanced === "done" ? "done" : "error",
                budget: prev.budget === "done" ? "done" : "error",
              }));
            }
          } catch {
            // Skip malformed SSE
          }
        }
      }
    } catch (err) {
      console.error("Page generation error:", err);
      setError("Something went wrong. Please try again.");
      setTierStatuses({ premium: "error", balanced: "error", budget: "error" });
    } finally {
      setGenerating(false);
    }
  }

  const hasAnyUrl = Object.keys(pageUrls).length > 0;

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600">
        Here are my top picks for you:
      </p>
      {(["premium", "balanced", "budget"] as const).map((tier) => {
        const tierData = data[tier];
        if (!tierData) return null;
        const style = TIER_STYLES[tier];
        const hotel = tierData.hotel;
        const status = tierStatuses[tier];

        return (
          <div
            key={tier}
            className={`${style.color} border rounded-lg p-4`}
          >
            <div className="flex items-center justify-between mb-2">
              <h4 className="font-semibold text-gray-900">
                {style.emoji} {style.label}: {hotel.name}
              </h4>
              {status !== "idle" && (
                <span className="text-sm" title={status}>
                  {STATUS_ICONS[status]}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2 sm:gap-4 text-xs text-gray-600 mb-2">
              <span>{"★".repeat(hotel.stars)} {hotel.stars} stars</span>
              <span>${hotel.pricePerNight}/night</span>
              <span>Score: {hotel.reviewScore}/10</span>
            </div>
            <p className="text-sm text-gray-700 italic">
              &ldquo;{tierData.whyForYou}&rdquo;
            </p>
            {pageUrls[tier] && (
              <a
                href={pageUrls[tier]}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-block text-sm text-blue-600 hover:underline font-medium"
              >
                View your personalized page →
              </a>
            )}
            {status === "error" && (
              <p className="mt-2 text-xs text-red-600">
                Failed to generate this page.
              </p>
            )}
          </div>
        );
      })}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {generating && (
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700">
          Generating premium page {STATUS_ICONS[tierStatuses.premium] || "⏳"} ...
          balanced page {STATUS_ICONS[tierStatuses.balanced] || "⏳"} ... budget page{" "}
          {STATUS_ICONS[tierStatuses.budget] || "⏳"}
        </div>
      )}

      {!hasAnyUrl && (
        <button
          onClick={handleGeneratePages}
          disabled={generating}
          className="w-full px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors"
        >
          {generating
            ? "Generating personalized pages..."
            : "Generate Personalized Pages"}
        </button>
      )}

      {hasAnyUrl && !generating && Object.keys(pageUrls).length < 3 && (
        <button
          onClick={handleGeneratePages}
          className="w-full px-4 py-2 bg-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-300 transition-colors"
        >
          Retry failed pages
        </button>
      )}
    </div>
  );
}
