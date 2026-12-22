import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import useProperties from '../../components/catalog/useProperties.js';
import { AuthProvider } from '../context/AuthContext';
import CatalogPage from './CatalogPage';

vi.mock('../../components/catalog/useProperties.js', () => ({
  default: vi.fn(),
}));

vi.mock('../components/map/PropertyMapView', () => ({
  default: ({ locationId, filterQuery, onRequireAuth }) => (
    <div
      role="region"
      aria-label="Mapa de inmuebles"
      data-location-id={locationId ?? ''}
      data-filter-query={filterQuery}
    >
      <button type="button" onClick={onRequireAuth}>Pedir acceso desde el mapa</button>
    </div>
  ),
}));

function renderCatalog() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CatalogPage />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  window.history.replaceState(null, '', '/');
  sessionStorage.clear();
  localStorage.removeItem('access_token');
});

describe('CatalogPage', () => {
  it('reads URL filters and sort order and passes them to useProperties', () => {
    window.history.replaceState(
      null,
      '',
      '/anuncios?operation_type=rent&property_types=flat&min_price=800&sort=price_asc',
    );
    useProperties.mockReturnValue({ properties: [], isLoading: false });

    const { container } = renderCatalog();

    expect(screen.getByRole('heading', { name: 'Anuncios destacados' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Mapa de inmuebles' })).toBeInTheDocument();
    expect(container.querySelector('.catalog-filterbar')).toBeInTheDocument();
    expect(container.querySelector('.catalog-results')).toBeInTheDocument();
    expect(container.querySelector('.catalog-map-pane')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Mapa de inmuebles' })).toHaveAttribute(
      'data-filter-query',
      'operation_type=rent&property_types=flat&min_price=800',
    );
    expect(screen.getByRole('button', { name: 'Precio y tamaño (1)' })).toBeInTheDocument();
    expect(screen.getByLabelText('Ordenar por')).toHaveValue('price_asc');
    expect(useProperties).toHaveBeenLastCalledWith(
      null,
      'rent',
      ['flat'],
      { sort: 'price_asc', min_price: '800' },
    );
  });

  it('opens the auth modal when saving a favorite while signed out', () => {
    useProperties.mockReturnValue({
      properties: [{
        id: 'prop-1',
        title: 'Ático en Gràcia',
        location: 'Gràcia, Barcelona',
        price: 320000,
        bedrooms: 2,
        bathrooms: 1,
        area: 80,
        images: [],
      }],
      isLoading: false,
    });

    renderCatalog();

    fireEvent.click(screen.getByRole('button', { name: 'Añadir a favoritos' }));

    expect(JSON.parse(sessionStorage.getItem('pendingFavorite') ?? 'null')).toEqual({
      pendingFavoriteId: 'prop-1',
    });
    expect(screen.getByRole('dialog')).toHaveTextContent('Inicia sesión para guardar favoritos');
  });

  it('connects the map favorite action to the catalog authentication modal', () => {
    useProperties.mockReturnValue({ properties: [], isLoading: false });

    renderCatalog();
    fireEvent.click(screen.getByRole('button', { name: 'Pedir acceso desde el mapa' }));

    expect(screen.getByRole('dialog')).toHaveTextContent('Inicia sesión para guardar favoritos');
  });

  it('opens AuthModal for search saving when signed out and SaveSearchModal when signed in', () => {
    useProperties.mockReturnValue({ properties: [], isLoading: false });

    const { unmount } = renderCatalog();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar búsqueda' }));
    const authDialog = screen.getByRole('dialog');
    expect(authDialog).toHaveTextContent('Inicia sesión para guardar búsquedas');
    unmount();

    localStorage.setItem('access_token', 'test-token');
    window.history.replaceState(null, '', '/anuncios?operation_type=rent');
    renderCatalog();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar búsqueda' }));
    const saveDialog = screen.getByRole('dialog', { name: 'Guardar búsqueda' });
    expect(saveDialog).toHaveTextContent(/Alquiler/i);
  });
});
