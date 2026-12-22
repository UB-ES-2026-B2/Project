import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import BarcelonaZones from './BarcelonaZones.jsx';

afterEach(() => window.history.replaceState(null, '', '/'));

describe('BarcelonaZones', () => {
  it('renders the 10 districts of Barcelona and changes photo on hover without altering URL', () => {
    render(<BarcelonaZones />);

    expect(screen.getByRole('heading', { name: 'Tu próximo capítulo empieza en Barcelona' })).toBeInTheDocument();
    const districtButtons = screen.getAllByRole('button');
    expect(districtButtons).toHaveLength(10);

    const santMartiBtn = screen.getByRole('button', { name: /Sant Martí/i });
    fireEvent.mouseEnter(santMartiBtn);

    expect(santMartiBtn).toHaveClass('is-active');
    expect(santMartiBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('img', { name: /Loft industrial contemporáneo en Sant Martí/i }))
      .toHaveClass('is-visible');

    fireEvent.click(santMartiBtn);
    expect(window.location.search).toBe('');
  });
});
