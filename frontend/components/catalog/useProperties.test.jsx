import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import useProperties, { propertiesUrl } from './useProperties.js';

const ok = (items) => ({ ok: true, json: async () => ({ items }) });

afterEach(() => vi.unstubAllGlobals());

describe('propertiesUrl', () => {
  it('sends the map bounding box when there is one', () => {
    expect(propertiesUrl(null, null, [], { bbox: '2.1,41.35,2.2,41.42' }))
      .toBe('/api/v1/properties?page=1&limit=12&bbox=2.1%2C41.35%2C2.2%2C41.42');
  });
});

describe('useProperties', () => {
  it('cancels the previous request when the query changes before it finishes', async () => {
    const fetchMock = vi.fn()
      .mockReturnValueOnce(new Promise(() => {}))
      .mockResolvedValueOnce(ok([{ id: 1, title: 'Piso', image_url: null }]));
    vi.stubGlobal('fetch', fetchMock);

    const { result, rerender } = renderHook(
      ({ bbox }) => useProperties(null, null, [], { bbox }),
      { initialProps: { bbox: '2.1,41.35,2.2,41.42' } },
    );
    const firstSignal = fetchMock.mock.calls[0][1].signal;

    rerender({ bbox: '2.15,41.38,2.18,41.4' });

    expect(firstSignal.aborted).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.properties).toHaveLength(1);
  });
});
