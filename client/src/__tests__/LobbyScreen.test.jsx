import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import { LobbyScreen } from '../components/LobbyScreen';

const defaultTableInfo = {
  phase: 'WAITING',
  playerCount: 0,
  variant: 'standard',
  availableVariants: [{ name: 'standard', description: 'Classic blackjack' }],
};

describe('LobbyScreen — card counting preference', () => {
  test('renders the Hi-Lo card counting checkbox', () => {
    render(
      <LobbyScreen
        tableInfo={defaultTableInfo}
        connected={true}
        onJoin={() => {}}
        onRefresh={() => {}}
      />
    );
    expect(screen.getByRole('checkbox', { name: /show hi-lo card counting/i })).toBeInTheDocument();
  });

  test('checkbox is unchecked by default', () => {
    render(
      <LobbyScreen
        tableInfo={defaultTableInfo}
        connected={true}
        onJoin={() => {}}
        onRefresh={() => {}}
      />
    );
    expect(screen.getByRole('checkbox', { name: /show hi-lo card counting/i })).not.toBeChecked();
  });

  test('checkbox can be toggled on', () => {
    render(
      <LobbyScreen
        tableInfo={defaultTableInfo}
        connected={true}
        onJoin={() => {}}
        onRefresh={() => {}}
      />
    );
    const checkbox = screen.getByRole('checkbox', { name: /show hi-lo card counting/i });
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
  });

  test('onJoin is called with showCardCount=false when checkbox is unchecked', () => {
    const onJoin = jest.fn();
    render(
      <LobbyScreen
        tableInfo={defaultTableInfo}
        connected={true}
        onJoin={onJoin}
        onRefresh={() => {}}
      />
    );
    fireEvent.change(screen.getByPlaceholderText(/enter your name/i), { target: { value: 'Alice' } });
    fireEvent.submit(screen.getByRole('button', { name: /create table/i }).closest('form'));
    expect(onJoin).toHaveBeenCalledWith('Alice', 'standard', false);
  });

  test('onJoin is called with showCardCount=true when checkbox is checked', () => {
    const onJoin = jest.fn();
    render(
      <LobbyScreen
        tableInfo={defaultTableInfo}
        connected={true}
        onJoin={onJoin}
        onRefresh={() => {}}
      />
    );
    fireEvent.click(screen.getByRole('checkbox', { name: /show hi-lo card counting/i }));
    fireEvent.change(screen.getByPlaceholderText(/enter your name/i), { target: { value: 'Alice' } });
    fireEvent.submit(screen.getByRole('button', { name: /create table/i }).closest('form'));
    expect(onJoin).toHaveBeenCalledWith('Alice', 'standard', true);
  });
});

describe('LobbyScreen — variant dropdown affordance', () => {
  const multiVariantTableInfo = {
    phase: 'WAITING',
    playerCount: 0,
    variant: 'standard',
    availableVariants: [
      { name: 'standard', description: 'Classic blackjack' },
      { name: 'free-bet', description: 'Free Bet Blackjack' },
    ],
  };

  test('shows a chevron indicator next to the variant select so it reads as a dropdown', () => {
    const { container } = render(
      <LobbyScreen
        tableInfo={multiVariantTableInfo}
        connected={true}
        onJoin={() => {}}
        onRefresh={() => {}}
      />
    );
    expect(screen.getByRole('combobox')).toBeInTheDocument();
    const chevron = container.querySelector('[aria-hidden="true"]');
    expect(chevron).toBeInTheDocument();
    expect(chevron).toHaveTextContent('▼');
  });

  test('selecting a different variant updates onJoin\'s variant argument', () => {
    const onJoin = jest.fn();
    render(
      <LobbyScreen
        tableInfo={multiVariantTableInfo}
        connected={true}
        onJoin={onJoin}
        onRefresh={() => {}}
      />
    );
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'free-bet' } });
    fireEvent.change(screen.getByPlaceholderText(/enter your name/i), { target: { value: 'Alice' } });
    fireEvent.submit(screen.getByRole('button', { name: /create table/i }).closest('form'));
    expect(onJoin).toHaveBeenCalledWith('Alice', 'free-bet', false);
  });

  test('no dropdown or chevron rendered when only one variant is available', () => {
    const { container } = render(
      <LobbyScreen
        tableInfo={defaultTableInfo}
        connected={true}
        onJoin={() => {}}
        onRefresh={() => {}}
      />
    );
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeInTheDocument();
  });
});
