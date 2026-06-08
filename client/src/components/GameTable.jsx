import { DealerArea } from './DealerArea';
import { PlayerSeat } from './PlayerSeat';
import { ActionBar } from './ActionBar';
import { ShoeStatus } from './ShoeStatus';
import { HintTooltip } from './HintTooltip';
import { FeedbackPanel } from './FeedbackPanel';

// ── Lobby (no game state yet, or between rounds) ─────────────────────────────

function Lobby({ gameState, onReady }) {
  const players = gameState?.players ?? [];
  return (
    <div style={{ padding: '1.5rem', maxWidth: '400px', margin: '3rem auto', textAlign: 'center' }}>
      <h2>Blackjack</h2>
      {players.length > 0 && (
        <p style={{ color: '#aaa', marginBottom: '1rem' }}>
          At the table: {players.map(p => p.name).join(', ')}
        </p>
      )}
      <button onClick={onReady} style={{ fontSize: '1.1rem', padding: '0.6rem 2rem' }}>
        Start Round
      </button>
    </div>
  );
}

// ── Sidebar — player list ────────────────────────────────────────────────────

function PlayerList({ players, activeSeat, localSeat }) {
  return (
    <aside style={{ width: '160px', flexShrink: 0 }}>
      <h4 style={{ margin: '0 0 0.75rem', color: '#aaa', fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        Players
      </h4>
      {players.map(p => (
        <div
          key={p.seat}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.3rem 0',
            color: p.seat === localSeat ? '#7ab' : '#e8e8e8',
            fontWeight: p.seat === activeSeat ? 'bold' : 'normal',
          }}
        >
          <span style={{ width: '0.75rem', textAlign: 'center', color: '#3d8b3d' }}>
            {p.seat === activeSeat ? '▶' : ''}
          </span>
          <span>{p.name}{p.seat === localSeat ? ' (you)' : ''}</span>
        </div>
      ))}
    </aside>
  );
}

// ── Round result banner for the local player ─────────────────────────────────

function ResultBanner({ myResult, dealerScore, playerName }) {
  if (!myResult) return null;
  const labels = {
    win:       '🏆 You win!',
    lose:      '💀 You lose.',
    push:      '🤝 Push.',
    blackjack: '🃏 Blackjack!',
  };
  return (
    <div style={{ marginTop: '1rem', padding: '0.75rem', background: '#1a1a1a', borderRadius: '6px' }}>
      <strong>{labels[myResult.outcome]}</strong>
      <span style={{ marginLeft: '0.5rem', color: '#aaa', fontSize: '0.85rem' }}>
        ({playerName}: {myResult.playerScore} — Dealer: {dealerScore})
      </span>
      <FeedbackPanel actionLog={myResult.actionLog} />
    </div>
  );
}

// ── Main GameTable ────────────────────────────────────────────────────────────

export function GameTable({ gameState, roundResult, reshuffled, hint, localSeat, onReady, onHit, onStand, onHint, onNewRound }) {
  if (!gameState || gameState.phase === 'WAITING') {
    return <Lobby gameState={gameState} onReady={onReady} />;
  }

  const { players, dealer, phase, shoeInfo, activeSeat } = gameState;
  const me = players.find(p => p.seat === localSeat) ?? players[0];
  const isRoundOver = phase === 'ROUND_RESULT';
  const isPlayerTurn = phase === 'PLAYING' && activeSeat === localSeat;
  const myResult = roundResult?.outcomes?.find(o => o.seat === localSeat)
    ?? roundResult?.outcomes?.[0];

  return (
    <div style={{ display: 'flex', gap: '1.5rem', padding: '1rem', maxWidth: '960px', margin: '0 auto' }}>

      {/* ── main table area ── */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <h2 style={{ marginTop: 0 }}>Blackjack</h2>

        {/* Dealer */}
        <div style={{ marginBottom: '1.5rem' }}>
          <DealerArea dealer={dealer} />
        </div>

        {/* All player seats */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
          {players.map(p => (
            <PlayerSeat
              key={p.seat}
              player={p}
              isActive={p.seat === activeSeat}
              isLocal={p.seat === localSeat}
            />
          ))}
        </div>

        <ResultBanner
          myResult={myResult}
          dealerScore={roundResult?.dealerScore}
          playerName={me?.name}
        />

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

      {/* ── player list sidebar ── */}
      <PlayerList players={players} activeSeat={activeSeat} localSeat={localSeat} />
    </div>
  );
}
