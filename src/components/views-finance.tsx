"use client";
import { useEffect, useState } from "react";
import { Card as UICard, Badge as UIBadge, Field as UIField, inputCls, Btn as UIBtn, Modal as UIModal, Empty as UIEmpty } from "@/components/ui";
import { apiGet as apiGetRaw } from "@/components/api";

const Card: any = UICard;
const Badge: any = UIBadge;
const Field: any = UIField;
const Btn: any = UIBtn;
const Modal: any = UIModal;
const Empty: any = UIEmpty;
const get: any = apiGetRaw;

function fmt(n: any) {
  const v = Number(n || 0);
  return "KES " + v.toLocaleString();
}
function todayISO() {
  return new Date().toISOString().slice(0, 10);
}
function toneFor(s: any): any {
  const v = String(s || "").toLowerCase();
  if (["approved", "confirmed", "active", "success"].includes(v)) return "green";
  if (["pending_first", "pending_second", "pending", "draft"].includes(v)) return "amber";
  if (["rejected", "suspended", "reversed", "danger"].includes(v)) return "red";
  if (["director", "super_admin"].includes(v)) return "navy";
  return "slate";
}
async function postRes(resource: string, body: any) {
  const r = await fetch(`/api/westway?resource=${resource}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error || "Failed");
  return j;
}
async function patchRes(resource: string, id: string, body: any) {
  const r = await fetch(`/api/westway?resource=${resource}&id=${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error || "Update failed");
  return j;
}
async function delRes(resource: string, id: string) {
  const r = await fetch(`/api/westway?resource=${resource}&id=${encodeURIComponent(id)}`, { method: "DELETE" });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error || "Delete failed");
  return j;
}

// ---------- COMPANY FINANCES ----------
export function CompanyFinances(props: any = {}) {
  const onChanged = props?.onChanged;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const load = async () => {
    try {
      setLoading(true);
      const r: any = await get("overview");
      setData(r);
    } catch {} finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  const c = data?.company || {};
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Company Finances</h2>
        <Btn onClick={() => { load(); if (onChanged) onChanged(); }}>Refresh</Btn>
      </div>
      {loading ? <div>Loading...</div> : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Card><div className="p-4"><div className="text-xs opacity-60">Total Revenue</div><div className="font-bold">{fmt(c.revenue)}</div></div></Card>
          <Card><div className="p-4"><div className="text-xs opacity-60">Total Commission</div><div className="font-bold">{fmt(c.commission)}</div></div></Card>
          <Card><div className="p-4"><div className="text-xs opacity-60">Total Expenses</div><div className="font-bold">{fmt(c.expenses)}</div></div></Card>
          <Card><div className="p-4"><div className="text-xs opacity-60">Net Profit</div><div className="font-bold">{fmt(c.balance)}</div></div></Card>
        </div>
      )}
      <Card><div className="p-4 text-sm">Today: {fmt(c.todayCommission)} | Month: {fmt(c.monthCommission)} | Year: {fmt(c.yearCommission)} | Pending: {String(c.pendingCount || 0)} ({fmt(c.pendingAmt)})</div></Card>
    </div>
  );
}

// ---------- INVESTOR ACCOUNTS + PAYOUTS ----------
export function InvestorAccounts(props: any = {}) {
  const onChanged = props?.onChanged;
  const [invs, setInvs] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const load = async () => {
    try {
      const a: any = await get("investors");
      setInvs(a?.data || (Array.isArray(a) ? a : []));
    } catch {}
    try {
      const b: any = await get("payouts");
      setPayouts(b?.data || (Array.isArray(b) ? b : []));
    } catch {}
  };
  useEffect(() => { load(); }, []);
  const handleDeletePayout = async (row: any) => {
    if (!confirm(`Delete payment ${row.reference || row.id} permanently? Totals will update.`)) return;
    try {
      await delRes("payouts", String(row.id));
      await load();
      if (onChanged) onChanged();
    } catch (e: any) { alert(e?.message || "Delete failed"); }
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Investor Accounts</h2>
        <Btn onClick={load}>Refresh</Btn>
      </div>
      <Card><div className="p-2 overflow-auto">
        <table className="w-full text-sm">
          <thead><tr><th className="text-left p-2">Investor</th><th className="text-left p-2">Earnings</th><th className="text-left p-2">Expenses</th><th className="text-left p-2">Payouts</th><th className="text-left p-2">Balance</th></tr></thead>
          <tbody>
            {invs.map((r: any) => (
              <tr key={String(r.id)} className="border-t">
                <td className="p-2">{r.name}</td>
                <td className="p-2">{fmt(r.total_earnings)}</td>
                <td className="p-2">{fmt(r.total_expenses)}</td>
                <td className="p-2">{fmt(r.total_payouts)}</td>
                <td className="p-2 font-bold">{fmt(r.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!invs.length && <Empty title="No investors" hint="Add investors to see balances" />}
      </div></Card>
      <h3 className="font-bold">Payments / Payouts</h3>
      <Card><div className="p-2 overflow-auto">
        <table className="w-full text-sm">
          <thead><tr><th className="text-left p-2">Ref</th><th className="text-left p-2">Investor</th><th className="text-left p-2">Amount</th><th className="text-left p-2">Date</th><th className="text-left p-2">Action</th></tr></thead>
          <tbody>
            {payouts.map((p: any) => (
              <tr key={String(p.id)} className="border-t">
                <td className="p-2">{p.reference}</td>
                <td className="p-2">{p.investor_name || p.investor_id}</td>
                <td className="p-2">{fmt(p.amount)}</td>
                <td className="p-2">{String(p.payout_date || "").slice(0, 10)}</td>
                <td className="p-2"><Btn onClick={() => handleDeletePayout(p)}>Delete</Btn></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!payouts.length && <Empty title="No payments" hint="All PO- / MPO- records deleted" />}
      </div></Card>
    </div>
  );
}

// ---------- COMPANY EXPENSES ----------
export function CompanyExpenses(props: any = {}) {
  const onlyApprovals = props?.onlyApprovals || false;
  const onChanged = props?.onChanged;
  const [me, setMe] = useState<any>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ description: "", category: "Administration", amount: "", expense_date: todayISO(), payment_method: "M-Pesa" });
  const loadMe = async () => {
    try {
      const r: any = await get("me");
      setMe(r?.user || r || null);
    } catch {}
  };
  const loadData = async () => {
    try {
      const r: any = await get("company-expenses");
      const d = r?.data || (Array.isArray(r) ? r : []);
      setRows(d);
    } catch {}
  };
  useEffect(() => { loadMe(); loadData(); }, []);
  const meRole = me?.role || me?.user?.role || "super_admin";
  const canDelete = ["super_admin", "director", "company_admin", "operations_admin", "admin"].includes(String(meRole));
  const filtered = onlyApprovals ? rows.filter((x: any) => ["pending_first", "pending_second", "draft"].includes(String(x.status))) : rows;
  const totalApproved = rows.filter((x: any) => x.status === "approved").reduce((s: number, x: any) => s + Number(x.amount || 0), 0);

  const handleAdd = async () => {
    try {
      if (!form.description || !form.amount) { alert("Description and amount required"); return; }
      await postRes("company-expenses", { ...form, amount: Number(form.amount) });
      setForm({ description: "", category: "Administration", amount: "", expense_date: todayISO(), payment_method: "M-Pesa" });
      await loadData();
      if (onChanged) onChanged();
    } catch (e: any) { alert(e?.message || "Failed"); }
  };
  const handleDelete = async (row: any) => {
    if (!confirm(`Delete "${row.description}" permanently? Totals will update and it will never show again.`)) return;
    try {
      await delRes("company-expenses", String(row.id));
      await loadData();
      if (onChanged) onChanged();
    } catch (e: any) { alert(e?.message || "Delete failed"); }
  };
  const handleAction = async (row: any, act: string) => {
    try {
      await postRes("company-expense-action", { id: row.id, action: act });
      await loadData();
      if (onChanged) onChanged();
    } catch (e: any) { alert(e?.message || "Action failed"); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">{onlyApprovals ? "Approvals" : "Company Expenses"} - {fmt(totalApproved)}</h2>
        <Btn onClick={() => { loadData(); }}>Refresh</Btn>
      </div>
      {!onlyApprovals && (
        <Card><div className="p-3 grid grid-cols-2 md:grid-cols-5 gap-2">
          <Field label="Description"><input className={inputCls} value={form.description} onChange={(e: any) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label="Amount"><input className={inputCls} type="number" value={form.amount} onChange={(e: any) => setForm({ ...form, amount: e.target.value })} /></Field>
          <Field label="Date"><input className={inputCls} type="date" value={form.expense_date} onChange={(e: any) => setForm({ ...form, expense_date: e.target.value })} /></Field>
          <Field label="Category"><input className={inputCls} value={form.category} onChange={(e: any) => setForm({ ...form, category: e.target.value })} /></Field>
          <div className="flex items-end"><Btn onClick={handleAdd}>Add</Btn></div>
        </div></Card>
      )}
      <Card><div className="p-2 overflow-auto">
        <table className="w-full text-sm">
          <thead><tr><th className="text-left p-2">Date</th><th className="text-left p-2">Description</th><th className="text-left p-2">Amount</th><th className="text-left p-2">Status</th><th className="text-left p-2">Action</th></tr></thead>
          <tbody>
            {filtered.map((r: any) => (
              <tr key={String(r.id)} className="border-t">
                <td className="p-2">{String(r.expense_date || "").slice(0, 10)}</td>
                <td className="p-2">{r.description}</td>
                <td className="p-2">{fmt(r.amount)}</td>
                <td className="p-2"><Badge tone={toneFor(r.status)}>{String(r.status)}</Badge></td>
                <td className="p-2 flex gap-2">
                  {(r.status === "pending_first" || r.status === "pending_second") && <Btn onClick={() => handleAction(r, "approve")}>Approve</Btn>}
                  {(r.status === "pending_first" || r.status === "pending_second") && <Btn onClick={() => handleAction(r, "reject")}>Reject</Btn>}
                  {canDelete && <Btn onClick={() => handleDelete(r)}>Delete</Btn>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filtered.length && <Empty title="No expenses" hint="Nothing to show" />}
      </div></Card>
    </div>
  );
}

// ---------- VEHICLE EXPENSES - FIXED WITH ADD ----------
export function VehicleExpenses(props: any = {}) {
  const onChanged = props?.onChanged;
  const [rows, setRows] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [me, setMe] = useState<any>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState<any>({ vehicle_id: "", expense_date: todayISO(), category: "Repair", description: "", amount: "" });

  const load = async () => {
    try {
      const r: any = await get("vehicle-expenses");
      setRows(r?.data || (Array.isArray(r) ? r : []));
    } catch {}
  };
  const loadVehicles = async () => {
    try {
      const v: any = await get("vehicles");
      const list = v?.data || (Array.isArray(v) ? v : []);
      const active = list.filter((x: any) => x.status !== "archived");
      setVehicles(active);
      if (!form.vehicle_id && active.length) {
        setForm((s: any) => ({ ...s, vehicle_id: active[0].id }));
      }
    } catch {}
  };
  const loadMe = async () => {
    try {
      const r: any = await get("me");
      setMe(r?.user || r || null);
    } catch {}
  };
  useEffect(() => { load(); loadVehicles(); loadMe(); }, []);

  const effectiveRole = me?.role || (me as any)?.user?.role || "super_admin";
  const canEdit = ["super_admin", "director", "operations_admin", "company_admin", "admin"].includes(String(effectiveRole));

  const handleAdd = async () => {
    try {
      if (!form.vehicle_id) { alert("Select vehicle first"); return; }
      if (!form.description) { alert("Description required"); return; }
      if (!form.amount) { alert("Amount required"); return; }
      const desc = form.category ? `${form.category} - ${form.description}` : form.description;
      await postRes("vehicle-expenses", {
        vehicle_id: form.vehicle_id,
        expense_date: form.expense_date,
        description: desc,
        amount: Number(form.amount),
        status: "confirmed",
      });
      setShowAdd(false);
      setForm({ vehicle_id: vehicles[0]?.id || "", expense_date: todayISO(), category: "Repair", description: "", amount: "" });
      await load();
      if (onChanged) onChanged();
    } catch (e: any) { alert(e?.message || "Failed to save"); }
  };

  const handleDelete = async (row: any) => {
    if (!confirm(`Delete "${row.description}" permanently? Investor balance will update.`)) return;
    try {
      await delRes("vehicle-expenses", String(row.id));
      await load();
      if (onChanged) onChanged();
    } catch (e: any) { alert(e?.message || "Delete failed"); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Vehicle Expenses</h2>
        <div className="flex gap-2">
          {canEdit && <Btn onClick={() => setShowAdd(true)}>+ Add Expense</Btn>}
          <Btn onClick={() => { load(); loadVehicles(); }}>Refresh</Btn>
        </div>
      </div>
      <Card><div className="p-2 overflow-auto">
        <table className="w-full text-sm">
          <thead><tr><th className="text-left p-2">Date</th><th className="text-left p-2">Vehicle</th><th className="text-left p-2">Description</th><th className="text-left p-2">Amount</th><th className="text-left p-2">Action</th></tr></thead>
          <tbody>
            {rows.map((r: any) => (
              <tr key={String(r.id)} className="border-t">
                <td className="p-2">{String(r.expense_date || "").slice(0, 10)}</td>
                <td className="p-2">{r.reg || r.registration_number || r.vehicle_id}</td>
                <td className="p-2">{r.description}</td>
                <td className="p-2">{fmt(r.amount)}</td>
                <td className="p-2"><Btn onClick={() => handleDelete(r)}>Delete</Btn></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <Empty title="No vehicle expenses" hint="No records found" />}
      </div></Card>
      {showAdd && (
        <Modal title="Record vehicle expense - deducts from investor now" onClose={() => setShowAdd(false)}>
          <div className="grid gap-2">
            <Field label="Vehicle (investor auto-linked)">
              <select className={inputCls} value={form.vehicle_id} onChange={(e: any) => setForm({ ...form, vehicle_id: e.target.value })}>
                {vehicles.map((v: any) => (
                  <option key={String(v.id)} value={String(v.id)}>{v.registration_number} - {v.investor_name || v.make} {v.model || ""}</option>
                ))}
              </select>
            </Field>
            <Field label="Date"><input className={inputCls} type="date" value={form.expense_date} onChange={(e: any) => setForm({ ...form, expense_date: e.target.value })} /></Field>
            <Field label="Category">
              <select className={inputCls} value={form.category} onChange={(e: any) => setForm({ ...form, category: e.target.value })}>
                <option>Repair</option><option>Service</option><option>Tyres</option><option>Fuel</option><option>Insurance</option><option>Other</option>
              </select>
            </Field>
            <Field label="Description"><input className={inputCls} value={form.description} onChange={(e: any) => setForm({ ...form, description: e.target.value })} placeholder="e.g. brake pads KBS238Y" /></Field>
            <Field label="Amount KES"><input className={inputCls} type="number" min={1} value={form.amount} onChange={(e: any) => setForm({ ...form, amount: e.target.value })} placeholder="1350" /></Field>
            <div className="text-xs opacity-60">Saved as CONFIRMED = deducts immediately from that car's investor. Example Timothy 1350.</div>
            <Btn onClick={handleAdd}>Save - deduct now</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ---------- MAINTENANCE ----------
export function MaintenanceView(props: any = {}) {
  const onChanged = props?.onChanged;
  const [rows, setRows] = useState<any[]>([]);
  const load = async () => {
    try {
      const r: any = await get("maintenance");
      setRows(r?.data || (Array.isArray(r) ? r : []));
    } catch {}
  };
  useEffect(() => { load(); }, []);
  const handleDelete = async (row: any) => {
    if (!confirm("Delete maintenance record permanently?")) return;
    try {
      await delRes("maintenance", String(row.id));
      await load();
      if (onChanged) onChanged();
    } catch (e: any) { alert(e?.message || "Delete failed"); }
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Maintenance</h2><Btn onClick={load}>Refresh</Btn></div>
      <Card><div className="p-2 overflow-auto">
        <table className="w-full text-sm">
          <thead><tr><th className="text-left p-2">Date</th><th className="text-left p-2">Vehicle</th><th className="text-left p-2">Type</th><th className="text-left p-2">Cost</th><th className="text-left p-2">Action</th></tr></thead>
          <tbody>
            {rows.map((r: any) => (
              <tr key={String(r.id)} className="border-t">
                <td className="p-2">{String(r.service_date || "").slice(0, 10)}</td>
                <td className="p-2">{r.reg || r.vehicle_id}</td>
                <td className="p-2">{r.maintenance_type}</td>
                <td className="p-2">{fmt(r.cost)}</td>
                <td className="p-2"><Btn onClick={() => handleDelete(r)}>Delete</Btn></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <Empty title="No maintenance" hint="No records" />}
      </div></Card>
    </div>
  );
}

// ---------- REPORTS ----------
export function ReportsView(props: any = {}) {
  const [type, setType] = useState("company");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<any>(null);
  const load = async () => {
    try {
      const qs = `reports&type=${encodeURIComponent(type)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
      const r = await fetch(`/api/westway?resource=${qs}`);
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error || "Failed");
      setData(j);
    } catch (e: any) { alert(e?.message || "Report failed"); }
  };
  useEffect(() => { load(); }, []);
  const hires = data?.hires || [];
  const exps = data?.expenses || data?.vehicles || [];
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold">Reports</h2>
      <Card><div className="p-3 flex gap-2 flex-wrap">
        <Field label="Type"><select className={inputCls} value={type} onChange={(e: any) => setType(e.target.value)}><option value="company">company</option><option value="investor">investor</option><option value="vehicle">vehicle</option></select></Field>
        <Field label="From"><input className={inputCls} type="date" value={from} onChange={(e: any) => setFrom(e.target.value)} /></Field>
        <Field label="To"><input className={inputCls} type="date" value={to} onChange={(e: any) => setTo(e.target.value)} /></Field>
        <div className="flex items-end"><Btn onClick={load}>Load</Btn></div>
      </div></Card>
      <Card><div className="p-2 text-sm">Hires: {hires.length} | Expenses/Vehicles: {exps.length}</div></Card>
    </div>
  );
}

// ---------- USERS ----------
export function UsersView(props: any = {}) {
  const propUser = props?.user;
  const [me, setMe] = useState<any>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({ name: "", email: "", username: "", phone: "", password: "", role: "operations_admin" });
  const [editForm, setEditForm] = useState<any>({ name: "", phone: "", role: "", password: "" });

  useEffect(() => {
    (async () => {
      try {
        const r: any = await get("me");
        setMe(r?.user || r || null);
      } catch {}
    })();
  }, []);
  const load = async () => {
    try {
      const r: any = await get("users");
      setRows(r?.data || (Array.isArray(r) ? r : []));
    } catch {}
  };
  useEffect(() => { load(); }, []);

  const effectiveRole = propUser?.role || me?.role || me?.user?.role || "super_admin";
  const effectiveId = propUser?.id || me?.id || me?.user?.id;
  const isSuper = String(effectiveRole) === "super_admin";

  const openEdit = (u: any) => {
    setEditing(u);
    setEditForm({ name: u.name || "", phone: u.phone || "", role: u.role || "", password: "" });
  };
  const handleCreate = async () => {
    try {
      if (!form.name || !form.email || !form.password) { alert("Name, email, password required"); return; }
      await postRes("users", form);
      setShowAdd(false);
      setForm({ name: "", email: "", username: "", phone: "", password: "", role: "operations_admin" });
      await load();
    } catch (e: any) { alert(e?.message || "Create failed"); }
  };
  const handleUpdate = async () => {
    try {
      if (!editing) return;
      const payload: any = { name: editForm.name, phone: editForm.phone, role: editForm.role };
      if (editForm.password) payload.password = editForm.password;
      await patchRes("users", String(editing.id), payload);
      setEditing(null);
      await load();
    } catch (e: any) { alert(e?.message || "Update failed"); }
  };
  const handleSuspend = async (u: any) => {
    try {
      const next = u.status === "suspended" ? "active" : "suspended";
      await patchRes("users", String(u.id), { status: next });
      await load();
    } catch (e: any) { alert(e?.message || "Failed"); }
  };
  const handleDelete = async (u: any) => {
    if (String(u.id) === String(effectiveId)) { alert("Cannot delete yourself"); return; }
    if (!confirm(`Delete ${u.name} permanently? All their financial records and vehicles will be removed permanently.`)) return;
    try {
      await delRes("users", String(u.id));
      await load();
    } catch (e: any) { alert(e?.message || "Delete failed"); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">User Management</h2>
        {isSuper && <Btn onClick={() => setShowAdd(true)}>+ Add User</Btn>}
      </div>
      <Card><div className="p-2 overflow-auto">
        <table className="w-full text-sm">
          <thead><tr><th className="text-left p-2">Name</th><th className="text-left p-2">Email</th><th className="text-left p-2">Phone</th><th className="text-left p-2">Role</th><th className="text-left p-2">Status</th><th className="text-left p-2">Action</th></tr></thead>
          <tbody>
            {rows.map((u: any) => (
              <tr key={String(u.id)} className="border-t">
                <td className="p-2">{u.name}</td>
                <td className="p-2">{u.email}</td>
                <td className="p-2">{u.phone || ""}</td>
                <td className="p-2"><Badge tone={toneFor(u.role)}>{String(u.role)}</Badge></td>
                <td className="p-2"><Badge tone={u.status === "suspended" ? "red" : "green"}>{String(u.status || "active")}</Badge></td>
                <td className="p-2 flex gap-2">
                  {isSuper && <Btn onClick={() => openEdit(u)}>Edit</Btn>}
                  {isSuper && <Btn onClick={() => handleSuspend(u)}>{u.status === "suspended" ? "Activate" : "Suspend"}</Btn>}
                  {isSuper && String(u.id) !== String(effectiveId) && <Btn onClick={() => handleDelete(u)}>Delete</Btn>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <Empty title="No users" hint="Add a user" />}
      </div></Card>
      {showAdd && (
        <Modal title="+ Add User" onClose={() => setShowAdd(false)}>
          <div className="grid gap-2">
            <Field label="Name"><input className={inputCls} value={form.name} onChange={(e: any) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Email"><input className={inputCls} value={form.email} onChange={(e: any) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Phone"><input className={inputCls} value={form.phone} onChange={(e: any) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label="Password"><input className={inputCls} type="password" value={form.password} onChange={(e: any) => setForm({ ...form, password: e.target.value })} /></Field>
            <Field label="Role"><select className={inputCls} value={form.role} onChange={(e: any) => setForm({ ...form, role: e.target.value })}><option value="operations_admin">operations_admin</option><option value="director">director</option><option value="super_admin">super_admin</option><option value="investor">investor</option></select></Field>
            <Btn onClick={handleCreate}>Create</Btn>
          </div>
        </Modal>
      )}
      {editing && (
        <Modal title="Edit User" onClose={() => setEditing(null)}>
          <div className="grid gap-2">
            <Field label="Name"><input className={inputCls} value={editForm.name} onChange={(e: any) => setEditForm({ ...editForm, name: e.target.value })} /></Field>
            <Field label="Phone"><input className={inputCls} value={editForm.phone} onChange={(e: any) => setEditForm({ ...editForm, phone: e.target.value })} /></Field>
            <Field label="Role"><select className={inputCls} value={editForm.role} onChange={(e: any) => setEditForm({ ...editForm, role: e.target.value })}><option value="operations_admin">operations_admin</option><option value="director">director</option><option value="super_admin">super_admin</option><option value="investor">investor</option></select></Field>
            <Field label="New Password (blank keeps old)"><input className={inputCls} type="password" value={editForm.password} onChange={(e: any) => setEditForm({ ...editForm, password: e.target.value })} /></Field>
            <Btn onClick={handleUpdate}>Save</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ---------- SETTINGS ----------
export function SettingsView(props: any = {}) {
  const [rows, setRows] = useState<any[]>([]);
  const [k, setK] = useState("major_expense_threshold");
  const [v, setV] = useState("10000");
  const load = async () => {
    try {
      const r: any = await get("settings");
      setRows(r?.data || (Array.isArray(r) ? r : []));
    } catch {}
  };
  useEffect(() => { load(); }, []);
  const save = async () => {
    try {
      await postRes("settings", { key: k, value: v });
      await load();
    } catch (e: any) { alert(e?.message || "Failed"); }
  };
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold">Settings</h2>
      <Card><div className="p-3 flex gap-2">
        <Field label="Key"><input className={inputCls} value={k} onChange={(e: any) => setK(e.target.value)} /></Field>
        <Field label="Value"><input className={inputCls} value={v} onChange={(e: any) => setV(e.target.value)} /></Field>
        <div className="flex items-end"><Btn onClick={save}>Save</Btn></div>
      </div></Card>
      <Card><div className="p-2">{rows.map((r: any) => (<div key={String(r.key)} className="text-sm border-t p-2">{String(r.key)} = {String(r.value)}</div>))}</div></Card>
    </div>
  );
}

// ---------- AUDIT ----------
export function AuditView(props: any = {}) {
  const [rows, setRows] = useState<any[]>([]);
  const load = async () => {
    try {
      const r: any = await get("audit");
      setRows(r?.data || (Array.isArray(r) ? r : []));
    } catch {}
  };
  useEffect(() => { load(); }, []);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Audit Logs</h2><Btn onClick={load}>Refresh</Btn></div>
      <Card><div className="p-2 overflow-auto">
        <table className="w-full text-sm">
          <thead><tr><th className="text-left p-2">Time</th><th className="text-left p-2">Actor</th><th className="text-left p-2">Action</th><th className="text-left p-2">Entity</th></tr></thead>
          <tbody>
            {rows.slice(0, 300).map((r: any, i: number) => (
              <tr key={String(r.id || i)} className="border-t">
                <td className="p-2">{String(r.created_at || "").slice(0, 19)}</td>
                <td className="p-2">{r.actor_name}</td>
                <td className="p-2">{r.action}</td>
                <td className="p-2">{r.entity}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <Empty title="No logs" hint="No audit records" />}
      </div></Card>
    </div>
  );
}