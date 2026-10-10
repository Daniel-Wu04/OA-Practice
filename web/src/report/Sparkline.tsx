import styles from './HistoryPage.module.css';

const WIDTH = 160;
const HEIGHT = 40;
const PAD = 4;

/** `values` (oldest → newest) scaled into the box; the y axis runs from `min` (bottom) to `max` (top). */
export function sparklinePoints(values: number[], min: number, max: number): { x: number; y: number }[] {
  const span = max - min || 1;
  return values.map((value, i) => ({
    x: values.length === 1 ? WIDTH / 2 : PAD + (i * (WIDTH - 2 * PAD)) / (values.length - 1),
    y: HEIGHT - PAD - ((value - min) / span) * (HEIGHT - 2 * PAD),
  }));
}

export function Sparkline({
  values,
  min,
  max,
  label,
}: {
  /** Oldest → newest. Must be non-empty. */
  values: number[];
  min: number;
  max: number;
  /** Accessible description, e.g. "Outcome, oldest to newest, latest 71%". */
  label: string;
}) {
  const points = sparklinePoints(values, min, max);
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const last = points[points.length - 1];
  return (
    <svg
      className={styles.sparkline}
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={label}
    >
      <path d={d} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {last && <circle cx={last.x} cy={last.y} r={3} fill="currentColor" />}
    </svg>
  );
}
