import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import Badge from '../Badge.jsx';

describe('Badge', () => {
  it('renders the value with underscores spaced out', () => {
    render(<Badge value="IN_PROGRESS" />);
    expect(screen.getByText('IN PROGRESS')).toBeInTheDocument();
  });

  it('maps known statuses to the right colour class', () => {
    const { container, rerender } = render(<Badge value="AVAILABLE" />);
    expect(container.firstChild).toHaveClass('badge', 'badge-green');

    rerender(<Badge value="REOPENED" />);
    expect(container.firstChild).toHaveClass('badge-amber');

    rerender(<Badge value="CLOSED" />);
    expect(container.firstChild).toHaveClass('badge-gray');
  });

  it('falls back to gray for unknown values', () => {
    const { container } = render(<Badge value="WHATEVER" />);
    expect(container.firstChild).toHaveClass('badge-gray');
  });
});
