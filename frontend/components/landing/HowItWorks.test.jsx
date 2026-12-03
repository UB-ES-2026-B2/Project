import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import HowItWorks from './HowItWorks.jsx';

describe('HowItWorks', () => {
  it('navigates between the three steps using the arrows and updates the counter', () => {
    render(<HowItWorks />);

    expect(screen.getByRole('heading', { name: 'Cómo funciona' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Explora espacios únicos' })).toBeInTheDocument();
    expect(screen.getByText('01 / 03')).toBeInTheDocument();

    const prevButton = screen.getByRole('button', { name: 'Paso anterior' });
    const nextButton = screen.getByRole('button', { name: 'Paso siguiente' });

    expect(prevButton).toBeDisabled();
    expect(nextButton).toBeEnabled();

    fireEvent.click(nextButton);
    expect(screen.getByRole('heading', { name: 'Guarda tus favoritos' })).toBeInTheDocument();
    expect(screen.getByText('02 / 03')).toBeInTheDocument();
    expect(prevButton).toBeEnabled();

    fireEvent.click(nextButton);
    expect(screen.getByRole('heading', { name: 'Da el siguiente paso' })).toBeInTheDocument();
    expect(screen.getByText('03 / 03')).toBeInTheDocument();
    expect(nextButton).toBeDisabled();

    fireEvent.click(prevButton);
    expect(screen.getByRole('heading', { name: 'Guarda tus favoritos' })).toBeInTheDocument();
    expect(screen.getByText('02 / 03')).toBeInTheDocument();
  });
});
