"use client";

export interface TimeSeriesPoint {
  x: number;
  y: number;
}

export interface TimeSeriesSeries {
  name: string;
  color: string;
  points: TimeSeriesPoint[];
}

interface TimeSeriesChartProps {
  title: string;
  unit: string;
  ariaLabel: string;
  series: TimeSeriesSeries[];
  emptyMessage?: string;
}

const WIDTH = 640;
const HEIGHT = 210;
const PAD_LEFT = 56;
const PAD_RIGHT = 16;
const PAD_TOP = 16;
const PAD_BOTTOM = 28;
const PLOT_W = WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_H = HEIGHT - PAD_TOP - PAD_BOTTOM;

function formatTick(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1000) return value.toFixed(0);
  if (abs >= 10) return value.toFixed(1);
  return value.toFixed(2);
}

export function TimeSeriesChart({
  title,
  unit,
  ariaLabel,
  series,
  emptyMessage = "Waiting for samples...",
}: TimeSeriesChartProps) {
  const allPoints = series.flatMap((s) => s.points);
  const hasPoints = allPoints.length > 0;

  let minX = 0;
  let maxX = 1;
  let minY = -1;
  let maxY = 1;

  if (hasPoints) {
    minX = Math.min(...allPoints.map((p) => p.x));
    maxX = Math.max(...allPoints.map((p) => p.x));
    if (maxX === minX) {
      maxX = minX + 1;
    }

    const rawMinY = Math.min(...allPoints.map((p) => p.y));
    const rawMaxY = Math.max(...allPoints.map((p) => p.y));
    if (rawMaxY === rawMinY) {
      const pad = Math.max(Math.abs(rawMaxY) * 0.1, 1);
      minY = rawMinY - pad;
      maxY = rawMaxY + pad;
    } else {
      const pad = (rawMaxY - rawMinY) * 0.1;
      minY = rawMinY - pad;
      maxY = rawMaxY + pad;
    }
  }

  const xScale = (x: number) =>
    PAD_LEFT + ((x - minX) / (maxX - minX)) * PLOT_W;
  const yScale = (y: number) =>
    PAD_TOP + PLOT_H - ((y - minY) / (maxY - minY)) * PLOT_H;
  const yTicks = [0, 0.33, 0.67, 1].map(
    (ratio) => minY + ratio * (maxY - minY)
  );

  return (
    <div className="bg-card space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-sm font-medium">{title}</h3>
          <p className="text-muted-foreground text-xs">{unit}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {series.map((s) => {
            const latest = s.points[s.points.length - 1];
            return (
              <div key={s.name} className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: s.color }}
                />
                <span className="font-medium">{s.name}:</span>
                <span className="text-muted-foreground tabular-nums">
                  {latest ? `${formatTick(latest.y)} ${unit}` : "—"}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {!hasPoints ? (
        <div className="text-muted-foreground flex h-[180px] items-center justify-center rounded-md border border-dashed text-sm">
          {emptyMessage}
        </div>
      ) : (
        <svg
          role="img"
          aria-label={ariaLabel}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="h-[210px] w-full overflow-visible"
        >
          {yTicks.map((tick, idx) => {
            const y = yScale(tick);
            return (
              <g key={idx}>
                <line
                  x1={PAD_LEFT}
                  x2={WIDTH - PAD_RIGHT}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  className="text-border"
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
                <text
                  x={PAD_LEFT - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-muted-foreground text-[10px]"
                >
                  {formatTick(tick)}
                </text>
              </g>
            );
          })}

          {series.map((s) => {
            if (s.points.length === 0) return null;
            const pointsAttr = s.points
              .map((p) => `${xScale(p.x).toFixed(1)},${yScale(p.y).toFixed(1)}`)
              .join(" ");
            return (
              <polyline
                key={s.name}
                fill="none"
                stroke={s.color}
                strokeWidth={1.75}
                strokeLinejoin="round"
                strokeLinecap="round"
                points={pointsAttr}
              />
            );
          })}

          <text
            x={PAD_LEFT}
            y={HEIGHT - 8}
            textAnchor="start"
            className="fill-muted-foreground text-[10px]"
          >
            {`${minX.toFixed(1)} s`}
          </text>
          <text
            x={WIDTH - PAD_RIGHT}
            y={HEIGHT - 8}
            textAnchor="end"
            className="fill-muted-foreground text-[10px]"
          >
            {`${maxX.toFixed(1)} s`}
          </text>
        </svg>
      )}
    </div>
  );
}
