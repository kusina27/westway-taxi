"use client";
import React from "react";

export function BarChart({ data, height = 180 }: { data: { label: string; value: number; color?: string }[]; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="flex items-end gap-2 overflow-x-auto scroll-thin pb-1" style={{ minHeight: height }}>
      {data.map((d, i) => (
        <div key={i} className="flex min-w-[52px] flex-1 flex-col items-center gap-1.5">
          <span className="text-[10px] font-bold text-slate-600">{d.value >= 1000 ? `${Math.round(d.value / 1000)}k` : d.value}</span>
          <div className="flex w-full items-end justify-center rounded-t-lg bg-blue-50" style={{ height }}>
            <div
              className="w-full max-w-[44px] rounded-t-lg transition-all"
              title={`${d.label}: ${d.value.toLocaleString()}`}
              style={{ height: `${Math.max(4, (d.value / max) * height)}px`, background: d.color || "linear-gradient(180deg,#155eef,#0a1f44)" }}
            />
          </div>
          <span className="max-w-[64px] truncate text-[10px] font-semibold text-slate-500">{d.label}</span>
        </div>
      ))}
      {data.length === 0 && <p className="text-sm text-slate-400">No data yet</p>}
    </div>
  );
}

export function Donut({ segments }: { segments: { label: string; value: number; color: string }[] }) {
  const total = segments.reduce((a, b) => a + b.value, 0) || 1;
  let acc = 0;
  const R = 54;
  const C = 2 * Math.PI * R;
  return (
    <div className="flex flex-wrap items-center gap-5">
      <svg width="140" height="140" viewBox="0 0 140 140">
        <circle cx="70" cy="70" r={R} fill="none" stroke="#e2e8f0" strokeWidth="18" />
        {segments.map((s, i) => {
          const frac = s.value / total;
          const dash = frac * C;
          const off = acc * C;
          acc += frac;
          return <circle key={i} cx="70" cy="70" r={R} fill="none" stroke={s.color} strokeWidth="18" strokeDasharray={`${dash} ${C - dash}`} strokeDashoffset={-off} transform="rotate(-90 70 70)" strokeLinecap="butt" />;
        })}
        <text x="70" y="66" textAnchor="middle" fontSize="13" fontWeight="800" fill="#0a1f44">{total.toLocaleString()}</text>
        <text x="70" y="82" textAnchor="middle" fontSize="9" fill="#64748b">total days</text>
      </svg>
      <div className="space-y-1.5">
        {segments.map((s, i) => (
          <div key={i} className="flex items-center gap-2 text-xs">
            <span className="h-3 w-3 rounded" style={{ background: s.color }} />
            <span className="font-semibold text-slate-600">{s.label}</span>
            <span className="font-extrabold text-slate-900">{s.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LineTrend({ points, color = "#155eef" }: { points: { label: string; value: number }[]; color?: string }) {
  const W = 560, H = 150, P = 28;
  const max = Math.max(1, ...points.map((p) => p.value));
  const min = 0;
  const stepX = points.length > 1 ? (W - P * 2) / (points.length - 1) : 0;
  const y = (v: number) => H - P - ((v - min) / (max - min || 1)) * (H - P * 2);
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${P + i * stepX},${y(p.value)}`).join(" ");
  return (
    <div className="overflow-x-auto scroll-thin">
      <svg width={Math.max(W, points.length * 70)} height={H + 24} className="min-w-full">
        {[0.25, 0.5, 0.75, 1].map((f, i) => (
          <line key={i} x1={P} x2={W - P} y1={P + (H - P * 2) * (1 - f)} y2={P + (H - P * 2) * (1 - f)} stroke="#e2e8f0" strokeDasharray="4 4" />
        ))}
        <path d={path} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" />
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={P + i * stepX} cy={y(p.value)} r="5" fill={color} stroke="white" strokeWidth="2" />
            <text x={P + i * stepX} y={H + 14} textAnchor="middle" fontSize="10" fill="#64748b" fontWeight="700">{p.label}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}
