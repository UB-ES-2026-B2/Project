import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EditPropertyModal, { validateEdit } from './EditPropertyModal.tsx';

const property = {
  id: 3,
  title: 'Casa con jardín',
  location: 'Sant Cugat',
  price: 500000,
  previous_price: null,
  property_type: 'house',
  bedrooms: 4,
  bathrooms: 2,
  floor: null,
  parking_spaces: null,
  garage_level: null,
  area: 200,
  image_url: null,
  is_active: true,
};

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (url) => (
    String(url).endsWith('/images')
      ? { ok: true, status: 200, json: async () => [] }
      : { ok: false, status: 500, json: async () => ({}) }
  )));
});
afterEach(() => vi.unstubAllGlobals());

describe('validateEdit', () => {
  it('accepts valid values and rejects the wrong ones', () => {
    const valid = {
      title: 'Casa con jardín',
      price: '1',
      area: '10',
      bedrooms: '0',
      bathrooms: '50',
      floor: '',
      parkingSpaces: '',
      garageLevel: '',
    };
    expect(validateEdit(valid)).toEqual({});
    expect(Object.keys(validateEdit({ title: 'abc', price: '-1', area: '1.5', bedrooms: '51', bathrooms: 'x' })))
      .toEqual(['title', 'price', 'area', 'bedrooms', 'bathrooms']);
  });

  it('requires a valid floor for flats and garage attributes for garages', () => {
    const validBase = {
      title: 'Piso reformado',
      price: '100000',
      area: '80',
      bedrooms: '2',
      bathrooms: '1',
      floor: '',
      parkingSpaces: '',
      garageLevel: '',
    };

    expect(validateEdit(validBase, 'flat')).toHaveProperty('floor');
    expect(validateEdit(validBase, 'garage')).toMatchObject({
      parkingSpaces: expect.any(String),
      garageLevel: expect.any(String),
    });
  });
});

describe('EditPropertyModal', () => {
  it('starts with the listing data and blocks invalid changes', () => {
    render(<EditPropertyModal property={property} onClose={vi.fn()} onSaved={vi.fn()} />);

    expect(screen.getByLabelText('Título')).toHaveValue('Casa con jardín');
    fireEvent.change(screen.getByLabelText('Superficie (m²)'), { target: { value: '0' } });

    expect(screen.getByText('Introduce una superficie entera mayor que cero.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
  });

  it('does not show room fields for a garage with null residential attributes', () => {
    render(
      <EditPropertyModal
        property={{
          ...property,
          property_type: 'garage',
          bedrooms: null,
          bathrooms: null,
          parking_spaces: 2,
          garage_level: 'street',
        }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(screen.queryByLabelText('Habitaciones')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Baños')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeEnabled();
  });

  it('saves the updated flat floor', async () => {
    const onSaved = vi.fn();
    const fetchMock = vi.fn(async (url, options) => {
      if (String(url).endsWith('/images')) {
        return { ok: true, status: 200, json: async () => [] };
      }
      const body = JSON.parse(options.body);
      return { ok: true, status: 200, json: async () => ({ ...property, ...body }) };
    });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <EditPropertyModal
        property={{ ...property, property_type: 'flat', floor: '2' }}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );

    fireEvent.change(screen.getByLabelText('Planta'), { target: { value: 'attic' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const patchCall = fetchMock.mock.calls.find(([, options]) => options?.method === 'PATCH');
    expect(JSON.parse(patchCall[1].body)).toMatchObject({
      bedrooms: 4,
      bathrooms: 2,
      floor: 'attic',
    });
  });

  it('saves the updated garage spaces and level', async () => {
    const onSaved = vi.fn();
    const fetchMock = vi.fn(async (url, options) => {
      if (String(url).endsWith('/images')) {
        return { ok: true, status: 200, json: async () => [] };
      }
      const body = JSON.parse(options.body);
      return { ok: true, status: 200, json: async () => ({ ...property, ...body }) };
    });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <EditPropertyModal
        property={{
          ...property,
          property_type: 'garage',
          bedrooms: null,
          bathrooms: null,
          parking_spaces: 2,
          garage_level: 'street',
        }}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );

    fireEvent.change(screen.getByLabelText('Plazas'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Nivel'), { target: { value: 'basement_1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const patchCall = fetchMock.mock.calls.find(([, options]) => options?.method === 'PATCH');
    expect(JSON.parse(patchCall[1].body)).toMatchObject({
      parking_spaces: 3,
      garage_level: 'basement_1',
    });
  });

  it('clears optional bathroom count for an office when left blank', async () => {
    const onSaved = vi.fn();
    const fetchMock = vi.fn(async (url, options) => {
      if (String(url).endsWith('/images')) {
        return { ok: true, status: 200, json: async () => [] };
      }
      const body = JSON.parse(options.body);
      return { ok: true, status: 200, json: async () => ({ ...property, ...body }) };
    });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <EditPropertyModal
        property={{ ...property, property_type: 'office', bedrooms: null, bathrooms: 2 }}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );

    fireEvent.change(screen.getByLabelText('Baños (opcional)'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const patchCall = fetchMock.mock.calls.find(([, options]) => options?.method === 'PATCH');
    expect(JSON.parse(patchCall[1].body)).toHaveProperty('bathrooms', null);
  });

  it('shows an error when saving fails and closes with Escape', async () => {
    const onClose = vi.fn();
    render(<EditPropertyModal property={property} onClose={onClose} onSaved={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron guardar los cambios');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});
