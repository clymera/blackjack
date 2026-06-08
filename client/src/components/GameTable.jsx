import { HandDisplay } from './HandDisplay';
import { ScoreBadge } from './ScoreBadge';
import { ActionBar } from './ActionBar';
import { ShoeStatus } from './ShoeStatus';
import { HintTooltip } from './HintTooltip';
import { FeedbackPanel } from './FeedbackPanel';

export function GameTable({ gameState, roundResult, reshuffled, hint, localSeat, onReady, onHit, onStand, onHint, onNewRound }) {
  // No game state yet (just joined) or between rounds (WAITING) — show lobby
  if (!gameState || gameState.phase === 'WAITING') {
    const players = gameState?.players ?? [];
    return (
      <div style={{ padding: '1.5rem', maxWidth: '600px', margin: '0 auto' }}>
        <h2>Blackjack</h2>
        {players.length > 0 && (
          <p style={{ color: '#aaa' }}>
            Seated: {players.map(p => p.name).join(', ')}
          </p>
        )}
        <button onClick={onReady} style={{ marginTop: '1rem' }}>
          Start Round
        </button>
      </div>
    );
  }

  const { players, dealer, phase, shoeInfo, activeSeat } = gameState;
  const me = players.find(p => p.seat === localSeat) ?? players[0];
  const isRoundOver = phase === 'ROUND_RESULT';
  const isPlayerTurn = phase === 'PLAYING' && activeSeat === localSeat;

  const myResult = roundResult?.outcomes?.find(o => o.seat === localSeat)
    ?? roundResult?.outcomes?.[0];

  return (
    <div style={{ padding: '1.5rem', maxWidth: '600px', margin: '0 auto' }}>
      <h2>Blackjack</h2>

      <section>
        <h3>Dealer <ScoreBadge score={dealer.score} /></h3>
        <HandDisplay cards={dealer.cards} />
      </section>

      {me && (
        <section style={{ marginTop: '1.5rem' }}>
          <h3>{me.name} <ScoreBadge score={me.score} /></h3>
          <HandDisplay cards={me.cards} />
          <p style={{ color: '#aaa', fontSize: '0.85rem' }}>Status: {me.status}</p>
        </section>
      )}

      {myResult && (
        <section style={{ marginTop: '1rem', padding: '0.75rem', background: '#222', borderRadius: '6px' }}>
          <strong>
            {myResult.outcome === 'win' && '🏆 You win!'}
            {myResult.outcome === 'lose' && '💀 You lose.'}
            {myResult.outcome === 'push' && '🤝 Push.'}
            {myResult.outcome === 'blackjack' && '🃏 Blackjack!'}
          </strong>
          <span style={{ marginLeft: '0.5rem', color: '#aaa', fontSize: '0.85rem' }}>
            ({me?.name}: {myResult.playerScore} — Dealer: {roundResult.dealerScore})
          </span>
          <FeedbackPanel actionLog={myResult.actionLog} />
        </section>
      )}

      <HintTooltip hint={hint} />

      <ActionBar
        isPlayerTurn={isPlayerTurn}
        onHit={onHit}
        onStand={onStand}
        onHint={onHint}
        onNewRound={onNewRound}
        showNewRound={isRoundOver}
      />

      <ShoeStatus
        cardsRemaining={shoeInfo.cardsRemaining}
        totalCards={shoeInfo.totalCards}
        reshuffled={reshuffled}
      />
    </div>
  );
}
