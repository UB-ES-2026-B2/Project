import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  saveRecentProperty,
  saveRecentSearch,
} from '../../src/utils/recentActivity';
import RecentActivitySection from './RecentActivitySection.jsx';

describe('RecentActivitySection', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('shows helpful empty states when no searches or visited properties are saved', () => {
    render(<RecentActivitySection />);

    expect(screen.getByRole('heading', { name: 'Vuelve donde lo dejaste' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Explorar anuncios/i })).toHaveAttribute('href', '/anuncios');
    expect(screen.getByRole('link', { name: /Ver novedades en Barcelona/i })).toHaveAttribute('href', '#novedades');
  });

  it('renders saved searches and viewed properties and allows clearing each list', () => {
    saveRecentSearch(new URLSearchParams('operation_type=rent&location=eixample&max_price=1500'));
    saveRecentProperty({
      id: 'prop-9',
      title: 'Piso señorial en Eixample',
      location: 'Eixample, Barcelona',
      price: 1450,
      bedrooms: 2,
      area: 80,
      imageUrl: '/assets/space-flat.jpg',
    });

    render(<RecentActivitySection />);

    const searchChip = screen.getByRole('link', { name: /Alquiler · Eixample · hasta 1\.?500 €/i });
    expect(searchChip).toHaveAttribute(
      'href',
      '/anuncios?operation_type=rent&location=eixample&max_price=1500',
    );

    const viewedLink = screen.getByRole('link', { name: /Piso señorial en Eixample/i });
    expect(viewedLink).toHaveAttribute('href', '/inmueble/prop-9');

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar búsquedas recientes' }));
    expect(screen.queryByRole('link', { name: /Alquiler · Eixample/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar inmuebles vistos recientemente' }));
    expect(screen.queryByRole('link', { name: /Piso señorial en Eixample/i })).not.toBeInTheDocument();
  });
});
