import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import useProperties from '../catalog/useProperties.js';
import NewestBarcelonaCarousel from './NewestBarcelonaCarousel.jsx';

vi.mock('../catalog/useProperties.js', () => ({
  default: vi.fn(),
}));

function renderCarousel() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <NewestBarcelonaCarousel isAuthenticated />
    </QueryClientProvider>,
  );
}

describe('NewestBarcelonaCarousel', () => {
  it('requests newest properties and navigates slides with arrows and counter', () => {
    useProperties.mockReturnValue({
      properties: [
        {
          id: 'prop-1',
          title: 'Ático luminoso en Gràcia',
          location: 'Vila de Gràcia, Barcelona',
          price: 1850,
          bedrooms: 2,
          bathrooms: 1,
          area: 78,
          images: ['/assets/space-flat.jpg'],
        },
        {
          id: 'prop-2',
          title: 'Loft diáfano en Poblenou',
          location: 'Sant Martí, Barcelona',
          price: 2200,
          bedrooms: 1,
          bathrooms: 1,
          area: 92,
          images: ['/assets/space-office.jpg'],
        },
      ],
      isLoading: false,
    });

    renderCarousel();

    expect(useProperties).toHaveBeenCalledWith(null, 4, [], { sort: 'newest' });
    expect(screen.getByRole('heading', { name: 'Novedades en Barcelona' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ático luminoso en Gràcia' })).toBeInTheDocument();
    expect(screen.getByText(/1\.?850 €/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ver inmueble/i })).toHaveAttribute('href', '/inmueble/prop-1');
    expect(screen.getByRole('button', { name: 'Añadir a favoritos' })).toBeInTheDocument();
    expect(screen.getByText('01 / 02')).toBeInTheDocument();

    const prevButton = screen.getByRole('button', { name: 'Novedad anterior' });
    const nextButton = screen.getByRole('button', { name: 'Novedad siguiente' });
    expect(prevButton).toBeDisabled();
    expect(nextButton).toBeEnabled();

    fireEvent.click(nextButton);

    expect(screen.getByRole('heading', { name: 'Loft diáfano en Poblenou' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ver inmueble/i })).toHaveAttribute('href', '/inmueble/prop-2');
    expect(screen.getByText('02 / 02')).toBeInTheDocument();
    expect(prevButton).toBeEnabled();
    expect(nextButton).toBeDisabled();
  });

  it('shows empty state when no newest properties are returned', () => {
    useProperties.mockReturnValue({ properties: [], isLoading: false });
    renderCarousel();

    expect(screen.getByRole('heading', { name: 'Todavía no hay novedades publicadas' })).toBeInTheDocument();
  });
});
