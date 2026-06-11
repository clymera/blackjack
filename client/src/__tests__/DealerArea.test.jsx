import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { DealerArea } from '../components/DealerArea';

function makeDealer({ score = 17, cards = [], holeCardTier = null } = {}) {
  return { score, cards, holeCardTier };
}

describe('DealerArea — baseline', () => {
  test('renders "Dealer" label', () => {
    render(<DealerArea dealer={makeDealer()} />);
    expect(screen.getByText('Dealer')).toBeInTheDocument();
  });

  test('renders the score badge', () => {
    render(<DealerArea dealer={makeDealer({ score: 17 })} />);
    expect(screen.getByTestId('score-badge')).toHaveTextContent('17');
  });

  test('does NOT render hole card tier badge when holeCardTier is null', () => {
    render(<DealerArea dealer={makeDealer({ holeCardTier: null })} />);
    expect(screen.queryByTestId('hole-card-tier-badge')).not.toBeInTheDocument();
  });

  test('does NOT render hole card tier badge when holeCardTier is undefined', () => {
    render(<DealerArea dealer={makeDealer()} />);
    expect(screen.queryByTestId('hole-card-tier-badge')).not.toBeInTheDocument();
  });
});

describe('DealerArea — HoleCardTierBadge', () => {
  test('renders badge for "small" tier with label and range 2–5', () => {
    render(<DealerArea dealer={makeDealer({ holeCardTier: 'small' })} />);
    const badge = screen.getByTestId('hole-card-tier-badge');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveTextContent('Small');
    expect(badge).toHaveTextContent('2–5');
  });

  test('renders badge for "medium" tier with label and range 6–9', () => {
    render(<DealerArea dealer={makeDealer({ holeCardTier: 'medium' })} />);
    const badge = screen.getByTestId('hole-card-tier-badge');
    expect(badge).toHaveTextContent('Medium');
    expect(badge).toHaveTextContent('6–9');
  });

  test('renders badge for "high" tier with label and range 10–A', () => {
    render(<DealerArea dealer={makeDealer({ holeCardTier: 'high' })} />);
    const badge = screen.getByTestId('hole-card-tier-badge');
    expect(badge).toHaveTextContent('High');
    expect(badge).toHaveTextContent('10–A');
  });

  test('badge for "small" has blue color styling', () => {
    render(<DealerArea dealer={makeDealer({ holeCardTier: 'small' })} />);
    const badge = screen.getByTestId('hole-card-tier-badge');
    expect(badge).toHaveStyle({ color: '#90CAF9' });
  });

  test('badge for "medium" has red color styling', () => {
    render(<DealerArea dealer={makeDealer({ holeCardTier: 'medium' })} />);
    const badge = screen.getByTestId('hole-card-tier-badge');
    expect(badge).toHaveStyle({ color: '#FFCDD2' });
  });

  test('badge for "high" has gold color styling', () => {
    render(<DealerArea dealer={makeDealer({ holeCardTier: 'high' })} />);
    const badge = screen.getByTestId('hole-card-tier-badge');
    expect(badge).toHaveStyle({ color: '#FFE0B2' });
  });

  test('badge has tooltip describing the tier and range', () => {
    render(<DealerArea dealer={makeDealer({ holeCardTier: 'medium' })} />);
    const badge = screen.getByTestId('hole-card-tier-badge');
    expect(badge).toHaveAttribute('title', expect.stringMatching(/medium/i));
    expect(badge).toHaveAttribute('title', expect.stringMatching(/6.9/));
  });

  test('unknown tier string renders no badge', () => {
    render(<DealerArea dealer={makeDealer({ holeCardTier: 'unknown' })} />);
    expect(screen.queryByTestId('hole-card-tier-badge')).not.toBeInTheDocument();
  });
});

describe('DealerArea — isolation from other variants', () => {
  test('standard variant (no holeCardTier) shows no badge', () => {
    render(<DealerArea dealer={makeDealer({ holeCardTier: null })} />);
    expect(screen.queryByTestId('hole-card-tier-badge')).not.toBeInTheDocument();
  });
});
