"use client";

export interface PieSlice {
 label: string;
 value: number;
 color: string;
}

interface PieChartProps {
 slices: PieSlice[];
 size?: number;
 formatValue?: (val: number) => string;
 emptyText?: string;
}

export default function PieChart({
 slices,
 size = 160,
 formatValue = (v) => `Rs. ${Math.round(v).toLocaleString()}`,
 emptyText = "No data",
}: PieChartProps) {
 const valid = slices.filter((s) => Number.isFinite(s.value) && s.value > 0);
 const total = valid.reduce((sum, s) => sum + s.value, 0);

 if (total <= 0) {
 return (
 <div className="flex items-center gap-4">
 <svg width={size} height={size} viewBox="0 0 100 100" className="shrink-0">
 <circle cx="50" cy="50" r="44" fill="#F3F4F6" stroke="#D1D5DB" strokeWidth="1" />
 <text x="50" y="53" textAnchor="middle" fontSize="9" fill="#6B7280" fontWeight="600">
 {emptyText}
 </text>
 </svg>
 <div className="text-xs text-gray-500">{emptyText}</div>
 </div>
 );
 }

 const r = 44;
 const cx = 50;
 const cy = 50;

 let cumulative = 0;
 const paths = valid.map((slice) => {
 const fraction = slice.value / total;
 const startAngle = cumulative * 2 * Math.PI - Math.PI / 2;
 cumulative += fraction;
 const endAngle = cumulative * 2 * Math.PI - Math.PI / 2;

 if (fraction >= 0.9999) {
 return { slice, fullCircle: true, d: "", pct: 100 };
 }

 const x1 = cx + r * Math.cos(startAngle);
 const y1 = cy + r * Math.sin(startAngle);
 const x2 = cx + r * Math.cos(endAngle);
 const y2 = cy + r * Math.sin(endAngle);
 const largeArc = fraction > 0.5 ? 1 : 0;
 const d = `M ${cx} ${cy} L ${x1.toFixed(3)} ${y1.toFixed(3)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(3)} ${y2.toFixed(3)} Z`;
 return { slice, fullCircle: false, d, pct: Math.round(fraction * 1000) / 10 };
 });

 return (
 <div className="flex flex-wrap items-center gap-5">
 <svg width={size} height={size} viewBox="0 0 100 100" className="shrink-0" role="img" aria-label="Pie chart">
 {paths.map((item, idx) =>
 item.fullCircle ? (
 <circle key={idx} cx={cx} cy={cy} r={r} fill={item.slice.color}>
 <title>{`${item.slice.label}: ${formatValue(item.slice.value)} (100%)`}</title>
 </circle>
 ) : (
 <path key={idx} d={item.d} fill={item.slice.color} stroke="#FFFFFF" strokeWidth="1">
 <title>{`${item.slice.label}: ${formatValue(item.slice.value)} (${item.pct}%)`}</title>
 </path>
 )
 )}
 </svg>
 <div className="flex flex-col gap-2 min-w-[160px]">
 {paths.map((item, idx) => (
 <div key={idx} className="flex items-center justify-between gap-4 text-xs">
 <div className="flex items-center gap-2">
 <span
 className="w-3 h-3 rounded-xs shrink-0 inline-block"
 style={{ backgroundColor: item.slice.color }}
 />
 <span className="font-semibold text-gray-800">{item.slice.label}</span>
 </div>
 <div className="font-mono font-bold text-gray-900 text-right">
 {formatValue(item.slice.value)}{" "}
 <span className="text-gray-500 font-normal">({item.pct}%)</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
