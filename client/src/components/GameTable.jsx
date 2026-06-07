import { HandDisplay } from './HandDisplay';
import { ScoreBadge } from './ScoreBadge';
import { ActionBar } from './ActionBar';
import { ShoeStatus } from './ShoeStatus';
import { HintTooltip } from './HintTooltip';
import { FeedbackPanel } from './FeedbackPanel';

export function GameTable({ gameState, roundResult, reshuffled, hint, onHit, onStand, onHint, onNewRound }) {
  if (!gameState) return <p>Waiting for game state…</p>;

  const { player, dealer, phase, shoeInfo } = gameState;
  const isEnded = phase === 'ENDED';
  const isPlayerTurn = phase === 'PLAYING' && player.status === 'playing';

  return (
    <div style={{ padding: '1.5rem', maxWidth: '600px', margin: '0 auto' }}>
      <h2>Blackjack</h2>

      <section>
        <h3>Dealer <ScoreBadge score={dealer.score} /></h3>
        <HandDisplay cards={dealer.cards} />
      </section>

      <section style={{ marginTop: '1.5rem' }}>
        <h3>{player.name} <ScoreBadge score={player.score} /></h3>
        <HandDisplay cards={player.cards} />
        <p style={{ color: '#aaa', fontSize: '0.85rem' }}>Status: {player.status}</p>
      </section>

      {roundResult && (
        <section style={{ marginTop: '1rem', padding: '0.75rem', background: '#222', borderRadius: '6px' }}>
          <strong>
            {roundResult.outcome === 'win' && '🏆 You win!'}
            {roundResult.outcome === 'lose' && '💀 You lose.'}
            {roundResult.outcome === 'push' && '🤝 Push.'}
            {roundResult.outcome === 'blackjack' && '🃏 Blackjack!'}
          </strong>
          <span style={{ marginLeft: '0.5rem', color: '#aaa', fontSize: '0.85rem' }}>
            ({player.name}: {roundResult.playerScore} — Dealer: {roundResult.dealerScore})
          </span>
          <FeedbackPanel actionLog={roundResult.actionLog} />
        </section>
      )}

      <HintTooltip hint={hint} />

      <ActionBar
        isPlayerTurn={isPlayerTurn}
        onHit={onHit}
        onStand={onStand}
        onHint={onHint}
        onNewRound={onNewRound}
        showNewRound={isEnded}
      />

      <ShoeStatus
        cardsRemaining={shoeInfo.cardsRemaining}
        totalCards={shoeInfo.totalCards}
        reshuffled={reshuffled}
      />
    </div>
  );
}
