export interface SearchParams {
  destination: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  rooms: number;
  preferences?: string[];
}

export interface Hotel {
  id: string;
  name: string;
  address: string;
  city: string;
  stars: number;
  pricePerNight: number;
  totalPrice: number;
  amenities: string[];
  images: string[];
  reviewScore: number;
  reviewCount: number;
  distanceFromCenter: string;
  highlights: string[];
}

export interface OTAAdapter {
  searchHotels(params: SearchParams): Promise<Hotel[]>;
}
