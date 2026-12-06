"use client";
import { useEffect, useMemo, useState } from "react";
import { apiGet, apiPost, apiPatch, apiDelete, downloadCSV, printSection } from "./api";
import { Card, StatCard, Badge, StatusPill, Field, inputCls, Btn, Modal, Empty, Money, SectionTitle } from "./ui";
import { BarChart, Donut, LineTrend } from "./charts";
import { kes, fmtDate, fmtDateInput } from "@/lib/format";

type User = { id: string; name: string; email: string; role: string; investorId?: string | null };

/* ---------------- 24HR HELPERS ---------------- */
function normTime(t: any, fallback = "06:00"): string {
  if (!t) return fallback;
  const s = String(t);
  const m = s.match(/(\d{1,2}):(\d{2})/);
  if (m) {
    const h = Math.min(23, Math.max(0, parseInt(m[1], 10)));
    return `${String(h).padStart(2, "0")}:${m[2]}`;
  }
  return fallback;
}

export function calcDays24h(hire_date: string, hire_time: string, return_date: string, return_time: string): number {
  try {
    if (!hire_date) return 1;
    const hd = String(hire_date).slice(0, 10);
    const rd = String(return_date || hire_date).slice(0, 10);
    const ht = normTime(hire_time || "06:00", "06:00");
    const rt = normTime(return_time || hire_time || "06:00", "06:00");
    const start = new Date(`${hd}T${ht}:00`);
    const end = new Date(`${rd}T${rt}:00`);
    const diff = end.getTime() - start.getTime();
    if (isNaN(diff)) return 1;
    if (diff <= 0) return 1;
    const hours = diff / 3600000;
    return Math.max(1, Math.ceil(hours / 24 - 0.00001));
  } catch {
    return 1;
  }
}

/* ---------------- DASHBOARD OVERVIEW ---------------- */
export function DashboardHome({ user, overview, refresh }: any) {
  if (!overview) return <Empty title="Loading dashboard…" />;
  const c = overview.company || {};
  const inv = overview.investor || {};
  const fleet = overview.fleet || {};
  const safeUser = user || { name: "Admin", role: "super_admin" };
  const isInvestor = safeUser.role === "investor";
  const HERO = "https://images.pexels.com/photos/31574911/pexels-photo-31574911.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200";
  const firstName = safeUser?.name ? safeUser.name.split(" ")[0] : "Admin";

  const perVehicleList = overview.perVehicle || [];
  const balancesList = overview.balances || [];
  const totalHireRevenue = Number(c.revenue ?? c.totalRevenue ?? 0) || perVehicleList.reduce((a: number, v: any) => a + Number(v.revenue || 0), 0);
  const companyCommission = Number(c.commission || 0);
  const companyExpenses = Number(c.expenses ?? c.totalExpenses ?? 0);
  const vehicleExpensesTotal = balancesList.reduce((a: number, b: any) => a + Number(b.expenses ?? b.total_expenses ?? 0), 0);
  const companyNet = companyCommission - companyExpenses;
  const combinedNet = totalHireRevenue - companyExpenses - vehicleExpensesTotal;

  return (
    <div className="space-y-5">
      <div className="west-gradient relative overflow-hidden rounded-2xl p-6 text-white card-shadow-lg md:p-8">
        <img src={HERO} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-blue-200">Westway Command Centre</p>
            <h2 className="mt-1 text-2xl font-black md:text-3xl">Karibu, {firstName}</h2>
            <p className="mt-1 text-sm text-blue-100">{isInvestor ? "Your vehicles, earnings and statements — live." : "Fleet revenue, approvals and investor liabilities at a glance."}</p>
          </div>
          <button onClick={() => refresh?.()} className="rounded-xl bg-white/15 px-4 py-2.5 text-sm font-bold backdrop-blur hover:bg-white/25">Refresh data</button>
        </div>
        <div className="relative mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ["Fleet vehicles", `${fleet.total || 0} total • ${fleet.active || 0} active`],
            ["Active bookings", `${overview.activeBookings || 0} in progress`],
            ["Hire days (all time)", `${(overview.perVehicle || []).reduce((a: number, v: any) => a + Number(v.days || 0), 0)} days`],
            ["Reminders", `${(overview.reminders || []).length} expiring items`],
          ].map(([a, b]: string[]) => (
            <div key={a} className="rounded-xl bg-white/10 p-3 backdrop-blur">
              <p className="text-[11px] uppercase tracking-wide text-blue-100">{a}</p>
              <p className="text-sm font-extrabold">{b}</p>
            </div>
          ))}
        </div>
      </div>

      {!isInvestor ? (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard label="Today commission" value={kes(Number(c.todayCommission || 0))} sub={`${kes(Number(c.todayRevenue || 0))} hire revenue today`} icon="◉" tone="blue" />
            <StatCard label="Company balance" value={kes(Number(c.balance || 0))} sub={`${kes(Number(c.commission || 0))} earned • ${kes(Number(c.expenses || 0))} spent`} icon="⬢" tone="navy" />
            <StatCard label="Month commission" value={kes(Number(c.monthCommission || 0))} sub={`${kes(Number(c.yearCommission || 0))} year-to-date`} icon="▲" tone="green" />
            <StatCard label="Awaiting approval" value={kes(Number(c.pendingAmt || 0))} sub={`${Number(c.pendingCount || 0)} expenses • ${kes(Number(c.rejectedAmt || 0))} rejected`} icon="!" tone="amber" />
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <p className="mb-3 text-sm font-extrabold text-[#0a1f44]">Revenue trend — last 6 months (KES)</p>
              <BarChart data={(overview.trend || []).map((t: any) => ({ label: t.month || "", value: Number(t.commission || 0) }))} />
            </Card>
            <Card>
              <p className="mb-3 text-sm font-extrabold text-[#0a1f44]">Fleet utilisation (hire days)</p>
              <Donut segments={[{ label: "Active", value: Number(fleet.active || 0), color: "#155eef" }, { label: "Parked", value: Number(fleet.parked || 0), color: "#f59e0b" }, { label: "In service", value: Number(fleet.service || 0), color: "#e11d48" }]} />
            </Card>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard label="My earnings" value={kes(Number(inv.earnings || 0))} sub={`${Number(inv.days || 0)} hire days`} icon="◉" tone="blue" />
          <StatCard label="Available balance" value={kes(Number(inv.balance || 0))} sub={`After ${kes(Number(inv.expenses || 0))} expenses`} icon="⬢" tone={Number(inv.balance || 0) < 0 ? "red" : "navy"} />
          <StatCard label="Vehicle expenses" value={kes(Number(inv.expenses || 0))} sub="Deducted immediately" icon="▣" tone="amber" />
          <StatCard label="Paid out" value={kes(Number(inv.payouts || 0))} sub="Lifetime payouts" icon="✔" tone="green" />
        </div>
      )}

      {!isInvestor && (
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-extrabold text-[#0a1f44]">Combined net after all expenses</p>
            <Badge tone={combinedNet < 0 ? "red" : "green"}>{kes(combinedNet)} net</Badge>
          </div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
            <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200"><p className="text-[11px] uppercase text-slate-400">Hire revenue</p><p className="text-sm font-extrabold text-[#0a1f44]">{kes(totalHireRevenue)}</p></div>
            <div className="rounded-xl bg-blue-50 p-3 ring-1 ring-blue-200"><p className="text-[11px] uppercase text-slate-500">Company share</p><p className="text-sm font-extrabold text-blue-700">{kes(companyCommission)}</p></div>
            <div className="rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200"><p className="text-[11px] uppercase text-slate-500">Company expenses</p><p className="text-sm font-extrabold text-amber-700">-{kes(companyExpenses)}</p></div>
            <div className="rounded-xl bg-orange-50 p-3 ring-1 ring-orange-200"><p className="text-[11px] uppercase text-slate-500">Vehicle expenses</p><p className="text-sm font-extrabold text-orange-700">-{kes(vehicleExpensesTotal)}</p></div>
            <div className={`rounded-xl p-3 ring-1 ${combinedNet < 0 ? "bg-rose-600 text-white ring-rose-700" : "bg-[#0a1f44] text-white ring-[#0a1f44]"}`}><p className="text-[11px] uppercase opacity-70">Combined net</p><p className="text-sm font-black">{kes(combinedNet)}</p></div>
          </div>
          <p className="mt-2 text-[11px] font-semibold text-slate-500">Company Net = Company commission ({kes(companyCommission)}) - Company expenses ({kes(companyExpenses)}) = {kes(companyNet)} • Combined Net = Hire revenue ({kes(totalHireRevenue)}) - Company expenses ({kes(companyExpenses)}) - Vehicle expenses ({kes(vehicleExpensesTotal)})</p>
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-extrabold text-[#0a1f44]">Top vehicles by revenue</p>
            <Badge tone="blue">{(overview.perVehicle || []).length} vehicles</Badge>
          </div>
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[560px] text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wide text-slate-400"><th className="py-2">Vehicle</th><th>Days</th><th>Revenue</th><th>Company</th><th>Investor</th></tr></thead>
              <tbody>
                {(overview.perVehicle || []).map((v: any, i: number) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="py-2.5 font-bold text-[#0a1f44]">{v.reg} <span className="block text-xs font-normal text-slate-500">{v.make} {v.model}</span></td>
                    <td>{v.days}</td>
                    <td><Money n={Number(v.revenue || 0)} /></td>
                    <td className="text-blue-700"><Money n={Number(v.commission || 0)} /></td>
                    <td className="text-emerald-700"><Money n={Number(v.earnings || 0)} /></td>
                  </tr>
                ))}
                {(overview.perVehicle || []).length === 0 && (
                  <tr><td colSpan={5} className="py-4 text-center text-xs text-slate-400">No vehicle revenue recorded yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
        <div className="space-y-4">
          <Card>
            <p className="mb-3 text-sm font-extrabold text-[#0a1f44]">Expiry & service reminders</p>
            <div className="space-y-2">
              {(overview.reminders || []).length === 0 && <p className="text-sm text-slate-400">All clear — no expiries in the next 30 days.</p>}
              {(overview.reminders || []).map((r: any, i: number) => (
                <div key={i} className={`rounded-xl px-3 py-2.5 text-sm ring-1 ${r.level === "danger" ? "bg-rose-50 ring-rose-200" : "bg-amber-50 ring-amber-200"}`}>
                  <p className="font-bold">{r.label}</p>
                  <p className="text-xs opacity-70">{r.detail}</p>
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <p className="mb-3 text-sm font-extrabold text-[#0a1f44]">Recent hires</p>
            <div className="space-y-2">
              {(overview.recentHires || []).slice(0, 5).map((h: any) => (
                <div key={h.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm">
                  <span className="font-bold">{h.reg} <span className="block text-[11px] font-normal text-slate-500">{fmtDate(h.hire_date)}</span></span>
                  <Money n={Number(h.daily_hire_amount || 0)} className="text-[#0a1f44]" />
                </div>
              ))}
              {(overview.recentHires || []).length === 0 && (
                <p className="text-xs text-slate-400">No recent hires.</p>
              )}
            </div>
          </Card>
        </div>
      </div>

      {!isInvestor && (
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-extrabold text-[#0a1f44]">
              Investor balances {(overview.balances || []).filter((b: any) => Number(b.balance || 0) < 0).length > 0 && <Badge tone="red">liabilities present</Badge>}
            </p>
          </div>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {(overview.balances || []).map((b: any) => (
              <div key={b.id} className={`rounded-xl p-3 ring-1 ${Number(b.balance || 0) < 0 ? "bg-rose-50 ring-rose-200" : "bg-slate-50 ring-slate-200"}`}>
                <p className="text-sm font-bold">{b.name} <Badge tone={b.payment_preference === "daily" ? "blue" : "navy"}>{b.payment_preference || "daily"}</Badge></p>
                <p className="mt-1 text-xs text-slate-500">Earned {kes(Number(b.earnings || 0))} • Spent {kes(Number(b.expenses || 0))} • Paid {kes(Number(b.payouts || 0))}</p>
                <p className={`text-sm font-extrabold ${Number(b.balance || 0) < 0 ? "text-rose-700" : "text-emerald-700"}`}>
                  {kes(Number(b.balance || 0))} {Number(b.balance || 0) < 0 && "• LIABILITY"}
                </p>
              </div>
            ))}
            {(overview.balances || []).length === 0 && (
              <p className="text-xs text-slate-400">No investor accounts yet.</p>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
export const Home = DashboardHome;

/* ---------------- VEHICLES ---------------- */
export function VehiclesView({ user, onChanged }: any) {
  const [rows, setRows] = useState<any[]>([]);
  const [investors, setInvestors] = useState<any[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [modal, setModal] = useState<null | { mode: "add" | "edit"; row?: any }>(null);
  const [msg, setMsg] = useState("");
  const role = user?.role || "super_admin";
  const canEdit = ["super_admin", "director", "operations_admin"].includes(role);
  const load = async () => {
    try {
      const j = await apiGet("vehicles", showArchived ? { status: "archived" } : {});
      setRows(j.data || []);
      if (role !== "investor") {
        const iv = await apiGet("investors");
        setInvestors(iv.data || []);
      }
    } catch {}
  };
  useEffect(() => { load(); }, [showArchived]);
  const CAR = "https://images.pexels.com/photos/36989263/pexels-photo-36989263.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200";
  return (
    <div>
      <SectionTitle
        title={showArchived ? "Archived vehicles" : "Vehicle management"}
        sub="Registration, pricing, status, insurance & inspection tracking"
        right={
          <>
            {canEdit && (
              <>
                <Btn onClick={() => setModal({ mode: "add" })}>+ Register vehicle</Btn>
                <Btn variant="ghost" onClick={() => setShowArchived(!showArchived)}>{showArchived ? "View active fleet" : "View archived"}</Btn>
              </>
            )}
          </>
        }
      />
      {msg && <p className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200">{msg}</p>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((v: any) => (
          <Card key={v.id} className="overflow-hidden !p-0">
            <div className="relative h-40">
              <img src={v.image_url || CAR} alt="" className="h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0a1f44]/85 to-transparent" />
              <div className="absolute left-3 top-3"><StatusPill value={v.status} /></div>
              <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between text-white">
                <div><p className="text-xl font-black">{v.registration_number}</p><p className="text-xs text-blue-100">{v.make} {v.model} • {v.year} • {v.colour}</p></div>
                <p className="rounded-xl bg-white/15 px-3 py-1.5 text-sm font-extrabold backdrop-blur">{kes(Number(v.daily_hire_price || 0))}/day</p>
              </div>
            </div>
            <div className="space-y-1.5 p-4 text-sm">
              <p className="text-slate-600">Owner: <b className="text-[#0a1f44]">{v.investor_name || "Unassigned"}</b> • {v.category}</p>
              <p className="text-xs text-slate-500">Insurance: {fmtDate(v.insurance_expiry)} • Inspection: {fmtDate(v.inspection_expiry)}</p>
              {canEdit && (
                <div className="flex flex-wrap gap-2 pt-2">
                  <Btn variant="outline" className="!px-3 !py-1.5 !text-xs" onClick={() => setModal({ mode: "edit", row: v })}>Edit</Btn>
                  {(["super_admin", "director"] as string[]).includes(role) && v.status !== "archived" && (
                    <Btn variant="ghost" className="!px-3 !py-1.5 !text-xs" onClick={async () => { if (confirm(`Archive ${v.registration_number}? History is retained.`)) { await apiDelete("vehicles", v.id); setMsg(`${v.registration_number} archived — history retained.`); load(); onChanged?.(); } }}>Archive</Btn>
                  )}
                  {v.status !== "archived" && (
                    <select value={v.status} onChange={async (e) => { await apiPatch("vehicles", v.id, { status: e.target.value }); load(); onChanged?.(); }} className="rounded-xl border border-slate-200 px-2 py-1.5 text-xs font-bold">
                      <option value="active">ACTIVE</option><option value="parked">PARKED</option><option value="under_service">UNDER SERVICE</option>
                    </select>
                  )}
                </div>
              )}
            </div>
          </Card>
        ))}
      </div>
      {rows.length === 0 && <Empty title="No vehicles found" hint="Register your first vehicle to start earning." />}
      {modal && <VehicleForm investors={investors} initial={modal.row} onClose={() => setModal(null)} onSaved={() => { setModal(null); setMsg("Vehicle saved successfully."); load(); onChanged?.(); }} />}
    </div>
  );
}

function VehicleForm({ investors, initial, onClose, onSaved }: any) {
  const [f, setF] = useState(() => ({
    registration_number: initial?.registration_number || "",
    make: initial?.make || "Toyota",
    model: initial?.model || "",
    year: initial?.year || 2019,
    colour: initial?.colour || "White",
    category: initial?.category || "Sedan",
    investor_id: initial?.investor_id || (investors[0]?.id || ""),
    daily_hire_price: initial?.daily_hire_price || 3500,
    vin: initial?.vin || "",
    insurance_expiry: (initial?.insurance_expiry || "").slice(0, 10),
    inspection_expiry: (initial?.inspection_expiry || "").slice(0, 10),
    notes: initial?.notes || "",
    status: initial?.status || "active",
  }));
  const [err, setErr] = useState("");
  const set = (k: string, v: any) => setF((s: any) => ({ ...s, [k]: v }));
  const save = async (e: any) => {
    e.preventDefault();
    setErr("");
    const payload = {
      ...f,
      investor_id: f.investor_id || null,
      insurance_expiry: f.insurance_expiry || null,
      inspection_expiry: f.inspection_expiry || null,
      daily_hire_price: Number(f.daily_hire_price) || 3500,
      year: Number(f.year) || 2019,
    };
    try {
      if (initial) await apiPatch("vehicles", initial.id, payload);
      else await apiPost("vehicles", payload);
      onSaved();
    } catch (err) { setErr((err as any)?.message || "Failed to save"); }
  };
  return (
    <Modal title={initial ? `Edit ${initial.registration_number}` : "Register new vehicle"} onClose={onClose}>
      <form onSubmit={save} className="grid grid-cols-2 gap-3">
        <Field label="Registration number"><input required className={inputCls} value={f.registration_number} onChange={(e) => set("registration_number", e.target.value.toUpperCase())} placeholder="KDA 123A" /></Field>
        <Field label="Status"><select className={inputCls} value={f.status} onChange={(e) => set("status", e.target.value)}><option value="active">ACTIVE</option><option value="parked">PARKED</option><option value="under_service">UNDER SERVICE</option></select></Field>
        <Field label="Make"><select className={inputCls} value={f.make} onChange={(e) => set("make", e.target.value)}>{["Toyota", "Nissan", "Mazda", "Subaru", "Honda", "Mitsubishi", "Mercedes", "Volkswagen"].map((m: string) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Model"><input required className={inputCls} value={f.model} onChange={(e) => set("model", e.target.value)} placeholder="Corolla Fielder" /></Field>
        <Field label="Year"><input type="number" className={inputCls} value={f.year} onChange={(e) => set("year", e.target.value)} /></Field>
        <Field label="Colour"><input className={inputCls} value={f.colour} onChange={(e) => set("colour", e.target.value)} /></Field>
        <Field label="Category"><select className={inputCls} value={f.category} onChange={(e) => set("category", e.target.value)}>{["Sedan", "Hatchback", "SUV", "Van", "Station Wagon", "Pickup", "Executive"].map((m: string) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Owner / Investor">
          <select className={inputCls} value={f.investor_id} onChange={(e) => set("investor_id", e.target.value)}>
            <option value="">— Unassigned —</option>
            {investors.map((i: any) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
        </Field>
        <Field label="Daily hire price (KES)"><input type="number" min={1001} className={inputCls} value={f.daily_hire_price} onChange={(e) => set("daily_hire_price", e.target.value)} /></Field>
        <Field label="VIN"><input className={inputCls} value={f.vin} onChange={(e) => set("vin", e.target.value)} /></Field>
        <Field label="Insurance expiry"><input type="date" className={inputCls} value={f.insurance_expiry} onChange={(e) => set("insurance_expiry", e.target.value)} /></Field>
        <Field label="Inspection expiry"><input type="date" className={inputCls} value={f.inspection_expiry} onChange={(e) => set("inspection_expiry", e.target.value)} /></Field>
        <div className="col-span-2"><Field label="Notes"><textarea className={inputCls} rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field></div>
        {err && <p className="col-span-2 rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{err}</p>}
        <div className="col-span-2 flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit">Save vehicle</Btn></div>
      </form>
    </Modal>
  );
}

/* ---------------- PERFORMANCE ---------------- */
export function PerformanceView({ user }: any) {
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [sel, setSel] = useState("");
  const [detail, setDetail] = useState<any>(null);
  useEffect(() => {
    apiGet("vehicles").then((j) => {
      const list = j.data || [];
      setVehicles(list);
      if (list.length && !sel) setSel(list[0].id);
    }).catch(() => {});
  }, []);
  useEffect(() => {
    if (sel) {
      apiGet("vehicle-detail", { id: sel }).then(setDetail).catch(() => {});
    }
  }, [sel]);
  const v = detail?.vehicle;
  const hires = detail?.hires || [];
  const confirmed = hires.filter((h: any) => h.status === "confirmed");
  const totalDays = confirmed.reduce((a: number, h: any) => a + Number(h.days || 1), 0);
  const revenue = confirmed.reduce((a: number, h: any) => a + Number(h.daily_hire_amount || 0), 0);
  const commission = confirmed.reduce((a: number, h: any) => a + Number(h.company_commission || 0), 0);
  const earnings = confirmed.reduce((a: number, h: any) => a + Number(h.investor_earnings || 0), 0);
  const expenses = (detail?.expenses || []).filter((e: any) => e.status === "confirmed").reduce((a: number, e: any) => a + Number(e.amount || 0), 0);
  const util = Math.min(100, Math.round((totalDays / 60) * 100));
  return (
    <div className="space-y-4">
      <SectionTitle
        title="Vehicle performance analytics"
        sub="Utilisation, revenue splits, expenditure and monthly trends"
        right={
          vehicles.length > 0 && (
            <select value={sel} onChange={(e) => setSel(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold">
              {vehicles.map((x: any) => <option key={x.id} value={x.id}>{x.registration_number} — {x.make} {x.model}</option>)}
            </select>
          )
        }
      />
      {!v ? <Empty title="No vehicle data available" hint="Add a vehicle to view detailed performance analytics." /> : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard label="Days hired" value={`${totalDays} days`} sub={`Utilisation ${util}% (60-day window)`} tone="blue" icon="◉" />
            <StatCard label="Hire revenue" value={kes(revenue)} sub={`${kes(commission)} company • ${kes(earnings)} investor`} tone="navy" icon="⬢" />
            <StatCard label="Vehicle expenses" value={kes(expenses)} sub={`Net investor: ${kes(earnings - expenses)}`} tone="amber" icon="▣" />
            <StatCard label="Days parked / service" value={`${hires.filter((h: any) => h.status !== "confirmed").length} records`} sub={`${(detail?.maintenance || []).length} maintenance jobs`} tone="slate" icon="⬣" />
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <Card><p className="mb-3 text-sm font-extrabold text-[#0a1f44]">Monthly performance</p><LineTrend points={(detail?.trend || []).map((t: any) => ({ label: (t.m || "").slice(5) || t.m, value: Number(t.revenue || 0) }))} /></Card>
            <Card><p className="mb-3 text-sm font-extrabold text-[#0a1f44]">Revenue split</p><BarChart data={[{ label: "Revenue", value: revenue }, { label: "Company", value: commission, color: "linear-gradient(180deg,#0a1f44,#1e3a8a)" }, { label: "Investor", value: earnings, color: "linear-gradient(180deg,#059669,#065f46)" }, { label: "Expenses", value: expenses, color: "linear-gradient(180deg,#f59e0b,#b45309)" }]} /></Card>
          </div>
          <Card>
            <p className="mb-3 text-sm font-extrabold text-[#0a1f44]">Hire history — {v.registration_number}</p>
            <div className="max-h-72 overflow-auto scroll-thin">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="sticky top-0 bg-white"><tr className="text-left text-[11px] uppercase text-slate-400"><th className="py-2">Date / Duration</th><th>Amount</th><th>Company</th><th>Investor</th><th>Status</th></tr></thead>
                <tbody>
                  {hires.map((h: any) => (
                    <tr key={h.id} className="border-t border-slate-100">
                      <td className="py-2">
                        <div className="font-semibold text-slate-800">
                          {fmtDate(h.hire_date)}{h.return_date && h.return_date !== h.hire_date ? ` – ${fmtDate(h.return_date)}` : ""}
                        </div>
                        <div className="text-xs text-slate-400">{h.days || 1} {(h.days || 1) > 1 ? "days" : "day"}</div>
                      </td>
                      <td><Money n={Number(h.daily_hire_amount || 0)} /></td>
                      <td>{kes(Number(h.company_commission || 0))}</td>
                      <td>{kes(Number(h.investor_earnings || 0))}</td>
                      <td><StatusPill value={h.status} /></td>
                    </tr>
                  ))}
                  {hires.length === 0 && (
                    <tr><td colSpan={5} className="py-4 text-center text-xs text-slate-400">No hire records for this vehicle.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

/* ---------------- INVESTORS ---------------- */
export function InvestorsView({ user, onChanged }: any) {
  const [rows, setRows] = useState<any[]>([]);
  const [detail, setDetail] = useState<any>(null);
  const [modal, setModal] = useState(false);
  const [msg, setMsg] = useState("");
  const role = user?.role || "super_admin";
  const canAdd = ["super_admin", "director"].includes(role);
  const load = async () => {
    try {
      const j = await apiGet("investors");
      setRows(j.data || []);
    } catch {}
  };
  useEffect(() => { load(); }, []);
  const open = async (id: string) => {
    try {
      const j = await apiGet("investor-detail", { id });
      setDetail(j);
    } catch (err) { alert((err as any)?.message || "Failed"); }
  };
  return (
    <div>
      <SectionTitle title="Investors" sub="Balances, payment preferences and account statements" right={<>{canAdd && <Btn onClick={() => setModal(true)}>+ Add investor</Btn>}</>} />
      {msg && <p className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200">{msg}</p>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((r: any) => {
          const bal = Number(r.balance || 0);
          return (
            <Card key={r.id}>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="west-gradient grid h-11 w-11 place-items-center rounded-xl text-lg font-black text-white">{(r.name || "I").charAt(0)}</div>
                  <div><p className="font-extrabold text-[#0a1f44]">{r.name}</p><p className="text-xs text-slate-500">{r.email} • {r.phone}</p></div>
                </div>
                <Badge tone={r.payment_preference === "daily" ? "blue" : "navy"}>{r.payment_preference || "daily"}</Badge>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 p-2"><p className="text-[10px] uppercase text-slate-400">Earned</p><p className="text-xs font-extrabold">{kes(Number(r.total_earnings || 0))}</p></div>
                <div className="rounded-xl bg-slate-50 p-2"><p className="text-[10px] uppercase text-slate-400">Spent</p><p className="text-xs font-extrabold">{kes(Number(r.total_expenses || 0))}</p></div>
                <div className={`rounded-xl p-2 ${bal < 0 ? "bg-rose-50" : "bg-emerald-50"}`}><p className="text-[10px] uppercase text-slate-400">Balance</p><p className={`text-xs font-extrabold ${bal < 0 ? "text-rose-700" : "text-emerald-700"}`}>{kes(bal)}</p></div>
              </div>
              <div className="mt-3 flex gap-2">
                <Btn variant="outline" className="!px-3 !py-1.5 !text-xs" onClick={() => open(r.id)}>Open account</Btn>
                {canAdd && (
                  <select value={r.payment_preference || "daily"} onChange={async (e) => { await apiPatch("investors", r.id, { payment_preference: e.target.value }); load(); }} className="rounded-xl border border-slate-200 px-2 py-1.5 text-xs font-bold">
                    <option value="daily">Daily payment</option>
                    <option value="monthly">Monthly payment</option>
                  </select>
                )}
              </div>
            </Card>
          );
        })}
      </div>
      {rows.length === 0 && <Empty title="No investors found" hint="Add your first investor to link vehicles and distribute revenue." />}
      {modal && <InvestorForm onClose={() => setModal(false)} onSaved={(m: string) => { setModal(false); setMsg(m); load(); onChanged?.(); }} />}
      {detail && <InvestorStatement detail={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

function InvestorForm({ onClose, onSaved }: any) {
  const [f, setF] = useState({ name: "", email: "", phone: "", national_id: "", payment_preference: "daily", bank_details: "", mpesa_number: "" });
  const [err, setErr] = useState("");
  const set = (k: string, v: string) => setF((s: any) => ({ ...s, [k]: v }));
  return (
    <Modal title="Add investor" onClose={onClose}>
      <form onSubmit={async (e) => {
        e.preventDefault();
        setErr("");
        try {
          const j = await apiPost("investors", f);
          onSaved(`Investor created. Login: ${f.email} / ${j.tempPassword || "Westway123"}`);
        } catch (err) { setErr((err as any)?.message || "Failed"); }
      }} className="grid grid-cols-2 gap-3">
        <Field label="Full name"><input required className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label="Email (login)"><input required type="email" className={inputCls} value={f.email} onChange={(e) => set("email", e.target.value)} /></Field>
        <Field label="Phone"><input className={inputCls} value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
        <Field label="National ID"><input className={inputCls} value={f.national_id} onChange={(e) => set("national_id", e.target.value)} /></Field>
        <Field label="Payment preference"><select className={inputCls} value={f.payment_preference} onChange={(e) => set("payment_preference", e.target.value)}><option value="daily">Daily payment</option><option value="monthly">Monthly payment</option></select></Field>
        <Field label="M-Pesa number"><input className={inputCls} value={f.mpesa_number} onChange={(e) => set("mpesa_number", e.target.value)} /></Field>
        <div className="col-span-2"><Field label="Bank details"><input className={inputCls} value={f.bank_details} onChange={(e) => set("bank_details", e.target.value)} /></Field></div>
        {err && <p className="col-span-2 rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{err}</p>}
        <div className="col-span-2 flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit">Create investor</Btn></div>
      </form>
    </Modal>
  );
}

export function InvestorStatement({ detail, onClose }: any) {
  const inv = detail?.investor || {};
  const s = detail?.sums || {};
  const balance = Number(s.earnings || 0) - Number(s.expenses || 0) - Number(s.payouts || 0);
  const rows = [
    ...(detail?.hires || []).filter((h: any) => h.status === "confirmed").map((h: any) => ({
      date: h.hire_date,
      desc: `Hire ${h.reg} (${h.days || 1} ${(h.days || 1) > 1 ? "days" : "day"}${h.payment_reference ? " • " + h.payment_reference : ""})`,
      credit: Number(h.investor_earnings || 0),
      debit: 0
    })),
    ...(detail?.expenses || []).filter((e: any) => e.status === "confirmed").map((e: any) => ({ date: e.expense_date, desc: `Expense: ${e.description}`, credit: 0, debit: Number(e.amount || 0) })),
    ...(detail?.payouts || []).filter((p: any) => p.status === "confirmed").map((p: any) => ({ date: p.payout_date, desc: `Payout ${p.reference || ""}`, credit: 0, debit: Number(p.amount || 0) })),
  ].sort((a: any, b: any) => String(a.date).localeCompare(String(b.date)));
  const doPrint = () => {
    const html = `
      <div style="font-family: sans-serif; padding: 24px;">
        <h2>WESTWAY Taxi & Car Hire</h2>
        <p><b>Investor Statement: ${inv.name}</b> • ${inv.email} • ${inv.phone}</p>
        <hr/>
        <p>Total Earnings: <b>${kes(Number(s.earnings || 0))}</b> &nbsp;|&nbsp; Total Expenses: <b>${kes(Number(s.expenses || 0))}</b> &nbsp;|&nbsp; Payouts: <b>${kes(Number(s.payouts || 0))}</b></p>
        <p style="font-size: 18px;"><b>Closing Balance: ${kes(balance)}</b></p>
        <table style="width: 100%; border-collapse: collapse; margin-top: 15px;" border="1" cellpadding="6">
          <thead><tr style="background: #f1f5f9;"><th>Date</th><th>Description</th><th>Credit</th><th>Debit</th></tr></thead>
          <tbody>
            ${rows.map((r: any) => `<tr><td>${r.date}</td><td>${r.desc}</td><td>${r.credit ? kes(r.credit) : ""}</td><td>${r.debit ? kes(r.debit) : ""}</td></tr>`).join("")}
          </tbody>
        </table>
      </div>
    `;
    printSection(`Investor Statement - ${inv.name}`, html);
  };
  return (
    <Modal wide title={`Account statement — ${inv.name || "Investor"}`} onClose={onClose}>
      <div className="no-print mb-3 flex flex-wrap gap-2">
        <Btn onClick={doPrint}>Download / print PDF</Btn>
        <Btn variant="ghost" onClick={() => downloadCSV(`statement-${inv.name || "investor"}.csv`, rows.map((r: any) => ({ date: r.date, description: r.desc, credit: r.credit, debit: r.debit })))}>Export Excel (CSV)</Btn>
        <span className="ml-auto"><Money n={balance} className={balance < 0 ? "text-rose-700 text-lg" : "text-emerald-700 text-lg"} /></span>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center text-sm">
        <div className="rounded-xl bg-emerald-50 p-3"><p className="text-xs text-slate-500">Earnings</p><Money n={Number(s.earnings || 0)} /></div>
        <div className="rounded-xl bg-amber-50 p-3"><p className="text-xs text-slate-500">Expenses</p><Money n={Number(s.expenses || 0)} /></div>
        <div className="rounded-xl bg-blue-50 p-3"><p className="text-xs text-slate-500">Payouts</p><Money n={Number(s.payouts || 0)} /></div>
      </div>
      <div className="mt-3 max-h-80 overflow-auto scroll-thin">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="sticky top-0 bg-white"><tr className="text-left text-[11px] uppercase text-slate-400"><th className="py-2">Date</th><th>Description</th><th>Credit</th><th>Debit</th></tr></thead>
          <tbody>
            {rows.map((r: any, i: number) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="py-2">{fmtDate(r.date)}</td>
                <td>{r.desc}</td>
                <td className="text-emerald-700">{r.credit ? kes(r.credit) : ""}</td>
                <td className="text-rose-700">{r.debit ? kes(r.debit) : ""}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={4} className="py-4 text-center text-xs text-slate-400">No account activity recorded yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}

/* ---------------- DAILY HIRES - 24HR ---------------- */
export function HiresView({ user, onChanged }: any) {
  const [rows, setRows] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [from, setFrom] = useState(fmtDateInput(new Date(Date.now() - 30 * 864e5)));
  const [to, setTo] = useState(fmtDateInput(new Date()));
  const [modal, setModal] = useState(false);
  const [msg, setMsg] = useState("");
  const role = user?.role || "super_admin";
  const canEdit = ["super_admin", "director", "operations_admin"].includes(role);
  const load = async () => {
    try {
      const j = await apiGet("hires", { from, to });
      const all = j.data || [];
      setRows(all.filter((r: any) => (r.status || "") !== "cancelled"));
      const v = await apiGet("vehicles");
      setVehicles((v.data || []).filter((x: any) => x.status !== "archived"));
    } catch {}
  };
  useEffect(() => { load(); }, [from, to]);
  const totals = useMemo(() => ({
    revenue: rows.filter((r: any) => r.status === "confirmed").reduce((a: number, r: any) => a + Number(r.daily_hire_amount || 0), 0),
    commission: rows.filter((r: any) => r.status === "confirmed").reduce((a: number, r: any) => a + Number(r.company_commission || 0), 0),
    earnings: rows.filter((r: any) => r.status === "confirmed").reduce((a: number, r: any) => a + Number(r.investor_earnings || 0), 0),
  }), [rows]);
  return (
    <div>
      <SectionTitle
        title="Daily hires & revenue"
        sub="24HR billing: 6am-6am = 1 day • KES 1,000/day company commission"
        right={
          <>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            {canEdit && <Btn onClick={() => setModal(true)}>+ Record hire</Btn>}
          </>
        }
      />
      {msg && <p className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200">{msg}</p>}
      <div className="mb-4 grid grid-cols-3 gap-3">
        <Card className="!p-4"><p className="text-xs uppercase text-slate-400">Revenue</p><Money n={totals.revenue} className="text-lg text-[#0a1f44]" /></Card>
        <Card className="!p-4"><p className="text-xs uppercase text-slate-400">Company (KES 1k x days)</p><Money n={totals.commission} className="text-lg text-blue-700" /></Card>
        <Card className="!p-4"><p className="text-xs uppercase text-slate-400">Investors</p><Money n={totals.earnings} className="text-lg text-emerald-700" /></Card>
      </div>
      <Card className="!p-0 overflow-hidden">
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="bg-[#0a1f44] text-left text-[11px] uppercase tracking-wide text-white">
                <th className="px-4 py-3">Date / Time / Duration</th>
                <th>Vehicle</th>
                <th>Amount</th>
                <th>Company</th>
                <th>Investor</th>
                <th>Method</th>
                <th>Status</th>
                {canEdit && <th></th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((h: any) => (
                <tr key={h.id} className="border-t border-slate-100">
                  <td className="px-4 py-2.5">
                    <div className="font-bold text-[#0a1f44]">
                      {fmtDate(h.hire_date)}{h.return_date && h.return_date !== h.hire_date ? ` – ${fmtDate(h.return_date)}` : ""}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-500">
                      {(h.hire_time || "06:00").toString().slice(0, 5)} → {(h.return_time || h.hire_time || "06:00").toString().slice(0, 5)}
                    </div>
                    <div className="text-xs font-bold text-blue-600">
                      {h.days || 1} {(h.days || 1) > 1 ? "days" : "day"} • 24hr
                    </div>
                  </td>
                  <td className="font-bold text-[#0a1f44]">{h.reg}<span className="block text-xs font-normal text-slate-500">{h.investor_name}</span></td>
                  <td><Money n={Number(h.daily_hire_amount || 0)} /></td>
                  <td className="text-blue-700">{kes(Number(h.company_commission || 0))}</td>
                  <td className="text-emerald-700">{kes(Number(h.investor_earnings || 0))}</td>
                  <td className="text-xs">{h.payment_method}<span className="block text-slate-400">{h.payment_reference}</span></td>
                  <td><StatusPill value={h.status} /></td>
                  {canEdit && (
                    <td>
                      {h.status === "confirmed" && (["super_admin", "director"] as string[]).includes(role) && (
                        <button onClick={async () => { if (confirm("Cancel this hire? It will be deleted permanently and excluded from revenue.")) { await apiDelete("hires", h.id); load(); onChanged?.(); } }} className="text-xs font-bold text-rose-600 hover:underline">Cancel</button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={8} className="py-6 text-center text-xs text-slate-400">No hires recorded for this date range.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      {modal && <HireForm vehicles={vehicles} onClose={() => setModal(false)} onSaved={(m: string) => { setModal(false); setMsg(m); load(); onChanged?.(); }} />}
    </div>
  );
}

function HireForm({ vehicles, onClose, onSaved }: any) {
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id || "");
  const veh = vehicles.find((v: any) => v.id === vehicleId);
  const [f, setF] = useState({
    hire_date: fmtDateInput(new Date()),
    hire_time: "06:00",
    return_date: fmtDateInput(new Date()),
    return_time: "06:00",
    daily_rate: veh?.daily_hire_price || 3500,
    payment_method: "M-Pesa",
    payment_reference: "",
    status: "confirmed",
    allow_duplicate: false
  });
  useEffect(() => {
    if (!vehicleId && vehicles.length > 0) {
      setVehicleId(vehicles[0].id);
    }
  }, [vehicles]);
  useEffect(() => {
    if (veh) setF((s: any) => ({ ...s, daily_rate: veh.daily_hire_price }));
  }, [vehicleId, veh]);
  const set = (k: string, v: any) => setF((s: any) => ({ ...s, [k]: v }));
  const [err, setErr] = useState("");
  const days = useMemo(() => calcDays24h(f.hire_date, f.hire_time, f.return_date, f.return_time), [f.hire_date, f.hire_time, f.return_date, f.return_time]);
  const dailyRate = Number(f.daily_rate || 0);
  const hireTotal = dailyRate * days;
  const commission = 1000 * days;
  const earnings = Math.max(0, hireTotal - commission);
  return (
    <Modal title="Record daily hire - 24hr basis" onClose={onClose}>
      <form onSubmit={async (e) => {
        e.preventDefault();
        setErr("");
        if (!vehicleId) { setErr("Please select a vehicle first."); return; }
        const sDT = new Date(`${f.hire_date}T${normTime(f.hire_time)}:00`);
        const eDT = new Date(`${f.return_date}T${normTime(f.return_time)}:00`);
        if (eDT < sDT) { setErr("Return date/time must be after pickup date/time."); return; }
        try {
          await apiPost("hires", {
            vehicle_id: vehicleId,
            hire_date: f.hire_date,
            hire_time: normTime(f.hire_time),
            return_date: f.return_date,
            return_time: normTime(f.return_time),
            days,
            daily_hire_amount: hireTotal,
            company_commission: commission,
            investor_earnings: earnings,
            payment_method: f.payment_method,
            payment_reference: f.payment_reference,
            status: f.status,
            allow_duplicate: f.allow_duplicate
          });
          onSaved(`Hire recorded (${days} ${days > 1 ? "days" : "day"} 24hr): ${kes(hireTotal)} = ${kes(commission)} company + ${kes(earnings)} investor.`);
        } catch (err) { setErr((err as any)?.message || "Failed"); }
      }} className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Field label="Vehicle">
            <select className={inputCls} value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
              {vehicles.map((v: any) => <option key={v.id} value={v.id}>{v.registration_number} — {v.make} {v.model} ({kes(Number(v.daily_hire_price || 0))}/day)</option>)}
            </select>
          </Field>
        </div>
        <Field label="Pickup date">
          <input
            type="date"
            required
            className={inputCls}
            value={f.hire_date}
            onChange={(e) => {
              const val = e.target.value;
              setF((s: any) => ({ ...s, hire_date: val, return_date: s.return_date < val ? val : s.return_date }));
            }}
          />
        </Field>
        <Field label="Pickup time (24hr)">
          <input type="time" required className={inputCls} value={f.hire_time} onChange={(e) => set("hire_time", e.target.value)} />
        </Field>
        <Field label="Return date">
          <input type="date" required min={f.hire_date} className={inputCls} value={f.return_date} onChange={(e) => set("return_date", e.target.value)} />
        </Field>
        <Field label="Return time (24hr)">
          <input type="time" required className={inputCls} value={f.return_time} onChange={(e) => set("return_time", e.target.value)} />
        </Field>
        <div className="col-span-2 flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs font-bold text-slate-700">
          <span>Duration: <strong className="text-blue-700">{days} {days > 1 ? "Days" : "Day"}</strong> • 24hr basis</span>
          <span>Daily Rate: <strong className="text-slate-900">{kes(dailyRate)} / day</strong></span>
        </div>
        <div className="col-span-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200">
          6am today → 6am tomorrow = 1 day • 6am today → 6pm tomorrow = 2 days. Same vehicle can be hired again same day after return (e.g. return 06:00, next hire 09:00).
        </div>
        <div className="col-span-2">
          <Field label="Daily hire rate (KES)">
            <input type="number" min={1001} className={inputCls} value={f.daily_rate} onChange={(e) => set("daily_rate", e.target.value)} />
          </Field>
        </div>
        <div className="col-span-2 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-blue-50 p-3"><p className="text-xs text-slate-500">Hire total ({days}d)</p><p className="font-extrabold">{kes(hireTotal)}</p></div>
          <div className="rounded-xl bg-[#0a1f44] p-3 text-white"><p className="text-xs text-blue-200">WESTWAY commission</p><p className="font-extrabold">{kes(commission)}</p></div>
          <div className="rounded-xl bg-emerald-50 p-3"><p className="text-xs text-slate-500">Investor earnings</p><p className="font-extrabold text-emerald-700">{kes(earnings)}</p></div>
        </div>
        <Field label="Payment method"><select className={inputCls} value={f.payment_method} onChange={(e) => set("payment_method", e.target.value)}><option>M-Pesa</option><option>Cash</option><option>Bank Transfer</option></select></Field>
        <Field label="Payment reference"><input className={inputCls} value={f.payment_reference} onChange={(e) => set("payment_reference", e.target.value)} placeholder="Auto if blank" /></Field>
        <Field label="Hire status"><select className={inputCls} value={f.status} onChange={(e) => set("status", e.target.value)}><option value="confirmed">Confirmed (counts as revenue)</option><option value="unpaid">Unpaid (not revenue)</option><option value="cancelled">Cancelled</option></select></Field>
        <div className="col-span-2">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <input type="checkbox" checked={f.allow_duplicate} onChange={(e) => set("allow_duplicate", e.target.checked)} />
            Allow additional hire (same vehicle & date)
          </label>
        </div>
        {err && <p className="col-span-2 rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{err}</p>}
        <div className="col-span-2 flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit">Confirm hire</Btn></div>
      </form>
    </Modal>
  );
}

/* ---------------- BOOKINGS ---------------- */
export function BookingsView({ user, onChanged }: any) {
  const [rows, setRows] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [modal, setModal] = useState(false);
  const [msg, setMsg] = useState("");
  const role = user?.role || "super_admin";
  const canEdit = ["super_admin", "director", "operations_admin"].includes(role);
  const load = async () => {
    try {
      const j = await apiGet("bookings");
      setRows(j.data || []);
      const v = await apiGet("vehicles");
      setVehicles((v.data || []).filter((x: any) => x.status !== "archived"));
    } catch {}
  };
  useEffect(() => { load(); }, []);
  const setStatus = async (id: string, patch: any) => {
    try {
      await apiPatch("bookings", id, patch);
      load();
      onChanged?.();
    } catch (err) { alert((err as any)?.message || "Failed"); }
  };
  return (
    <div>
      <SectionTitle title="Bookings & daily operations" sub="Fleet calendar, overlapping-booking protection and payment tracking" right={<>{canEdit && <Btn onClick={() => setModal(true)}>+ New booking</Btn>}</>} />
      {msg && <p className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">{msg}</p>}
      <Card className="!p-0 overflow-hidden">
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="bg-[#0a1f44] text-left text-[11px] uppercase text-white">
                <th className="px-4 py-3">Customer</th>
                <th>Vehicle</th>
                <th>Period</th>
                <th>Amount</th>
                <th>Payment</th>
                <th>Status</th>
                {canEdit && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((b: any) => (
                <tr key={b.id} className="border-t border-slate-100">
                  <td className="px-4 py-2.5 font-bold">{b.customer_name}<span className="block text-xs font-normal text-slate-500">{b.customer_phone}</span></td>
                  <td className="font-bold text-[#0a1f44]">{b.reg}</td>
                  <td className="text-xs">{fmtDate(b.hire_start_date)} → {fmtDate(b.expected_return_date)}</td>
                  <td><Money n={Number(b.hire_amount || 0)} /></td>
                  <td><StatusPill value={b.payment_status} /></td>
                  <td><StatusPill value={b.booking_status} /></td>
                  {canEdit && (
                    <td>
                      <div className="flex flex-wrap gap-1">
                        <button onClick={() => setStatus(b.id, { booking_status: "completed", payment_status: "paid" })} className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-700">Complete</button>
                        <button onClick={() => setStatus(b.id, { booking_status: "cancelled" })} className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700">Cancel</button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={7} className="py-6 text-center text-xs text-slate-400">No active bookings.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      {modal && <BookingForm vehicles={vehicles} onClose={() => setModal(false)} onSaved={() => { setModal(false); setMsg("Booking created."); load(); onChanged?.(); }} />}
    </div>
  );
}

function BookingForm({ vehicles, onClose, onSaved }: any) {
  const [f, setF] = useState({
    vehicle_id: vehicles[0]?.id || "",
    customer_name: "",
    customer_phone: "",
    customer_id_number: "",
    booking_date: fmtDateInput(new Date()),
    hire_start_date: fmtDateInput(new Date()),
    expected_return_date: fmtDateInput(new Date(Date.now() + 3 * 864e5)),
    hire_amount: 10500,
    payment_status: "unpaid",
    booking_status: "confirmed",
    payment_method: "M-Pesa",
    notes: ""
  });
  const [err, setErr] = useState("");
  const set = (k: string, v: any) => setF((s: any) => ({ ...s, [k]: v }));
  useEffect(() => {
    if (!f.vehicle_id && vehicles.length > 0) {
      set("vehicle_id", vehicles[0].id);
    }
  }, [vehicles]);
  return (
    <Modal title="New booking" onClose={onClose}>
      <form onSubmit={async (e) => {
        e.preventDefault();
        setErr("");
        if (!f.vehicle_id) { setErr("Please select a vehicle first."); return; }
        try {
          await apiPost("bookings", { ...f, hire_amount: Number(f.hire_amount) });
          onSaved();
        } catch (err) { setErr((err as any)?.message || "Failed"); }
      }} className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Field label="Vehicle">
            <select className={inputCls} value={f.vehicle_id} onChange={(e) => set("vehicle_id", e.target.value)}>
              {vehicles.map((v: any) => <option key={v.id} value={v.id}>{v.registration_number} — {v.make} {v.model}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Customer name"><input required className={inputCls} value={f.customer_name} onChange={(e) => set("customer_name", e.target.value)} /></Field>
        <Field label="Customer phone"><input className={inputCls} value={f.customer_phone} onChange={(e) => set("customer_phone", e.target.value)} /></Field>
        <Field label="Start date"><input type="date" className={inputCls} value={f.hire_start_date} onChange={(e) => set("hire_start_date", e.target.value)} /></Field>
        <Field label="Expected return"><input type="date" className={inputCls} value={f.expected_return_date} onChange={(e) => set("expected_return_date", e.target.value)} /></Field>
        <Field label="Hire amount"><input type="number" className={inputCls} value={f.hire_amount} onChange={(e) => set("hire_amount", e.target.value)} /></Field>
        <Field label="Payment status"><select className={inputCls} value={f.payment_status} onChange={(e) => set("payment_status", e.target.value)}><option value="unpaid">Unpaid</option><option value="partial">Partial</option><option value="paid">Paid</option></select></Field>
        {err && <p className="col-span-2 rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{err}</p>}
        <div className="col-span-2 flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit">Save booking</Btn></div>
      </form>
    </Modal>
  );
}