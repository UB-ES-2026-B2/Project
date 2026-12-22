import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Feature, Point } from 'geojson';
import L from 'leaflet';
import Supercluster from 'supercluster';
import { MapContainer, Marker, TileLayer, useMap } from 'react-leaflet';
import MapPropertyPopup from './MapPropertyPopup';
import MapBreadcrumbs from '../navigation/MapBreadcrumbs';
import useMapBoundsSync, { type MapBounds } from '../../hooks/useMapBoundsSync';
import 'leaflet/dist/leaflet.css';
import './PropertyMapView.css';

type MapPinProperties = {
  id: number;
  price: number;
  title: string;
  thumbnail_url: string | null;
};

type MapPin = Feature<Point, MapPinProperties>;
type Bounds = [number, number, number, number];
type Viewport = { bounds: Bounds; zoom: number };
type ClusterProperties = { cluster: true; cluster_id: number; point_count: number };
type ClusterItem = Feature<Point, MapPinProperties | ClusterProperties>;

const INITIAL_CENTER: L.LatLngExpression = [41.3874, 2.1686];
const INITIAL_ZOOM = 12.5;
const MAP_BOUNDS = {
  south: 41.25,
  west: 1.95,
  north: 41.55,
  east: 2.4,
};
const MAP_PINS_ENDPOINT = '/api/v1/properties/map-pins';
const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

type PropertyMapViewProps = {
  locationId?: string | null;
  filterQuery?: string;
  isAuthenticated?: boolean;
  onRequireAuth?: () => void;
  /** US 3.2.2: límites visibles tras mover el mapa (con debounce), para filtrar el listado. */
  onBoundsChange?: (bounds: MapBounds) => void;
  /** US 3.2.2: inmueble resaltado a la vez en el listado y en el mapa. */
  hoveredPropertyId?: string | null;
  onHoverProperty?: (propertyId: string | null) => void;
  /** US 3.3.2: migas de pan de la zona visible sobre el mapa. */
  showBreadcrumbs?: boolean;
};

function isClusterProperties(
  properties: MapPinProperties | ClusterProperties,
): properties is ClusterProperties {
  return 'cluster' in properties && properties.cluster;
}

function isMapPinCollection(value: unknown): value is { features: MapPin[] } {
  if (!value || typeof value !== 'object' || !('features' in value) || !Array.isArray(value.features)) {
    return false;
  }
  return value.features.every((feature: unknown) => {
    if (!feature || typeof feature !== 'object' || !('geometry' in feature) || !('properties' in feature)) {
      return false;
    }
    const candidate = feature as MapPin;
    return candidate.geometry?.type === 'Point'
      && Array.isArray(candidate.geometry.coordinates)
      && candidate.geometry.coordinates.length === 2
      && candidate.geometry.coordinates.every(Number.isFinite)
      && Number.isInteger(candidate.properties?.id)
      && Number.isFinite(candidate.properties?.price)
      && typeof candidate.properties?.title === 'string'
      && (typeof candidate.properties?.thumbnail_url === 'string' || candidate.properties?.thumbnail_url === null);
  });
}

function formatPrice(price: number) {
  if (price >= 1_000_000) {
    return `${(price / 1_000_000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} M €`;
  }
  if (price >= 1_000) return `${Math.round(price / 1_000)}k €`;
  return `${price.toLocaleString('es-ES')} €`;
}

function priceIcon(price: number, isActive = false) {
  return L.divIcon({
    className: `property-map__price-marker${isActive ? ' is-active' : ''}`,
    html: `<span>${formatPrice(price)}</span>`,
    iconSize: [72, 30],
    iconAnchor: [0, 16],
  });
}

function clusterIcon(count: number) {
  const density = count < 10 ? 'green' : count <= 50 ? 'blue' : 'orange';
  return L.divIcon({
    className: `property-map__cluster-marker property-map__cluster-marker--${density}`,
    html: `<span>${count}</span>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}

function MapViewport({
  onViewportChange,
}: {
  onViewportChange: (bounds: Bounds, zoom: number, userMoved: boolean) => void;
}) {
  const map = useMap();

  useEffect(() => {
    const updateViewport = (userMoved: boolean) => {
      const bounds = map.getBounds();
      onViewportChange(
        [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()],
        map.getZoom(),
        userMoved,
      );
    };
    // El encuadre inicial no filtra el listado; solo lo hace un movimiento posterior.
    const onMoveEnd = () => updateViewport(true);

    updateViewport(false);
    map.on('moveend', onMoveEnd);
    return () => {
      map.off('moveend', onMoveEnd);
    };
  }, [map, onViewportChange]);

  return null;
}

function PropertyMapMarkers({
  clusters,
  index,
  onSelectProperty,
  hoveredPropertyId = null,
  onHoverProperty,
}: {
  clusters: ClusterItem[];
  index: Supercluster<MapPinProperties, object>;
  onSelectProperty: (propertyId: string | null) => void;
  hoveredPropertyId?: string | null;
  onHoverProperty?: (propertyId: string | null) => void;
}) {
  const map = useMap();

  return clusters.map((item) => {
    const [longitude, latitude] = item.geometry.coordinates;
    const position: L.LatLngTuple = [latitude, longitude];

    if (isClusterProperties(item.properties)) {
      const { cluster_id: clusterId, point_count: pointCount } = item.properties;
      return (
        <Marker
          key={`cluster-${clusterId}`}
          position={position}
          icon={clusterIcon(pointCount)}
          title={`${pointCount} inmuebles agrupados`}
          eventHandlers={{
            click: () => {
              onSelectProperty(null);
              const expansionZoom = index.getClusterExpansionZoom(clusterId);
              map.flyTo(position, expansionZoom, { duration: 0.5 });
            },
          }}
        />
      );
    }

    const propertyId = String(item.properties.id);
    const isActive = propertyId === hoveredPropertyId;
    return (
      <Marker
        key={`property-${item.properties.id}`}
        position={position}
        icon={priceIcon(item.properties.price, isActive)}
        zIndexOffset={isActive ? 1000 : 0}
        title={`${item.properties.title}: ${formatPrice(item.properties.price)}`}
        eventHandlers={{
          click: () => onSelectProperty(propertyId),
          mouseover: () => onHoverProperty?.(propertyId),
          mouseout: () => onHoverProperty?.(null),
        }}
      />
    );
  });
}

function PropertyMapView({
  locationId = null,
  filterQuery = '',
  isAuthenticated = false,
  onRequireAuth,
  onBoundsChange,
  hoveredPropertyId = null,
  onHoverProperty,
  showBreadcrumbs = false,
}: PropertyMapViewProps) {
  const [pins, setPins] = useState<MapPin[]>([]);
  const [viewport, setViewport] = useState<Viewport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);
  const activeRequest = useRef<AbortController | null>(null);

  const loadPins = useCallback(async (bounds: Bounds, zoom: number) => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setIsLoading(true);
    setHasError(false);

    const params = new URLSearchParams({
      min_lng: String(bounds[0]),
      min_lat: String(bounds[1]),
      max_lng: String(bounds[2]),
      max_lat: String(bounds[3]),
      zoom: String(Math.max(0, Math.min(22, Math.round(zoom)))),
    });
    if (locationId) params.set('location_id', locationId);
    new URLSearchParams(filterQuery).forEach((value, name) => params.append(name, value));

    try {
      const response = await fetch(`${MAP_PINS_ENDPOINT}?${params}`, { signal: controller.signal });
      if (!response.ok) throw new Error('Map pins request failed');
      const payload: unknown = await response.json();
      if (!isMapPinCollection(payload)) throw new Error('Invalid map pins response');
      setPins(payload.features);
    } catch {
      if (!controller.signal.aborted) {
        setPins([]);
        setHasError(true);
      }
    } finally {
      if (!controller.signal.aborted) setIsLoading(false);
    }
  }, [filterQuery, locationId]);

  useEffect(() => () => activeRequest.current?.abort(), []);

  const syncBounds = useMapBoundsSync(onBoundsChange);

  const handleViewportChange = useCallback((bounds: Bounds, zoom: number, userMoved: boolean) => {
    setViewport({ bounds, zoom });
    void loadPins(bounds, zoom);
    if (userMoved) syncBounds(bounds);
  }, [loadPins, syncBounds]);

  const index = useMemo(
    () => new Supercluster<MapPinProperties, object>({ radius: 60, maxZoom: 18 }).load(pins),
    [pins],
  );
  const clusters: ClusterItem[] = useMemo(
    () => (viewport ? index.getClusters(viewport.bounds, Math.floor(viewport.zoom)) : []),
    [index, viewport],
  );
  const selectedProperty = pins.find(
    (pin) => String(pin.properties.id) === selectedPropertyId,
  );

  return (
    <section className="property-map" aria-label="Mapa de inmuebles">
      <div className="property-map__heading">
        <h2>Explora los inmuebles en el mapa</h2>
        <p>Acerca el mapa para descubrir anuncios por zona.</p>
      </div>
      <div className="property-map__canvas" aria-busy={isLoading}>
        <MapContainer
          center={INITIAL_CENTER}
          zoom={INITIAL_ZOOM}
          minZoom={10}
          maxZoom={19}
          maxBounds={[
            [MAP_BOUNDS.south, MAP_BOUNDS.west],
            [MAP_BOUNDS.north, MAP_BOUNDS.east],
          ]}
          scrollWheelZoom
          className="property-map__leaflet"
        >
          <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
          <MapViewport onViewportChange={handleViewportChange} />
          {showBreadcrumbs && <MapBreadcrumbs />}
          {viewport && (
            <PropertyMapMarkers
              clusters={clusters}
              index={index}
              onSelectProperty={setSelectedPropertyId}
              hoveredPropertyId={hoveredPropertyId}
              onHoverProperty={onHoverProperty}
            />
          )}
        </MapContainer>
        {selectedProperty && (
          <aside
            className="property-map__side-panel"
            aria-label="Detalle del inmueble seleccionado"
          >
            <MapPropertyPopup
              propertyId={String(selectedProperty.properties.id)}
              title={selectedProperty.properties.title}
              price={selectedProperty.properties.price}
              thumbnailUrl={selectedProperty.properties.thumbnail_url}
              isAuthenticated={isAuthenticated}
              onRequireAuth={onRequireAuth}
              onClose={() => setSelectedPropertyId(null)}
            />
          </aside>
        )}
        {isLoading && <span className="property-map__loading" role="status">Cargando inmuebles del mapa…</span>}
        {hasError && (
          <p className="property-map__error" role="alert">
            No se pudieron cargar los inmuebles del mapa. Inténtalo de nuevo moviendo el mapa.
          </p>
        )}
      </div>
    </section>
  );
}

export default PropertyMapView;
