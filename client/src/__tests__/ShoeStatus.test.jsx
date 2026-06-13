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

  describe('Hi-Lo card counting display', () => {
    test('shows running count and true count when showCardCount is true', () => {
      render(
        <ShoeStatus
          cardsRemaining={156} totalCards={312} reshuffled={false}
          runningCount={5} trueCount={2} showCardCount={true}
        />
      );
      expect(screen.getByText(/RC:\s*\+5/)).toBeInTheDocument();
      expect(screen.getByText(/TC:\s*\+2/)).toBeInTheDocument();
    });

    test('shows Hi-Lo label when showCardCount is true', () => {
      render(
        <ShoeStatus
          cardsRemaining={156} totalCards={312} reshuffled={false}
          runningCount={5} trueCount={2} showCardCount={true}
        />
      );
      expect(screen.getByText(/Hi-Lo/i)).toBeInTheDocument();
    });

    test('shows negative counts without plus sign', () => {
      render(
        <ShoeStatus
          cardsRemaining={104} totalCards={312} reshuffled={false}
          runningCount={-7} trueCount={-3} showCardCount={true}
        />
      );
      expect(screen.getByText(/RC:\s*-7/)).toBeInTheDocument();
      expect(screen.getByText(/TC:\s*-3/)).toBeInTheDocument();
    });

    test('shows zero count without plus sign', () => {
      render(
        <ShoeStatus
          cardsRemaining={312} totalCards={312} reshuffled={false}
          runningCount={0} trueCount={0} showCardCount={true}
        />
      );
      expect(screen.getByText(/RC:\s*0/)).toBeInTheDocument();
      expect(screen.getByText(/TC:\s*0/)).toBeInTheDocument();
    });

    test('does not show count section when showCardCount is false', () => {
      render(
        <ShoeStatus
          cardsRemaining={312} totalCards={312} reshuffled={false}
          runningCount={5} trueCount={2} showCardCount={false}
        />
      );
      expect(screen.queryByText(/RC:/)).not.toBeInTheDocument();
      expect(screen.queryByText(/TC:/)).not.toBeInTheDocument();
    });

    test('does not show count section when runningCount is not provided', () => {
      render(<ShoeStatus cardsRemaining={312} totalCards={312} reshuffled={false} showCardCount={true} />);
      expect(screen.queryByText(/RC:/)).not.toBeInTheDocument();
      expect(screen.queryByText(/TC:/)).not.toBeInTheDocument();
    });

    test('shows info button when count is visible', () => {
      render(
        <ShoeStatus
          cardsRemaining={156} totalCards={312} reshuffled={false}
          runningCount={3} trueCount={1} showCardCount={true}
        />
      );
      expect(screen.getByRole('button', { name: /card counting info/i })).toBeInTheDocument();
    });

    test('tooltip appears on hover of info button', async () => {
      const { fireEvent } = await import('@testing-library/react');
      render(
        <ShoeStatus
          cardsRemaining={156} totalCards={312} reshuffled={false}
          runningCount={3} trueCount={1} showCardCount={true}
        />
      );
      const infoBtn = screen.getByRole('button', { name: /card counting info/i });
      expect(screen.queryByText(/Running Count/i)).not.toBeInTheDocument();
      fireEvent.mouseEnter(infoBtn);
      expect(screen.getByText(/Running Count/i)).toBeInTheDocument();
      expect(screen.getByText(/True Count/i)).toBeInTheDocument();
      fireEvent.mouseLeave(infoBtn);
      expect(screen.queryByText(/Running Count/i)).not.toBeInTheDocument();
    });
  });
});
