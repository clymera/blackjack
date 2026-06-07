import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { HintTooltip } from '../components/HintTooltip';

describe('HintTooltip', () => {
  test('renders nothing when hint is null', () => {
    const { container } = render(<HintTooltip hint={null} />);
    expect(container.firstChild).toBeNull();
  });

  test('renders the recommendation reasoning', () => {
    render(<HintTooltip hint={{ action: 'hit', reasoning: 'Hit — hard 16 vs dealer 8' }} />);
    expect(screen.getByTestId('hint-tooltip')).toBeInTheDocument();
    expect(screen.getByText(/hard 16 vs dealer 8/i)).toBeInTheDocument();
  });

  test('renders "Basic Strategy:" label', () => {
    render(<HintTooltip hint={{ action: 'stand', reasoning: 'Stand — hard 17 vs dealer 6' }} />);
    expect(screen.getByText(/Basic Strategy/i)).toBeInTheDocument();
  });

  test('renders different action types', () => {
    const { rerender } = render(<HintTooltip hint={{ action: 'double', reasoning: 'Double — hard 11 vs dealer 5' }} />);
    expect(screen.getByText(/Double/i)).toBeInTheDocument();

    rerender(<HintTooltip hint={{ action: 'split', reasoning: 'Split — pair of 8s vs dealer 9' }} />);
    expect(screen.getByText(/Split/i)).toBeInTheDocument();
  });
});
