import { readNumericFilters } from '../components/filters/NumericFilterDropdown';
import { OPERATION_PARAM, PROPERTY_TYPES_PARAM } from '../components/filters/OperationAndTypeFilter';
import { DEFAULT_SORT, SORT_OPTIONS, SORT_PARAM } from '../components/filters/SortSelect';
import { LOCATION_PARAM, type LocationSuggestion } from '../components/search/LocationSearchBar';

export const SAVED_SEARCHES_QUERY_KEY = ['saved-searches'];

export type SavedSearchFilters = {
  location_id?: number;
  location?: string;
  operation_type?: 'sale' | 'rent';
  property_types?: string[];
  min_price?: number;
  max_price?: number;
  min_rooms?: number;
  min_surface?: number;
  max_surface?: number;
  sort?: string;
};

export type SavedSearch = {
  id: number;
  name: string;
  filters: SavedSearchFilters;
  notifications_enabled: boolean;
  created_at: string;
  updated_at: string;
};

export type SavedSearchListResponse = {
  items: SavedSearch[];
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

const VALID_SORTS = new Set<string>(SORT_OPTIONS.map(({ value }) => value));

function capitalizeText(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .map((word) => (word.length > 0 ? word[0].toUpperCase() + word.slice(1) : ''))
    .join(' ');
}

function formatNumber(value: number): string {
  return value.toLocaleString('es-ES');
}

function formatRange(
  min: number | undefined,
  max: number | undefined,
  unit: string,
): string | null {
  if (min !== undefined && max !== undefined) return `${formatNumber(min)}–${formatNumber(max)} ${unit}`;
  if (max !== undefined) return `hasta ${formatNumber(max)} ${unit}`;
  if (min !== undefined) return `desde ${formatNumber(min)} ${unit}`;
  return null;
}

/**
 * Extrae los filtros actuales de la URL y la ubicación activa con el contrato
 * exacto de `SavedSearchFilters` (POST /api/v1/saved-searches).
 */
export function extractSavedFilters(
  searchParams: URLSearchParams,
  activeLocation?: LocationSuggestion | null,
): SavedSearchFilters {
  const filters: SavedSearchFilters = {};

  const locationName = (activeLocation?.name ?? searchParams.get(LOCATION_PARAM) ?? '').trim();
  if (locationName) filters.location = locationName;

  if (activeLocation?.id) {
    const parsedId = Number(activeLocation.id);
    if (Number.isInteger(parsedId) && parsedId >= 1) {
      filters.location_id = parsedId;
    }
  }

  const operation = searchParams.get(OPERATION_PARAM);
  if (operation === 'sale' || operation === 'rent') {
    filters.operation_type = operation;
  }

  const propertyTypes = searchParams
    .getAll(PROPERTY_TYPES_PARAM)
    .filter((value) => value in PROPERTY_TYPE_LABELS);
  if (propertyTypes.length > 0) {
    filters.property_types = Array.from(new Set(propertyTypes));
  }

  const numeric = readNumericFilters(searchParams);
  if (numeric.min_price !== undefined) filters.min_price = Number(numeric.min_price);
  if (numeric.max_price !== undefined) filters.max_price = Number(numeric.max_price);
  if (numeric.min_rooms !== undefined) filters.min_rooms = Number(numeric.min_rooms);
  if (numeric.min_surface !== undefined) filters.min_surface = Number(numeric.min_surface);
  if (numeric.max_surface !== undefined) filters.max_surface = Number(numeric.max_surface);

  const sort = searchParams.get(SORT_PARAM);
  if (sort && VALID_SORTS.has(sort)) {
    filters.sort = sort;
  }

  return filters;
}

/** Genera un resumen legible para el modal y la tarjeta de búsqueda guardada. */
export function formatSavedSearchSummary(filters: SavedSearchFilters): string {
  const parts: string[] = [];

  if (filters.location) {
    parts.push(capitalizeText(filters.location));
  }
  if (filters.operation_type && OPERATION_LABELS[filters.operation_type]) {
    parts.push(OPERATION_LABELS[filters.operation_type]);
  }
  if (filters.property_types && filters.property_types.length > 0) {
    const labels = filters.property_types
      .map((value) => PROPERTY_TYPE_LABELS[value])
      .filter(Boolean);
    if (labels.length > 0) {
      parts.push(
        labels.length <= 2 ? labels.join(', ') : `${labels.slice(0, 2).join(', ')} +${labels.length - 2}`,
      );
    }
  }

  const priceRange = formatRange(filters.min_price, filters.max_price, '€');
  if (priceRange) parts.push(priceRange);

  if (filters.min_rooms !== undefined) parts.push(`${filters.min_rooms}+ hab.`);

  const surfaceRange = formatRange(filters.min_surface, filters.max_surface, 'm²');
  if (surfaceRange) parts.push(surfaceRange);

  if (filters.sort && filters.sort !== DEFAULT_SORT) {
    const sortLabel = SORT_OPTIONS.find((option) => option.value === filters.sort)?.label;
    if (sortLabel) parts.push(sortLabel);
  }

  return parts.length > 0 ? parts.join(' · ') : 'Todos los anuncios (sin filtros)';
}

/** Reconstruye la URL del catálogo con todos los filtros guardados para reabrir la búsqueda. */
export function buildSavedSearchUrl(filters: SavedSearchFilters): string {
  const params = new URLSearchParams();

  if (filters.location) params.set(LOCATION_PARAM, filters.location);
  if (filters.operation_type) params.set(OPERATION_PARAM, filters.operation_type);
  filters.property_types?.forEach((value) => params.append(PROPERTY_TYPES_PARAM, value));
  if (filters.min_price !== undefined) params.set('min_price', String(filters.min_price));
  if (filters.max_price !== undefined) params.set('max_price', String(filters.max_price));
  if (filters.min_rooms !== undefined) params.set('min_rooms', String(filters.min_rooms));
  if (filters.min_surface !== undefined) params.set('min_surface', String(filters.min_surface));
  if (filters.max_surface !== undefined) params.set('max_surface', String(filters.max_surface));
  if (filters.sort && filters.sort !== DEFAULT_SORT) params.set(SORT_PARAM, filters.sort);

  const query = params.toString();
  return `/anuncios${query ? `?${query}` : ''}#destacados`;
}
