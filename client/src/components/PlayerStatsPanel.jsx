import { useState, useMemo, Fragment } from 'react';
import { PieChart, Pie, Cell } from 'recharts';
import { formatRelativeTime } from '../utils/formatTime';
import { VARIANT_LABELS } from '../utils/variantLabels';

const MIN_HANDS = 5;

const COLUMNS = [
  { key: 'name', label: 'Player' },
  { key: 'totalHands', label: 'Hands' },
  { key: 'winRate', label: 'Win Rate' },
  { key: 'blackjacksHit', label: 'Blackjacks' },
  { key: 'strategyAccuracy', label: 'Accuracy' },
  { key: 'favoriteVariant', label: 'Favorite Variant' },
  { key: 'lastSeenAt', label: 'Last Seen' },
];

function accuracyColor(pct) {
  if (pct >= 85) return '#4caf50';
  if (pct >= 70) return '#e0a030';
  return '#f44336';
}

function sortValue(player, key) {
  if (key === 'lastSeenAt') return player.lastSeenAt ? new Date(player.lastSeenAt).getTime() : 0;
  if (key === 'name' || key === 'favoriteVariant') return (player[key] || '').toLowerCase();
  return player[key] ?? 0;
}

const OUTCOME_COLORS = { Wins: '#4caf50', Losses: '#f44336', Pushes: '#888' };
const ACCURACY_COLORS = { Correct: '#4caf50', Incorrect: '#f44336' };

function PlayerDetail({ player }) {
  const outcomeData = [
    { name: 'Wins', value: player.wins },
    { name: 'Losses', value: player.losses },
    { name: 'Pushes', value: player.pushes },
  ].filter((d) => d.value > 0);

  const accuracy = Math.round(player.strategyAccuracy);
  const accuracyData = [
    { name: 'Correct', value: accuracy },
    { name: 'Incorrect', value: 100 - accuracy },
  ].filter((d) => d.value > 0);

  return (
    <div style={{ display: 'flex', gap: '2rem', padding: '0.75rem 1rem', background: '#0c1521', flexWrap: 'wrap' }}>
      <div>
        <div style={{ fontSize: '0.7rem', color: '#888', marginBottom: '0.25rem', textAlign: 'center' }}>Win / Loss / Push</div>
        <PieChart width={140} height={100}>
          <Pie data={outcomeData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={40} isAnimationActive={false}>
            {outcomeData.map((entry) => <Cell key={entry.name} fill={OUTCOME_COLORS[entry.name]} />)}
          </Pie>
        </PieChart>
      </div>
      <div>
        <div style={{ fontSize: '0.7rem', color: '#888', marginBottom: '0.25rem', textAlign: 'center' }}>Decision Accuracy</div>
        <PieChart width={140} height={100}>
          <Pie data={accuracyData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={40} isAnimationActive={false}>
            {accuracyData.map((entry) => <Cell key={entry.name} fill={ACCURACY_COLORS[entry.name]} />)}
          </Pie>
        </PieChart>
      </div>
    </div>
  );
}

export function PlayerStatsPanel({ players = [] }) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState('winRate');
  const [sortDir, setSortDir] = useState('desc');
  const [expanded, setExpanded] = useState(null);

  const rows = useMemo(() => {
    const eligible = players.filter((p) => p.totalHands >= MIN_HANDS);
    const term = search.trim().toLowerCase();
    const filtered = term ? eligible.filter((p) => p.name.toLowerCase().includes(term)) : eligible;

    return [...filtered].sort((a, b) => {
      const av = sortValue(a, sortKey);
      const bv = sortValue(b, sortKey);
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [players, search, sortKey, sortDir]);

  function handleSort(key) {
    if (key === sortKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' || key === 'favoriteVariant' ? 'asc' : 'desc');
    }
  }

  return (
    <div style={{ padding: '1rem', background: '#111c2c', border: '1px solid #22334a', borderRadius: '8px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
        <div style={{ fontSize: '0.75rem', color: '#888' }}>Player Stats</div>
        <input
          type="text"
          placeholder="Search players…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search players"
          style={{
            padding: '0.35rem 0.6rem', borderRadius: '4px', border: '1px solid #333',
            background: '#0c1521', color: '#e8e8e8', fontSize: '0.8rem',
          }}
        />
      </div>

      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
        <thead>
          <tr>
            {COLUMNS.map((col) => (
              <th
                key={col.key}
                onClick={() => handleSort(col.key)}
                style={{
                  textAlign: 'left', padding: '0.4rem 0.5rem', color: '#aaa',
                  borderBottom: '1px solid #22334a', cursor: 'pointer', userSelect: 'none',
                  whiteSpace: 'nowrap',
                }}
              >
                {col.label}{sortKey === col.key ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={COLUMNS.length} style={{ padding: '0.75rem', color: '#666', textAlign: 'center' }}>
                No players found.
              </td>
            </tr>
          )}
          {rows.map((p) => (
            <Fragment key={p.name}>
              <tr
                data-testid="player-row"
                onClick={() => setExpanded((prev) => (prev === p.name ? null : p.name))}
                style={{ cursor: 'pointer', borderBottom: '1px solid #1a2536' }}
              >
                <td style={{ padding: '0.4rem 0.5rem', color: '#e8e8e8' }}>{p.name}</td>
                <td style={{ padding: '0.4rem 0.5rem', color: '#ccc' }}>{p.totalHands}</td>
                <td style={{ padding: '0.4rem 0.5rem', color: '#ccc' }}>{p.winRate.toFixed(1)}%</td>
                <td style={{ padding: '0.4rem 0.5rem', color: '#ccc' }}>{p.blackjacksHit}</td>
                <td
                  data-testid="accuracy-cell"
                  style={{ padding: '0.4rem 0.5rem', color: accuracyColor(p.strategyAccuracy), fontWeight: 'bold' }}
                >
                  {p.strategyAccuracy.toFixed(1)}%
                </td>
                <td style={{ padding: '0.4rem 0.5rem', color: '#ccc' }}>
                  {VARIANT_LABELS[p.favoriteVariant] ?? p.favoriteVariant ?? '—'}
                </td>
                <td style={{ padding: '0.4rem 0.5rem', color: '#888' }}>{formatRelativeTime(p.lastSeenAt)}</td>
              </tr>
              {expanded === p.name && (
                <tr>
                  <td colSpan={COLUMNS.length} style={{ padding: 0 }}>
                    <PlayerDetail player={p} />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
