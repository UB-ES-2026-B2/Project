import { useEffect, useState } from 'react';

export const PROPERTIES_QUERY_KEY = ['properties'];

function toCardProperty(property) {
  return {
    ...property,
    previousPrice: property.previous_price,
    propertyType: property.property_type,
    parkingSpaces: property.parking_spaces,
    garageLevel: property.garage_level,
    images: property.image_url ? [property.image_url] : [],
  };
}

/**
 * URL del catálogo. El segundo argumento es el tipo de operación o, si es un número, el límite.
 * `options` añade el resto de parámetros de GET /api/v1/properties (p. ej. `{ sort: 'price_asc' }`);
 * los vacíos no se envían.
 * @param {string | null} locationId
 * @param {string | number | null} operationTypeOrLimit
 * @param {string[]} propertyTypes
 * @param {Record<string, string | number | null | undefined>} options
 */
export function propertiesUrl(locationId, operationTypeOrLimit = null, propertyTypes = [], options = {}) {
  const operationType = typeof operationTypeOrLimit === 'string'
    ? operationTypeOrLimit
    : null;
  const limit = typeof operationTypeOrLimit === 'number' ? operationTypeOrLimit : 12;
  const params = new URLSearchParams({ page: '1', limit: String(limit) });
  if (locationId) params.set('location_id', locationId);
  if (operationType) params.set('operation_type', operationType);
  propertyTypes.forEach((propertyType) => params.append('property_types', propertyType));
  Object.entries(options).forEach(([name, value]) => {
    if (value !== null && value !== undefined && value !== '') params.set(name, String(value));
  });
  return `/api/v1/properties?${params}`;
}

/**
 * @param {string | null} locationId
 * @param {string | number | null} operationTypeOrLimit
 * @param {string[]} propertyTypes
 * @param {Record<string, string | number | null | undefined>} options
 */
function useProperties(locationId = null, operationTypeOrLimit = null, propertyTypes = [], options = {}) {
  const url = propertiesUrl(locationId, operationTypeOrLimit, propertyTypes, options);
  const [result, setResult] = useState({ url: null, properties: [] });

  useEffect(() => {
    // US 3.2.2: si el mapa se mueve otra vez antes de que llegue la respuesta, se cancela la petición anterior.
    const controller = new AbortController();
    let cancelled = false;
    fetch(url, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('No se pudo cargar el catálogo');
        return response.json();
      })
      .then(({ items }) => {
        if (!cancelled) setResult({ url, properties: items.map(toCardProperty) });
      })
      .catch(() => {
        if (!cancelled) setResult({ url, properties: [] });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [url]);

  return {
    properties: result.properties,
    isLoading: result.url !== url,
  };
}

export default useProperties;
