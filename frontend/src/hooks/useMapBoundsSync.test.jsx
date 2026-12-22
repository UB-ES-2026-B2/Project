import { renderHook, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import useMapBoundsSync, { bboxParam, MAP_SYNC_DELAY_MS } from './useMapBoundsSync';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('useMapBoundsSync', () => {
  it('only reports the last bounds once the map stays still for 400 ms', () => {
    const onBoundsChange = vi.fn();
    const { result } = renderHook(() => useMapBoundsSync(onBoundsChange));

    act(() => {
      result.current([2, 41.3, 2.3, 41.5]);
      vi.advanceTimersByTime(MAP_SYNC_DELAY_MS - 100);
      result.current([2.1, 41.31, 2.31, 41.51]);
      vi.advanceTimersByTime(MAP_SYNC_DELAY_MS - 1);
    });
    expect(onBoundsChange).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(onBoundsChange).toHaveBeenCalledOnce();
    expect(onBoundsChange).toHaveBeenCalledWith([2.1, 41.31, 2.31, 41.51]);
  });

  it('does not fire after unmount', () => {
    const onBoundsChange = vi.fn();
    const { result, unmount } = renderHook(() => useMapBoundsSync(onBoundsChange));

    act(() => result.current([2, 41.3, 2.3, 41.5]));
    unmount();
    act(() => vi.advanceTimersByTime(MAP_SYNC_DELAY_MS));

    expect(onBoundsChange).not.toHaveBeenCalled();
  });
});

describe('bboxParam', () => {
  it('joins the bounds in API order with 5 decimals', () => {
    expect(bboxParam([2.123456789, 41.3, 2.3, 41.512345678])).toBe('2.12346,41.3,2.3,41.51235');
  });
});
