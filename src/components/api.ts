"use client";

export async function apiGet(resource: string, params: Record<string, string> = {}) {
  const q = new URLSearchParams({ resource, ...params });
  const r = await fetch(`/api/westway?${q.toString()}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Request failed");
  return j;
}

export async function apiPost(resource: string, body: Record<string, unknown> = {}) {
  const r = await fetch(`/api/westway?resource=${resource}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Request failed");
  return j;
}

export async function apiPatch(resource: string, id: string, body: Record<string, unknown> = {}) {
  const r = await fetch(`/api/westway?resource=${resource}&id=${id}`, {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Request failed");
  return j;
}

export async function apiDelete(resource: string, id: string) {
  const r = await fetch(`/api/westway?resource=${resource}&id=${id}`, { method: "DELETE" });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Request failed");
  return j;
}

export function downloadCSV(filename: string, rows: Record<string, unknown>[]) {
  if (!rows.length) { alert("No data to export"); return; }
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

export function printSection(title: string, html: string) {
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) return;
  w.document.write(`<html><head><title>${title}</title><style>body{font-family:Arial,sans-serif;padding:32px;color:#0a1f44}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid #cbd5e1;padding:8px;font-size:12px;text-align:left}th{background:#0a1f44;color:#fff}h1{font-size:20px}.muted{color:#64748b;font-size:12px}</style></head><body><h1>WESTWAY — ${title}</h1><p class="muted">Generated ${new Date().toLocaleString()} • WESTWAY Taxi & Car Hire</p>${html}</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 400);
}
