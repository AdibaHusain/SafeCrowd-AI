import { LEVEL_COLOR, LEVEL_TEXT } from '../lib/levels.js';

export default function ZoneGrid({ zones }) {
  if (!zones) return <p className="muted small">Zones appear when a reading includes a density map.</p>;
  const { rows, cols, counts, levels, hotspot } = zones;
  return (
    <div>
      <div className="zones" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {counts.map((row, i) => row.map((c, j) => {
          const lv = levels[i][j];
          const hot = hotspot && hotspot.row === i && hotspot.col === j;
          return (
            <div key={`${i}-${j}`} className={`zone${hot ? ' hot' : ''}`} style={{ '--c': LEVEL_COLOR[lv] }} title={`Row ${i + 1}, column ${j + 1}: ${Math.round(c)} people (${LEVEL_TEXT[lv]})`}>
              <b>{Math.round(c)}</b>
              <span>{LEVEL_TEXT[lv]}</span>
            </div>
          );
        }))}
      </div>
      {hotspot && (
        <p className="small muted zone-note">
          Busiest area: row {hotspot.row + 1}, column {hotspot.col + 1}, {Math.round(hotspot.share * 100)}% of everyone in view.
        </p>
      )}
    </div>
  );
}
