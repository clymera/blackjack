const VARIANT_LABELS = {
  'standard': 'Standard',
  'double-down-madness': 'Double Down Madness',
  'down-under': 'Down Under',
  'free-bet': 'Free Bet',
  'blackjack-switch': 'Blackjack Switch',
  'zappit': 'Zappit',
  'zombie': 'Zombie',
};

const DDM_RULES = [
  'One card dealt to start',
  'Double on any hand (any number of cards)',
  'Re-doubling allowed',
  'Ace + 1 card locked after double',
  'No splits',
  'Dealer 22 → all standing hands push',
  'Dealer blackjack beats all (no player BJ push)',
].join('\n');

const DOWN_UNDER_RULES = [
  'Electronic reader reveals hole card tier (small/medium/high)',
  'Dealer peeks on Ace or 10-value upcard',
  'Re-split any pair except aces (up to 4 hands)',
  'Split aces: one card each, no re-splitting',
  'Double on any two-card hand including after split',
  'Dealer 22 → all standing hands push (player blackjack wins)',
  'Blackjack pays 3:2',
].join('\n');

const FREE_BET_RULES = [
  'Free Double on hard 9, 10, or 11 (two cards) — no chip cost',
  'Regular doubles still available on all other two-card hands',
  'Free Split on any pair except 10-value cards (10, J, Q, K)',
  'Re-split pairs up to 4 hands, including aces',
  'Double after split allowed',
  'Dealer hits soft 17',
  'Dealer 22 → all hands push (no player bust exemption)',
  'Blackjack pays 3:2',
].join('\n');

const SWITCH_RULES = [
  'Two equal bets required each round',
  'After deal: switch second cards between hands, or keep as dealt',
  'Switching to blackjack counts as 21 (no bonus payout)',
  'Dealer peeks on Ace or 10-value upcard',
  'Dealer blackjack: all lose except natural player blackjack pushes',
  'Dealer 22 → all hands push (natural player blackjack wins)',
  'Blackjack pays even money (1:1)',
  'Double on any two-card hand; double after split',
  'Resplit up to 4 hands',
].join('\n');

const ZAPPIT_RULES = [
  'Zap a hard 15-18 (first two cards) for two fresh cards — soft hands don\'t qualify',
  'Zap decision happens before the dealer peeks for blackjack',
  'Blackjack before zapping pays 3:2',
  'Blackjack after zapping is an automatic winner, paid even money (1:1)',
  'Dealer hits soft 17',
  'Dealer 22 → all other standing hands push',
  'Double after split allowed',
  'Split aces: one card each, no re-splitting',
].join('\n');

const ZOMBIE_RULES = [
  'Dealer up-card 7-A + player bust (incl. after double/split) → bet is "boxed"',
  'Boxed bet wins (paid 1:1) if the dealer then busts with 23+',
  'Boxed bet loses if the dealer busts with exactly 22, or doesn\'t bust',
  'Dealer up-card 2-6: a bust just loses normally, no boxing',
  'Dealer 22 → all other standing hands push (blackjack still wins)',
  'Dealer hits soft 17, peeks for blackjack',
  'Double on any two-card hand; double after split',
  'Split aces: one card each, no re-splitting',
].join('\n');

const RULE_SUMMARIES = {
  'standard': 'Standard 6-deck blackjack\nDealer stands on soft 17\nDouble on 9–11\nBlackjack pays 3:2',
  'double-down-madness': DDM_RULES,
  'down-under': DOWN_UNDER_RULES,
  'free-bet': FREE_BET_RULES,
  'blackjack-switch': SWITCH_RULES,
  'zappit': ZAPPIT_RULES,
  'zombie': ZOMBIE_RULES,
};

export function VariantBadge({ variant }) {
  if (!variant || variant === 'standard') return null;

  const label = VARIANT_LABELS[variant] ?? variant;
  const tooltip = RULE_SUMMARIES[variant] ?? '';

  return (
    <span
      title={tooltip}
      style={{
        fontSize: '0.75rem',
        padding: '0.2rem 0.55rem',
        background: '#1a3a5c',
        border: '1px solid #2a6496',
        borderRadius: '12px',
        color: '#90caf9',
        cursor: 'help',
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </span>
  );
}
