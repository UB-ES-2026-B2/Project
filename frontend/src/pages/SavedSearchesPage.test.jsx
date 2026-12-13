import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import SavedSearchesPage from './SavedSearchesPage';

const mockApiFetch = vi.fn();

vi.mock('../api/client', () => ({
  apiFetch: (...args) => mockApiFetch(...args),
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: { id: 1, email: 'ana@example.com', full_name: 'Ana' },
    logout: vi.fn(),
  }),
}));

const SAMPLE_SEARCHES = [
  {
    id: 10,
    name: 'Pisos en Gràcia',
    filters: {
      location_id: 3,
      location: 'gracia',
      operation_type: 'rent',
      property_types: ['flat'],
      max_price: 1500,
      min_rooms: 2,
      sort: 'price_asc',
    },
    notifications_enabled: true,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
  },
];

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <SavedSearchesPage />
    </QueryClientProvider>,
  );
}

describe('SavedSearchesPage', () => {
  beforeEach(() => {
    mockApiFetch.mockReset();
  });

  it('lista las búsquedas guardadas y enlaza al catálogo con los filtros restaurados', async () => {
    mockApiFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ items: SAMPLE_SEARCHES }),
    });

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Pisos en Gràcia' })).toBeInTheDocument();
    expect(screen.getByText(/Gracia · Alquiler · Piso · hasta 1500 € · 2\+ hab\. · Precio: de menor a mayor/i)).toBeInTheDocument();

    const viewLink = screen.getByRole('link', { name: 'Ver resultados' });
    expect(viewLink).toHaveAttribute(
      'href',
      '/anuncios?location=gracia&operation_type=rent&property_types=flat&max_price=1500&min_rooms=2&sort=price_asc#destacados',
    );
  });

  it('muestra estado vacío cuando no hay búsquedas guardadas', async () => {
    mockApiFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ items: [] }),
    });

    renderPage();

    expect(await screen.findByText('Todavía no tienes búsquedas guardadas')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explorar anuncios' })).toHaveAttribute('href', '/anuncios#destacados');
  });

  it('conmuta los avisos vía PATCH y revierte si falla la API', async () => {
    const user = userEvent.setup();
    let currentItems = [...SAMPLE_SEARCHES];
    let patchShouldFail = false;

    mockApiFetch.mockImplementation(async (url, options = {}) => {
      if (!options.method || options.method === 'GET') {
        return { ok: true, json: async () => ({ items: currentItems }) };
      }
      if (url === '/api/v1/saved-searches/10' && options.method === 'PATCH') {
        if (patchShouldFail) {
          return { ok: false, status: 500, json: async () => ({ detail: 'Error' }) };
        }
        const body = JSON.parse(options.body);
        currentItems = [{ ...currentItems[0], notifications_enabled: body.notifications_enabled }];
        return { ok: true, json: async () => currentItems[0] };
      }
      return { ok: false, status: 404 };
    });

    renderPage();

    const toggle = await screen.findByRole('switch', { name: 'Avisos para Pisos en Gràcia' });
    expect(toggle).toBeChecked();

    await user.click(toggle);

    await waitFor(() => {
      expect(mockApiFetch).toHaveBeenCalledWith(
        '/api/v1/saved-searches/10',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ notifications_enabled: false }),
        }),
      );
    });
    expect(toggle).not.toBeChecked();

    patchShouldFail = true;
    await user.click(toggle);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo actualizar el estado de los avisos. Inténtalo de nuevo.',
    );
    await waitFor(() => {
      expect(screen.getByRole('switch', { name: 'Avisos para Pisos en Gràcia' })).not.toBeChecked();
    });
  });

  it('elimina una búsqueda guardada vía DELETE', async () => {
    const user = userEvent.setup();
    let currentItems = [...SAMPLE_SEARCHES];

    mockApiFetch.mockImplementation(async (url, options = {}) => {
      if (!options.method || options.method === 'GET') {
        return { ok: true, json: async () => ({ items: currentItems }) };
      }
      if (url === '/api/v1/saved-searches/10' && options.method === 'DELETE') {
        currentItems = [];
        return { ok: true, status: 204 };
      }
      return { ok: false, status: 404 };
    });

    renderPage();

    const deleteButton = await screen.findByRole('button', { name: 'Eliminar Pisos en Gràcia' });
    await user.click(deleteButton);

    await waitFor(() => {
      expect(mockApiFetch).toHaveBeenCalledWith('/api/v1/saved-searches/10', { method: 'DELETE' });
    });
    expect(await screen.findByText('Todavía no tienes búsquedas guardadas')).toBeInTheDocument();
  });
});
