import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../context/AuthContext.tsx';
import LeadsPage, { leadsUrl } from './LeadsPage.tsx';

const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const lead = (overrides = {}) => ({
  id: 1,
  property_id: 7,
  property_title: 'Piso en Gràcia',
  sender_name: 'Laura Gómez',
  sender_email: 'laura@example.com',
  sender_phone: '+34612345678',
  message_type: 'visit_request',
  message: 'Hola, me gustaría verlo el sábado.',
  is_read: false,
  created_at: '2026-12-01T10:00:00Z',
  ...overrides,
});

function fakeApi({ items = [lead()], failRead = false, failDelete = false } = {}) {
  const calls = [];
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    const method = init.method ?? 'GET';
    calls.push({ url, method });
    if (url === '/api/auth/me') return json({ id: 1, email: 'owner@example.com' });
    if (url === '/api/v1/properties/mine') {
      return json({ items: [{ id: 7, title: 'Piso en Gràcia' }, { id: 8, title: 'Casa en Sarrià' }] });
    }
    if (url.startsWith('/api/v1/advertiser/leads?')) {
      const params = new URLSearchParams(url.split('?')[1]);
      const filtered = items
        .filter((item) => !params.get('property_id') || String(item.property_id) === params.get('property_id'))
        .filter((item) => params.get('only_unread') !== 'true' || !item.is_read);
      return json({
        items: filtered,
        total: filtered.length,
        page: 1,
        page_size: 50,
        unread_count: filtered.filter((item) => !item.is_read).length,
      });
    }
    if (method === 'DELETE') return failDelete ? json({}, 500) : { ok: true, status: 204 };
    if (method === 'PATCH') return failRead ? json({}, 500) : json({ ...items[0], is_read: true });
    return json({}, 404);
  }));
  return calls;
}

function renderPage() {
  localStorage.setItem('access_token', 'token');
  return render(<AuthProvider><LeadsPage /></AuthProvider>);
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('leadsUrl', () => {
  it('only adds the filters that are set', () => {
    expect(leadsUrl('', false)).toBe('/api/v1/advertiser/leads?page_size=50');
    expect(leadsUrl('7', true)).toBe('/api/v1/advertiser/leads?page_size=50&property_id=7&only_unread=true');
  });
});

describe('LeadsPage', () => {
  it('shows each lead with its listing, contact links and a new badge', async () => {
    fakeApi({ items: [lead(), lead({ id: 2, sender_name: 'Ana', is_read: true })] });
    renderPage();

    const list = await screen.findByRole('list', { name: 'Solicitudes' });
    const [first, second] = within(list).getAllByRole('listitem');
    expect(within(first).getByText('Nueva')).toBeInTheDocument();
    expect(within(second).queryByText('Nueva')).not.toBeInTheDocument();
    expect(within(first).getByRole('link', { name: 'Piso en Gràcia' })).toHaveAttribute('href', '/inmueble/7');
    expect(within(first).getByRole('link', { name: 'laura@example.com' })).toHaveAttribute('href', 'mailto:laura@example.com');
    expect(within(first).getByRole('link', { name: '+34612345678' })).toHaveAttribute('href', 'tel:+34612345678');
    expect(screen.getByText('1 sin leer')).toBeInTheDocument();
  });

  it('filters the leads by listing', async () => {
    const calls = fakeApi({ items: [lead(), lead({ id: 3, property_id: 8, property_title: 'Casa en Sarrià', sender_name: 'Berta' })] });
    renderPage();
    await screen.findByText('Berta');
    await screen.findByRole('option', { name: 'Casa en Sarrià' });

    fireEvent.change(screen.getByLabelText('Anuncio'), { target: { value: '8' } });

    await waitFor(() => expect(screen.queryByText('Laura Gómez')).not.toBeInTheDocument());
    expect(screen.getByText('Berta')).toBeInTheDocument();
    expect(calls.some(({ url }) => url.includes('property_id=8'))).toBe(true);
  });

  it('marks a lead as read optimistically', async () => {
    const calls = fakeApi();
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Marcar como leída' }));

    expect(screen.queryByText('Nueva')).not.toBeInTheDocument();
    await waitFor(() => expect(calls).toContainEqual({ url: '/api/v1/advertiser/leads/1/read', method: 'PATCH' }));
  });

  it('restores the badge if marking as read fails', async () => {
    fakeApi({ failRead: true });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Marcar como leída' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo marcar');
    expect(screen.getByText('Nueva')).toBeInTheDocument();
  });

  it('deletes a lead and updates the unread count', async () => {
    const calls = fakeApi();
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar solicitud de Laura Gómez' }));

    await waitFor(() => expect(screen.queryByText('Laura Gómez')).not.toBeInTheDocument());
    expect(calls).toContainEqual({ url: '/api/v1/advertiser/leads/1', method: 'DELETE' });
    expect(screen.queryByText('1 sin leer')).not.toBeInTheDocument();
  });

  it('keeps the lead visible and reports an error if deletion fails', async () => {
    fakeApi({ failDelete: true });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar solicitud de Laura Gómez' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo eliminar la solicitud');
    expect(screen.getByText('Laura Gómez')).toBeInTheDocument();
  });

  it('shows an empty state when there are no leads', async () => {
    fakeApi({ items: [] });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Todavía no tienes solicitudes' })).toBeInTheDocument();
  });
});
