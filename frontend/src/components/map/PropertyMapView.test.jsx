import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PropertyMapView from './PropertyMapView';

const mapState = vi.hoisted(() => ({
  moveEndHandler: null,
  initialCenter: null,
  initialZoom: null,
  map: {
    getBounds: vi.fn(() => ({
      getWest: () => 2,
      getSouth: () => 41.3,
      getEast: () => 2.3,
      getNorth: () => 41.5,
    })),
    getZoom: vi.fn(() => 12),
    on: vi.fn((_event, handler) => {
      mapState.moveEndHandler = handler;
    }),
    off: vi.fn(),
    flyTo: vi.fn(),
  },
}));

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children, center, zoom }) => {
    mapState.initialCenter = center;
    mapState.initialZoom = zoom;
    return <div data-testid="leaflet-map">{children}</div>;
  },
  Marker: ({ eventHandlers }) => (
    <button type="button" aria-label="Map marker" onClick={eventHandlers?.click} />
  ),
  TileLayer: () => null,
  useMap: () => mapState.map,
}));

function pin(id, longitude = 2.1734, latitude = 41.3851) {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [longitude, latitude] },
    properties: {
      id,
      price: 320000,
      title: `Piso ${id}`,
      thumbnail_url: null,
    },
  };
}

function mapResponse(features) {
  return {
    ok: true,
    json: async () => ({ type: 'FeatureCollection', features }),
  };
}

beforeEach(() => {
  mapState.moveEndHandler = null;
  mapState.initialCenter = null;
  mapState.initialZoom = null;
  mapState.map.getBounds.mockClear();
  mapState.map.getZoom.mockClear();
  mapState.map.on.mockClear();
  mapState.map.off.mockClear();
  mapState.map.flyTo.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('PropertyMapView', () => {
  it('initializes the map and requests GeoJSON pins for the visible bounds', async () => {
    const fetchMock = vi.fn().mockResolvedValue(mapResponse([pin(1)]));
    vi.stubGlobal('fetch', fetchMock);

    render(<PropertyMapView />);

    expect(screen.getByRole('region', { name: 'Mapa de inmuebles' })).toBeInTheDocument();
    expect(mapState.initialCenter).toEqual([41.3874, 2.1686]);
    expect(mapState.initialZoom).toBe(12.5);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const requestUrl = new URL(fetchMock.mock.calls[0][0], 'http://localhost');
    expect(requestUrl.pathname).toBe('/api/v1/properties/map-pins');
    expect(Object.fromEntries(requestUrl.searchParams)).toEqual({
      min_lng: '2',
      min_lat: '41.3',
      max_lng: '2.3',
      max_lat: '41.5',
      zoom: '12',
    });
    expect(await screen.findByRole('button', { name: 'Map marker' })).toBeInTheDocument();
  });

  it('passes active search filters and the selected location to the pins request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(mapResponse([]));
    vi.stubGlobal('fetch', fetchMock);

    const { rerender } = render(
      <PropertyMapView
        locationId="17"
        filterQuery="operation_type=rent&property_types=flat&property_types=house&min_price=800"
      />,
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const requestUrl = new URL(fetchMock.mock.calls[0][0], 'http://localhost');
    expect(requestUrl.searchParams.get('location_id')).toBe('17');
    expect(requestUrl.searchParams.get('operation_type')).toBe('rent');
    expect(requestUrl.searchParams.getAll('property_types')).toEqual(['flat', 'house']);
    expect(requestUrl.searchParams.get('min_price')).toBe('800');

    rerender(
      <PropertyMapView
        locationId="17"
        filterQuery="operation_type=sale&property_types=flat&max_price=500000"
      />,
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const updatedRequestUrl = new URL(fetchMock.mock.calls[1][0], 'http://localhost');
    expect(updatedRequestUrl.searchParams.get('operation_type')).toBe('sale');
    expect(updatedRequestUrl.searchParams.get('max_price')).toBe('500000');
  });

  it('zooms to the expansion level when a cluster marker is clicked', async () => {
    const fetchMock = vi.fn().mockResolvedValue(mapResponse([pin(1), pin(2)]));
    vi.stubGlobal('fetch', fetchMock);

    render(<PropertyMapView />);
    const marker = await screen.findByRole('button', { name: 'Map marker' });

    fireEvent.click(marker);

    expect(mapState.map.flyTo).toHaveBeenCalledOnce();
    const [center, zoom, options] = mapState.map.flyTo.mock.calls[0];
    expect(center[0]).toBeCloseTo(41.3851, 4);
    expect(center[1]).toBeCloseTo(2.1734, 4);
    expect(zoom).toBeGreaterThan(12);
    expect(options).toEqual({ duration: 0.5 });
  });

  it('clusters more than 500 points into a single interactive marker', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      mapResponse(Array.from({ length: 600 }, (_, index) => pin(index + 1))),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(<PropertyMapView />);

    const marker = await screen.findByRole('button', { name: 'Map marker' });
    expect(screen.getAllByRole('button', { name: 'Map marker' })).toHaveLength(1);
    fireEvent.click(marker);
    expect(mapState.map.flyTo).toHaveBeenCalledOnce();
  });

  it('requests fresh pins when the map finishes moving', async () => {
    const fetchMock = vi.fn().mockResolvedValue(mapResponse([]));
    vi.stubGlobal('fetch', fetchMock);

    render(<PropertyMapView />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    mapState.map.getBounds.mockReturnValueOnce({
      getWest: () => 2.1,
      getSouth: () => 41.31,
      getEast: () => 2.31,
      getNorth: () => 41.51,
    });

    mapState.moveEndHandler();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const requestUrl = new URL(fetchMock.mock.calls[1][0], 'http://localhost');
    expect(requestUrl.searchParams.get('min_lng')).toBe('2.1');
    expect(requestUrl.searchParams.get('max_lat')).toBe('41.51');
  });

  it('shows an explicit error when the map pins endpoint fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));

    render(<PropertyMapView />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudieron cargar los inmuebles del mapa.',
    );
  });

  it('rejects malformed GeoJSON instead of rendering incomplete pins', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(mapResponse([{ properties: {} }])));

    render(<PropertyMapView />);

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Map marker' })).not.toBeInTheDocument();
  });
});
