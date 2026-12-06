export function kes(n: number | null | undefined): string {
  const v = Number(n ?? 0);
  return "KES " + v.toLocaleString("en-KE", { maximumFractionDigits: 0 });
}

export function fmtDate(d: string | Date | null | undefined): string {
  if (!d) return "—";
  try {
    const dt = typeof d === "string" ? new Date(d) : d;
    if (isNaN(dt.getTime())) return String(d).slice(0, 10);
    return dt.toLocaleDateString("en-KE", { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return String(d);
  }
}

export function fmtDateInput(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10);
}

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 9000 + 1000)}`;
}
