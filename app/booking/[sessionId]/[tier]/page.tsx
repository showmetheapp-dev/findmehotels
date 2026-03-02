import { notFound } from "next/navigation";
import { getPage } from "@/lib/page-cache";

function PageExpired() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center max-w-md">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">
          Page Expired
        </h1>
        <p className="text-gray-600 mb-4">
          This recommendation has expired. Start a new search to get fresh
          personalized recommendations.
        </p>
        <a
          href="/"
          className="inline-block px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          Start a new search &rarr;
        </a>
      </div>
    </div>
  );
}

export default async function BookingPage({
  params,
}: {
  params: Promise<{ sessionId: string; tier: string }>;
}) {
  const { sessionId, tier } = await params;
  if (!["premium", "balanced", "budget"].includes(tier)) notFound();

  const html = await getPage(sessionId, tier);
  if (!html) return <PageExpired />;

  return (
    <iframe
      srcDoc={html}
      sandbox="allow-scripts"
      style={{ width: "100vw", height: "100vh", border: "none" }}
      title={`${tier} Hotel Recommendation`}
    />
  );
}
