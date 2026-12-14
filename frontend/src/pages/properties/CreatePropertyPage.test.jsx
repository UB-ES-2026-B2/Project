import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../context/AuthContext.tsx';
import { PREVIOUS_PAGE_STORAGE_KEY } from '../../utils/previousPage.ts';
import CreatePropertyPage from './CreatePropertyPage.tsx';

vi.mock('../../components/property/PropertyAddressPinPicker.tsx', () => ({
  default: ({ address, inputId, onAddressChange, onCoordinatesChange, onLocationCandidates }) => (
    <div>
      <label htmlFor={inputId}>Dirección</label>
      <input
        id={inputId}
        value={address}
        onChange={(event) => onAddressChange(event.target.value)}
      />
      <button
        type="button"
        onClick={() => {
          onCoordinatesChange({ latitude: 41.3851, longitude: 2.1734 });
          onLocationCandidates(['Eixample', 'Barcelona']);
        }}
      >
        Confirmar pin de prueba
      </button>
    </div>
  ),
}));

function renderPage(authenticated = false, props = {}) {
  if (authenticated) localStorage.setItem('access_token', 'test-token');
  return render(
    <AuthProvider>
      <CreatePropertyPage {...props} />
    </AuthProvider>,
  );
}

async function fillValidForm(spaceType = 'piso') {
  fireEvent.change(screen.getByLabelText('Operación'), { target: { value: 'venta' } });
  fireEvent.change(screen.getByLabelText('Tipo de espacio'), { target: { value: spaceType } });
  if (spaceType === 'piso' || spaceType === 'casa') {
    fireEvent.change(screen.getByLabelText('Habitaciones'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Baños'), { target: { value: '1' } });
    if (spaceType === 'piso') {
      fireEvent.change(screen.getByLabelText('Planta'), { target: { value: '2' } });
    }
  }
  if (spaceType === 'garaje') {
    fireEvent.change(screen.getByLabelText('Plazas'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Nivel'), { target: { value: 'basement_1' } });
  }
  fireEvent.change(screen.getByLabelText('Precio (€)'), { target: { value: '250000' } });
  fireEvent.change(screen.getByLabelText('Superficie (m²)'), { target: { value: '80' } });
  fireEvent.change(screen.getByLabelText('Dirección'), {
    target: { value: 'Carrer de Mallorca 10' },
  });
  fireEvent.change(screen.getByRole('combobox', { name: 'Buscar por ubicación' }), {
    target: { value: 'Barcelona' },
  });
  fireEvent.click(await screen.findByRole('option', { name: /Barcelona/ }));
  fireEvent.change(screen.getByLabelText('Descripción'), { target: { value: 'Piso luminoso y reformado.' } });
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    if (String(url).startsWith('/api/v1/locations/suggest')) {
      if (new URL(url, window.location.origin).searchParams.get('q') === 'Eixample') {
        return {
          ok: true,
          status: 200,
          json: async () => [{ id: '13', name: 'L’Eixample', type: 'neighborhood' }],
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => [{ id: '12', name: 'Barcelona', type: 'city' }],
      };
    }
    if (url === '/api/auth/me') {
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: 1, email: 'owner@example.com', full_name: 'Propietario' }),
      };
    }
    return { ok: true, status: 201 };
  }));
});

afterEach(() => vi.unstubAllGlobals());

describe('CreatePropertyPage', () => {
  afterEach(() => {
    sessionStorage.removeItem(PREVIOUS_PAGE_STORAGE_KEY);
    vi.useRealTimers();
  });

  it('requires an authenticated user to publish', () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Inicia sesión para publicar' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Iniciar sesión' })).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ href: expect.stringMatching(/\/login$/) }),
      ]),
    );
  });

  it('blocks invalid prices and updates validation as the form changes', () => {
    renderPage(true);

    const submit = screen.getByRole('button', { name: 'Publicar anuncio' });
    expect(submit).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Precio (€)'), { target: { value: '-1' } });
    expect(screen.getByText('Introduce un precio mayor que cero.')).toBeInTheDocument();
    expect(submit).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Precio (€)'), { target: { value: '250000' } });
    expect(screen.queryByText('Introduce un precio mayor que cero.')).not.toBeInTheDocument();
  });

  it('previews the local form data with the shared property card', async () => {
    renderPage(true);
    await fillValidForm();

    fireEvent.click(screen.getByRole('tab', { name: 'Modo Vista Previa' }));

    expect(screen.getByRole('heading', { name: 'Piso en venta' })).toBeInTheDocument();
    expect(screen.getByText('250.000 €')).toBeInTheDocument();
    expect(screen.getByText('Piso luminoso y reformado.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Añadir a favoritos' })).not.toBeInTheDocument();
  });

  it('posts the valid form through the authenticated API client using the backend contract', async () => {
    renderPage(true);
    await fillValidForm();

    fireEvent.click(screen.getByRole('button', { name: 'Publicar anuncio' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Tu anuncio se ha publicado correctamente.',
    );
    await waitFor(() => {
      const request = fetch.mock.calls.find(([url]) => url === '/api/v1/properties');
      expect(request).toBeDefined();
      expect(request[1].method).toBe('POST');
      expect(request[1].headers.get('Authorization')).toBe('Bearer test-token');
      expect(JSON.parse(request[1].body)).toEqual({
        title: 'Piso en venta',
        location_id: 12,
        operation_type: 'sale',
        property_type: 'flat',
        description: 'Piso luminoso y reformado.',
        address: 'Carrer de Mallorca 10',
        price: 250000,
        bedrooms: 2,
        bathrooms: 1,
        floor: '2',
        area: 80,
        image_url: null,
        latitude: null,
        longitude: null,
      });
    });
  });

  it('sends confirmed pin coordinates with the new property', async () => {
    renderPage(true);
    await fillValidForm();

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar pin de prueba' }));
    await screen.findByText('Ubicación seleccionada automáticamente: L’Eixample.');
    fireEvent.click(screen.getByRole('button', { name: 'Publicar anuncio' }));

    await waitFor(() => {
      const request = fetch.mock.calls.find(([url]) => url === '/api/v1/properties');
      expect(JSON.parse(request[1].body)).toMatchObject({
        address: 'Carrer de Mallorca 10',
        latitude: 41.3851,
        longitude: 2.1734,
      });
    });
  });

  it('fills the canonical location from the confirmed pin locality', async () => {
    renderPage(true);

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar pin de prueba' }));

    expect(await screen.findByText('Ubicación seleccionada automáticamente: L’Eixample.'))
      .toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Buscar por ubicación' }))
      .toHaveValue('L’Eixample');
  });

  it('keeps location selection manual when the pin has no known locality', async () => {
    fetch.mockImplementation(async (url) => {
      if (String(url).startsWith('/api/v1/locations/suggest')) {
        return { ok: true, status: 200, json: async () => [] };
      }
      if (url === '/api/auth/me') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ id: 1, email: 'owner@example.com', full_name: 'Propietario' }),
        };
      }
      return { ok: true, status: 201 };
    });
    renderPage(true);

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar pin de prueba' }));

    expect(await screen.findByText(
      'No encontramos una ubicación conocida para este pin. Selecciónala manualmente.',
    )).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Buscar por ubicación' })).toHaveValue('');
  });

  it('does not overwrite manual location typing with a delayed pin lookup', async () => {
    let resolveSuggestion;
    fetch.mockImplementation((url) => {
      if (String(url).startsWith('/api/v1/locations/suggest')) {
        return new Promise((resolve) => {
          resolveSuggestion = resolve;
        });
      }
      if (url === '/api/auth/me') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ id: 1, email: 'owner@example.com', full_name: 'Propietario' }),
        });
      }
      return Promise.resolve({ ok: true, status: 201 });
    });
    renderPage(true);

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar pin de prueba' }));
    const locationInput = screen.getByRole('combobox', { name: 'Buscar por ubicación' });
    fireEvent.change(locationInput, { target: { value: 'Badalona' } });

    await act(async () => {
      resolveSuggestion({
        ok: true,
        status: 200,
        json: async () => [{ id: '13', name: 'L’Eixample', type: 'neighborhood' }],
      });
    });

    expect(locationInput).toHaveValue('Badalona');
    expect(screen.queryByText(/Ubicación seleccionada automáticamente/)).not.toBeInTheDocument();
  });

  it('shows only garage attributes and sends no residential fields', async () => {
    renderPage(true);
    await fillValidForm();
    fireEvent.change(screen.getByLabelText('Tipo de espacio'), { target: { value: 'garaje' } });
    fireEvent.change(screen.getByLabelText('Plazas'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Nivel'), { target: { value: 'basement_1' } });

    expect(screen.queryByLabelText('Habitaciones')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Planta')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Publicar anuncio' }));

    await waitFor(() => {
      const request = fetch.mock.calls.find(([url]) => url === '/api/v1/properties');
      expect(JSON.parse(request[1].body)).toEqual({
        title: 'Garaje en venta',
        location_id: 12,
        operation_type: 'sale',
        property_type: 'garage',
        description: 'Piso luminoso y reformado.',
        address: 'Carrer de Mallorca 10',
        price: 250000,
        parking_spaces: 2,
        garage_level: 'basement_1',
        area: 80,
        image_url: null,
        latitude: null,
        longitude: null,
      });
    });
  });

  it('allows an office without bathrooms and omits the optional field', async () => {
    renderPage(true);
    await fillValidForm('oficina');

    expect(screen.getByLabelText('Baños (opcional)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Publicar anuncio' }));

    await waitFor(() => {
      const request = fetch.mock.calls.find(([url]) => url === '/api/v1/properties');
      const payload = JSON.parse(request[1].body);
      expect(payload.property_type).toBe('office');
      expect(payload).not.toHaveProperty('bedrooms');
      expect(payload).not.toHaveProperty('bathrooms');
    });
  });

  it('offers the photo manager for the new listing once it is published', async () => {
    fetch.mockImplementation(async (url) => {
      if (String(url).startsWith('/api/v1/locations/suggest')) {
        return { ok: true, status: 200, json: async () => [{ id: '12', name: 'Barcelona', type: 'city' }] };
      }
      if (url === '/api/auth/me') {
        return { ok: true, status: 200, json: async () => ({ id: 1, email: 'owner@example.com' }) };
      }
      if (url === '/api/v1/properties/55/images') return { ok: true, status: 200, json: async () => [] };
      if (url === '/api/v1/properties/55/images/upload-url') {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            image: { id: 9, url: '/media/properties/55/9.jpg', position: 0 },
            upload_url: 'https://s3.example.com/9',
            headers: { 'Content-Type': 'image/jpeg' },
          }),
        };
      }
      if (url === 'https://s3.example.com/9') return { ok: true, status: 200 };
      return { ok: true, status: 201, json: async () => ({ id: 55 }) };
    });
    renderPage(true);
    await fillValidForm();
    expect(screen.getByLabelText('Seleccionar fotos del anuncio')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Seleccionar fotos del anuncio'), {
      target: { files: [new File(['foto'], 'salon.jpg', { type: 'image/jpeg' })] },
    });
    expect(screen.getByRole('list', { name: 'Fotos seleccionadas' })).toHaveTextContent('salon.jpg');

    fireEvent.click(screen.getByRole('button', { name: 'Publicar anuncio' }));

    expect(await screen.findByLabelText('Elegir fotos')).toBeInTheDocument();
    expect(await screen.findByAltText('Foto 1')).toHaveAttribute('src', '/media/properties/55/9.jpg');
    await waitFor(() => expect(fetch).toHaveBeenCalledWith('/api/v1/properties/55/images'));
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/properties/55/images/upload-url',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('returns to the page visited before publishing after a successful post', async () => {
    sessionStorage.setItem(PREVIOUS_PAGE_STORAGE_KEY, '/anuncios?sort=price_desc');
    const onNavigate = vi.fn();
    renderPage(true, { onNavigate });
    await fillValidForm();

    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Publicar anuncio' }));

    await vi.waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Tu anuncio se ha publicado correctamente.');
    });
    expect(screen.getByRole('link', { name: 'Volver ahora →' })).toHaveAttribute(
      'href',
      '/anuncios?sort=price_desc',
    );
    expect(onNavigate).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1800);
    expect(onNavigate).toHaveBeenCalledWith('/anuncios?sort=price_desc');
  });
});
