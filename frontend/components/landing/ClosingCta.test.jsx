import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ClosingCta from './ClosingCta.jsx';

afterEach(() => vi.restoreAllMocks());

describe('ClosingCta', () => {
  it('renders the closing headline and scrolls smoothly to the top on button click', () => {
    const scrollToMock = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

    render(<ClosingCta />);

    expect(screen.getByRole('heading', { name: 'Donde empieza lo extraordinario' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Encuentra tu espacio' }));
    expect(scrollToMock).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
  });
});
