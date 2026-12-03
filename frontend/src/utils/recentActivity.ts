export const RECENT_SEARCHES_KEY = 'llar_recent_searches';
export const RECENT_PROPERTIES_KEY = 'llar_recent_properties';

const MAX_RECENT_SEARCHES = 5;
const MAX_RECENT_PROPERTIES = 4;

export type RecentSearch = {
  id: string;
  label: string;
  queryString: string;
  savedAt: string;
};

export type RecentPropertyView = {
  id: string;
  title: string;
  location: string;
  price: number;
  bedrooms?: number;
  area?: number;
  imageUrl?: string;
  viewedAt: string;
};

const OPERATION_LABELS: Record<string, string> = {
  sale: 'Compra',
  rent: 'Alquiler',
};

const PROPERTY_TYPE_LABELS: Record<string, string> = {
  flat: 'Piso',
  house: 'Casa',
  local: 'Local',
  office: 'Oficina',
  garage: 'Garaje',
  storage: 'Trastero',
};

const CRITERIA_PARAMS = [
  'operation_type',
  'location',
  'property_types',
  'min_price',
  'max_price',
  'min_rooms',
  'min_surface',
  'max_surface',
];

function capitalizeLocation(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .map((word) => (word.length > 0 ? word[0].toUpperCase() + word.slice(1) : ''))
    .join(' ');
}

function formatNumber(raw: string): string {
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed.toLocaleString('es-ES') : raw;
}

function formatRange(
  min: string | null,
  max: string | null,
  unit: string,
): string | null {
  if (min && max) return `${formatNumber(min)}–${formatNumber(max)} ${unit}`;
  if (max) return `hasta ${formatNumber(max)} ${unit}`;
  if (min) return `desde ${formatNumber(min)} ${unit}`;
  return null;
}

export function formatSearchLabel(searchParams: URLSearchParams): string {
  const parts: string[] = [];

  const operation = searchParams.get('operation_type');
  if (operation && OPERATION_LABELS[operation]) {
    parts.push(OPERATION_LABELS[operation]);
  }

  const location = searchParams.get('location')?.trim();
  if (location) {
    parts.push(capitalizeLocation(location));
  }

  const types = searchParams
    .getAll('property_types')
    .map((value) => PROPERTY_TYPE_LABELS[value])
    .filter(Boolean);
  if (types.length > 0) {
    parts.push(types.slice(0, 2).join(', ') + (types.length > 2 ? ` +${types.length - 2}` : ''));
  }

  const priceRange = formatRange(
    searchParams.get('min_price'),
    searchParams.get('max_price'),
    '€',
  );
  if (priceRange) parts.push(priceRange);

  const minRooms = searchParams.get('min_rooms');
  if (minRooms) parts.push(`${minRooms}+ hab.`);

  const surfaceRange = formatRange(
    searchParams.get('min_surface'),
    searchParams.get('max_surface'),
    'm²',
  );
  if (surfaceRange) parts.push(surfaceRange);

  return parts.join(' · ');
}

function normalizeSearchQuery(searchParams: URLSearchParams): string {
  const normalized = new URLSearchParams();
  CRITERIA_PARAMS.forEach((key) => {
    searchParams.getAll(key).forEach((value) => {
      const trimmed = value.trim();
      if (trimmed) normalized.append(key, trimmed);
    });
  });
  const sort = searchParams.get('sort');
  if (sort && sort !== 'newest') normalized.set('sort', sort);
  const serialized = normalized.toString();
  return serialized ? `?${serialized}` : '';
}

function readJsonArray<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeJsonArray<T>(key: string, items: T[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Almacenamiento lleno o bloqueado por el navegador: se ignora sin romper la UI.
  }
}

export function getRecentSearches(): RecentSearch[] {
  return readJsonArray<RecentSearch>(RECENT_SEARCHES_KEY).filter(
    (item) => typeof item?.id === 'string'
      && typeof item?.label === 'string'
      && typeof item?.queryString === 'string',
  );
}

export function saveRecentSearch(searchParams: URLSearchParams): RecentSearch[] {
  const label = formatSearchLabel(searchParams);
  const queryString = normalizeSearchQuery(searchParams);
  if (!label || !queryString) return getRecentSearches();

  const nextEntry: RecentSearch = {
    id: queryString,
    label,
    queryString,
    savedAt: new Date().toISOString(),
  };

  const updated = [
    nextEntry,
    ...getRecentSearches().filter((item) => item.id !== nextEntry.id),
  ].slice(0, MAX_RECENT_SEARCHES);

  writeJsonArray(RECENT_SEARCHES_KEY, updated);
  return updated;
}

export function clearRecentSearches(): void {
  try {
    window.localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // Ignorar errores de almacenamiento.
  }
}

export function getRecentProperties(): RecentPropertyView[] {
  return readJsonArray<RecentPropertyView>(RECENT_PROPERTIES_KEY).filter(
    (item) => typeof item?.id === 'string'
      && typeof item?.title === 'string'
      && typeof item?.price === 'number',
  );
}

export function saveRecentProperty(
  property: Omit<RecentPropertyView, 'viewedAt'>,
): RecentPropertyView[] {
  if (!property.id) return getRecentProperties();

  const nextEntry: RecentPropertyView = {
    ...property,
    viewedAt: new Date().toISOString(),
  };

  const updated = [
    nextEntry,
    ...getRecentProperties().filter((item) => item.id !== nextEntry.id),
  ].slice(0, MAX_RECENT_PROPERTIES);

  writeJsonArray(RECENT_PROPERTIES_KEY, updated);
  return updated;
}

export function clearRecentProperties(): void {
  try {
    window.localStorage.removeItem(RECENT_PROPERTIES_KEY);
  } catch {
    // Ignorar errores de almacenamiento.
  }
}
