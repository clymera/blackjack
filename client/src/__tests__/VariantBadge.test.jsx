import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { VariantBadge } from '../components/VariantBadge';

describe('VariantBadge', () => {
  test('renders nothing for standard variant', () => {
    const { container } = render(<VariantBadge variant="standard" />);
    expect(container).toBeEmptyDOMElement();
  });

  test('renders nothing when variant is missing', () => {
    const { container } = render(<VariantBadge variant={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  test('renders the "Zappit" label for the zappit variant', () => {
    render(<VariantBadge variant="zappit" />);
    expect(screen.getByText('Zappit')).toBeInTheDocument();
  });

  test('zappit tooltip describes the zap-before-peek and payout rules', () => {
    render(<VariantBadge variant="zappit" />);
    const badge = screen.getByText('Zappit');
    expect(badge).toHaveAttribute('title', expect.stringContaining('Zap a hand totaling 15-18'));
    expect(badge).toHaveAttribute('title', expect.stringContaining('before the dealer peeks'));
    expect(badge).toHaveAttribute('title', expect.stringContaining('Blackjack after zapping is an automatic winner'));
  });

  test('falls back to the raw variant string for an unknown variant', () => {
    render(<VariantBadge variant="some-future-variant" />);
    expect(screen.getByText('some-future-variant')).toBeInTheDocument();
  });
});
