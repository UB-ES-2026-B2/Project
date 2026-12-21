import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PropertyAddressPinPicker from './PropertyAddressPinPicker.tsx';

const mapState = vi.hoisted(() => ({
  handlers: null,
  map: {
    getZoom: vi.fn(() => 12),
    flyTo: vi.fn(),
  },
}));

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }) => <div data-testid="leaflet-map">{children}</div>,
  Marker: ({ eventHandlers }) => (
    <button
      type="button"
      aria-label="Arrastrar el pin"
      onClick={() => eventHandlers.dragend({
        target: { getLatLng: () => ({ lat: 41.4, lng: 2.2 }) },
      })}
    />
  ),
  Polygon: () => <div data-testid="barcelona-boundary" />,
  TileLayer: () => null,
  useMap: () => mapState.map,
  useMapEvents: (handlers) => {
    mapState.handlers = handlers;
  },
}));

const coordinates = { latitude: 41.3851, longitude: 2.1734 };

function renderPicker(props = {}) {
  const onAddressChange = vi.fn();
  const onCoordinatesChange = vi.fn();
  const onLocationCandidates = vi.fn();
  render(
    <PropertyAddressPinPicker
      inputId="property-address"
      address="Carrer de Mallorca 10"
      coordinates={null}
      onAddressChange={onAddressChange}
      onCoordinatesChange={onCoordinatesChange}
      onLocationCandidates={onLocationCandidates}
      {...props}
    />,
  );
  return { onAddressChange, onCoordinatesChange, onLocationCandidates };
}

beforeEach(() => {
  mapState.handlers = null;
  mapState.map.getZoom.mockClear();
  mapState.map.flyTo.mockClear();
});

afterEach(() => vi.unstubAllGlobals());

describe('PropertyAddressPinPicker', () => {
  it('only geocodes a complete address after the user requests it and confirms the proposed pin', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [{
        lat: '41.3851',
        lon: '2.1734',
        display_name: 'Carrer de Mallorca, 10, Barcelona',
        address: { road: 'Carrer de Mallorca', house_number: '10', city: 'Barcelona' },
      }],
    });
    vi.stubGlobal('fetch', fetchMock);
    const { onAddressChange, onCoordinatesChange, onLocationCandidates } = renderPicker();

    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Buscar dirección' }));

    const result = await screen.findByRole('button', {
      name: 'Carrer de Mallorca, 10, Barcelona',
    });
    const requestUrl = new URL(fetchMock.mock.calls[0][0]);
    expect(requestUrl.pathname).toBe('/search');
    expect(requestUrl.searchParams.get('q')).toBe('Carrer de Mallorca 10');
    expect(requestUrl.searchParams.get('limit')).toBe('5');
    fireEvent.click(result);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar pin' }));

    expect(onCoordinatesChange).toHaveBeenCalledWith(coordinates);
    expect(onAddressChange).not.toHaveBeenCalled();
    expect(onLocationCandidates).toHaveBeenCalledWith(['Barcelona']);
  });

  it('suggests a reverse-geocoded address when the user places a pin and confirms both', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        lat: '41.3851',
        lon: '2.1734',
        display_name: 'Carrer de Mallorca, 10, Barcelona, España',
        address: {
          road: 'Carrer de Mallorca',
          house_number: '10',
          neighbourhood: 'L’Eixample',
          city: 'Barcelona',
        },
      }),
    }));
    const { onAddressChange, onCoordinatesChange, onLocationCandidates } = renderPicker();

    act(() => {
      mapState.handlers.click({ latlng: { lat: coordinates.latitude, lng: coordinates.longitude } });
    });

    expect(await screen.findByText('Dirección sugerida: Carrer de Mallorca 10, L’Eixample, Barcelona'))
      .toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar dirección y pin' }));

    expect(onAddressChange).toHaveBeenCalledWith('Carrer de Mallorca 10, L’Eixample, Barcelona');
    expect(onCoordinatesChange).toHaveBeenCalledWith(coordinates);
    expect(onLocationCandidates).toHaveBeenCalledWith(['L’Eixample', 'Barcelona']);
  });

  it('clears confirmed coordinates when the address is edited', () => {
    const { onCoordinatesChange } = renderPicker({ coordinates });

    fireEvent.change(screen.getByLabelText('Dirección'), {
      target: { value: 'Carrer Nou 25' },
    });

    expect(onCoordinatesChange).toHaveBeenCalledWith(null);
  });

  it('highlights Barcelona and rejects points outside the municipality', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { onCoordinatesChange } = renderPicker();

    expect(screen.getByTestId('barcelona-boundary')).toBeInTheDocument();
    expect(screen.getByText(/Zona permitida: municipio de Barcelona/)).toBeInTheDocument();

    act(() => {
      mapState.handlers.click({ latlng: { lat: 41.5, lng: 2.1686 } });
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'El pin solo se puede colocar dentro del municipio de Barcelona.',
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onCoordinatesChange).not.toHaveBeenCalled();
  });

  it('does not offer forward-geocoded addresses outside Barcelona', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [{
        lat: '41.5',
        lon: '2.1686',
        display_name: 'Badalona, Barcelona',
        address: { city: 'Badalona' },
      }],
    }));
    renderPicker({ address: 'Carrer Nou 25' });

    fireEvent.click(screen.getByRole('button', { name: 'Buscar dirección' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'El pin solo se puede colocar dentro del municipio de Barcelona.',
    );
    expect(screen.queryByRole('button', { name: 'Badalona, Barcelona' })).not.toBeInTheDocument();
  });
});
