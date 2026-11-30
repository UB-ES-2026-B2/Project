import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import useFavoriteIds from '../catalog/useFavoriteIds';
import AuthenticatedHero from './AuthenticatedHero.jsx';

vi.mock('../catalog/useFavoriteIds', () => ({
  default: vi.fn(),
}));

function renderHero(displayName = 'Laura') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthenticatedHero displayName={displayName} />
    </QueryClientProvider>,
  );
}

describe('AuthenticatedHero', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('adapts the welcome greeting to the time of day', () => {
    vi.useFakeTimers();
    useFavoriteIds.mockReturnValue({ data: [] });

    vi.setSystemTime(new Date('2026-11-30T09:00:00'));
    const { unmount } = renderHero('Laura');
    expect(screen.getByRole('heading', { level: 1, name: 'Buenos días, Laura' })).toBeInTheDocument();
    unmount();

    vi.setSystemTime(new Date('2026-11-30T16:30:00'));
    const second = renderHero('Laura');
    expect(screen.getByRole('heading', { level: 1, name: 'Buenas tardes, Laura' })).toBeInTheDocument();
    second.unmount();

    vi.setSystemTime(new Date('2026-11-30T22:15:00'));
    renderHero('Laura');
    expect(screen.getByRole('heading', { level: 1, name: 'Buenas noches, Laura' })).toBeInTheDocument();
  });

  it('renders the personalized greeting, quick links, and favorite count', () => {
    useFavoriteIds.mockReturnValue({ data: ['p1', 'p2', 'p3'] });
    renderHero('Laura');

    expect(screen.getByRole('heading', { level: 1, name: /Laura$/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Explorar recomendados/i })).toHaveAttribute('href', '#destacados');
    expect(screen.getByRole('link', { name: /Publicar espacio/i })).toHaveAttribute('href', '/publicar');
    expect(screen.getByRole('link', { name: /MIS FAVORITOS/i })).toHaveTextContent('3');
    expect(screen.getByRole('link', { name: /MIS FAVORITOS/i })).toHaveAttribute('href', '/favoritos');
    expect(screen.getByRole('link', { name: /Novedades/i })).toHaveAttribute('href', '#novedades');
    expect(screen.getByRole('link', { name: /Mis anuncios/i })).toHaveAttribute('href', '/mis-anuncios');
  });
});
