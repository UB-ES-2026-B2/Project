import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import SaveSearchModal from './SaveSearchModal';

const mockApiFetch = vi.fn();

vi.mock('../../api/client', () => ({
  apiFetch: (...args) => mockApiFetch(...args),
}));

function renderModal(props = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const onClose = props.onClose ?? vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <SaveSearchModal onClose={onClose} {...props} />
    </QueryClientProvider>,
  );
  return { onClose, queryClient };
}

describe('SaveSearchModal', () => {
  beforeEach(() => {
    mockApiFetch.mockReset();
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('muestra un resumen legible de los filtros activos', () => {
    window.history.replaceState(
      null,
      '',
      '/?location=gracia&operation_type=rent&property_types=flat&max_price=1500&min_rooms=2',
    );
    renderModal({ activeLocation: { id: 12, name: 'Gràcia' } });

    expect(screen.getByRole('dialog', { name: 'Guardar búsqueda' })).toBeInTheDocument();
    expect(screen.getByText(/Gràcia · Alquiler · Piso · hasta 1500 € · 2\+ hab\./i)).toBeInTheDocument();
  });

  it('valida el nombre vacío o superior a 80 caracteres antes de enviar', async () => {
    const user = userEvent.setup();
    renderModal();

    const submit = screen.getByRole('button', { name: 'Guardar' });
    const input = screen.getByLabelText('Nombre de la búsqueda');
    expect(submit).toBeDisabled();

    await user.type(input, '   ');
    expect(screen.getByRole('alert')).toHaveTextContent('Introduce un nombre para guardar la búsqueda.');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(submit).toBeDisabled();

    await user.clear(input);
    await user.type(input, 'a'.repeat(81));
    expect(screen.getByRole('alert')).toHaveTextContent('El nombre no puede superar los 80 caracteres.');
    expect(submit).toBeDisabled();
    expect(mockApiFetch).not.toHaveBeenCalled();
  });

  it('envía el contrato exacto al backend y muestra confirmación con enlace al panel', async () => {
    const user = userEvent.setup();
    window.history.replaceState(
      null,
      '',
      '/?operation_type=rent&property_types=flat&property_types=house&min_price=900&max_price=1500&min_rooms=2&min_surface=65&sort=price_asc',
    );
    mockApiFetch.mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ id: 42 }),
    });

    renderModal({ activeLocation: { id: 7, name: 'Eixample' } });

    await user.type(screen.getByLabelText('Nombre de la búsqueda'), '  Pisos en Eixample  ');
    const toggle = screen.getByRole('checkbox', { name: /recibir avisos/i });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => {
      expect(mockApiFetch).toHaveBeenCalledWith(
        '/api/v1/saved-searches',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    const payload = JSON.parse(mockApiFetch.mock.calls[0][1].body);
    expect(payload).toEqual({
      name: 'Pisos en Eixample',
      notifications_enabled: false,
      filters: {
        location: 'Eixample',
        location_id: 7,
        operation_type: 'rent',
        property_types: ['flat', 'house'],
        min_price: 900,
        max_price: 1500,
        min_rooms: 2,
        min_surface: 65,
        sort: 'price_asc',
      },
    });

    expect(screen.getByRole('status')).toHaveTextContent('Búsqueda guardada correctamente.');
    expect(screen.getByRole('link', { name: /ver búsquedas guardadas/i })).toHaveAttribute(
      'href',
      '/busquedas-guardadas',
    );
  });

  it('muestra error del servidor si el backend rechaza la petición y cierra con Escape', async () => {
    const user = userEvent.setup();
    mockApiFetch.mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({ detail: 'El límite máximo de búsquedas no es válido.' }),
    });

    const { onClose } = renderModal();
    await user.type(screen.getByLabelText('Nombre de la búsqueda'), 'Mi búsqueda');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('El límite máximo de búsquedas no es válido.');
    });

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
