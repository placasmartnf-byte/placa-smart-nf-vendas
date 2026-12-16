import { haversineKm, instagramFromWebsite } from "./domain";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/google_maps";

export class IntegrationError extends Error {}

function gatewayHeaders(): Record<string, string> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const mapsKey = process.env["GOOGLE_MAPS_API_KEY"];
  if (!lovableKey || !mapsKey) {
    throw new IntegrationError(
      "A integração com o Google Maps não está configurada. Peça ao administrador para conectá-la.",
    );
  }
  return {
    Authorization: `Bearer ${lovableKey}`,
    "X-Connection-Api-Key": mapsKey,
    "Content-Type": "application/json",
  };
}

async function failure(response: Response, what: string): Promise<IntegrationError> {
  const body = await response.text();
  console.error(`Google Maps ${what} failed [${response.status}]: ${body}`);
  if (response.status === 403) {
    return new IntegrationError(
      "O Google recusou a consulta (403). Verifique as permissões da chave do Google Maps.",
    );
  }
  if (response.status === 429) {
    return new IntegrationError("Limite de consultas do Google atingido. Tente novamente mais tarde.");
  }
  return new IntegrationError(`O Google Maps não respondeu à ${what} (erro ${response.status}).`);
}

export async function geocodeCity(query: string): Promise<{ lat: number; lng: number } | null> {
  const response = await fetch(
    `${GATEWAY_URL}/maps/api/geocode/json?address=${encodeURIComponent(query)}&language=pt-BR`,
    { headers: gatewayHeaders() },
  );
  if (!response.ok) throw await failure(response, "localização da cidade");
  const json = (await response.json()) as {
    results?: Array<{ geometry?: { location?: { lat: number; lng: number } } }>;
  };
  return json.results?.[0]?.geometry?.location ?? null;
}

interface RawPlace {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  nationalPhoneNumber?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  rating?: number;
  userRatingCount?: number;
  businessStatus?: string;
  addressComponents?: Array<{ longText?: string; shortText?: string; types?: string[] }>;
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

const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.nationalPhoneNumber",
  "places.websiteUri",
  "places.googleMapsUri",
  "places.rating",
  "places.userRatingCount",
  "places.businessStatus",
  "places.addressComponents",
  "nextPageToken",
].join(",");

function component(place: RawPlace, type: string, short = false): string | null {
  const c = place.addressComponents?.find((x) => x.types?.includes(type));
  return (short ? c?.shortText : c?.longText) ?? null;
}

function normalize(place: RawPlace): FoundPlace | null {
  const name = place.displayName?.text;
  if (!place.id || !name) return null;
  const website = place.websiteUri ?? null;
  const instagram = instagramFromWebsite(website);
  return {
    place_id: place.id,
    name,
    address: place.formattedAddress ?? null,
    city: component(place, "administrative_area_level_2") ?? component(place, "locality"),
    state: component(place, "administrative_area_level_1", true),
    country: component(place, "country"),
    phone: place.nationalPhoneNumber ?? null,
    website: instagram ? null : website,
    instagram,
    maps_url: place.googleMapsUri ?? null,
    rating: place.rating ?? null,
    reviews_count: place.userRatingCount ?? null,
    lat: place.location?.latitude ?? null,
    lng: place.location?.longitude ?? null,
  };
}

export interface PlaceSearch {
  textQuery: string;
  center: { lat: number; lng: number } | null;
  radiusKm: number;
  quantity: number;
  /** Called before each billable request; return false to stop (daily limit reached). */
  beforeRequest: () => Promise<boolean>;
}

export async function searchPlaces(search: PlaceSearch): Promise<{ places: FoundPlace[]; limited: boolean }> {
  const headers = { ...gatewayHeaders(), "X-Goog-FieldMask": FIELD_MASK };
  const found = new Map<string, FoundPlace>();
  let pageToken: string | undefined;
  let limited = false;

  for (let page = 0; page < 3 && found.size < search.quantity; page++) {
    if (!(await search.beforeRequest())) {
      limited = true;
      break;
    }
    const response = await fetch(`${GATEWAY_URL}/places/v1/places:searchText`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        textQuery: search.textQuery,
        languageCode: "pt-BR",
        regionCode: "BR",
        pageSize: 20,
        ...(pageToken ? { pageToken } : {}),
        ...(search.center
          ? {
              locationBias: {
                circle: {
                  center: { latitude: search.center.lat, longitude: search.center.lng },
                  radius: Math.min(search.radiusKm, 50) * 1000,
                },
              },
            }
          : {}),
      }),
    });
    if (!response.ok) throw await failure(response, "busca de empresas");
    const json = (await response.json()) as { places?: RawPlace[]; nextPageToken?: string };
    for (const raw of json.places ?? []) {
      if (raw.businessStatus && raw.businessStatus !== "OPERATIONAL") continue;
      const place = normalize(raw);
      if (!place) continue;
      if (search.center && place.lat != null && place.lng != null) {
        if (haversineKm(search.center, { lat: place.lat, lng: place.lng }) > search.radiusKm) continue;
      }
      if (found.size < search.quantity) found.set(place.place_id, place);
    }
    pageToken = json.nextPageToken;
    if (!pageToken) break;
  }
  return { places: [...found.values()], limited };
}
