import { LineChart, Line, BarChart, Bar, XAxis, YAxis, LabelList } from 'recharts';

const VARIANT_LABELS = {
  'standard': 'Standard',
  'double-down-madness': 'Double Down Madness',
  'down-under': 'Down Under',
  'free-bet': 'Free Bet',
  'blackjack-switch': 'Blackjack Switch',
};

function Stat({ label, value }) {
  return (
    <div>
      <div style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#e8e8e8', lineHeight: 1.1 }}>{value}</div>
      <div style={{ fontSize: '0.75rem', color: '#888', marginTop: '0.2rem' }}>{label}</div>
    </div>
  );
}

export function ActivityPanel({ activity }) {
  if (!activity) return null;

  const {
    totalRoundsAllTime, totalRoundsToday, handsPerHour, hourlyRoundCounts = [],
    peakConcurrentPlayers, currentActivePlayers, averageRoundDuration, variantBreakdown = {},
  } = activity;

  const sparklineData = hourlyRoundCounts.map((count, i) => ({ hour: i, count }));

  const totalVariantRounds = Object.values(variantBreakdown).reduce((sum, n) => sum + n, 0);
  const variantData = Object.entries(variantBreakdown).map(([name, count]) => {
    const pct = totalVariantRounds > 0 ? Math.round((count / totalVariantRounds) * 100) : 0;
    return { name: VARIANT_LABELS[name] ?? name, count, label: `${count} (${pct}%)` };
  });

  return (
    <div style={{ padding: '1rem', background: '#111c2c', border: '1px solid #22334a', borderRadius: '8px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '1rem' }}>
        <Stat label="Total rounds" value={totalRoundsAllTime} />
        <Stat label="Rounds today" value={totalRoundsToday} />
        <Stat label="Active / peak players" value={`${currentActivePlayers} / ${peakConcurrentPlayers} peak`} />
        <Stat label="Avg round duration" value={`${averageRoundDuration}s`} />
      </div>

      <div style={{ marginTop: '1rem' }}>
        <div style={{ fontSize: '0.75rem', color: '#888' }}>
          Hands per hour: <span style={{ color: '#e8e8e8', fontWeight: 'bold' }}>{handsPerHour}</span>
        </div>
        <LineChart width={160} height={36} data={sparklineData} margin={{ top: 4, right: 2, bottom: 2, left: 2 }}>
          <Line type="monotone" dataKey="count" stroke="#90caf9" strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </div>

      {variantData.length > 0 && (
        <div style={{ marginTop: '1rem' }}>
          <div style={{ fontSize: '0.75rem', color: '#888', marginBottom: '0.4rem' }}>Variant breakdown</div>
          <BarChart
            width={360}
            height={Math.max(60, variantData.length * 32)}
            data={variantData}
            layout="vertical"
            margin={{ top: 4, right: 70, bottom: 4, left: 8 }}
          >
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="name" width={110} tick={{ fill: '#ccc', fontSize: 11 }} />
            <Bar dataKey="count" fill="#4a90d9" isAnimationActive={false}>
              <LabelList dataKey="label" position="right" fill="#ccc" fontSize={11} />
            </Bar>
          </BarChart>
        </div>
      )}
    </div>
  );
}
