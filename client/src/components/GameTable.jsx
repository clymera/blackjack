import { DealerArea } from './DealerArea';
import { PlayerSeat } from './PlayerSeat';
import { ActionBar } from './ActionBar';
import { ShoeStatus } from './ShoeStatus';
import { HintTooltip } from './HintTooltip';
import { FeedbackPanel } from './FeedbackPanel';
import { BettingPanel } from './BettingPanel';
import { ChipDisplay } from './ChipDisplay';
import { Leaderboard } from './Leaderboard';
import { VariantBadge } from './VariantBadge';
import { BetDisplay } from './BetDisplay';
import { ChatWindow } from './ChatWindow';
import { useIsMobile } from '../hooks/useIsMobile';

// ── Out of chips modal ────────────────────────────────────────────────────────

function OutOfChipsModal({ onBuyChips, onLeave }) {
  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100,
    }}>
      <div style={{
        background: '#1a1a2e', border: '1px solid #2a2a3e', borderRadius: '10px',
        padding: '2rem', textAlign: 'center', maxWidth: '340px',
      }}>
        <h3 style={{ marginTop: 0 }}>Out of Chips!</h3>
        <p style={{ color: '#aaa' }}>Buy more to keep playing.</p>
        <div style={{ marginBottom: '1.25rem' }}>
          {[100, 500, 1000].map(amt => (
            <button key={amt} onClick={() => onBuyChips(amt)}
              style={{ margin: '0 0.3rem', padding: '0.4rem 0.9rem', fontSize: '0.95rem' }}>
              +{amt}
            </button>
          ))}
        </div>
        <button onClick={onLeave}
          style={{ color: '#888', background: 'transparent', border: '1px solid #555',
            padding: '0.4rem 1.2rem', borderRadius: '4px', cursor: 'pointer' }}>
          Leave Table
        </button>
      </div>
    </div>
  );
}


// ── Round result banner ───────────────────────────────────────────────────────

const OUTCOME_LABELS = {
  win:       'You win!',
  lose:      'You lose.',
  push:      'Push.',
  blackjack: 'Blackjack!',
};

const OUTCOME_COLORS = {
  win:       '#4caf50',
  blackjack: '#4caf50',
  lose:      '#f44336',
  push:      '#aaa',
};

export function ResultBanner({ myResult, dealerScore, playerName, preRoundBalance }) {
  if (!myResult) return null;

  const netChange = preRoundBalance !== null && preRoundBalance !== undefined ? myResult.chipBalance - preRoundBalance : null;
  const netColor  = netChange > 0 ? '#4caf50' : netChange < 0 ? '#f44336' : '#aaa';
  const netText   = netChange !== null ? `${netChange > 0 ? '+' : ''}${netChange} chips` : null;

  const handResults = myResult.handResults;
  const isMultiHand = handResults && handResults.length > 1;

  return (
    <div style={{ marginTop: '1rem', padding: '0.75rem', background: '#1a1a1a', borderRadius: '6px' }}>
      {isMultiHand ? (
        // Split-hand display: one row per hand, net total on its own line below
        <>
          {handResults.map((h, i) => (
            <div key={i} style={{ marginBottom: '0.3rem', fontSize: '0.9rem' }}>
              <span style={{ color: '#aaa', marginRight: '0.4rem' }}>Hand {i + 1}:</span>
              <strong style={{ color: OUTCOME_COLORS[h.outcome] }}>
                {OUTCOME_LABELS[h.outcome]}
              </strong>
              <span style={{ marginLeft: '0.5rem', color: '#aaa', fontSize: '0.85rem' }}>
                ({playerName}: {h.playerScore} — Dealer: {dealerScore})
              </span>
              {h.bet !== null && h.bet !== undefined && (
                <span style={{ marginLeft: '0.5rem', fontSize: '0.82rem' }}>
                  <BetDisplay bet={h.bet} freeBetAmount={h.freeBetAmount} />
                </span>
              )}
            </div>
          ))}
          {netText && (
            <div style={{ marginTop: '0.4rem', fontWeight: 'bold', color: netColor }}>
              {netText}
            </div>
          )}
        </>
      ) : (
        // Single-hand display: outcome, score, and net all on one line
        <>
          <strong>{OUTCOME_LABELS[myResult.outcome]}</strong>
          <span style={{ marginLeft: '0.5rem', color: '#aaa', fontSize: '0.85rem' }}>
            ({playerName}: {myResult.playerScore} — Dealer: {dealerScore})
          </span>
          {netText && (
            <span style={{ marginLeft: '0.75rem', fontWeight: 'bold', color: netColor }}>
              {netText}
            </span>
          )}
        </>
      )}
      <FeedbackPanel actionLog={myResult.actionLog} switchAction={myResult.switchAction} zapAction={myResult.zapAction} />
    </div>
  );
}

// ── Main GameTable ────────────────────────────────────────────────────────────

export function GameTable({ gameState, roundResult, reshuffled, hint, localSeat, preRoundBalance, showCardCount, chatMessages, disconnectedSeats, onSendChat, onBuyChips, onPlaceBet, onSitOut, onHit, onStand, onDoubleDown, onSplit, onHint, onSwitch, onKeep, onSwitchHint, onZap, onDeclineZap, onNewRound, onLeave, onBack }) {
  const isMobile = useIsMobile();

  if (!gameState || gameState.phase === 'WAITING') {
    return (
      <div style={{ padding: '1.5rem', maxWidth: '400px', margin: '3rem auto', textAlign: 'center' }}>
        <h2>Blackjack</h2>
        <p style={{ color: '#aaa' }}>Connecting…</p>
      </div>
    );
  }

  const { players, dealer, phase, shoeInfo, activeSeat, canDoubleDown, canAffordDouble, isFreeDouble, canSplit, canAffordSplit, isFreeSplit, switchDecisions, zapDecisions, variant, turnDeadline } = gameState;

  const isBetting       = phase === 'BETTING';
  const isRoundOver     = phase === 'ROUND_RESULT';
  const isPlayerTurn    = phase === 'PLAYING' && activeSeat === localSeat;
  const isSwitchVariant = variant === 'blackjack-switch';
  const myDecided       = isSwitchVariant && switchDecisions?.[localSeat] === true;
  const isPreSwitchTurn = isPlayerTurn && isSwitchVariant && !myDecided;
  const isZapVariant    = variant === 'zappit';
  const myZapDecided    = isZapVariant && zapDecisions?.[localSeat] === true;
  const isPreZapTurn    = isPlayerTurn && isZapVariant && !myZapDecided;
  const isPlayTurn      = isPlayerTurn && (!isSwitchVariant || myDecided) && (!isZapVariant || myZapDecided);
  // Any player who hasn't yet decided switch/keep can view the switch hint.
  const canViewSwitchHint = phase === 'PLAYING' && isSwitchVariant && !myDecided;
  const myResult = roundResult?.outcomes?.find(o => o.seat === localSeat)
    ?? roundResult?.outcomes?.[0];

  // Settlement zeroes all bets in the game state before broadcasting. Re-inject
  // pre-settlement bet amounts from roundResult so the seat display stays correct.
  const displayPlayers = isRoundOver && roundResult
    ? players.map(p => {
        const result = roundResult.outcomes?.find(o => o.seat === p.seat);
        if (!result?.handResults) return p;
        return {
          ...p,
          currentBet: result.handResults[0]?.bet ?? p.currentBet,
          hands: p.hands.map((h, i) => ({
            ...h,
            bet: result.handResults[i]?.bet ?? h.bet,
            freeBetAmount: result.handResults[i]?.freeBetAmount ?? h.freeBetAmount ?? 0,
          })),
        };
      })
    : players;

  const me = displayPlayers.find(p => p.seat === localSeat) ?? displayPlayers[0];
  const showOutOfChips = isRoundOver && (me?.chipBalance ?? 0) === 0;
  const meIsInactive = me?.isInactive ?? false;
  const meSittingOut = me?.sittingOut ?? false;

  const sidebar = (
    <div style={isMobile
      ? { display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '1rem' }
      : { display: 'flex', flexDirection: 'column', gap: '1rem', flexShrink: 0 }
    }>
      <Leaderboard
        players={displayPlayers}
        activeSeat={activeSeat}
        localSeat={localSeat}
        phase={phase}
        roundResult={roundResult}
        isMobile={isMobile}
      />
      <ChatWindow
        messages={chatMessages ?? []}
        localSeat={localSeat}
        onSend={onSendChat}
        isMobile={isMobile}
      />
    </div>
  );

  return (
    <div style={{
      display: 'flex',
      flexDirection: isMobile ? 'column' : 'row',
      gap: '1.5rem',
      padding: isMobile ? '0.75rem' : '1rem',
      maxWidth: isMobile ? '100%' : '960px',
      margin: '0 auto',
      boxSizing: 'border-box',
    }}>

      {showOutOfChips && <OutOfChipsModal onBuyChips={onBuyChips} onLeave={onLeave} />}

      {/* ── main area: switches between betting and table ── */}
      <div style={{ flex: 1, minWidth: 0 }}>
        {isBetting ? (
          <BettingPanel
            key="betting"
            gameState={gameState}
            localSeat={localSeat}
            onBuyChips={onBuyChips}
            onPlaceBet={onPlaceBet}
            onSitOut={onSitOut}
            onLeave={onLeave}
            onBack={onBack}
            isMobile={isMobile}
          />
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0 }}>Blackjack</h2>
              <VariantBadge variant={variant} />
              {me && <ChipDisplay balance={me.chipBalance} prevBalance={isRoundOver ? preRoundBalance : null} />}
            </div>

            <div style={{ marginBottom: '1.5rem' }}>
              <DealerArea dealer={dealer} />
            </div>

            {meIsInactive && meSittingOut && (
              <div style={{
                marginBottom: '1rem',
                padding: '0.75rem 1rem',
                background: '#1a1000',
                border: '1px solid #5a3a00',
                borderRadius: '6px',
                display: 'flex',
                alignItems: 'center',
                gap: '1rem',
                flexWrap: 'wrap',
              }}>
                <span style={{ color: '#ffa726', fontSize: '0.9rem' }}>
                  You were marked inactive. You&apos;ll sit out until the round ends.
                </span>
                {onBack && (
                  <button
                    onClick={onBack}
                    style={{
                      padding: '0.4rem 1.2rem',
                      background: '#1a5c1a',
                      border: '1px solid #3d8b3d',
                      borderRadius: '4px',
                      color: '#fff',
                      cursor: 'pointer',
                      fontSize: '0.85rem',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    I&apos;m Back
                  </button>
                )}
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
              {displayPlayers.map(p => (
                <PlayerSeat
                  key={p.seat}
                  player={p}
                  isActive={p.seat === activeSeat}
                  isLocal={p.seat === localSeat}
                  turnDeadline={p.seat === activeSeat ? turnDeadline : null}
                  isDisconnected={disconnectedSeats?.has(p.seat) ?? false}
                />
              ))}
            </div>

            <ResultBanner
              myResult={myResult}
              dealerScore={roundResult?.dealerScore}
              playerName={me?.name}
              preRoundBalance={preRoundBalance}
            />

            <HintTooltip hint={hint} />

            <ActionBar
              isPlayerTurn={isPlayTurn}
              canDoubleDown={isPlayTurn && canDoubleDown}
              canAffordDouble={isPlayTurn && (canAffordDouble ?? canDoubleDown)}
              isFreeDouble={isPlayTurn && (isFreeDouble ?? false)}
              canSplit={isPlayTurn && canSplit}
              canAffordSplit={isPlayTurn && (canAffordSplit ?? canSplit)}
              isFreeSplit={isPlayTurn && (isFreeSplit ?? false)}
              isPreSwitchTurn={isPreSwitchTurn}
              canViewSwitchHint={canViewSwitchHint}
              isPreZapTurn={isPreZapTurn}
              onHit={onHit}
              onStand={onStand}
              onDoubleDown={onDoubleDown}
              onSplit={onSplit}
              onHint={onHint}
              onSwitch={onSwitch}
              onKeep={onKeep}
              onSwitchHint={onSwitchHint}
              onZap={onZap}
              onDeclineZap={onDeclineZap}
              onNewRound={onNewRound}
              showNewRound={isRoundOver}
              isMobile={isMobile}
            />

            <ShoeStatus
              cardsRemaining={shoeInfo.cardsRemaining}
              totalCards={shoeInfo.totalCards}
              reshuffled={reshuffled}
              runningCount={shoeInfo.runningCount}
              trueCount={shoeInfo.trueCount}
              showCardCount={showCardCount}
            />
          </>
        )}
      </div>

      {/* ── sidebar: right on desktop, bottom on mobile ── */}
      {sidebar}

    </div>
  );
}
