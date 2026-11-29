import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HeroSearchBar from './HeroSearchBar.tsx';

afterEach(() => window.history.replaceState(null, '', '/'));

describe('HeroSearchBar', () => {
  it('renders the four search sections and the search button', () => {
    render(<HeroSearchBar />);

    expect(screen.getByRole('button', { name: 'Tipo de inmueble' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Buscar por ubicación' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Compra' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Alquiler' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Precio y tamaño' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buscar' })).toBeInTheDocument();
  });

  it('toggles operation filter and scrolls smoothly to results on submit', () => {
    const target = document.createElement('section');
    target.id = 'destacados';
    target.scrollIntoView = vi.fn();
    document.body.appendChild(target);

    render(<HeroSearchBar />);

    const buyTab = screen.getByRole('tab', { name: 'Compra' });
    fireEvent.click(buyTab);
    expect(new URLSearchParams(window.location.search).get('operation_type')).toBe('sale');

    // En modo hero, volver a pulsar la operación activa limpia el filtro.
    fireEvent.click(buyTab);
    expect(new URLSearchParams(window.location.search).get('operation_type')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(target.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' });

    target.remove();
  });
});
