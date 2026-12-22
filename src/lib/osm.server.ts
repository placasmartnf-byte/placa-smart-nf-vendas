import { haversineKm, instagramFromWebsite, normalizePhoneBR } from "./domain";

/** Free company search on OpenStreetMap data: Nominatim/Photon for the city, Overpass for the businesses. */

export class IntegrationError extends Error {}

const USER_AGENT = "PlacaSmartNF-SalesIA/1.0 (https://placa-smart-nf-vendas.lovable.app)";
const OVERPASS_URLS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
const BUSY = "O serviço gratuito de mapas está ocupado agora. Tente novamente em alguns minutos.";

export async function geocodeCity(query: string): Promise<{ lat: number; lng: number } | null> {
  const q = encodeURIComponent(query);
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${q}&format=jsonv2&limit=1&accept-language=pt-BR`,
      { headers: { "User-Agent": USER_AGENT } },
    );
    if (response.ok) {
      const json = (await response.json()) as Array<{ lat?: string; lon?: string }>;
      const first = json[0];
      if (first?.lat && first.lon) return { lat: Number(first.lat), lng: Number(first.lon) };
      return null;
    }
    console.error(`Nominatim failed [${response.status}]: ${await response.text()}`);
  } catch (error) {
    console.error("Nominatim request failed", error);
  }
  const response = await fetch(`https://photon.komoot.io/api/?q=${q}&limit=1`, {
    headers: { "User-Agent": USER_AGENT },
  });
  if (!response.ok) {
    console.error(`Photon failed [${response.status}]: ${await response.text()}`);
    throw new IntegrationError(BUSY);
  }
  const json = (await response.json()) as {
    features?: Array<{ geometry?: { coordinates?: number[] } }>;
  };
  const coords = json.features?.[0]?.geometry?.coordinates;
  const lng = coords?.[0];
  const lat = coords?.[1];
  return lat != null && lng != null ? { lat, lng } : null;
}

const FOOD = '["amenity"~"^(restaurant|fast_food)$"]';
const SEGMENT_FILTERS: Record<string, string[]> = {
  Restaurantes: [FOOD],
  Pizzarias: [`${FOOD}["cuisine"~"pizza"]`, `${FOOD}["name"~"pizz",i]`],
  Bares: ['["amenity"~"^(bar|pub)$"]'],
  Cafeterias: ['["amenity"="cafe"]'],
  Padarias: ['["shop"="bakery"]'],
  Hotéis: ['["tourism"="hotel"]'],
  Pousadas: ['["tourism"~"^(guest_house|hostel|motel|chalet)$"]'],
  "Salões de beleza": ['["shop"~"^(beauty|hairdresser)$"]'],
  Barbearias: ['["shop"="hairdresser"]["name"~"barb",i]', '["shop"="barber"]'],
  Clínicas: ['["amenity"~"^(clinic|veterinary)$"]', '["healthcare"~"^(clinic|centre|physiotherapist|laboratory)$"]'],
  Consultórios: ['["amenity"~"^(doctors|dentist)$"]', '["healthcare"~"^(doctor|dentist|psychotherapist)$"]'],
  Academias: ['["leisure"~"^(fitness_centre|sports_centre)$"]'],
  Lojas: ['["shop"]'],
  Imobiliárias: ['["office"="estate_agent"]', '["shop"="estate_agent"]'],
  Escritórios: ['["office"]'],
  "Pet shops": ['["shop"="pet"]'],
};

function filtersFor(segment: string): string[] {
  const known = SEGMENT_FILTERS[segment];
  if (known) return known;
  // Custom segment: match the business name, without the plural ending.
  const term = segment
    .toLowerCase()
    .replace(/(es|s)$/u, "")
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .trim();
  if (term.length < 2) return [];
  return ["shop", "amenity", "office", "craft"].map((key) => `["${key}"]["name"~"${term}",i]`);
}

interface RawElement {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
}

export interface FoundPlace {
  place_id: string;
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  phone: string | null;
  website: string | null;
  instagram: string | null;
  maps_url: string | null;
  rating: number | null;
  reviews_count: number | null;
  lat: number | null;
  lng: number | null;
}

export interface PlaceSearch {
  segment: string;
  center: { lat: number; lng: number };
  radiusKm: number;
  quantity: number;
  /** Used when the map data does not say the city of a business. */
  fallback: { city: string; state: string; country: string };
  /** Called before the search request; return false to stop (daily limit reached). */
  beforeRequest: () => Promise<boolean>;
}

function firstTag(tags: Record<string, string>, keys: string[]): string | null {
  for (const key of keys) {
    const value = tags[key]?.split(";")[0]?.trim();
    if (value) return value;
  }
  return null;
}

export function normalizeElement(el: RawElement, fallback: PlaceSearch["fallback"]): FoundPlace | null {
  const tags = el.tags ?? {};
  const name = tags["name"]?.trim();
  if (!el.type || el.id == null || !name) return null;
  const lat = el.lat ?? el.center?.lat ?? null;
  const lng = el.lon ?? el.center?.lon ?? null;

  const rawSite = firstTag(tags, ["website", "contact:website", "url"]);
  const site = rawSite ? (/^https?:\/\//i.test(rawSite) ? rawSite : `https://${rawSite}`) : null;
  const handle = firstTag(tags, ["contact:instagram", "instagram"]);
  const instagram = handle
    ? /^https?:\/\//i.test(handle)
      ? handle
      : `https://instagram.com/${handle.replace(/^@/, "")}`
    : instagramFromWebsite(site);

  const street = [tags["addr:street"], tags["addr:housenumber"]].filter(Boolean).join(", ");
  const city = tags["addr:city"] ?? fallback.city;
  const address = [street, tags["addr:suburb"], city].filter(Boolean).join(" - ") || null;

  return {
    place_id: `osm:${el.type}/${el.id}`,
    name,
    address: street ? address : null,
    city,
    state: tags["addr:state"] ?? (fallback.state || null),
    country: fallback.country || null,
    phone: firstTag(tags, ["phone", "contact:phone", "contact:mobile", "contact:whatsapp", "mobile"]),
    website: site && instagramFromWebsite(site) ? null : site,
    instagram,
    maps_url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name}, ${city}`)}`,
    rating: null,
    reviews_count: null,
    lat,
    lng,
  };
}

export async function searchPlaces(search: PlaceSearch): Promise<{ places: FoundPlace[]; limited: boolean }> {
  const filters = filtersFor(search.segment);
  if (filters.length === 0) return { places: [], limited: false };
  if (!(await search.beforeRequest())) return { places: [], limited: true };

  const radius = Math.min(search.radiusKm, 50) * 1000;
  const around = `(around:${radius},${search.center.lat},${search.center.lng})`;
  const query = `[out:json][timeout:25];(${filters.map((f) => `nwr${f}["name"]${around};`).join("")});out center tags 400;`;

  let elements: RawElement[] | null = null;
  for (const url of OVERPASS_URLS) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": USER_AGENT },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!response.ok) {
        console.error(`Overpass ${url} failed [${response.status}]: ${(await response.text()).slice(0, 300)}`);
        continue;
      }
      elements = ((await response.json()) as { elements?: RawElement[] }).elements ?? [];
      break;
    } catch (error) {
      console.error(`Overpass ${url} request failed`, error);
    }
  }
  if (elements === null) throw new IntegrationError(BUSY);

  const found = new Map<string, FoundPlace & { distance: number }>();
  for (const el of elements) {
    const place = normalizeElement(el, search.fallback);
    if (!place) continue;
    const distance =
      place.lat != null && place.lng != null ? haversineKm(search.center, { lat: place.lat, lng: place.lng }) : 0;
    if (distance > search.radiusKm) continue;
    found.set(place.place_id, { ...place, distance });
  }
  // Businesses that can be reached on WhatsApp first, then the closest ones.
  const ranked = [...found.values()].sort((a, b) => {
    const phone = Number(normalizePhoneBR(b.phone) !== null) - Number(normalizePhoneBR(a.phone) !== null);
    return phone !== 0 ? phone : a.distance - b.distance;
  });
  return {
    places: ranked.slice(0, search.quantity).map(({ distance: _distance, ...place }) => place),
    limited: false,
  };
}
