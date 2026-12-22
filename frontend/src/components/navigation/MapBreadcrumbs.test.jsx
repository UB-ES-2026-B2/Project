import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MapBreadcrumbs, { collapseRepeated, hierarchyUrl } from './MapBreadcrumbs';

const mapState = vi.hoisted(() => ({
  handlers: [],
  map: {
    getBounds: vi.fn(() => ({
      getWest: () => 2.14,
      getSouth: () => 41.39,
      getEast: () => 2.17,
      getNorth: () => 41.41,
    })),
    getZoom: vi.fn(() => 14),
    on: vi.fn((_event, handler) => mapState.handlers.push(handler)),
    off: vi.fn(),
    flyToBounds: vi.fn(),
  },
}));

vi.mock('react-leaflet', () => ({ useMap: () => mapState.map }));

const hierarchy = {
  breadcrumbs: [
    { level: 'region', name: 'Cataluña', bbox: [0.15, 40.52, 3.33, 42.86] },
    { level: 'province', name: 'Barcelona', bbox: [1.6, 41.19, 2.78, 42.31] },
    { level: 'municipality', name: 'Barcelona', bbox: [2.06, 41.31, 2.22, 41.46] },
    { level: 'neighborhood', name: 'Gràcia', bbox: [2.14, 41.4, 2.16, 41.42] },
  ],
};
const ok = (body) => ({ ok: true, json: async () => body });

beforeEach(() => {
  mapState.handlers.length = 0;
  mapState.map.flyToBounds.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe('hierarchyUrl', () => {
  it('asks for the hierarchy of the map centre at the current zoom', () => {
    expect(hierarchyUrl(41.4, 2.155, 13.6)).toBe('/api/v1/locations/hierarchy?lat=41.40000&lng=2.15500&zoom=14');
  });
});

describe('collapseRepeated', () => {
  it('keeps one level when two in a row share a name, the most specific one', () => {
    expect(collapseRepeated(hierarchy.breadcrumbs).map((crumb) => crumb.level))
      .toEqual(['region', 'municipality', 'neighborhood']);
  });
});

describe('MapBreadcrumbs', () => {
  it('shows the levels of the visible area with the last one as the current location', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok(hierarchy));
    vi.stubGlobal('fetch', fetchMock);

    render(<MapBreadcrumbs />);

    const nav = await screen.findByRole('navigation', { name: 'Breadcrumb' });
    expect(within(nav).getAllByRole('listitem')).toHaveLength(3);
    expect(within(nav).getByText('Gràcia')).toHaveAttribute('aria-current', 'location');
    expect(within(nav).queryByRole('button', { name: 'Gràcia' })).not.toBeInTheDocument();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/locations/hierarchy?lat=41.40000&lng=2.15500&zoom=14');
  });

  it('reframes the map on a previous level when it is clicked', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ok(hierarchy)));

    render(<MapBreadcrumbs />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cataluña' }));

    expect(mapState.map.flyToBounds).toHaveBeenCalledWith(
      [[40.52, 0.15], [42.86, 3.33]],
      { padding: [40, 40], duration: 1.2 },
    );
  });

  it('refreshes after the map moves', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok(hierarchy));
    vi.stubGlobal('fetch', fetchMock);

    render(<MapBreadcrumbs />);
    await screen.findByRole('navigation', { name: 'Breadcrumb' });
    mapState.handlers.forEach((handler) => handler());

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('renders nothing when the response is not a valid hierarchy', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok({ breadcrumbs: [{ name: 'Sin bbox' }] }));
    vi.stubGlobal('fetch', fetchMock);

    render(<MapBreadcrumbs />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).not.toBeInTheDocument();
  });
});
