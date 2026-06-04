import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { ShoeStatus } from '../components/ShoeStatus';

describe('ShoeStatus', () => {
  test('renders the correct card fraction', () => {
    render(<ShoeStatus cardsRemaining={156} totalCards={312} reshuffled={false} />);
    expect(screen.getByText(/156\s*\/\s*312/)).toBeInTheDocument();
  });

  test('does not show reshuffle notice when reshuffled=false', () => {
    render(<ShoeStatus cardsRemaining={312} totalCards={312} reshuffled={false} />);
    expect(screen.queryByText(/reshuffled/i)).not.toBeInTheDocument();
  });

  test('shows reshuffle notice when reshuffled=true', () => {
    render(<ShoeStatus cardsRemaining={312} totalCards={312} reshuffled={true} />);
    expect(screen.getByText(/reshuffled/i)).toBeInTheDocument();
  });

  test('renders a progress bar element', () => {
    const { container } = render(
      <ShoeStatus cardsRemaining={200} totalCards={312} reshuffled={false} />
    );
    const bars = container.querySelectorAll('div > div');
    expect(bars.length).toBeGreaterThan(0);
  });
});
