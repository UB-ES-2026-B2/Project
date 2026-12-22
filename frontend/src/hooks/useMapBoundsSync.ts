import { useCallback, useEffect, useRef } from 'react';

/** Límites del mapa como min_lng, min_lat, max_lng, max_lat (el orden de `bbox` en la API). */
export type MapBounds = [number, number, number, number];

export const MAP_SYNC_DELAY_MS = 400;

/** `bbox` para GET /api/v1/properties, con 5 decimales (≈1 m) para que la URL no cambie por ruido. */
export function bboxParam(bounds: MapBounds): string {
  return bounds.map((value) => Number(value.toFixed(5))).join(',');
}

/**
 * US 3.2.2: avisa de los límites del mapa solo cuando lleva `delay` ms quieto,
 * para no recargar el listado en cada paso de un arrastre.
 */
export default function useMapBoundsSync(
  onBoundsChange?: (bounds: MapBounds) => void,
  delay = MAP_SYNC_DELAY_MS,
) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callback = useRef(onBoundsChange);

  useEffect(() => {
    callback.current = onBoundsChange;
  }, [onBoundsChange]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return useCallback((bounds: MapBounds) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      callback.current?.(bounds);
    }, delay);
  }, [delay]);
}
