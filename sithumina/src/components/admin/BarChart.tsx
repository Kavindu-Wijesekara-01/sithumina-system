"use client";

export interface BarDatum {
  label: string;
  subLabel?: string;
  value: number;
  color: string;
}

interface BarChartProps {
  data: BarDatum[];
  averageLine?: number | null;
  unit?: string;
  height?: number;
  emptyText?: string;
}

export default function BarChart({
  data,
  averageLine = null,
  unit = "km",
  height = 220,
  emptyText = "No mileage intervals to chart yet.",
}: BarChartProps) {
  if (!data || data.length === 0) {
    return (
      <div className="p-6 text-center text-xs text-gray-500 border border-dashed border-gray-300 rounded-lg bg-gray-50">
        {emptyText}
      </div>
    );
  }

  const maxVal = Math.max(
    ...data.map((d) => d.value),
    averageLine && averageLine > 0 ? averageLine : 0,
    1
  );
  const padTop = 28;
  const padBottom = 42;
  const padLeft = 16;
  const padRight = 16;
  const barSlot = Math.max(64, Math.min(110, Math.floor(640 / data.length)));
  const width = Math.max(420, padLeft + padRight + data.length * barSlot);
  const chartH = height - padTop - padBottom;

  const avgY =
    averageLine !== null && averageLine > 0
      ? padTop + chartH - (averageLine / maxVal) * chartH
      : null;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block max-w-full h-auto"
        role="img"
        aria-label="Maintenance mileage bar chart"
      >
        {/* Baseline */}
        <line
          x1={padLeft}
          y1={padTop + chartH}
          x2={width - padRight}
          y2={padTop + chartH}
          stroke="#9CA3AF"
          strokeWidth="1"
        />

        {/* Average Reference Line */}
        {avgY !== null && averageLine !== null && (
          <g>
            <line
              x1={padLeft}
              y1={avgY}
              x2={width - padRight}
              y2={avgY}
              stroke="#6B7280"
              strokeWidth="1"
              strokeDasharray="4 3"
            />
            <text
              x={width - padRight}
              y={avgY - 4}
              textAnchor="end"
              fontSize="9.5"
              fontWeight="700"
              fill="#4B5563"
            >
              Avg: {Math.round(averageLine).toLocaleString()} {unit}
            </text>
          </g>
        )}

        {/* Bars */}
        {data.map((item, idx) => {
          const barW = Math.min(44, barSlot - 20);
          const cx = padLeft + idx * barSlot + barSlot / 2;
          const barH = Math.max(3, (item.value / maxVal) * chartH);
          const x = cx - barW / 2;
          const y = padTop + chartH - barH;
          return (
            <g key={idx}>
              <rect x={x} y={y} width={barW} height={barH} rx="3" fill={item.color} />
              <text
                x={cx}
                y={y - 6}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#111827"
              >
                {Math.round(item.value).toLocaleString()}
              </text>
              <text
                x={cx}
                y={padTop + chartH + 15}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#374151"
              >
                {item.label}
              </text>
              {item.subLabel && (
                <text
                  x={cx}
                  y={padTop + chartH + 29}
                  textAnchor="middle"
                  fontSize="9"
                  fill="#6B7280"
                >
                  {item.subLabel}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-gray-700">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs inline-block bg-[#2563EB]" />
          Normal
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs inline-block bg-[#059669]" />
          Improved (+10%+)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs inline-block bg-[#DC2626]" />
          Low Mileage / Fault Alert
        </span>
      </div>
    </div>
  );
}
