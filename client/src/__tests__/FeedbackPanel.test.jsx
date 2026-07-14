import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { FeedbackPanel } from '../components/FeedbackPanel';

const correctLog   = [{ action: 'hit',   recommendation: 'hit' }];
const wrongLog     = [{ action: 'stand', recommendation: 'hit' }];
const acceptableLog = [{ action: 'hit',  recommendation: 'double' }];
const splitAccLog  = [{ action: 'hit',   recommendation: 'split' }];
const mixedLog = [
  { action: 'hit',   recommendation: 'hit' },    // correct
  { action: 'hit',   recommendation: 'double' },  // acceptable
  { action: 'stand', recommendation: 'hit' },    // wrong
];

describe('FeedbackPanel', () => {
  test('renders nothing special for empty log', () => {
    render(<FeedbackPanel actionLog={[]} />);
    expect(screen.getByText(/no decisions/i)).toBeInTheDocument();
  });

  test('renders a row for each decision', () => {
    render(<FeedbackPanel actionLog={mixedLog} />);
    expect(screen.getAllByTestId('feedback-row')).toHaveLength(3);
  });

  test('marks correct decision with "Correct"', () => {
    render(<FeedbackPanel actionLog={correctLog} />);
    expect(screen.getByText(/correct/i)).toBeInTheDocument();
  });

  test('marks wrong decision with "Wrong"', () => {
    render(<FeedbackPanel actionLog={wrongLog} />);
    expect(screen.getByText(/wrong/i)).toBeInTheDocument();
  });

  test('marks hit-when-double-recommended as "Acceptable"', () => {
    render(<FeedbackPanel actionLog={acceptableLog} />);
    expect(screen.getByText(/acceptable/i)).toBeInTheDocument();
  });

  test('marks hit-when-split-recommended as "Acceptable"', () => {
    render(<FeedbackPanel actionLog={splitAccLog} />);
    expect(screen.getByText(/acceptable/i)).toBeInTheDocument();
  });

  test('shows player action and recommendation for each row', () => {
    render(<FeedbackPanel actionLog={[{ action: 'stand', recommendation: 'hit' }]} />);
    expect(screen.getByText(/STAND/)).toBeInTheDocument();
    expect(screen.getByText(/HIT/)).toBeInTheDocument();
  });

  test('doubleDown action is marked correct when recommendation is double', () => {
    render(<FeedbackPanel actionLog={[{ action: 'doubleDown', recommendation: 'double' }]} />);
    expect(screen.getByText(/correct/i)).toBeInTheDocument();
    expect(screen.getByText(/DOUBLE DOWN/)).toBeInTheDocument();
  });

  test('split action is marked correct when recommendation is split', () => {
    render(<FeedbackPanel actionLog={[{ action: 'split', recommendation: 'split' }]} />);
    expect(screen.getByText(/correct/i)).toBeInTheDocument();
    // Both "You: SPLIT" and "Strategy: SPLIT" appear — verify at least one exists
    expect(screen.getAllByText(/SPLIT/)).toHaveLength(2);
  });

  test('correctly color-codes a mixed set of decisions', () => {
    render(<FeedbackPanel actionLog={mixedLog} />);
    const rows = screen.getAllByTestId('feedback-row');
    expect(rows).toHaveLength(3);
    expect(screen.getByText(/correct/i)).toBeInTheDocument();
    expect(screen.getByText(/acceptable/i)).toBeInTheDocument();
    expect(screen.getByText(/wrong/i)).toBeInTheDocument();
  });

  test('renders switch action row when switchAction provided', () => {
    const switchAction = { action: 'switch', recommendation: 'switch', reasoning: 'Keep: 14(0) + 11(2) = 2. Switch: 18(2) + 7(1) = 3. Switch cards.' };
    render(<FeedbackPanel actionLog={[]} switchAction={switchAction} />);
    expect(screen.getAllByTestId('feedback-row')).toHaveLength(1);
    expect(screen.getAllByText(/SWITCH/)).toHaveLength(2); // "You: SWITCH" and "Strategy: SWITCH"
    expect(screen.getByText(/correct/i)).toBeInTheDocument();
  });

  test('switch row shows wrong when action contradicts recommendation', () => {
    const switchAction = { action: 'keep', recommendation: 'switch', reasoning: 'Switch cards.' };
    render(<FeedbackPanel actionLog={[]} switchAction={switchAction} />);
    expect(screen.getByText(/wrong/i)).toBeInTheDocument();
  });

  test('switch row shows neutral when no recommendation', () => {
    const switchAction = { action: 'keep', recommendation: null, reasoning: 'No preference — totals are equal.' };
    render(<FeedbackPanel actionLog={[]} switchAction={switchAction} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  test('switch row shows reasoning text', () => {
    const switchAction = { action: 'switch', recommendation: 'switch', reasoning: 'Switch: 19(3) + 18(2) = 5. Switch cards.' };
    render(<FeedbackPanel actionLog={[]} switchAction={switchAction} />);
    expect(screen.getByText(/Switch cards\./)).toBeInTheDocument();
  });

  test('switch row is shown before play decisions', () => {
    const switchAction = { action: 'switch', recommendation: 'switch', reasoning: 'Switch cards.' };
    render(<FeedbackPanel actionLog={correctLog} switchAction={switchAction} />);
    const rows = screen.getAllByTestId('feedback-row');
    expect(rows).toHaveLength(2);
    // First row is the switch row (label "SW")
    expect(rows[0]).toHaveTextContent('SW');
    // Second row is the play decision (#1)
    expect(rows[1]).toHaveTextContent('#1');
  });

  test('renders no decisions when both actionLog empty and no switchAction', () => {
    render(<FeedbackPanel actionLog={[]} switchAction={null} />);
    expect(screen.getByText(/no decisions/i)).toBeInTheDocument();
  });

  test('renders zap action row when zapAction provided', () => {
    const zapAction = { action: 'zap', recommendation: 'zap', reasoning: 'Zap — hard 16 vs dealer 6' };
    render(<FeedbackPanel actionLog={[]} zapAction={zapAction} />);
    expect(screen.getAllByTestId('feedback-row')).toHaveLength(1);
    // Row label "ZAP", plus "You: ZAP" and "Strategy: ZAP"
    expect(screen.getAllByText(/ZAP/)).toHaveLength(3);
    expect(screen.getByText(/correct/i)).toBeInTheDocument();
  });

  test('zap row shows correct when declining matches a non-zap recommendation', () => {
    const zapAction = { action: 'decline', recommendation: 'decline', reasoning: 'Stand — hard 18 vs dealer 2' };
    render(<FeedbackPanel actionLog={[]} zapAction={zapAction} />);
    expect(screen.getByText(/correct/i)).toBeInTheDocument();
  });

  test('zap row shows wrong when action contradicts recommendation', () => {
    const zapAction = { action: 'decline', recommendation: 'zap', reasoning: 'Zap — hard 16 vs dealer 6' };
    render(<FeedbackPanel actionLog={[]} zapAction={zapAction} />);
    expect(screen.getByText(/wrong/i)).toBeInTheDocument();
  });

  test('zap row shows reasoning text', () => {
    const zapAction = { action: 'zap', recommendation: 'zap', reasoning: 'Zap — hard 17 vs dealer A' };
    render(<FeedbackPanel actionLog={[]} zapAction={zapAction} />);
    expect(screen.getByText(/Zap — hard 17 vs dealer A/)).toBeInTheDocument();
  });

  test('zap row is shown before play decisions', () => {
    const zapAction = { action: 'zap', recommendation: 'zap', reasoning: 'Zap — hard 16 vs dealer 6' };
    render(<FeedbackPanel actionLog={correctLog} zapAction={zapAction} />);
    const rows = screen.getAllByTestId('feedback-row');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('ZAP');
    expect(rows[1]).toHaveTextContent('#1');
  });

  test('renders nothing special when zapAction has no action', () => {
    render(<FeedbackPanel actionLog={[]} zapAction={null} />);
    expect(screen.getByText(/no decisions/i)).toBeInTheDocument();
  });
});
