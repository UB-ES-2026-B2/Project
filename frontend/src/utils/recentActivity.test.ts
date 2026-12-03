import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearRecentProperties,
  clearRecentSearches,
  formatSearchLabel,
  getRecentProperties,
  getRecentSearches,
  saveRecentProperty,
  saveRecentSearch,
} from './recentActivity';

describe('recentActivity', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('formats and stores deduplicated recent searches in localStorage', () => {
    const first = new URLSearchParams('operation_type=rent&location=eixample&max_price=1500');
    expect(formatSearchLabel(first)).toMatch(/^Alquiler · Eixample · hasta 1\.?500 €$/);

    saveRecentSearch(first);
    saveRecentSearch(new URLSearchParams('operation_type=sale&property_types=flat&min_rooms=3'));
    // Repetir la primera búsqueda debe moverla arriba sin duplicar.
    const result = saveRecentSearch(first);

    expect(result).toHaveLength(2);
    expect(result[0].label).toMatch(/^Alquiler · Eixample · hasta 1\.?500 €$/);
    expect(result[0].queryString).toBe('?operation_type=rent&location=eixample&max_price=1500');
    expect(getRecentSearches()).toHaveLength(2);

    clearRecentSearches();
    expect(getRecentSearches()).toEqual([]);
  });

  it('ignores searches without filter criteria', () => {
    const result = saveRecentSearch(new URLSearchParams('sort=newest'));
    expect(result).toEqual([]);
    expect(getRecentSearches()).toEqual([]);
  });

  it('stores up to 4 unique recently viewed properties', () => {
    for (let index = 1; index <= 5; index += 1) {
      saveRecentProperty({
        id: `prop-${index}`,
        title: `Piso ${index}`,
        location: 'Gràcia, Barcelona',
        price: 1200 + index * 100,
        bedrooms: 2,
        area: 75,
        imageUrl: `/assets/p-${index}.jpg`,
      });
    }

    const stored = getRecentProperties();
    expect(stored).toHaveLength(4);
    expect(stored.map((item) => item.id)).toEqual(['prop-5', 'prop-4', 'prop-3', 'prop-2']);

    // Reabrir prop-3 debe moverlo al principio sin duplicarlo.
    saveRecentProperty({
      id: 'prop-3',
      title: 'Piso 3',
      location: 'Gràcia, Barcelona',
      price: 1500,
    });
    expect(getRecentProperties().map((item) => item.id)).toEqual([
      'prop-3',
      'prop-5',
      'prop-4',
      'prop-2',
    ]);

    clearRecentProperties();
    expect(getRecentProperties()).toEqual([]);
  });
});
