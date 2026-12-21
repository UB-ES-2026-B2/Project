const NOMINATIM_BASE_URL = 'https://nominatim.openstreetmap.org';
const MIN_REQUEST_INTERVAL_MS = 1000;

let lastRequestAt = 0;
let requestQueue: Promise<void> = Promise.resolve();
const responseCache = new Map<string, unknown>();

function waitForRateLimit(delay: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Geocoding request aborted', 'AbortError'));
      return;
    }
    const onAbort = () => {
      window.clearTimeout(timeoutId);
      signal.removeEventListener('abort', onAbort);
      reject(new DOMException('Geocoding request aborted', 'AbortError'));
    };
    const timeoutId = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, delay);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function requestNominatim(url: string, signal: AbortSignal): Promise<unknown> {
  if (responseCache.has(url)) return responseCache.get(url);

  const request = requestQueue.then(async () => {
    if (signal.aborted) throw new DOMException('Geocoding request aborted', 'AbortError');
    const delay = Math.max(0, MIN_REQUEST_INTERVAL_MS - (Date.now() - lastRequestAt));
    if (delay > 0) await waitForRateLimit(delay, signal);
    if (signal.aborted) throw new DOMException('Geocoding request aborted', 'AbortError');

    lastRequestAt = Date.now();
    const response = await fetch(url, {
      headers: { 'Accept-Language': 'es' },
      signal,
    });
    if (response.status === 429) {
      throw new Error('El servicio de direcciones está ocupado. Espera un momento e inténtalo de nuevo.');
    }
    if (!response.ok) throw new Error('No se pudo consultar el servicio de direcciones.');

    const data: unknown = await response.json();
    responseCache.set(url, data);
    return data;
  });
  requestQueue = request.then(() => undefined, () => undefined);
  return request;
}

export function searchAddress(address: string, signal: AbortSignal): Promise<unknown> {
  const params = new URLSearchParams({
    q: address,
    format: 'jsonv2',
    addressdetails: '1',
    limit: '5',
    countrycodes: 'es',
    viewbox: '2.0,41.6,2.5,41.2',
  });
  return requestNominatim(`${NOMINATIM_BASE_URL}/search?${params}`, signal);
}

export function reverseGeocode(
  latitude: number,
  longitude: number,
  signal: AbortSignal,
): Promise<unknown> {
  const params = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
    format: 'jsonv2',
    addressdetails: '1',
    zoom: '18',
  });
  return requestNominatim(`${NOMINATIM_BASE_URL}/reverse?${params}`, signal);
}
