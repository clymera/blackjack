import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { ChipDisplay } from '../components/ChipDisplay';

describe('ChipDisplay', () => {
  test('renders chip balance', () => {
    render(<ChipDisplay balance={250} />);
    expect(screen.getByTestId('chip-display')).toHaveTextContent('250');
  });

  test('shows no delta when prevBalance is not provided', () => {
    render(<ChipDisplay balance={500} />);
    const el = screen.getByTestId('chip-display');
    expect(el).not.toHaveTextContent('+');
    expect(el).not.toHaveTextContent('-');
  });

  test('shows positive delta when balance increased', () => {
    render(<ChipDisplay balance={350} prevBalance={200} />);
    expect(screen.getByTestId('chip-display')).toHaveTextContent('+150');
  });

  test('shows negative delta when balance decreased', () => {
    render(<ChipDisplay balance={100} prevBalance={200} />);
    expect(screen.getByTestId('chip-display')).toHaveTextContent('-100');
  });

  test('shows no delta when balance is unchanged (push)', () => {
    render(<ChipDisplay balance={200} prevBalance={200} />);
    const el = screen.getByTestId('chip-display');
    expect(el).not.toHaveTextContent('+');
    expect(el).toHaveTextContent('200');
  });

  test('updates when balance prop changes', () => {
    const { rerender } = render(<ChipDisplay balance={100} />);
    expect(screen.getByTestId('chip-display')).toHaveTextContent('100');
    rerender(<ChipDisplay balance={650} />);
    expect(screen.getByTestId('chip-display')).toHaveTextContent('650');
  });
});
