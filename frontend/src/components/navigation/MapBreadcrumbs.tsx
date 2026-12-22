import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { useMap } from 'react-leaflet';

/** Un nivel de GET /api/v1/locations/hierarchy (US 3.3.1). `bbox` = min_lng, min_lat, max_lng, max_lat. */
export type MapBreadcrumb = {
  level: string;
  name: string;
  bbox: [number, number, number, number];
};

const HIERARCHY_ENDPOINT = '/api/v1/locations/hierarchy';
const REFRESH_DELAY_MS = 400;

export function hierarchyUrl(lat: number, lng: number, zoom: number): string {
  const params = new URLSearchParams({
    lat: lat.toFixed(5),
    lng: lng.toFixed(5),
    zoom: String(Math.max(0, Math.min(22, Math.round(zoom)))),
  });
  return `${HIERARCHY_ENDPOINT}?${params}`;
}

function isBreadcrumb(value: unknown): value is MapBreadcrumb {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as MapBreadcrumb;
  return typeof candidate.name === 'string'
    && typeof candidate.level === 'string'
    && Array.isArray(candidate.bbox)
    && candidate.bbox.length === 4
    && candidate.bbox.every(Number.isFinite);
}

/** Dos niveles seguidos con el mismo nombre (provincia y municipio de Barcelona) se muestran una vez: el más concreto. */
export function collapseRepeated(crumbs: MapBreadcrumb[]): MapBreadcrumb[] {
  return crumbs.reduce<MapBreadcrumb[]>((result, crumb) => {
    if (result.length && result[result.length - 1].name === crumb.name) result[result.length - 1] = crumb;
    else result.push(crumb);
    return result;
  }, []);
}

/**
 * US 3.3.2: migas de pan de la zona que muestra el mapa (Cataluña › Barcelona › Gràcia).
 * Se actualizan cuando el mapa se queda quieto; al pulsar un nivel anterior, el mapa se reencuadra en él.
 */
function MapBreadcrumbs() {
  const map = useMap();
  const [crumbs, setCrumbs] = useState<MapBreadcrumb[]>([]);
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | null = null;

    const load = () => {
      const bounds = map.getBounds();
      const lat = (bounds.getSouth() + bounds.getNorth()) / 2;
      const lng = (bounds.getWest() + bounds.getEast()) / 2;
      controller?.abort();
      const current = new AbortController();
      controller = current;
      fetch(hierarchyUrl(lat, lng, map.getZoom()), { signal: current.signal })
        .then((response) => (response.ok ? response.json() : Promise.reject(new Error('hierarchy'))))
        .then((payload: { breadcrumbs?: unknown }) => {
          const list = Array.isArray(payload?.breadcrumbs) ? payload.breadcrumbs : [];
          setCrumbs(list.every(isBreadcrumb) ? collapseRepeated(list) : []);
        })
        .catch(() => {
          if (!current.signal.aborted) setCrumbs([]);
        });
    };

    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(load, REFRESH_DELAY_MS);
    };

    schedule();
    map.on('moveend', schedule);
    return () => {
      clearTimeout(timer);
      controller?.abort();
      map.off('moveend', schedule);
    };
  }, [map]);

  useEffect(() => {
    // Que pulsar o hacer scroll sobre las migas no arrastre ni haga zoom en el mapa.
    if (!navRef.current) return;
    L.DomEvent.disableClickPropagation(navRef.current);
    L.DomEvent.disableScrollPropagation(navRef.current);
  }, [crumbs.length]);

  if (!crumbs.length) return null;

  const last = crumbs.length - 1;
  return (
    <nav ref={navRef} className="map-breadcrumbs" aria-label="Breadcrumb">
      <ol>
        {crumbs.map((crumb, index) => (
          <li key={`${crumb.level}-${crumb.name}`}>
            {index < last ? (
              <button
                type="button"
                onClick={() => {
                  const [minLng, minLat, maxLng, maxLat] = crumb.bbox;
                  map.flyToBounds(
                    [[minLat, minLng], [maxLat, maxLng]],
                    { padding: [40, 40], duration: 1.2 },
                  );
                }}
              >
                {crumb.name}
              </button>
            ) : (
              <span aria-current="location">{crumb.name}</span>
            )}
            {index < last && <span className="map-breadcrumbs__sep" aria-hidden="true">›</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export default MapBreadcrumbs;
