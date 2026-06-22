import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import Badge from '../Badge.jsx';

// Badge now renders a HeroUI <Chip>; colour is applied via utility classes
// (no stable colour attribute), so we assert the rendered label text — the
// part of Badge's behaviour that callers actually depend on.
describe('Badge', () => {
  it('renders the value with underscores spaced out', () => {
    render(<Badge value="IN_PROGRESS" />);
    expect(screen.getByText('IN PROGRESS')).toBeInTheDocument();
  });

  it('renders known statuses', () => {
    const { rerender } = render(<Badge value="AVAILABLE" />);
    expect(screen.getByText('AVAILABLE')).toBeInTheDocument();

    rerender(<Badge value="REOPENED" />);
    expect(screen.getByText('REOPENED')).toBeInTheDocument();

    rerender(<Badge value="CLOSED" />);
    expect(screen.getByText('CLOSED')).toBeInTheDocument();
  });

  it('still renders unknown values', () => {
    render(<Badge value="WHATEVER" />);
    expect(screen.getByText('WHATEVER')).toBeInTheDocument();
  });
});
