import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SpaceTypeGrid from './SpaceTypeGrid.jsx';

afterEach(() => {
  window.history.replaceState(null, '', '/');
  vi.restoreAllMocks();
});

describe('SpaceTypeGrid', () => {
  it('changes the showcased photo when hovering over a category', () => {
    render(<SpaceTypeGrid />);

    expect(screen.getByRole('heading', { name: 'Explora por tipo de espacio' })).toBeInTheDocument();

    const officesBtn = screen.getByRole('button', { name: 'Oficinas' });
    fireEvent.mouseEnter(officesBtn);

    expect(officesBtn).toHaveClass('is-active');
    expect(screen.getByRole('img', { name: /Oficina creativa luminosa/i })).toHaveClass('is-visible');
  });

  it('fills property_types in the URL and scrolls back to the top on click', () => {
    const scrollToMock = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    window.history.replaceState(null, '', '/?operation_type=rent');

    render(<SpaceTypeGrid />);

    fireEvent.click(screen.getByRole('button', { name: 'Casas' }));

    const params = new URLSearchParams(window.location.search);
    expect(params.get('operation_type')).toBe('rent');
    expect(params.getAll('property_types')).toEqual(['house']);
    expect(scrollToMock).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
  });

  it('clears property_types when clicking Ver todos los espacios', () => {
    window.history.replaceState(null, '', '/?property_types=flat&operation_type=sale');

    render(<SpaceTypeGrid />);

    fireEvent.click(screen.getByRole('button', { name: 'Ver todos los espacios' }));

    const params = new URLSearchParams(window.location.search);
    expect(params.getAll('property_types')).toEqual([]);
    expect(params.get('operation_type')).toBe('sale');
  });
});
