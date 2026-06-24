import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import { ChatWindow } from '../components/ChatWindow';

const messages = [
  { seat: 1, name: 'Alice', message: 'Hello!', timestamp: 1000 },
  { seat: 2, name: 'Bob', message: 'Good luck', timestamp: 1001 },
];

describe('ChatWindow — desktop', () => {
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

describe('ChatWindow — mobile', () => {
  test('renders in collapsed state by default on mobile', () => {
    render(<ChatWindow messages={[]} localSeat={1} onSend={() => {}} isMobile={true} />);
    expect(screen.queryByRole('textbox', { name: /chat message/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /open chat/i })).toBeInTheDocument();
  });

  test('expands when toggle button is clicked', () => {
    render(<ChatWindow messages={[]} localSeat={1} onSend={() => {}} isMobile={true} />);
    fireEvent.click(screen.getByRole('button', { name: /open chat/i }));
    expect(screen.getByRole('textbox', { name: /chat message/i })).toBeInTheDocument();
  });

  test('collapses when toggled again', () => {
    render(<ChatWindow messages={[]} localSeat={1} onSend={() => {}} isMobile={true} />);
    fireEvent.click(screen.getByRole('button', { name: /open chat/i }));
    fireEvent.click(screen.getByRole('button', { name: /close chat/i }));
    expect(screen.queryByRole('textbox', { name: /chat message/i })).not.toBeInTheDocument();
  });

  test('does not show unread badge when there are no new messages', () => {
    render(<ChatWindow messages={messages} localSeat={1} onSend={() => {}} isMobile={true} />);
    expect(screen.queryByTestId('unread-badge')).not.toBeInTheDocument();
  });

  test('shows unread badge when new messages arrive while collapsed', () => {
    const { rerender } = render(
      <ChatWindow messages={messages} localSeat={1} onSend={() => {}} isMobile={true} />
    );
    const newMessages = [
      ...messages,
      { seat: 3, name: 'Carol', message: 'Nice hand!', timestamp: 1002 },
    ];
    rerender(<ChatWindow messages={newMessages} localSeat={1} onSend={() => {}} isMobile={true} />);
    expect(screen.getByTestId('unread-badge')).toBeInTheDocument();
    expect(screen.getByTestId('unread-badge')).toHaveTextContent('1');
  });

  test('clears unread badge when chat is opened', () => {
    const { rerender } = render(
      <ChatWindow messages={messages} localSeat={1} onSend={() => {}} isMobile={true} />
    );
    const newMessages = [
      ...messages,
      { seat: 3, name: 'Carol', message: 'Nice hand!', timestamp: 1002 },
    ];
    rerender(<ChatWindow messages={newMessages} localSeat={1} onSend={() => {}} isMobile={true} />);
    fireEvent.click(screen.getByRole('button', { name: /open chat/i }));
    expect(screen.queryByTestId('unread-badge')).not.toBeInTheDocument();
  });

  test('shows messages when expanded', () => {
    render(<ChatWindow messages={messages} localSeat={1} onSend={() => {}} isMobile={true} />);
    fireEvent.click(screen.getByRole('button', { name: /open chat/i }));
    expect(screen.getByText('Alice:')).toBeInTheDocument();
    expect(screen.getByText('Hello!')).toBeInTheDocument();
  });

  test('sends message when open on mobile', () => {
    const onSend = jest.fn();
    render(<ChatWindow messages={[]} localSeat={1} onSend={onSend} isMobile={true} />);
    fireEvent.click(screen.getByRole('button', { name: /open chat/i }));
    const input = screen.getByRole('textbox', { name: /chat message/i });
    fireEvent.change(input, { target: { value: 'Hey!' } });
    fireEvent.submit(input.closest('form'));
    expect(onSend).toHaveBeenCalledWith('Hey!');
  });
});
