import { Hotel, OTAAdapter, SearchParams } from "./adapter";

// Simple seeded random for deterministic results
function seededRandom(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (Math.imul(31, h) + seed.charCodeAt(i)) | 0;
  }
  return function () {
    h = (Math.imul(h ^ (h >>> 16), 0x45d9f3b) + 0x1) | 0;
    return ((h >>> 0) / 4294967296 + 0.5) % 1;
  };
}

const HOTEL_PREFIXES = [
  "The Grand", "Hotel", "The", "Park", "Royal", "Marriott",
  "Hilton", "The Ritz", "Hyatt", "Four Seasons",
];
const HOTEL_SUFFIXES = [
  "Palace", "Inn", "Suites", "Resort", "Plaza", "Lodge",
  "Tower", "Residence", "Boutique", "Heritage",
];
const AMENITIES = [
  "Free WiFi", "Pool", "Spa", "Gym", "Restaurant", "Bar",
  "Room Service", "Concierge", "Valet Parking", "Business Center",
  "Laundry", "Airport Shuttle", "Pet Friendly", "Kids Club",
  "Free Breakfast", "Rooftop Terrace",
];
const FAMILY_AMENITIES = [
  "Kids Club", "Family Suites", "Children's Pool", "Babysitting",
  "Kids Menu", "Playground",
];
const HIGHLIGHTS_POOL = [
  "Walking distance to attractions", "Newly renovated", "Award-winning restaurant",
  "Ocean view rooms", "City center location", "Quiet neighborhood",
  "Historic building", "Eco-friendly", "Infinity pool", "Rooftop bar",
];

// Unsplash hotel images (public, no auth needed)
const HOTEL_IMAGES = [
  "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800",
  "https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?w=800",
  "https://images.unsplash.com/photo-1564501049412-61c2a3083791?w=800",
  "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=800",
  "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800",
  "https://images.unsplash.com/photo-1571003123894-1f0594d2b5d9?w=800",
  "https://images.unsplash.com/photo-1590490360182-c33d57733427?w=800",
  "https://images.unsplash.com/photo-1618773928121-c32242e63f39?w=800",
];

export class MockOTAAdapter implements OTAAdapter {
  async searchHotels(params: SearchParams): Promise<Hotel[]> {
    const rand = seededRandom(params.destination.toLowerCase());
    const nights = Math.ceil(
      (new Date(params.checkOut).getTime() -
        new Date(params.checkIn).getTime()) /
        (1000 * 60 * 60 * 24)
    );
    const hasChildren = params.children > 0;

    const hotels: Hotel[] = [];
    for (let i = 0; i < 20; i++) {
      const stars = Math.floor(rand() * 5) + 1;
      const pricePerNight = Math.round(
        80 + rand() * 720 * (stars / 5) + rand() * 100
      );
      const prefix = HOTEL_PREFIXES[Math.floor(rand() * HOTEL_PREFIXES.length)];
      const suffix = HOTEL_SUFFIXES[Math.floor(rand() * HOTEL_SUFFIXES.length)];

      const amenityCount = 4 + Math.floor(rand() * 6);
      const amenities = [];
      const shuffled = [...AMENITIES].sort(() => rand() - 0.5);
      for (let j = 0; j < amenityCount; j++) amenities.push(shuffled[j]);
      if (hasChildren) {
        const familyAmenity =
          FAMILY_AMENITIES[Math.floor(rand() * FAMILY_AMENITIES.length)];
        if (!amenities.includes(familyAmenity)) amenities.push(familyAmenity);
      }

      const highlightCount = 2 + Math.floor(rand() * 3);
      const highlights = [];
      const shuffledHighlights = [...HIGHLIGHTS_POOL].sort(() => rand() - 0.5);
      for (let j = 0; j < highlightCount; j++)
        highlights.push(shuffledHighlights[j]);
      if (stars >= 4) highlights.unshift(`${stars}-star luxury`);

      const imageStart = Math.floor(rand() * HOTEL_IMAGES.length);
      const images = [0, 1, 2].map(
        (j) => HOTEL_IMAGES[(imageStart + j) % HOTEL_IMAGES.length]
      );

      hotels.push({
        id: `hotel-${params.destination.toLowerCase().replace(/\s/g, "-")}-${i}`,
        name: `${prefix} ${params.destination.split(",")[0]} ${suffix}`,
        address: `${100 + Math.floor(rand() * 900)} ${["Main St", "Park Ave", "Ocean Blvd", "Market St", "Broadway"][Math.floor(rand() * 5)]}, ${params.destination}`,
        city: params.destination,
        stars,
        pricePerNight,
        totalPrice: pricePerNight * nights,
        amenities,
        images,
        reviewScore: Math.round((5 + rand() * 5) * 10) / 10,
        reviewCount: 50 + Math.floor(rand() * 2000),
        distanceFromCenter: `${(rand() * 5).toFixed(1)} km`,
        highlights,
      });
    }

    // Sort by stars descending, then price ascending
    return hotels.sort((a, b) => b.stars - a.stars || a.pricePerNight - b.pricePerNight);
  }
}
