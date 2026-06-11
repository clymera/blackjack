const VARIANT_LABELS = {
  'standard': 'Standard',
  'double-down-madness': 'Double Down Madness',
  'down-under': 'Down Under',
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

const RULE_SUMMARIES = {
  'standard': 'Standard 6-deck blackjack\nDealer stands on soft 17\nDouble on 9–11\nBlackjack pays 3:2',
  'double-down-madness': DDM_RULES,
  'down-under': DOWN_UNDER_RULES,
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
