import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import { ChatWindow } from '../components/ChatWindow';

const messages = [
  { seat: 1, name: 'Alice', message: 'Hello!', timestamp: 1000 },
  { seat: 2, name: 'Bob', message: 'Good luck', timestamp: 1001 },
];

describe('ChatWindow', () => {
  test('renders a message input and Send button', () => {
    render(<ChatWindow messages={[]} localSeat={1} onSend={() => {}} />);
    expect(screen.getByRole('textbox', { name: /chat message/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send/i })).toBeInTheDocument();
  });

  test('shows empty state when there are no messages', () => {
    render(<ChatWindow messages={[]} localSeat={1} onSend={() => {}} />);
    expect(screen.getByText(/no messages yet/i)).toBeInTheDocument();
  });

  test('renders provided messages', () => {
    render(<ChatWindow messages={messages} localSeat={1} onSend={() => {}} />);
    expect(screen.getByText('Alice:')).toBeInTheDocument();
    expect(screen.getByText('Hello!')).toBeInTheDocument();
    expect(screen.getByText('Bob:')).toBeInTheDocument();
    expect(screen.getByText('Good luck')).toBeInTheDocument();
  });

  test('Send button is disabled when input is empty', () => {
    render(<ChatWindow messages={[]} localSeat={1} onSend={() => {}} />);
    expect(screen.getByRole('button', { name: /send/i })).toBeDisabled();
  });

  test('Send button is enabled when input has text', () => {
    render(<ChatWindow messages={[]} localSeat={1} onSend={() => {}} />);
    fireEvent.change(screen.getByRole('textbox', { name: /chat message/i }), {
      target: { value: 'Hi!' },
    });
    expect(screen.getByRole('button', { name: /send/i })).not.toBeDisabled();
  });

  test('calls onSend with the message text on submit and clears the input', () => {
    const onSend = jest.fn();
    render(<ChatWindow messages={[]} localSeat={1} onSend={onSend} />);
    const input = screen.getByRole('textbox', { name: /chat message/i });
    fireEvent.change(input, { target: { value: 'Hello there' } });
    fireEvent.submit(input.closest('form'));
    expect(onSend).toHaveBeenCalledWith('Hello there');
    expect(input.value).toBe('');
  });

  test('does not call onSend for whitespace-only input', () => {
    const onSend = jest.fn();
    render(<ChatWindow messages={[]} localSeat={1} onSend={onSend} />);
    const input = screen.getByRole('textbox', { name: /chat message/i });
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.submit(input.closest('form'));
    expect(onSend).not.toHaveBeenCalled();
  });

  test('trims whitespace before calling onSend', () => {
    const onSend = jest.fn();
    render(<ChatWindow messages={[]} localSeat={1} onSend={onSend} />);
    const input = screen.getByRole('textbox', { name: /chat message/i });
    fireEvent.change(input, { target: { value: '  hi  ' } });
    fireEvent.submit(input.closest('form'));
    expect(onSend).toHaveBeenCalledWith('hi');
  });
});
