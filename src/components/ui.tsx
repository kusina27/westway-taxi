"use client";
import React from "react";
import { kes } from "@/lib/format";

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-slate-200 bg-white p-5 card-shadow ${className}`}>{children}</div>;
}

export function StatCard({ label, value, sub, icon, tone = "blue", image }: { label: string; value: string; sub?: string; icon?: string; tone?: "blue" | "navy" | "green" | "amber" | "red" | "slate"; image?: string }) {
  const tones: Record<string, string> = {
    blue: "from-[#155eef] to-[#0a1f44]",
    navy: "from-[#0a1f44] to-[#1e3a8a]",
    green: "from-emerald-600 to-emerald-900",
    amber: "from-amber-500 to-orange-700",
    red: "from-rose-600 to-rose-900",
    slate: "from-slate-600 to-slate-900",
  };
  return (
    <div className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${tones[tone]} p-5 text-white card-shadow`}>
      {image && <img src={image} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15" />}
      <div className="relative">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70">{label}</p>
          {icon && <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/15 text-lg">{icon}</span>}
        </div>
        <p className="mt-2 text-2xl font-extrabold tracking-tight">{value}</p>
        {sub && <p className="mt-1 text-xs text-white/75">{sub}</p>}
      </div>
    </div>
  );
}

export function Badge({ tone = "slate", children }: { tone?: "green" | "amber" | "red" | "blue" | "slate" | "navy"; children: React.ReactNode }) {
  const map: Record<string, string> = {
    green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    amber: "bg-amber-50 text-amber-700 ring-amber-200",
    red: "bg-rose-50 text-rose-700 ring-rose-200",
    blue: "bg-blue-50 text-blue-700 ring-blue-200",
    navy: "bg-[#0a1f44] text-white ring-[#0a1f44]",
    slate: "bg-slate-100 text-slate-700 ring-slate-200",
  };
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${map[tone]}`}>{children}</span>;
}

export function statusTone(s: string): "green" | "amber" | "red" | "blue" | "slate" {
  const v = (s || "").toLowerCase();
  if (["active", "confirmed", "approved", "completed", "paid"].includes(v)) return "green";
  if (["pending_first", "pending_second", "pending", "partial", "draft"].includes(v)) return "amber";
  if (["rejected", "cancelled", "suspended", "overdue"].includes(v)) return "red";
  if (["under_service", "active2"].includes(v)) return "blue";
  return "slate";
}

export function StatusPill({ value }: { value: string }) {
  const label = String(value || "").replace(/_/g, " ").toUpperCase();
  const dot = statusTone(value) === "green" ? "bg-emerald-500" : statusTone(value) === "amber" ? "bg-amber-500" : statusTone(value) === "red" ? "bg-rose-500" : statusTone(value) === "blue" ? "bg-blue-500" : "bg-slate-400";
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      <Badge tone={statusTone(value)}>{label}</Badge>
    </span>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">{label}</span>
      {children}
    </label>
  );
}

export const inputCls = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400";

export function Btn({ children, onClick, variant = "primary", type = "button", disabled, className = "" }: { children: React.ReactNode; onClick?: () => void; variant?: "primary" | "navy" | "ghost" | "danger" | "green" | "outline"; type?: "button" | "submit"; disabled?: boolean; className?: string }) {
  const map: Record<string, string> = {
    primary: "bg-[#155eef] text-white hover:bg-[#0e4fd1]",
    navy: "bg-[#0a1f44] text-white hover:bg-[#132c5e]",
    ghost: "bg-slate-100 text-slate-700 hover:bg-slate-200",
    danger: "bg-rose-600 text-white hover:bg-rose-700",
    green: "bg-emerald-600 text-white hover:bg-emerald-700",
    outline: "border border-[#155eef] text-[#155eef] hover:bg-blue-50 bg-white",
  };
  return (
    <button type={type} disabled={disabled} onClick={onClick} className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition disabled:opacity-50 ${map[variant]} ${className}`}>
      {children}
    </button>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[#0a1f44]/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className={`anim-fade-up w-full ${wide ? "max-w-4xl" : "max-w-2xl"} rounded-2xl bg-white p-6 card-shadow-lg`}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-extrabold text-[#0a1f44]">{title}</h3>
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-xl bg-slate-100 text-lg hover:bg-slate-200">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="grid place-items-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center">
      <div>
        <p className="font-bold text-slate-700">{title}</p>
        {hint && <p className="mt-1 text-sm text-slate-500">{hint}</p>}
      </div>
    </div>
  );
}

export function Money({ n, className = "" }: { n: number; className?: string }) {
  return <span className={`font-bold tabular-nums ${className}`}>{kes(n)}</span>;
}

export function SectionTitle({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-xl font-extrabold tracking-tight text-[#0a1f44]">{title}</h2>
        {sub && <p className="mt-0.5 text-sm text-slate-500">{sub}</p>}
      </div>
      {right && <div className="flex flex-wrap gap-2">{right}</div>}
    </div>
  );
}
