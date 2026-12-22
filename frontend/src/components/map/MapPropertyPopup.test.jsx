import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MapPropertyPopup from './MapPropertyPopup';

const summary = {
  id: 17,
  title: 'Ático en Gràcia',
  price: 420000,
  currency: 'EUR',
  surface_m2: 110,
  rooms: 3,
  bathrooms: 2,
  thumbnail_url: 'https://example.com/atico.jpg',
  is_active: true,
};

function renderPopup(props = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <div data-testid="map" onClick={() => {}}>
        <MapPropertyPopup
          propertyId="17"
          title="Pin title"
          price={420000}
          thumbnailUrl={null}
          isAuthenticated={false}
          onClose={vi.fn()}
          {...props}
        />
      </div>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('MapPropertyPopup', () => {
  it('fetches the summary on mount and replaces its skeleton with property details', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => summary,
    });
    vi.stubGlobal('fetch', fetchMock);

    renderPopup();

    expect(document.querySelector('.map-property-popup__skeleton--image')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/properties/17/summary',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(await screen.findByRole('heading', { name: 'Ático en Gràcia' })).toBeInTheDocument();
    expect(screen.getByText('3 hab.')).toBeInTheDocument();
    expect(screen.getByText('2 baños')).toBeInTheDocument();
    expect(screen.getByText('110 m²')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver inmueble' })).toHaveAttribute('href', '/inmueble/17');
  });

  it('reports a summary failure and keeps the detail link usable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));

    renderPopup();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo cargar el resumen del inmueble.',
    );
    expect(screen.getByRole('heading', { name: 'Pin title' })).toBeInTheDocument();
    expect(document.querySelector('.map-property-popup__skeleton')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver inmueble' })).toBeInTheDocument();
  });

  it('closes the popup without allowing the click to bubble to the map', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => summary,
    }));
    const onClose = vi.fn();
    const mapClick = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <div onClick={mapClick}>
          <MapPropertyPopup
            propertyId="17"
            title="Pin title"
            price={420000}
            thumbnailUrl={null}
            isAuthenticated={false}
            onClose={onClose}
          />
        </div>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Ático en Gràcia' })).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar resumen' }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(mapClick).not.toHaveBeenCalled();
  });
});
