import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { DragEndEvent } from 'leaflet';
import L from 'leaflet';
import { MapContainer, Marker, Polygon, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { reverseGeocode, searchAddress } from '../../api/geocoding';
import {
  BARCELONA_MUNICIPALITY_BOUNDARY,
  type BoundaryPosition,
} from './barcelonaMunicipalityBoundary';
import './PropertyAddressPinPicker.css';

export type PropertyCoordinates = {
  latitude: number;
  longitude: number;
};

type NominatimAddress = {
  road?: string;
  pedestrian?: string;
  residential?: string;
  house_number?: string;
  neighbourhood?: string;
  suburb?: string;
  quarter?: string;
  city_district?: string;
  postcode?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
};

type NominatimResult = {
  lat: string;
  lon: string;
  display_name: string;
  address?: NominatimAddress;
};

type PinCandidate = {
  coordinates: PropertyCoordinates;
  source: 'forward' | 'reverse';
  addressSuggestion: string | null;
  locationCandidates: string[];
  label: string;
};

type PropertyAddressPinPickerProps = {
  address: string;
  coordinates: PropertyCoordinates | null;
  inputId: string;
  addressError?: string;
  addressDescribedBy?: string;
  onAddressChange: (address: string) => void;
  onCoordinatesChange: (coordinates: PropertyCoordinates | null) => void;
  onLocationCandidates?: (candidates: string[]) => void;
};

const INITIAL_CENTER: L.LatLngExpression = [41.3874, 2.1686];
const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const candidateIcon = L.divIcon({
  className: 'property-address-picker__marker',
  html: '<span></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

const OUTSIDE_BARCELONA_MESSAGE = 'El pin solo se puede colocar dentro del municipio de Barcelona.';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNominatimResult(value: unknown): value is NominatimResult {
  if (!isRecord(value)) return false;
  const latitude = Number(value.lat);
  const longitude = Number(value.lon);
  if (value.address !== undefined
    && (!isRecord(value.address) || Object.values(value.address).some((part) => typeof part !== 'string'))) {
    return false;
  }
  return typeof value.display_name === 'string'
    && Number.isFinite(latitude)
    && latitude >= -90
    && latitude <= 90
    && Number.isFinite(longitude)
    && longitude >= -180
    && longitude <= 180;
}

function containsPointInRing(point: PropertyCoordinates, ring: BoundaryPosition[]): boolean {
  let inside = false;
  for (let current = 0, previous = ring.length - 1; current < ring.length; previous = current, current += 1) {
    const [currentLatitude, currentLongitude] = ring[current];
    const [previousLatitude, previousLongitude] = ring[previous];
    const crossesLatitude = (currentLongitude > point.longitude)
      !== (previousLongitude > point.longitude);
    if (crossesLatitude) {
      const crossingLatitude = ((previousLatitude - currentLatitude)
        * (point.longitude - currentLongitude)
        / (previousLongitude - currentLongitude)) + currentLatitude;
      if (point.latitude < crossingLatitude) inside = !inside;
    }
  }
  return inside;
}

function isWithinBarcelona(point: PropertyCoordinates): boolean {
  return BARCELONA_MUNICIPALITY_BOUNDARY.some(([outerRing, ...holes]) => (
    containsPointInRing(point, outerRing)
    && holes.every((hole) => !containsPointInRing(point, hole))
  ));
}

function suggestedAddress(result: NominatimResult): string {
  const parts: string[] = [];
  const street = result.address?.road
    ?? result.address?.pedestrian
    ?? result.address?.residential;
  const streetAddress = [street, result.address?.house_number].filter(Boolean).join(' ');
  const neighbourhood = result.address?.neighbourhood
    ?? result.address?.suburb
    ?? result.address?.quarter;
  const city = result.address?.city
    ?? result.address?.town
    ?? result.address?.village
    ?? result.address?.municipality;

  if (streetAddress) parts.push(streetAddress);
  if (neighbourhood) parts.push(neighbourhood);
  if (city) parts.push(city);

  return (parts.length > 0 ? parts.join(', ') : result.display_name).slice(0, 160);
}

function suggestedLocations(result: NominatimResult): string[] {
  const address = result.address;
  if (!address) return [];
  return [
    address.neighbourhood,
    address.suburb,
    address.quarter,
    address.city_district,
    address.postcode,
    address.city,
    address.town,
    address.village,
    address.municipality,
  ].filter((value): value is string => Boolean(value?.trim()));
}

function MapController({ point }: { point: PropertyCoordinates | null }) {
  const map = useMap();

  useEffect(() => {
    if (point) map.flyTo([point.latitude, point.longitude], Math.max(map.getZoom(), 16), { duration: 0.4 });
  }, [map, point]);

  return null;
}

function MapClickHandler({ onPointSelected }: { onPointSelected: (point: PropertyCoordinates) => void }) {
  useMapEvents({
    click: (event) => {
      onPointSelected({
        latitude: event.latlng.lat,
        longitude: event.latlng.lng,
      });
    },
  });

  return null;
}

function PropertyAddressPinPicker({
  address,
  coordinates,
  inputId,
  addressError,
  addressDescribedBy,
  onAddressChange,
  onCoordinatesChange,
  onLocationCandidates,
}: PropertyAddressPinPickerProps) {
  const [results, setResults] = useState<NominatimResult[]>([]);
  const [candidate, setCandidate] = useState<PinCandidate | null>(null);
  const [isRequesting, setIsRequesting] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const activeRequest = useRef<AbortController | null>(null);
  const point = candidate?.coordinates ?? coordinates;

  useEffect(() => () => activeRequest.current?.abort(), []);

  const startRequest = () => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setIsRequesting(true);
    setError('');
    setStatus('');
    return controller;
  };

  const finishRequest = (controller: AbortController) => {
    if (activeRequest.current === controller) {
      activeRequest.current = null;
      setIsRequesting(false);
    }
  };

  const search = async () => {
    const query = address.trim();
    if (query.length < 5) {
      setError('Escribe una dirección completa antes de buscarla en el mapa.');
      return;
    }

    const controller = startRequest();
    setCandidate(null);
    setResults([]);
    try {
      const payload = await searchAddress(query, controller.signal);
      if (controller.signal.aborted) return;
      const geocodedMatches = Array.isArray(payload) ? payload.filter(isNominatimResult) : [];
      const matches = geocodedMatches.filter((result) => isWithinBarcelona({
        latitude: Number(result.lat),
        longitude: Number(result.lon),
      }));
      setResults(matches);
      if (matches.length === 0) {
        setStatus(geocodedMatches.length > 0
          ? OUTSIDE_BARCELONA_MESSAGE
          : 'No encontramos esa dirección. Prueba con otra forma de escribirla.');
      }
    } catch (requestError) {
      if (!(requestError instanceof Error && requestError.name === 'AbortError')) {
        setError(requestError instanceof Error
          ? requestError.message
          : 'No se pudo buscar la dirección.');
      }
    } finally {
      finishRequest(controller);
    }
  };

  const selectSearchResult = (result: NominatimResult) => {
    const latitude = Number(result.lat);
    const longitude = Number(result.lon);
    if (!isWithinBarcelona({ latitude, longitude })) {
      setError(OUTSIDE_BARCELONA_MESSAGE);
      setStatus('');
      return;
    }
    setCandidate({
      coordinates: { latitude, longitude },
      source: 'forward',
      addressSuggestion: suggestedAddress(result),
      locationCandidates: suggestedLocations(result),
      label: result.display_name,
    });
    setResults([]);
    setStatus('Revisa el pin y confirma la ubicación para asociarla al anuncio.');
    setError('');
  };

  const selectMapPoint = async (selected: PropertyCoordinates) => {
    if (!isWithinBarcelona(selected)) {
      activeRequest.current?.abort();
      activeRequest.current = null;
      setIsRequesting(false);
      setCandidate(null);
      setError(OUTSIDE_BARCELONA_MESSAGE);
      setStatus('');
      return;
    }

    const controller = startRequest();
    setCandidate({
      coordinates: selected,
      source: 'reverse',
      addressSuggestion: null,
      locationCandidates: [],
      label: 'Punto seleccionado en el mapa',
    });
    setResults([]);
    try {
      const payload = await reverseGeocode(
        selected.latitude,
        selected.longitude,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (!isNominatimResult(payload)) throw new Error('No se encontró una dirección para este punto.');
      setCandidate({
        coordinates: selected,
        source: 'reverse',
        addressSuggestion: suggestedAddress(payload),
        locationCandidates: suggestedLocations(payload),
        label: payload.display_name,
      });
      setStatus('Esta dirección corresponde al punto elegido. Confírmala para usarla.');
    } catch (requestError) {
      if (!(requestError instanceof Error && requestError.name === 'AbortError')) {
        setError(requestError instanceof Error
          ? requestError.message
          : 'No se pudo encontrar una dirección para este punto.');
      }
    } finally {
      finishRequest(controller);
    }
  };

  const handleAddressChange = (event: ChangeEvent<HTMLInputElement>) => {
    activeRequest.current?.abort();
    activeRequest.current = null;
    setIsRequesting(false);
    onAddressChange(event.target.value);
    if (coordinates) onCoordinatesChange(null);
    setCandidate(null);
    setResults([]);
    setError('');
    setStatus('');
  };

  const confirmCandidate = () => {
    if (!candidate) return;
    if (!isWithinBarcelona(candidate.coordinates)) {
      setCandidate(null);
      setError(OUTSIDE_BARCELONA_MESSAGE);
      setStatus('');
      return;
    }
    if (candidate.source === 'reverse' && candidate.addressSuggestion) {
      onAddressChange(candidate.addressSuggestion);
    }
    onCoordinatesChange(candidate.coordinates);
    onLocationCandidates?.(candidate.locationCandidates);
    setCandidate(null);
    setResults([]);
    setStatus('Ubicación confirmada.');
    setError('');
  };

  const clearCoordinates = () => {
    onCoordinatesChange(null);
    setCandidate(null);
    setStatus('Se ha quitado el pin del anuncio.');
  };

  return (
    <div className="property-address-picker">
      <label htmlFor={inputId}>Dirección</label>
      <div className="property-address-picker__search">
        <input
          id={inputId}
          name="address"
          type="text"
          autoComplete="street-address"
          maxLength={160}
          value={address}
          aria-required="true"
          aria-invalid={Boolean(addressError)}
          aria-describedby={addressDescribedBy}
          onChange={handleAddressChange}
        />
        <button
          type="button"
          className="property-address-picker__search-button"
          onClick={() => void search()}
          disabled={isRequesting || address.trim().length < 5}
        >
          {isRequesting ? 'Buscando…' : 'Buscar dirección'}
        </button>
      </div>
      <p className="property-address-picker__privacy">
        Al buscar una dirección o seleccionar un punto, se consulta Nominatim de OpenStreetMap.
      </p>
      {addressError && <p id={addressDescribedBy} className="property-form__error">{addressError}</p>}
      {error && <p className="property-form__error" role="alert">{error}</p>}
      {status && <p className="property-address-picker__status" role="status">{status}</p>}

      {results.length > 0 && (
        <ul className="property-address-picker__results" aria-label="Direcciones encontradas">
          {results.map((result) => (
            <li key={`${result.lat},${result.lon},${result.display_name}`}>
              <button
                type="button"
                onClick={() => selectSearchResult(result)}
              >
                {result.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div
        className="property-address-picker__map"
        role="region"
        aria-label="Selecciona la ubicación del inmueble"
      >
        <MapContainer
          center={INITIAL_CENTER}
          zoom={10}
          minZoom={10}
          maxZoom={19}
          scrollWheelZoom
          className="property-address-picker__leaflet"
        >
          <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
          <Polygon
            positions={BARCELONA_MUNICIPALITY_BOUNDARY}
            pathOptions={{
              color: '#147b55',
              fillColor: '#62bd8b',
              fillOpacity: 0.18,
              opacity: 0.85,
              weight: 2,
            }}
            interactive={false}
          />
          <MapController point={point} />
          <MapClickHandler onPointSelected={(selected) => void selectMapPoint(selected)} />
          {point && (
            <Marker
              position={[point.latitude, point.longitude]}
              icon={candidateIcon}
              draggable
              eventHandlers={{
                dragend: (event: DragEndEvent) => {
                  const position = event.target.getLatLng();
                  void selectMapPoint({
                    latitude: position.lat,
                    longitude: position.lng,
                  });
                },
              }}
            />
          )}
        </MapContainer>
      </div>
      <div className="property-address-picker__map-legend" role="note">
        <span className="property-address-picker__map-legend-swatch" aria-hidden="true" />
        <span>Zona permitida: municipio de Barcelona. El pin debe quedar dentro del área resaltada.</span>
      </div>
      <p className="property-address-picker__map-help">
        Busca la dirección o haz clic en el mapa para colocar el pin. También puedes arrastrarlo.
      </p>
      <p className="property-address-picker__attribution">
        Mapa y límite municipal: <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>
      </p>

      {candidate && (
        <div className="property-address-picker__confirmation">
          <p>
            {candidate.source === 'reverse' && candidate.addressSuggestion
              ? `Dirección sugerida: ${candidate.addressSuggestion}`
              : `Ubicación propuesta: ${candidate.label}`}
          </p>
          <button type="button" onClick={confirmCandidate}>
            {candidate.source === 'reverse' && candidate.addressSuggestion
              ? 'Confirmar dirección y pin'
              : 'Confirmar pin'}
          </button>
        </div>
      )}
      {!candidate && coordinates && (
        <div className="property-address-picker__confirmed">
          <span>Pin confirmado</span>
          <button type="button" onClick={clearCoordinates}>Quitar pin</button>
        </div>
      )}
    </div>
  );
}

export default PropertyAddressPinPicker;
