export function HintTooltip({ hint }) {
  if (!hint) return null;
  return (
    <div
      data-testid="hint-tooltip"
      style={{
        marginTop: '0.75rem',
        padding: '0.5rem 0.75rem',
        background: '#1a2a1a',
        border: '1px solid #4a4',
        borderRadius: '6px',
        color: '#8f8',
        fontSize: '0.85rem',
      }}
    >
      💡 <strong>{hint.label ?? 'Basic Strategy'}:</strong> {hint.reasoning}
    </div>
  );
}
