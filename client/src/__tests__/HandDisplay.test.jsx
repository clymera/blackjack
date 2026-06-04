import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { HandDisplay } from '../components/HandDisplay';

const visibleCards = [
  { rank: 'A', suit: 'hearts' },
  { rank: 'K', suit: 'spades' },
];

describe('HandDisplay', () => {
  test('renders the correct number of cards', () => {
    render(<HandDisplay cards={visibleCards} />);
    expect(screen.getAllByTestId('card')).toHaveLength(2);
  });

  test('renders a hidden card as "?"', () => {
    render(<HandDisplay cards={[{ rank: 'A', suit: 'hearts' }, { hidden: true }]} />);
    const cards = screen.getAllByTestId('card');
    expect(cards).toHaveLength(2);
    expect(cards[1]).toHaveTextContent('?');
  });

  test('renders rank and suit symbol for visible cards', () => {
    render(<HandDisplay cards={[{ rank: 'A', suit: 'hearts' }]} />);
    const card = screen.getByTestId('card');
    expect(card).toHaveTextContent('A');
    expect(card).toHaveTextContent('♥');
  });

  test('renders empty hand with no cards', () => {
    render(<HandDisplay cards={[]} />);
    expect(screen.queryAllByTestId('card')).toHaveLength(0);
  });

  test('renders five cards correctly', () => {
    const fiveCards = [
      { rank: '2', suit: 'clubs' },
      { rank: '3', suit: 'diamonds' },
      { rank: '4', suit: 'hearts' },
      { rank: '5', suit: 'spades' },
      { rank: '6', suit: 'clubs' },
    ];
    render(<HandDisplay cards={fiveCards} />);
    expect(screen.getAllByTestId('card')).toHaveLength(5);
  });
});
