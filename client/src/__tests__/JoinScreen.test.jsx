import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import { JoinScreen } from '../components/JoinScreen';

describe('JoinScreen', () => {
  test('renders name input and Join button', () => {
    render(<JoinScreen onJoin={() => {}} />);
    expect(screen.getByRole('textbox')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /join/i })).toBeInTheDocument();
  });

  test('submits name on button click', () => {
    const onJoin = jest.fn();
    render(<JoinScreen onJoin={onJoin} />);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Alice' } });
    fireEvent.click(screen.getByRole('button', { name: /join/i }));

    expect(onJoin).toHaveBeenCalledWith('Alice');
    expect(onJoin).toHaveBeenCalledTimes(1);
  });

  test('submits name on Enter key', () => {
    const onJoin = jest.fn();
    render(<JoinScreen onJoin={onJoin} />);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Bob' } });
    fireEvent.submit(screen.getByRole('textbox').closest('form'));

    expect(onJoin).toHaveBeenCalledWith('Bob');
  });

  test('trims whitespace from name', () => {
    const onJoin = jest.fn();
    render(<JoinScreen onJoin={onJoin} />);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: '  Alice  ' } });
    fireEvent.click(screen.getByRole('button', { name: /join/i }));

    expect(onJoin).toHaveBeenCalledWith('Alice');
  });

  test('does not submit an empty name', () => {
    const onJoin = jest.fn();
    render(<JoinScreen onJoin={onJoin} />);

    fireEvent.click(screen.getByRole('button', { name: /join/i }));

    expect(onJoin).not.toHaveBeenCalled();
  });
});
