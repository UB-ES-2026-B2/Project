import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import useProperties from '../components/catalog/useProperties.js';
import { AuthProvider } from './context/AuthContext.tsx';
import App from './App.jsx';

vi.mock('../components/catalog/useProperties.js', () => ({
  default: vi.fn(),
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
  afterEach(() => localStorage.removeItem('access_token'));

  it('shows the landing page sections without a search form', () => {
    localStorage.removeItem('access_token');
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

    expect(screen.getByRole('heading', {
      name: 'Encuentra el espacio donde empieza tu próximo capítulo',
    })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Anuncios destacados' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Explora por tipo de espacio' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Cómo funciona' })).toBeInTheDocument();
    expect(screen.queryByRole('search')).not.toBeInTheDocument();
    expect(screen.getByText('Piso de prueba')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Crear cuenta' })).toHaveLength(2);
    expect(screen.queryByRole('img', { name: 'Sesión iniciada' })).not.toBeInTheDocument();
  });

  it('shows the personalized home when signed in', () => {
    localStorage.setItem('access_token', 'test-token');
    useProperties.mockReturnValue({ properties: [], isLoading: false });

    renderApp();

    expect(screen.getByRole('heading', { name: 'Hola, tu cuenta' })).toBeInTheDocument();
    expect(screen.getByText('Anuncios recomendados')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Buscar por ubicación' })).toBeInTheDocument();
    expect(screen.queryByText('Tus favoritos')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Sesión iniciada' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Crear cuenta' })).not.toBeInTheDocument();
    localStorage.removeItem('access_token');
  });

  it('shows loading skeletons while properties are loading', () => {
    useProperties.mockReturnValue({ properties: [], isLoading: true });
    const { container } = renderApp();

    expect(container.querySelectorAll('.property-card--skeleton')).toHaveLength(3);
  });

  it('opens the global auth modal and persists the favorite requested while signed out', () => {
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
    window.history.pushState(null, '', '/');
  });

  it('shows the property publication form on /publicar', () => {
    localStorage.setItem('access_token', 'test-token');
    window.history.pushState(null, '', '/publicar');
    renderApp();

    expect(screen.getByRole('heading', { name: 'Crea tu anuncio' })).toBeInTheDocument();

    window.history.pushState(null, '', '/');
    localStorage.removeItem('access_token');
  });

  it('shows the account menu in the header', () => {
    useProperties.mockReturnValue({ properties: [], isLoading: false });
    renderApp();

    expect(screen.getByRole('navigation', { name: 'Cuenta' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute('href', '/login');
  });

  it('shows the location search in the featured listings (US 1.3.2)', () => {
    window.history.replaceState(null, '', '/');
    useProperties.mockReturnValue({ properties: [], isLoading: false });
    renderApp();

    expect(screen.getByRole('combobox', { name: 'Buscar por ubicación' })).toBeInTheDocument();
    // Sin ubicación elegida, el catálogo se pide sin filtro.
    expect(useProperties).toHaveBeenLastCalledWith(null, null, [], { sort: 'newest' });
    expect(screen.getByRole('heading', { name: 'Aún no hay anuncios disponibles' })).toBeInTheDocument();
  });

  it('passes operation and property type filters to the catalog', () => {
    window.history.replaceState(
      null,
      '',
      '/?operation_type=rent&property_types=flat&property_types=office',
    );
    useProperties.mockReturnValue({ properties: [], isLoading: false });

    renderApp();

    expect(useProperties).toHaveBeenLastCalledWith(
      null,
      'rent',
      ['flat', 'office'],
      { sort: 'newest' },
    );
    window.history.replaceState(null, '', '/');
  });

  it('passes the numeric filters in the URL to the catalog (US 1.5.2)', () => {
    window.history.replaceState(null, '', '/?min_price=100000&min_rooms=2');
    useProperties.mockReturnValue({ properties: [], isLoading: false });

    renderApp();

    expect(screen.getByRole('button', { name: 'Precio y tamaño (2)' })).toBeInTheDocument();
    expect(useProperties).toHaveBeenLastCalledWith(null, null, [], {
      sort: 'newest',
      min_price: '100000',
      min_rooms: '2',
    });
    window.history.replaceState(null, '', '/');
  });

  it('passes the chosen order to the catalog (US 1.6)', () => {
    window.history.replaceState(null, '', '/?sort=price_desc');
    useProperties.mockReturnValue({ properties: [], isLoading: false });

    renderApp();

    expect(screen.getByLabelText('Ordenar por')).toHaveValue('price_desc');
    expect(useProperties).toHaveBeenLastCalledWith(null, null, [], { sort: 'price_desc' });
    window.history.replaceState(null, '', '/');
  });

  it('shows and applies operation and property type filters on the personalized home', () => {
    localStorage.setItem('access_token', 'test-token');
    window.history.replaceState(null, '', '/?operation_type=sale&property_types=flat');
    useProperties.mockReturnValue({ properties: [], isLoading: false });

    renderApp();

    expect(screen.getByRole('tab', { name: 'Compra' })).toHaveAttribute('aria-selected', 'true');
    expect(useProperties).toHaveBeenLastCalledWith(null, 'sale', ['flat'], { sort: 'newest' });

    fireEvent.click(screen.getByRole('tab', { name: 'Alquiler' }));

    expect(screen.getByRole('tab', { name: 'Alquiler' })).toHaveAttribute('aria-selected', 'true');
    expect(new URLSearchParams(window.location.search).get('operation_type')).toBe('rent');
    expect(useProperties).toHaveBeenLastCalledWith(null, 'rent', ['flat'], { sort: 'newest' });

    window.history.replaceState(null, '', '/');
  });

  it('opens AuthModal when clicking Guardar búsqueda without a session', () => {
    window.history.replaceState(null, '', '/');
    renderApp();

    fireEvent.click(screen.getByRole('button', { name: 'Guardar búsqueda' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Inicia sesión para guardar búsquedas');
    expect(dialog.querySelector('.auth-modal__register')).toHaveAttribute('href', '/login');
  });

  it('opens SaveSearchModal when clicking Guardar búsqueda with an active session', () => {
    localStorage.setItem('access_token', 'test-token');
    window.history.replaceState(null, '', '/?operation_type=rent');
    renderApp();

    fireEvent.click(screen.getByRole('button', { name: 'Guardar búsqueda' }));
    const dialog = screen.getByRole('dialog', { name: 'Guardar búsqueda' });
    expect(dialog).toHaveTextContent(/Alquiler/i);

    window.history.replaceState(null, '', '/');
  });

  it('protects /busquedas-guardadas when logged out and renders the panel when logged in', () => {
    window.history.pushState(null, '', '/busquedas-guardadas');
    renderApp();
    expect(screen.queryByRole('heading', { name: 'Mis búsquedas guardadas' })).not.toBeInTheDocument();

    localStorage.setItem('access_token', 'test-token');
    window.history.pushState(null, '', '/busquedas-guardadas');
    renderApp();
    expect(screen.getByRole('heading', { name: 'Mis búsquedas guardadas' })).toBeInTheDocument();

    window.history.replaceState(null, '', '/');
  });
});
