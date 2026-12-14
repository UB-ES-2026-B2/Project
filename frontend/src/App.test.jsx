import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import useProperties from '../components/catalog/useProperties.js';
import { AuthProvider } from './context/AuthContext.tsx';
import App from './App.jsx';
import { PREVIOUS_PAGE_STORAGE_KEY } from './utils/previousPage.ts';

vi.mock('../components/catalog/useProperties.js', () => ({
  default: vi.fn(),
}));

vi.mock('./components/map/PropertyMapView', () => ({
  default: () => <div role="region" aria-label="Mapa de inmuebles" />,
}));

function renderApp() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('initial screen', () => {
  afterEach(() => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('llar_recent_searches');
    localStorage.removeItem('llar_recent_properties');
    sessionStorage.removeItem(PREVIOUS_PAGE_STORAGE_KEY);
    window.history.replaceState(null, '', '/');
  });

  it('shows the editorial landing sections and 4-part hero search without featured listings on /', () => {
    localStorage.removeItem('access_token');
    useProperties.mockReturnValue({ properties: [], isLoading: false });
    renderApp();

    expect(screen.getByRole('heading', {
      name: 'Encuentra el espacio donde empieza tu próximo capítulo',
    })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tipo de inmueble' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Buscar por ubicación' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Precio y tamaño' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buscar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Explora por tipo de espacio' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tu próximo capítulo empieza en Barcelona' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Cómo funciona' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Donde empieza lo extraordinario' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Anuncios destacados' })).not.toBeInTheDocument();
    expect(screen.queryByRole('search')).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Crear cuenta' })).toHaveLength(2);
    expect(screen.queryByRole('img', { name: 'Sesión iniciada' })).not.toBeInTheDocument();
  });

  it('shows the full-screen personalized landing with activity and newest carousel when signed in', () => {
    localStorage.setItem('access_token', 'test-token');
    useProperties.mockReturnValue({ properties: [], isLoading: false });

    renderApp();

    expect(screen.getByRole('heading', {
      level: 1,
      name: /^(Buenos días|Buenas tardes|Buenas noches), tu cuenta$/,
    })).toBeInTheDocument();
    const exploreLinks = screen.getAllByRole('link', { name: /Explorar anuncios/i });
    expect(exploreLinks).toHaveLength(3);
    exploreLinks.forEach((link) => expect(link).toHaveAttribute('href', '/anuncios'));
    expect(screen.getByRole('heading', { name: 'Vuelve donde lo dejaste' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Novedades en Barcelona' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Donde empieza lo extraordinario' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Favoritos' })).not.toBeInTheDocument();
    expect(screen.queryByText('Anuncios recomendados')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Explora por tipo de espacio' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Cómo funciona' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Buscar por ubicación' })).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Sesión iniciada' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Crear cuenta' })).not.toBeInTheDocument();
  });

  it('shows loading skeletons on /anuncios while properties are loading', () => {
    window.history.replaceState(null, '', '/anuncios');
    useProperties.mockReturnValue({ properties: [], isLoading: true });
    const { container } = renderApp();

    expect(screen.getByRole('heading', { name: 'Anuncios destacados' })).toBeInTheDocument();
    expect(container.querySelectorAll('.property-card--skeleton')).toHaveLength(3);
  });

  it('opens the global auth modal and persists the favorite requested on /anuncios while signed out', () => {
    window.history.replaceState(null, '', '/anuncios');
    sessionStorage.clear();
    useProperties.mockReturnValue({
      properties: [{
        id: 'test-home',
        title: 'Piso de prueba',
        location: 'Barcelona',
        price: 300000,
        bedrooms: 2,
        bathrooms: 1,
        area: 75,
        images: [],
      }],
      isLoading: false,
    });
    renderApp();

    fireEvent.click(screen.getByRole('button', { name: 'Añadir a favoritos' }));

    expect(JSON.parse(sessionStorage.getItem('pendingFavorite'))).toEqual({
      pendingFavoriteId: 'test-home',
    });
    expect(screen.getByRole('dialog')).toHaveTextContent('Inicia sesión para guardar favoritos');
  });

  it('shows the login page on /login', () => {
    useProperties.mockReturnValue({ properties: [], isLoading: false });
    window.history.pushState(null, '', '/login');
    renderApp();

    expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
  });

  it('shows the property publication form on /publicar', () => {
    localStorage.setItem('access_token', 'test-token');
    window.history.pushState(null, '', '/publicar');
    renderApp();

    expect(screen.getByRole('heading', { name: 'Crea tu anuncio' })).toBeInTheDocument();
  });

  it('remembers the last visited page, including its query, before publication', () => {
    window.history.replaceState(null, '', '/anuncios?sort=price_desc');
    useProperties.mockReturnValue({ properties: [], isLoading: false });

    renderApp();

    expect(sessionStorage.getItem(PREVIOUS_PAGE_STORAGE_KEY)).toBe('/anuncios?sort=price_desc');
  });

  it('shows the account menu in the header', () => {
    useProperties.mockReturnValue({ properties: [], isLoading: false });
    renderApp();

    expect(screen.getByRole('navigation', { name: 'Cuenta' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute('href', '/login');
  });

  it('shows the location search in the catalog page /anuncios (US 1.3.2)', () => {
    window.history.replaceState(null, '', '/anuncios');
    useProperties.mockReturnValue({ properties: [], isLoading: false });
    renderApp();

    expect(screen.getByRole('combobox', { name: 'Buscar por ubicación' })).toBeInTheDocument();
    // Sin ubicación elegida, el catálogo se pide sin filtro.
    expect(useProperties).toHaveBeenLastCalledWith(null, null, [], { sort: 'newest' });
    expect(screen.getByRole('heading', { name: 'Aún no hay anuncios disponibles' })).toBeInTheDocument();
  });

  it('passes operation and property type filters to the catalog on /anuncios', () => {
    window.history.replaceState(
      null,
      '',
      '/anuncios?operation_type=rent&property_types=flat&property_types=office',
    );
    useProperties.mockReturnValue({ properties: [], isLoading: false });

    renderApp();

    expect(useProperties).toHaveBeenLastCalledWith(
      null,
      'rent',
      ['flat', 'office'],
      { sort: 'newest' },
    );
  });

  it('passes the numeric filters in the URL to the catalog on /anuncios (US 1.5.2)', () => {
    window.history.replaceState(null, '', '/anuncios?min_price=100000&min_rooms=2');
    useProperties.mockReturnValue({ properties: [], isLoading: false });

    renderApp();

    expect(screen.getByRole('button', { name: 'Precio y tamaño (2)' })).toBeInTheDocument();
    expect(useProperties).toHaveBeenLastCalledWith(null, null, [], {
      sort: 'newest',
      min_price: '100000',
      min_rooms: '2',
    });
  });

  it('passes the chosen order to the catalog on /anuncios (US 1.6)', () => {
    window.history.replaceState(null, '', '/anuncios?sort=price_desc');
    useProperties.mockReturnValue({ properties: [], isLoading: false });

    renderApp();

    expect(screen.getByLabelText('Ordenar por')).toHaveValue('price_desc');
    expect(useProperties).toHaveBeenLastCalledWith(null, null, [], { sort: 'price_desc' });
  });

  it('applies interactive operation and property type filters in /anuncios when signed in', () => {
    localStorage.setItem('access_token', 'test-token');
    window.history.replaceState(null, '', '/anuncios?operation_type=sale&property_types=flat');
    useProperties.mockReturnValue({ properties: [], isLoading: false });

    renderApp();

    expect(screen.getByRole('tab', { name: 'Compra' })).toHaveAttribute('aria-selected', 'true');
    expect(useProperties).toHaveBeenLastCalledWith(null, 'sale', ['flat'], { sort: 'newest' });

    fireEvent.click(screen.getByRole('tab', { name: 'Alquiler' }));

    expect(screen.getByRole('tab', { name: 'Alquiler' })).toHaveAttribute('aria-selected', 'true');
    expect(new URLSearchParams(window.location.search).get('operation_type')).toBe('rent');
    expect(useProperties).toHaveBeenLastCalledWith(null, 'rent', ['flat'], { sort: 'newest' });
  });

  it('protects /busquedas-guardadas when logged out and renders SavedSearchesPage when logged in', () => {
    window.history.pushState(null, '', '/busquedas-guardadas');
    renderApp();
    expect(screen.queryByRole('heading', { name: 'Mis búsquedas guardadas' })).not.toBeInTheDocument();

    localStorage.setItem('access_token', 'test-token');
    window.history.pushState(null, '', '/busquedas-guardadas');
    renderApp();
    expect(screen.getByRole('heading', { name: 'Mis búsquedas guardadas' })).toBeInTheDocument();
  });
});
