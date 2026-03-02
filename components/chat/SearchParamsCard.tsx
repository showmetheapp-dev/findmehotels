"use client";

interface SearchParams {
  destination: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  rooms: number;
  preferences: string[];
}

export default function SearchParamsCard({
  params,
  onSearch,
  loading,
}: {
  params: SearchParams;
  onSearch: () => void;
  loading?: boolean;
}) {
  const nights = Math.ceil(
    (new Date(params.checkOut).getTime() - new Date(params.checkIn).getTime()) /
      (1000 * 60 * 60 * 24)
  );

  return (
    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 max-w-md">
      <h3 className="font-semibold text-blue-900 mb-3">Your Search</h3>
      <div className="space-y-1.5 text-sm text-blue-800">
        <p>
          <span className="font-medium">Destination:</span> {params.destination}
        </p>
        <p>
          <span className="font-medium">Dates:</span> {params.checkIn} to{" "}
          {params.checkOut} ({nights} night{nights !== 1 ? "s" : ""})
        </p>
        <p>
          <span className="font-medium">Guests:</span> {params.adults} adult
          {params.adults !== 1 ? "s" : ""}
          {params.children > 0
            ? `, ${params.children} child${params.children !== 1 ? "ren" : ""}`
            : ""}
        </p>
        <p>
          <span className="font-medium">Rooms:</span> {params.rooms}
        </p>
        {params.preferences.length > 0 && (
          <p>
            <span className="font-medium">Preferences:</span>{" "}
            {params.preferences.join(", ")}
          </p>
        )}
      </div>
      <button
        onClick={onSearch}
        disabled={loading}
        className="mt-3 w-full px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
      >
        {loading ? "Searching..." : "Search Hotels →"}
      </button>
    </div>
  );
}
