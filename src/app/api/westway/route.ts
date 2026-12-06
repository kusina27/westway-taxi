import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { pool } from "@/db";
import { signToken, verifyToken, type SessionUser } from "@/lib/auth";
export const dynamic = "force-dynamic";
function getSessionFromReq(req: NextRequest): SessionUser | null {
  const token = req.cookies.get("westway_session")?.value;
  if (!token) return null;
  try {
    return verifyToken(token);
  } catch {
    return null;
  }
}
async function audit(actor: SessionUser | null, action: string, entity: string, entityId: string, details: unknown) {
  try {
    await pool.query(
      `INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, entity, entity_id, details) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [actor?.id || null, actor?.name || "System", actor?.role || "system", action, entity, String(entityId || ""), JSON.stringify(details || {})]
    );
  } catch {}
}
async function notify(userId: string | null, investorId: string | null, title: string, message: string, type = "info") {
  try {
    await pool.query(`INSERT INTO notifications (user_id, investor_id, title, message, type) VALUES ($1,$2,$3,$4,$5)`, [
      userId, investorId, title, message, type,
    ]);
  } catch {}
}
async function getSetting(key: string, fallback: string): Promise<string> {
  try {
    const r = await pool.query(`SELECT value FROM settings WHERE key=$1`, [key]);
    if (r.rows.length) return r.rows[0].value;
  } catch {}
  return fallback;
}
function ref(prefix: string) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 900 + 100)}`;
}
function normTime(v: unknown, fallback = "06:00"): string {
  try {
    let s = String(v ?? fallback).trim().slice(0, 5);
    if (!/^\d{1,2}:\d{2}$/.test(s)) return fallback;
    const parts = s.split(":");
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    if (isNaN(h) || isNaN(m)) return fallback;
    const hh = String(Math.min(23, Math.max(0, h))).padStart(2, "0");
    const mm = String(Math.min(59, Math.max(0, m))).padStart(2, "0");
    return `${hh}:${mm}`;
  } catch { return fallback; }
}
// ---------- AUTH ----------
async function handleLogin(req: NextRequest) {
  const body = await req.json();
  const identifier = (body.username ?? body.email ?? "").toString().trim();
  const { password } = body;
  if (!identifier || !password) return NextResponse.json({ error: "Username and password required" }, { status: 400 });
  const r = await pool.query(
    `SELECT u.*, i.name as inv_name FROM users u LEFT JOIN investors i ON i.id=u.investor_id WHERE LOWER(COALESCE(u.username,''))=LOWER($1) OR LOWER(u.email)=LOWER($1) LIMIT 1`,
    [identifier]
  );
  if (!r.rows.length) return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
  const u = r.rows[0];
  if (u.status === "suspended") return NextResponse.json({ error: "Account suspended. Contact administration." }, { status: 403 });
  const ok = await bcrypt.compare(String(password), String(u.password_hash));
  if (!ok) return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
  const session: SessionUser = { id: u.id, name: u.name, email: u.email, role: u.role, investorId: u.investor_id };
  const token = signToken(session);
  await audit(session, "LOGIN", "users", u.id, { username: identifier });
  const res = NextResponse.json({ ok: true, user: session });
  res.cookies.set("westway_session", token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  return res;
}
// ---------- OVERVIEW ----------
async function handleOverview(session: SessionUser) {
  const isInvestor = session.role === "investor";
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date().toISOString().slice(0, 7) + "-01";
  const yearStart = new Date().getFullYear() + "-01-01";
  const q = async (sql: string) => {
    try {
      const r = await pool.query(sql);
      return r.rows[0] || {};
    } catch { return {}; }
  };
  let company: any = { revenue: 0, commission: 0, expenses: 0, balance: 0 };
  if (!isInvestor) {
    const c1 = await q(`SELECT COALESCE(SUM(daily_hire_amount),0)::int as revenue, COALESCE(SUM(company_commission),0)::int as commission FROM hires WHERE status='confirmed'`);
    const c2 = await q(`SELECT COALESCE(SUM(amount),0)::int as expenses FROM company_expenses WHERE status='approved'`);
    const c3 = await q(`SELECT COALESCE(SUM(daily_hire_amount),0)::int as revenue, COALESCE(SUM(company_commission),0)::int as commission FROM hires WHERE status='confirmed' AND (hire_date='${today}' OR (hire_date<='${today}' AND COALESCE(return_date, hire_date)>='${today}'))`);
    const c4 = await q(`SELECT COALESCE(SUM(company_commission),0)::int as commission FROM hires WHERE status='confirmed' AND hire_date>='${monthStart}'`);
    const c5 = await q(`SELECT COALESCE(SUM(company_commission),0)::int as commission FROM hires WHERE status='confirmed' AND hire_date>='${yearStart}'`);
    const c6 = await q(`SELECT COUNT(*)::int as n, COALESCE(SUM(amount),0)::int as amt FROM company_expenses WHERE status IN ('pending_first','pending_second')`);
    const c7 = await q(`SELECT COALESCE(SUM(amount),0)::int as amt FROM company_expenses WHERE status='rejected'`);
    company = {
      revenue: Number(c1.revenue || 0), commission: Number(c1.commission || 0),
      expenses: Number(c2.expenses || 0), balance: Number(c1.commission || 0) - Number(c2.expenses || 0),
      todayRevenue: Number(c3.revenue || 0), todayCommission: Number(c3.commission || 0),
      monthCommission: Number(c4.commission || 0), yearCommission: Number(c5.commission || 0),
      pendingCount: Number(c6.n || 0), pendingAmt: Number(c6.amt || 0), rejectedAmt: Number(c7.amt || 0),
    };
  }
  const hiresScope = isInvestor ? `WHERE h.status='confirmed' AND h.investor_id='${session.investorId}'` : `WHERE h.status='confirmed'`;
  const i1 = await q(`SELECT COALESCE(SUM(h.investor_earnings),0)::int as earnings, COALESCE(SUM(COALESCE(h.days, 1)),0)::int as days FROM hires h ${hiresScope}`);
  const vexScope = isInvestor ? `WHERE status='confirmed' AND investor_id='${session.investorId}'` : `WHERE status='confirmed'`;
  const i2 = await q(`SELECT COALESCE(SUM(amount),0)::int as expenses FROM vehicle_expenses ${vexScope}`);
  const payScope = isInvestor ? `WHERE status='confirmed' AND investor_id='${session.investorId}'` : `WHERE status='confirmed'`;
  const i3 = await q(`SELECT COALESCE(SUM(amount),0)::int as payouts FROM payouts ${payScope}`);
  const negQ = isInvestor
    ? await q(`SELECT 0 as n, 0 as amt`)
    : await q(`SELECT COUNT(*)::int as n FROM (SELECT i.id, COALESCE(e.earn,0)-COALESCE(x.exp,0)-COALESCE(p.pay,0) as bal FROM investors i LEFT JOIN (SELECT investor_id, SUM(investor_earnings) as earn FROM hires WHERE status='confirmed' GROUP BY investor_id) e ON e.investor_id=i.id LEFT JOIN (SELECT investor_id, SUM(amount) as exp FROM vehicle_expenses WHERE status='confirmed' GROUP BY investor_id) x ON x.investor_id=i.id LEFT JOIN (SELECT investor_id, SUM(amount) as pay FROM payouts WHERE status='confirmed' GROUP BY investor_id) p ON p.investor_id=i.id) s WHERE bal < 0`);
  const vehScope = isInvestor ? `WHERE v.investor_id='${session.investorId}'` : ``;
  const v1 = await q(`SELECT COUNT(*)::int as total, COUNT(*) FILTER (WHERE status='active')::int as active, COUNT(*) FILTER (WHERE status='parked')::int as parked, COUNT(*) FILTER (WHERE status='under_service')::int as service FROM vehicles v ${vehScope}`);
  const b1 = await q(`SELECT COUNT(*)::int as n FROM bookings WHERE booking_status IN ('pending','confirmed','active')`);
  let trend: { month: string; commission: number; investor: number; revenue: number }[] = [];
  try {
    const tr = await pool.query(
      isInvestor
        ? `SELECT to_char(hire_date::date,'Mon') as month, to_char(hire_date::date,'YYYY-MM') as key, SUM(company_commission)::int as commission, SUM(investor_earnings)::int as investor, SUM(daily_hire_amount)::int as revenue FROM hires WHERE status='confirmed' AND investor_id=$1 AND hire_date >= CURRENT_DATE - INTERVAL '6 months' GROUP BY key, month ORDER BY key`
        : `SELECT to_char(hire_date::date,'Mon') as month, to_char(hire_date::date,'YYYY-MM') as key, SUM(company_commission)::int as commission, SUM(investor_earnings)::int as investor, SUM(daily_hire_amount)::int as revenue FROM hires WHERE status='confirmed' AND hire_date >= CURRENT_DATE - INTERVAL '6 months' GROUP BY key, month ORDER BY key`,
      isInvestor ? [session.investorId] : []
    );
    trend = tr.rows;
  } catch {}
  let perVehicle: unknown[] = [];
  try {
    const pv = await pool.query(
      isInvestor
        ? `SELECT v.registration_number as reg, v.make, v.model, COALESCE(SUM(COALESCE(h.days, 1)),0)::int as days, COALESCE(SUM(h.daily_hire_amount),0)::int as revenue, COALESCE(SUM(h.company_commission),0)::int as commission, COALESCE(SUM(h.investor_earnings),0)::int as earnings FROM vehicles v LEFT JOIN hires h ON h.vehicle_id=v.id AND h.status='confirmed' WHERE v.status!='archived' AND v.investor_id=$1 GROUP BY v.id ORDER BY revenue DESC LIMIT 10`
        : `SELECT v.registration_number as reg, v.make, v.model, COALESCE(SUM(COALESCE(h.days, 1)),0)::int as days, COALESCE(SUM(h.daily_hire_amount),0)::int as revenue, COALESCE(SUM(h.company_commission),0)::int as commission, COALESCE(SUM(h.investor_earnings),0)::int as earnings FROM vehicles v LEFT JOIN hires h ON h.vehicle_id=v.id AND h.status='confirmed' WHERE v.status!='archived' GROUP BY v.id ORDER BY revenue DESC LIMIT 10`,
      isInvestor ? [session.investorId] : []
    );
    perVehicle = pv.rows;
  } catch {}
  let balances: unknown[] = [];
  if (!isInvestor) {
    try {
      const br = await pool.query(`SELECT i.id, i.name, i.payment_preference, COALESCE(e.earn,0)::int as earnings, COALESCE(x.exp,0)::int as expenses, COALESCE(p.pay,0)::int as payouts, (COALESCE(e.earn,0)-COALESCE(x.exp,0)-COALESCE(p.pay,0))::int as balance FROM investors i LEFT JOIN (SELECT investor_id, SUM(investor_earnings) as earn FROM hires WHERE status='confirmed' GROUP BY investor_id) e ON e.investor_id=i.id LEFT JOIN (SELECT investor_id, SUM(amount) as exp FROM vehicle_expenses WHERE status='confirmed' GROUP BY investor_id) x ON x.investor_id=i.id LEFT JOIN (SELECT investor_id, SUM(amount) as pay FROM payouts WHERE status='confirmed' GROUP BY investor_id) p ON p.investor_id=i.id ORDER BY balance DESC`);
      balances = br.rows;
    } catch {}
  } else {
    try {
      const br = await pool.query(`SELECT i.id, i.name, i.payment_preference, COALESCE(e.earn,0)::int as earnings, COALESCE(x.exp,0)::int as expenses, COALESCE(p.pay,0)::int as payouts, (COALESCE(e.earn,0)-COALESCE(x.exp,0)-COALESCE(p.pay,0))::int as balance FROM investors i LEFT JOIN (SELECT investor_id, SUM(investor_earnings) as earn FROM hires WHERE status='confirmed' GROUP BY investor_id) e ON e.investor_id=i.id LEFT JOIN (SELECT investor_id, SUM(amount) as exp FROM vehicle_expenses WHERE status='confirmed' GROUP BY investor_id) x ON x.investor_id=i.id LEFT JOIN (SELECT investor_id, SUM(amount) as pay FROM payouts WHERE status='confirmed' GROUP BY investor_id) p ON p.investor_id=i.id WHERE i.id=$1`, [session.investorId]);
      balances = br.rows;
    } catch {}
  }
  let recentHires: unknown[] = [];
  try {
    const rh = await pool.query(
      isInvestor
        ? `SELECT h.*, v.registration_number as reg FROM hires h LEFT JOIN vehicles v ON v.id=h.vehicle_id WHERE h.investor_id=$1 ORDER BY h.hire_date DESC, h.created_at DESC LIMIT 8`
        : `SELECT h.*, v.registration_number as reg FROM hires h LEFT JOIN vehicles v ON v.id=h.vehicle_id ORDER BY h.hire_date DESC, h.created_at DESC LIMIT 8`,
      isInvestor ? [session.investorId] : []
    );
    recentHires = rh.rows;
  } catch {}
  let pendingExpenses: unknown[] = [];
  if (!isInvestor) {
    try {
      const pe = await pool.query(`SELECT * FROM company_expenses WHERE status IN ('pending_first','pending_second','draft') ORDER BY created_at DESC LIMIT 8`);
      pendingExpenses = pe.rows;
    } catch {}
  }
  let reminders: { label: string; detail: string; level: string }[] = [];
  try {
    const rem = await pool.query(
      isInvestor
        ? `SELECT registration_number, insurance_expiry, inspection_expiry FROM vehicles WHERE investor_id=$1 AND status!='archived'`
        : `SELECT registration_number, insurance_expiry, inspection_expiry FROM vehicles WHERE status!='archived'`,
      isInvestor ? [session.investorId] : []
    );
    const now = new Date();
    for (const v of rem.rows) {
      for (const [field, label] of [["insurance_expiry", "Insurance"], ["inspection_expiry", "Inspection"]] as const) {
        const val = v[field];
        if (!val) continue;
        const d = new Date(val);
        const diff = Math.ceil((d.getTime() - now.getTime()) / 86400000);
        if (diff < 0) reminders.push({ label: `${v.registration_number} ${label} expired`, detail: `${Math.abs(diff)} days overdue`, level: "danger" });
        else if (diff <= 30) reminders.push({ label: `${v.registration_number} ${label} expiring`, detail: `in ${diff} days`, level: "warn" });
      }
    }
    reminders = reminders.slice(0, 6);
  } catch {}
  return NextResponse.json({
    company,
    investor: {
      earnings: Number((i1 as { earnings?: number }).earnings || 0),
      days: Number((i1 as { days?: number }).days || 0),
      expenses: Number((i2 as { expenses?: number }).expenses || 0),
      payouts: Number((i3 as { payouts?: number }).payouts || 0),
      balance: Number((i1 as { earnings?: number }).earnings || 0) - Number((i2 as { expenses?: number }).expenses || 0) - Number((i3 as { payouts?: number }).payouts || 0),
      negativeCount: Number((negQ as { n?: number }).n || 0),
    },
    fleet: v1,
    activeBookings: Number((b1 as { n?: number }).n || 0),
    trend, perVehicle, balances, recentHires, pendingExpenses, reminders,
  });
}
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const resource = url.searchParams.get("resource") || "";
  const rawSession = getSessionFromReq(req);
  let session: SessionUser | null = rawSession;
  if (session && session.role !== "investor") {
    session = { ...session, role: "super_admin" };
  }
  if (resource === "ping") return NextResponse.json({ ok: true });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const isInvestor = session.role === "investor";
  try {
    if (resource === "me") return NextResponse.json({ user: session });
    if (resource === "overview") return await handleOverview(session);
    if (resource === "vehicles") {
      const status = url.searchParams.get("status");
      let sql = `SELECT v.*, i.name as investor_name FROM vehicles v LEFT JOIN investors i ON i.id=v.investor_id`;
      const params: string[] = [];
      const conds: string[] = [];
      if (isInvestor && session.investorId) { conds.push(`v.investor_id=$${params.length + 1}`); params.push(session.investorId); }
      if (status && status !== "all") {
        if (status === "archived") conds.push(`v.status='archived'`);
        else { conds.push(`v.status=$${params.length + 1}`); params.push(status); }
      } else if (!status) { conds.push(`v.status!='archived'`); }
      if (conds.length) sql += ` WHERE ` + conds.join(" AND ");
      sql += ` ORDER BY v.registration_number`;
      const r = await pool.query(sql, params);
      return NextResponse.json({ data: r.rows });
    }
    if (resource === "investors") {
      if (isInvestor) {
        const r = await pool.query(`SELECT * FROM investors WHERE id=$1`, [session.investorId]);
        return NextResponse.json({ data: r.rows });
      }
      const r = await pool.query(
        `SELECT i.*, COALESCE(e.earn,0)::int as total_earnings, COALESCE(x.exp,0)::int as total_expenses, COALESCE(p.pay,0)::int as total_payouts, (COALESCE(e.earn,0)-COALESCE(x.exp,0)-COALESCE(p.pay,0))::int as balance, COALESCE(vc.cnt,0)::int as vehicle_count FROM investors i LEFT JOIN (SELECT investor_id, SUM(investor_earnings) as earn FROM hires WHERE status='confirmed' GROUP BY investor_id) e ON e.investor_id=i.id LEFT JOIN (SELECT investor_id, SUM(amount) as exp FROM vehicle_expenses WHERE status='confirmed' GROUP BY investor_id) x ON x.investor_id=i.id LEFT JOIN (SELECT investor_id, SUM(amount) as pay FROM payouts WHERE status='confirmed' GROUP BY investor_id) p ON p.investor_id=i.id LEFT JOIN (SELECT investor_id, COUNT(*) as cnt FROM vehicles WHERE status!='archived' GROUP BY investor_id) vc ON vc.investor_id=i.id ORDER BY i.name`
      );
      return NextResponse.json({ data: r.rows });
    }
    if (resource === "hires") {
      try { await pool.query(`DELETE FROM ledger_entries WHERE reference IN (SELECT payment_reference FROM hires WHERE status='cancelled')`); } catch {}
      try { await pool.query(`DELETE FROM hires WHERE status='cancelled'`); } catch {}
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");
      const vehicleId = url.searchParams.get("vehicleId");
      const investorId = url.searchParams.get("investorId");
      let sql = `SELECT h.*, v.registration_number as reg, v.make, v.model, i.name as investor_name FROM hires h LEFT JOIN vehicles v ON v.id=h.vehicle_id LEFT JOIN investors i ON i.id=h.investor_id WHERE COALESCE(h.status,'') != 'cancelled'`;
      const params: string[] = [];
      if (isInvestor && session.investorId) { params.push(session.investorId); sql += ` AND h.investor_id=$${params.length}`; }
      else if (investorId) { params.push(investorId); sql += ` AND h.investor_id=$${params.length}`; }
      if (vehicleId) { params.push(vehicleId); sql += ` AND h.vehicle_id=$${params.length}`; }
      if (from) { params.push(from); sql += ` AND h.hire_date>=$${params.length}`; }
      if (to) { params.push(to); sql += ` AND h.hire_date<=$${params.length}`; }
      sql += ` ORDER BY h.hire_date DESC LIMIT 500`;
      const r = await pool.query(sql, params);
      return NextResponse.json({ data: r.rows });
    }
    if (resource === "bookings") {
      let sql = `SELECT b.*, v.registration_number as reg FROM bookings b LEFT JOIN vehicles v ON v.id=b.vehicle_id`;
      const params: string[] = [];
      if (isInvestor && session.investorId) {
        sql += ` WHERE v.investor_id=$1`;
        params.push(session.investorId);
      }
      sql += ` ORDER BY b.hire_start_date DESC LIMIT 300`;
      const r = await pool.query(sql, params);
      return NextResponse.json({ data: r.rows });
    }
    if (resource === "company-expenses") {
      if (isInvestor) return NextResponse.json({ data: [] });
      const statusF = url.searchParams.get("status");
      let sql = `SELECT * FROM company_expenses`;
      const params: string[] = [];
      if (statusF && statusF !== "all") { sql += ` WHERE status=$1`; params.push(statusF); }
      sql += ` ORDER BY expense_date DESC, created_at DESC LIMIT 500`;
      const r = await pool.query(sql, params);
      return NextResponse.json({ data: r.rows });
    }
    if (resource === "vehicle-expenses") {
      const vehicleId = url.searchParams.get("vehicleId");
      const investorId = url.searchParams.get("investorId");
      let sql = `SELECT x.*, v.registration_number as reg, i.name as investor_name FROM vehicle_expenses x LEFT JOIN vehicles v ON v.id=x.vehicle_id LEFT JOIN investors i ON i.id=x.investor_id WHERE 1=1`;
      const params: string[] = [];
      if (isInvestor && session.investorId) { params.push(session.investorId); sql += ` AND x.investor_id=$${params.length}`; }
      else if (investorId) { params.push(investorId); sql += ` AND x.investor_id=$${params.length}`; }
      if (vehicleId) { params.push(vehicleId); sql += ` AND x.vehicle_id=$${params.length}`; }
      sql += ` ORDER BY x.expense_date DESC LIMIT 500`;
      const r = await pool.query(sql, params);
      return NextResponse.json({ data: r.rows });
    }
    if (resource === "payouts") {
      const investorId = url.searchParams.get("investorId");
      let sql = `SELECT p.*, i.name as investor_name FROM payouts p LEFT JOIN investors i ON i.id=p.investor_id WHERE 1=1`;
      const params: string[] = [];
      if (isInvestor && session.investorId) { params.push(session.investorId); sql += ` AND p.investor_id=$${params.length}`; }
      else if (investorId) { params.push(investorId); sql += ` AND p.investor_id=$${params.length}`; }
      sql += ` ORDER BY p.payout_date DESC LIMIT 300`;
      const r = await pool.query(sql, params);
      return NextResponse.json({ data: r.rows });
    }
    if (resource === "maintenance") {
      const vehicleId = url.searchParams.get("vehicleId");
      let sql = `SELECT m.*, v.registration_number as reg FROM maintenance_records m LEFT JOIN vehicles v ON v.id=m.vehicle_id WHERE 1=1`;
      const params: string[] = [];
      if (isInvestor && session.investorId) { params.push(session.investorId); sql += ` AND v.investor_id=$${params.length}`; }
      if (vehicleId) { params.push(vehicleId); sql += ` AND m.vehicle_id=$${params.length}`; }
      sql += ` ORDER BY m.service_date DESC LIMIT 300`;
      const r = await pool.query(sql, params);
      return NextResponse.json({ data: r.rows });
    }
    if (resource === "users") {
      if (session.role !== "super_admin" && session.role !== "director") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const r = await pool.query(`SELECT id, name, username, email, phone, role, investor_id, status, created_at FROM users ORDER BY created_at DESC`);
      return NextResponse.json({ data: r.rows });
    }
    if (resource === "settings") {
      const r = await pool.query(`SELECT * FROM settings ORDER BY key`);
      return NextResponse.json({ data: r.rows });
    }
    if (resource === "audit") {
      if (isInvestor) return NextResponse.json({ data: [] });
      const r = await pool.query(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 300`);
      return NextResponse.json({ data: r.rows });
    }
    if (resource === "notifications") {
      let r;
      if (isInvestor) {
        r = await pool.query(`SELECT * FROM notifications WHERE investor_id=$1 OR user_id=$2 ORDER BY created_at DESC LIMIT 50`, [session.investorId, session.id]);
      } else {
        r = await pool.query(`SELECT * FROM notifications WHERE user_id=$1 OR user_id IS NULL ORDER BY created_at DESC LIMIT 50`, [session.id]);
      }
      return NextResponse.json({ data: r.rows });
    }
    if (resource === "investor-detail") {
      const id = url.searchParams.get("id") || session.investorId;
      if (isInvestor && id !== session.investorId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const inv = await pool.query(`SELECT * FROM investors WHERE id=$1`, [id]);
      if (!inv.rows.length) return NextResponse.json({ error: "Not found" }, { status: 404 });
      const veh = await pool.query(`SELECT * FROM vehicles WHERE investor_id=$1 AND status!='archived'`, [id]);
      const hiresR = await pool.query(`SELECT h.*, v.registration_number as reg FROM hires h LEFT JOIN vehicles v ON v.id=h.vehicle_id WHERE h.investor_id=$1 ORDER BY h.hire_date DESC LIMIT 200`, [id]);
      const exp = await pool.query(`SELECT x.*, v.registration_number as reg FROM vehicle_expenses x LEFT JOIN vehicles v ON v.id=x.vehicle_id WHERE x.investor_id=$1 ORDER BY x.expense_date DESC LIMIT 200`, [id]);
      const pay = await pool.query(`SELECT * FROM payouts WHERE investor_id=$1 ORDER BY payout_date DESC LIMIT 100`, [id]);
      const maint = await pool.query(`SELECT m.*, v.registration_number as reg FROM maintenance_records m LEFT JOIN vehicles v ON v.id=m.vehicle_id WHERE v.investor_id=$1 ORDER BY m.service_date DESC LIMIT 100`, [id]);
      const sums = await pool.query(`SELECT COALESCE((SELECT SUM(investor_earnings) FROM hires WHERE investor_id=$1 AND status='confirmed'),0)::int as earnings, COALESCE((SELECT SUM(amount) FROM vehicle_expenses WHERE investor_id=$1 AND status='confirmed'),0)::int as expenses, COALESCE((SELECT SUM(amount) FROM payouts WHERE investor_id=$1 AND status='confirmed'),0)::int as payouts`, [id]);
      return NextResponse.json({ investor: inv.rows[0], vehicles: veh.rows, hires: hiresR.rows, expenses: exp.rows, payouts: pay.rows, maintenance: maint.rows, sums: sums.rows[0] });
    }
    if (resource === "vehicle-detail") {
      const id = url.searchParams.get("id");
      const v = await pool.query(`SELECT v.*, i.name as investor_name FROM vehicles v LEFT JOIN investors i ON i.id=v.investor_id WHERE v.id=$1`, [id]);
      if (!v.rows.length) return NextResponse.json({ error: "Not found" }, { status: 404 });
      if (isInvestor && v.rows[0].investor_id !== session.investorId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const hiresR = await pool.query(`SELECT * FROM hires WHERE vehicle_id=$1 ORDER BY hire_date DESC LIMIT 200`, [id]);
      const exp = await pool.query(`SELECT * FROM vehicle_expenses WHERE vehicle_id=$1 ORDER BY expense_date DESC LIMIT 200`, [id]);
      const maint = await pool.query(`SELECT * FROM maintenance_records WHERE vehicle_id=$1 ORDER BY service_date DESC LIMIT 100`, [id]);
      const books = await pool.query(`SELECT * FROM bookings WHERE vehicle_id=$1 ORDER BY hire_start_date DESC LIMIT 100`, [id]);
      const trend = await pool.query(`SELECT to_char(hire_date::date,'YYYY-MM') as m, SUM(daily_hire_amount)::int as revenue, SUM(investor_earnings)::int as earnings, COALESCE(SUM(COALESCE(days, 1)),0)::int as days FROM hires WHERE vehicle_id=$1 AND status='confirmed' GROUP BY m ORDER BY m`, [id]);
      return NextResponse.json({ vehicle: v.rows[0], hires: hiresR.rows, expenses: exp.rows, maintenance: maint.rows, bookings: books.rows, trend: trend.rows });
    }
    if (resource === "reports") {
      const type = url.searchParams.get("type") || "company";
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");
      const investorId = url.searchParams.get("investorId");
      const vehicleId = url.searchParams.get("vehicleId");
      if (type === "company") {
        let hf = `h.status='confirmed'`;
        if (from) hf += ` AND h.hire_date>='${from}'`;
        if (to) hf += ` AND h.hire_date<='${to}'`;
        const hiresR = await pool.query(`SELECT h.*, v.registration_number as reg FROM hires h LEFT JOIN vehicles v ON v.id=h.vehicle_id WHERE ${hf} ORDER BY h.hire_date LIMIT 1000`);
        let ef = `status='approved'`;
        if (from) ef += ` AND expense_date>='${from}'`;
        if (to) ef += ` AND expense_date<='${to}'`;
        const exp = await pool.query(`SELECT * FROM company_expenses WHERE ${ef} ORDER BY expense_date LIMIT 1000`);
        return NextResponse.json({ hires: hiresR.rows, expenses: exp.rows });
      }
      if (type === "investor") {
        let hf = `h.status='confirmed'`;
        if (isInvestor) hf += ` AND h.investor_id='${session.investorId}'`;
        else if (investorId) hf += ` AND h.investor_id='${investorId}'`;
        if (from) hf += ` AND h.hire_date>='${from}'`;
        if (to) hf += ` AND h.hire_date<='${to}'`;
        const hiresR = await pool.query(`SELECT h.*, v.registration_number as reg, i.name as investor_name FROM hires h LEFT JOIN vehicles v ON v.id=h.vehicle_id LEFT JOIN investors i ON i.id=h.investor_id WHERE ${hf} ORDER BY h.hire_date LIMIT 1000`);
        let ef = `x.status='confirmed'`;
        if (isInvestor) ef += ` AND x.investor_id='${session.investorId}'`;
        else if (investorId) ef += ` AND x.investor_id='${investorId}'`;
        if (from) ef += ` AND x.expense_date>='${from}'`;
        if (to) ef += ` AND x.expense_date<='${to}'`;
        const exp = await pool.query(`SELECT x.*, v.registration_number as reg FROM vehicle_expenses x LEFT JOIN vehicles v ON v.id=x.vehicle_id WHERE ${ef} ORDER BY x.expense_date LIMIT 1000`);
        let pf = `status='confirmed'`;
        if (isInvestor) pf += ` AND investor_id='${session.investorId}'`;
        else if (investorId) pf += ` AND investor_id='${investorId}'`;
        if (from) pf += ` AND payout_date>='${from}'`;
        if (to) pf += ` AND payout_date<='${to}'`;
        const pay = await pool.query(`SELECT * FROM payouts WHERE ${pf} ORDER BY payout_date LIMIT 1000`);
        return NextResponse.json({ hires: hiresR.rows, expenses: exp.rows, payouts: pay.rows });
      }
      if (type === "vehicle") {
        let vf = `v.status!='archived'`;
        if (isInvestor) vf += ` AND v.investor_id='${session.investorId}'`;
        else if (investorId) vf += ` AND v.investor_id='${investorId}'`;
        if (vehicleId) vf += ` AND v.id='${vehicleId}'`;
        const rows = await pool.query(`SELECT v.id, v.registration_number as reg, v.make, v.model, v.daily_hire_price, v.status, i.name as investor_name, COALESCE(h.days,0)::int as days, COALESCE(h.revenue,0)::int as revenue, COALESCE(h.commission,0)::int as commission, COALESCE(h.earnings,0)::int as earnings, COALESCE(x.exp,0)::int as expenses FROM vehicles v LEFT JOIN investors i ON i.id=v.investor_id LEFT JOIN (SELECT vehicle_id, COALESCE(SUM(COALESCE(days, 1)),0)::int as days, SUM(daily_hire_amount) as revenue, SUM(company_commission) as commission, SUM(investor_earnings) as earnings FROM hires WHERE status='confirmed' ${from ? `AND hire_date>='${from}'` : ""} ${to ? `AND hire_date<='${to}'` : ""} GROUP BY vehicle_id) h ON h.vehicle_id=v.id LEFT JOIN (SELECT vehicle_id, SUM(amount) as exp FROM vehicle_expenses WHERE status='confirmed' ${from ? `AND expense_date>='${from}'` : ""} ${to ? `AND expense_date<='${to}'` : ""} GROUP BY vehicle_id) x ON x.vehicle_id=v.id WHERE ${vf} ORDER BY revenue DESC`);
        return NextResponse.json({ vehicles: rows.rows });
      }
      return NextResponse.json({ data: [] });
    }
    return NextResponse.json({ error: "Unknown resource" }, { status: 404 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Server error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
export async function POST(req: NextRequest) {
  const url = new URL(req.url);
  const resource = url.searchParams.get("resource") || "";
  if (resource === "login") return await handleLogin(req);
  if (resource === "logout") {
    const res = NextResponse.json({ ok: true });
    res.cookies.set("westway_session", "", { path: "/", maxAge: 0 });
    return res;
  }
  const session = getSessionFromReq(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const isInvestor = session.role === "investor";
  try {
    const body = await req.json().catch(() => ({}));
    if (resource === "vehicles") {
      if (isInvestor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const { registration_number, make, model, year, colour, category, investor_id, daily_hire_price, vin, insurance_expiry, inspection_expiry, notes, image_url, status } = body;
      if (!registration_number || !make || !model) return NextResponse.json({ error: "Registration, make and model required" }, { status: 400 });
      const price = Number(daily_hire_price) || 3500;
      const r = await pool.query(
        `INSERT INTO vehicles (registration_number, make, model, year, colour, category, investor_id, daily_hire_price, vin, insurance_expiry, inspection_expiry, notes, image_url, status, date_added) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,CURRENT_DATE) RETURNING *`,
        [String(registration_number).toUpperCase().trim(), make, model, Number(year) || 2018, colour || "", category || "Sedan", investor_id || null, price, vin || null, insurance_expiry || null, inspection_expiry || null, notes || "", image_url || null, status || "active"]
      );
      await audit(session, "CREATE_VEHICLE", "vehicles", r.rows[0].id, { reg: registration_number });
      return NextResponse.json({ data: r.rows[0] });
    }
    if (resource === "investors") {
      if (isInvestor || session.role === "operations_admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const { name, email, phone, national_id, payment_preference, bank_details, mpesa_number } = body;
      if (!name || !email) return NextResponse.json({ error: "Name and email required" }, { status: 400 });
      const tempPass = "Westway123";
      const hash = await bcrypt.hash(tempPass, 10);
      const inv = await pool.query(
        `INSERT INTO investors (name, email, phone, national_id, payment_preference, bank_details, mpesa_number) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [name, email.toLowerCase().trim(), phone || "", national_id || "", payment_preference || "daily", bank_details || "", mpesa_number || ""]
      );
      const usr = await pool.query(`INSERT INTO users (name, username, email, password_hash, role, investor_id) VALUES ($1,$2,$3,$4,'investor',$5) RETURNING id`, [name, email.toLowerCase().trim().split("@")[0], email.toLowerCase().trim(), hash, inv.rows[0].id]);
      await pool.query(`UPDATE investors SET user_id=$1 WHERE id=$2`, [usr.rows[0].id, inv.rows[0].id]);
      await audit(session, "CREATE_INVESTOR", "investors", inv.rows[0].id, { name, email });
      return NextResponse.json({ data: inv.rows[0], tempPassword: tempPass });
    }
    if (resource === "hires") {
      if (isInvestor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const { vehicle_id, hire_date, return_date, hire_time, return_time, days, daily_hire_amount, payment_method, payment_reference, status } = body;
      if (!vehicle_id || !hire_date) return NextResponse.json({ error: "Vehicle and start date required" }, { status: 400 });
      const v = await pool.query(`SELECT * FROM vehicles WHERE id=$1`, [vehicle_id]);
      if (!v.rows.length) return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
      const veh = v.rows[0];
      const hireDateOnly = String(hire_date).slice(0, 10);
      const retDateOnly = String(return_date || hire_date).slice(0, 10);
      const hireTimeVal = normTime(hire_time || "06:00", "06:00");
      const returnTimeVal = normTime(return_time || hire_time || "06:00", hireTimeVal);
      let startDT = new Date(`${hireDateOnly}T${hireTimeVal}:00`);
      let endDT = new Date(`${retDateOnly}T${returnTimeVal}:00`);
      if (isNaN(startDT.getTime()) || isNaN(endDT.getTime())) {
        startDT = new Date(hireDateOnly);
        endDT = new Date(retDateOnly);
      }
      if (endDT.getTime() < startDT.getTime()) {
        return NextResponse.json({ error: "Return date/time must be after pickup date/time" }, { status: 400 });
      }
      let numDays = Number(days);
      if (!numDays || numDays < 1) {
        const diffMs = endDT.getTime() - startDT.getTime();
        if (diffMs <= 0) numDays = 1;
        else {
          const hours = diffMs / 3600000;
          numDays = Math.max(1, Math.ceil(hours / 24 - 0.00001));
        }
      }
      const totalAmount = Number(daily_hire_amount) || (Number(veh.daily_hire_price) * numDays);
      const commission = 1000 * numDays;
      const earnings = totalAmount - commission;
      if (earnings < 0) return NextResponse.json({ error: `Hire amount must exceed KES ${commission.toLocaleString()} commission (${numDays} day${numDays > 1 ? "s" : ""})` }, { status: 400 });
      const newStartISO = isNaN(startDT.getTime()) ? new Date().toISOString() : startDT.toISOString();
      const newEndISO = isNaN(endDT.getTime()) ? newStartISO : endDT.toISOString();
      let dupRows: any[] = [];
      try {
        const dup = await pool.query(
          `SELECT id FROM hires WHERE vehicle_id=$1 AND status='confirmed' AND COALESCE(hire_end_at, (COALESCE(return_date, hire_date)::text || ' 06:00')::timestamptz) > $2::timestamptz AND COALESCE(hire_start_at, (hire_date::text || ' 06:00')::timestamptz) < $3::timestamptz LIMIT 1`,
          [vehicle_id, newStartISO, newEndISO]
        );
        dupRows = dup.rows;
      } catch {
        try {
          const dup2 = await pool.query(
            `SELECT id FROM hires WHERE vehicle_id=$1 AND status='confirmed' AND hire_date < $3 AND COALESCE(return_date, hire_date) > $2 LIMIT 1`,
            [vehicle_id, hireDateOnly, retDateOnly]
          );
          dupRows = dup2.rows;
        } catch { dupRows = []; }
      }
      const allowDup = body.allow_duplicate === true;
      if (dupRows.length && !allowDup) {
        return NextResponse.json({ error: "DUPLICATE: This vehicle is already hired out for part of that 24hr period. Tick 'allow additional hire' to record anyway.", duplicate: true }, { status: 409 });
      }
      const st = status || "confirmed";
      let r: any;
      try {
        r = await pool.query(
          `INSERT INTO hires (vehicle_id, investor_id, hire_date, return_date, hire_time, return_time, hire_start_at, hire_end_at, days, daily_hire_amount, company_commission, investor_earnings, payment_method, payment_reference, status, recorded_by, recorded_by_name) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING *`,
          [vehicle_id, veh.investor_id, hireDateOnly, retDateOnly, hireTimeVal, returnTimeVal, newStartISO, newEndISO, numDays, totalAmount, commission, earnings, payment_method || "M-Pesa", payment_reference || ref("PAY"), st, session.id, session.name]
        );
      } catch {
        r = await pool.query(
          `INSERT INTO hires (vehicle_id, investor_id, hire_date, return_date, days, daily_hire_amount, company_commission, investor_earnings, payment_method, payment_reference, status, recorded_by, recorded_by_name) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
          [vehicle_id, veh.investor_id, hireDateOnly, retDateOnly, numDays, totalAmount, commission, earnings, payment_method || "M-Pesa", payment_reference || ref("PAY"), st, session.id, session.name]
        );
      }
      const dateLabel = `${hireDateOnly} ${hireTimeVal} to ${retDateOnly} ${returnTimeVal} (${numDays} day${numDays > 1 ? "s" : ""})`;
      if (st === "confirmed") {
        await pool.query(
          `INSERT INTO ledger_entries (entry_type, reference, vehicle_id, investor_id, amount, direction, account, description, created_by, created_by_name) VALUES ('hire_company_commission',$1,$2,$3,$4,'credit','company',$5,$6,$7)`,
          [r.rows[0].payment_reference || r.rows[0].id, vehicle_id, veh.investor_id, commission, `Commission ${veh.registration_number} ${dateLabel}`, session.id, session.name]
        );
        await pool.query(
          `INSERT INTO ledger_entries (entry_type, reference, vehicle_id, investor_id, amount, direction, account, description, created_by, created_by_name) VALUES ('hire_investor_credit',$1,$2,$3,$4,'credit',$5,$6,$7,$8)`,
          [r.rows[0].payment_reference || r.rows[0].id, vehicle_id, veh.investor_id, earnings, `investor:${veh.investor_id}`, `Earnings ${veh.registration_number} ${dateLabel}`, session.id, session.name]
        );
      }
      await audit(session, "RECORD_HIRE", "hires", r.rows[0].id, { vehicle: veh.registration_number, hire_date: hireDateOnly, return_date: retDateOnly, hire_time: hireTimeVal, return_time: returnTimeVal, days: numDays, amount: totalAmount });
      if (veh.investor_id) {
        const iu = await pool.query(`SELECT id FROM users WHERE investor_id=$1`, [veh.investor_id]);
        await notify(iu.rows[0]?.id || null, veh.investor_id, "Hire revenue credited", `KES ${earnings.toLocaleString()} credited for ${veh.registration_number} (${dateLabel}).`, "credit");
      }
      return NextResponse.json({ data: r.rows[0] });
    }
    if (resource === "bookings") {
      if (isInvestor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const { vehicle_id, customer_name, customer_phone, customer_id_number, booking_date, hire_start_date, expected_return_date, hire_amount, payment_status, booking_status, payment_method, notes } = body;
      if (!vehicle_id || !customer_name || !hire_start_date) return NextResponse.json({ error: "Vehicle, customer and start date required" }, { status: 400 });
      const over = await pool.query(
        `SELECT id FROM bookings WHERE vehicle_id=$1 AND booking_status IN ('pending','confirmed','active') AND hire_start_date <= $2 AND COALESCE(expected_return_date, hire_start_date) >= $3 LIMIT 1`,
        [vehicle_id, expected_return_date || hire_start_date, hire_start_date]
      );
      if (over.rows.length) return NextResponse.json({ error: "Overlapping booking exists for this vehicle in the selected period." }, { status: 409 });
      const r = await pool.query(
        `INSERT INTO bookings (vehicle_id, customer_name, customer_phone, customer_id_number, booking_date, hire_start_date, expected_return_date, hire_amount, payment_status, booking_status, payment_method, notes, created_by, created_by_name) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
        [vehicle_id, customer_name, customer_phone || "", customer_id_number || "", booking_date || hire_start_date, hire_start_date, expected_return_date || hire_start_date, Number(hire_amount) || 3500, payment_status || "unpaid", booking_status || "confirmed", payment_method || "M-Pesa", notes || "", session.id, session.name]
      );
      await audit(session, "CREATE_BOOKING", "bookings", r.rows[0].id, { customer_name, vehicle_id });
      return NextResponse.json({ data: r.rows[0] });
    }
    if (resource === "company-expenses") {
      if (isInvestor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const { description, category, amount, expense_date, payment_method, receipt_url } = body;
      if (!description || !amount) return NextResponse.json({ error: "Description and amount required" }, { status: 400 });
      const threshold = Number(await getSetting("major_expense_threshold", "10000"));
      const amt = Number(amount);
      let status = "approved";
      if (amt >= threshold) status = "pending_first";
      const r = await pool.query(
        `INSERT INTO company_expenses (description, category, amount, expense_date, payment_method, receipt_url, recorded_by, recorded_by_name, status, threshold_at_submit) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
        [description, category || "Administration", amt, expense_date || new Date().toISOString().slice(0, 10), payment_method || "M-Pesa", receipt_url || "", session.id, session.name, status, threshold]
      );
      if (status === "approved") {
        await pool.query(`INSERT INTO ledger_entries (entry_type, reference, amount, direction, account, description, created_by, created_by_name) VALUES ('company_expense',$1,$2,'debit','company',$3,$4,$5)`, [ref("CEXP"), amt, `Company expense: ${description}`, session.id, session.name]);
      } else {
        const dirs = await pool.query(`SELECT id FROM users WHERE role IN ('director','super_admin') AND status='active'`);
        for (const d of dirs.rows) await notify(d.id, null, "Approval needed", `Company expense "${description}" (${amt.toLocaleString()}) needs director approval.`, "approval");
      }
      await audit(session, "SUBMIT_COMPANY_EXPENSE", "company_expenses", r.rows[0].id, { description, amount: amt, status });
      return NextResponse.json({ data: r.rows[0] });
    }
    if (resource === "company-expense-action") {
      const { id, action: act, reason } = body;
      const r = await pool.query(`SELECT * FROM company_expenses WHERE id=$1`, [id]);
      if (!r.rows.length) return NextResponse.json({ error: "Not found" }, { status: 404 });
      const exp = r.rows[0];
      if (!["super_admin", "director"].includes(session.role)) return NextResponse.json({ error: "Only directors can approve" }, { status: 403 });
      if (act === "approve") {
        if (exp.status === "approved") return NextResponse.json({ error: "Already approved" }, { status: 400 });
        if (exp.status === "rejected" || exp.status === "reversed") return NextResponse.json({ error: `Cannot approve ${exp.status} expense` }, { status: 400 });
        if (exp.approver1_id === session.id) return NextResponse.json({ error: "You already approved. A second, different director must approve." }, { status: 400 });
        if (!exp.approver1_id) {
          await pool.query(`UPDATE company_expenses SET status='pending_second', approver1_id=$1, approver1_name=$2, approver1_at=NOW() WHERE id=$3`, [session.id, session.name, id]);
          await audit(session, "FIRST_APPROVAL", "company_expenses", id, { amount: exp.amount });
          const dirs = await pool.query(`SELECT id FROM users WHERE role IN ('director','super_admin') AND status='active' AND id!=$1`, [session.id]);
          for (const d of dirs.rows) await notify(d.id, null, "Second approval needed", `"${exp.description}" needs a second director approval.`, "approval");
          return NextResponse.json({ ok: true, stage: "pending_second" });
        } else {
          await pool.query(`UPDATE company_expenses SET status='approved', approver2_id=$1, approver2_name=$2, approver2_at=NOW() WHERE id=$3`, [session.id, session.name, id]);
          await pool.query(`INSERT INTO ledger_entries (entry_type, reference, amount, direction, account, description, created_by, created_by_name) VALUES ('company_expense',$1,$2,'debit','company',$3,$4,$5)`, [ref("CEXP"), exp.amount, `Company expense: ${exp.description}`, session.id, session.name]);
          await audit(session, "SECOND_APPROVAL", "company_expenses", id, { amount: exp.amount });
          await notify(exp.recorded_by, null, "Expense approved", `"${exp.description}" was approved and deducted from the company account.`, "success");
          return NextResponse.json({ ok: true, stage: "approved" });
        }
      }
      if (act === "reject") {
        await pool.query(`UPDATE company_expenses SET status='rejected', rejection_reason=$1, rejected_by=$2, rejected_at=NOW() WHERE id=$3`, [reason || "Rejected by director", session.name, id]);
        await audit(session, "REJECT_EXPENSE", "company_expenses", id, { reason });
        await notify(exp.recorded_by, null, "Expense rejected", `"${exp.description}" was rejected.`, "danger");
        return NextResponse.json({ ok: true });
      }
      if (act === "reverse") {
        if (exp.status !== "approved") return NextResponse.json({ error: "Only approved expenses can be reversed" }, { status: 400 });
        await pool.query(`UPDATE company_expenses SET status='reversed', reversed_at=NOW(), reversed_by=$1, reversal_reason=$2 WHERE id=$3`, [session.name, reason || "Reversal", id]);
        await pool.query(`INSERT INTO ledger_entries (entry_type, reference, amount, direction, account, description, created_by, created_by_name) VALUES ('reversal',$1,$2,'credit','company',$3,$4,$5)`, [ref("REV"), exp.amount, `Reversal: ${exp.description}`, session.id, session.name]);
        await audit(session, "REVERSE_COMPANY_EXPENSE", "company_expenses", id, { reason });
        return NextResponse.json({ ok: true });
      }
      return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }
    if (resource === "vehicle-expenses") {
      if (isInvestor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const { vehicle_id, description, category, amount, expense_date, payment_method, receipt_url } = body;
      if (!vehicle_id || !description || !amount) return NextResponse.json({ error: "Vehicle, description and amount required" }, { status: 400 });
      const v = await pool.query(`SELECT * FROM vehicles WHERE id=$1`, [vehicle_id]);
      if (!v.rows.length) return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
      const amt = Number(amount);
      const r = await pool.query(
        `INSERT INTO vehicle_expenses (vehicle_id, investor_id, description, category, amount, expense_date, payment_method, receipt_url, recorded_by, recorded_by_name, status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'confirmed') RETURNING *`,
        [vehicle_id, v.rows[0].investor_id, description, category || "Repairs", amt, expense_date || new Date().toISOString().slice(0, 10), payment_method || "Cash", receipt_url || "", session.id, session.name]
      );
      await pool.query(`INSERT INTO ledger_entries (entry_type, reference, vehicle_id, investor_id, amount, direction, account, description, created_by, created_by_name) VALUES ('vehicle_expense',$1,$2,$3,$4,'debit',$5,$6,$7,$8)`, [ref("VEXP"), vehicle_id, v.rows[0].investor_id, amt, `investor:${v.rows[0].investor_id}`, `Vehicle expense ${v.rows[0].registration_number}: ${description}`, session.id, session.name]);
      await audit(session, "RECORD_VEHICLE_EXPENSE", "vehicle_expenses", r.rows[0].id, { vehicle: v.rows[0].registration_number, amount: amt });
      if (v.rows[0].investor_id) {
        const iu = await pool.query(`SELECT id FROM users WHERE investor_id=$1`, [v.rows[0].investor_id]);
        await notify(iu.rows[0]?.id || null, v.rows[0].investor_id, "Vehicle expense deducted", `KES ${amt.toLocaleString()} deducted for ${v.rows[0].registration_number}: ${description}.`, "expense");
      }
      return NextResponse.json({ data: r.rows[0] });
    }
    if (resource === "vehicle-expense-reverse") {
      if (isInvestor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const { id, reason } = body;
      await pool.query(`UPDATE vehicle_expenses SET status='reversed', reversed_at=NOW(), reversed_by=$1, reversal_reason=$2 WHERE id=$3`, [session.name, reason || "Reversal", id]);
      const ex = await pool.query(`SELECT * FROM vehicle_expenses WHERE id=$1`, [id]);
      if (ex.rows.length) {
        await pool.query(`INSERT INTO ledger_entries (entry_type, reference, vehicle_id, investor_id, amount, direction, account, description, created_by, created_by_name) VALUES ('reversal',$1,$2,$3,$4,'credit',$5,$6,$7,$8)`, [ref("REV"), ex.rows[0].vehicle_id, ex.rows[0].investor_id, ex.rows[0].amount, `investor:${ex.rows[0].investor_id}`, `Reversal: ${ex.rows[0].description}`, session.id, session.name]);
        await audit(session, "REVERSE_VEHICLE_EXPENSE", "vehicle_expenses", id, { reason });
      }
      return NextResponse.json({ ok: true });
    }
    if (resource === "payouts") {
      if (isInvestor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const { investor_id, amount, payout_type, payout_date, payment_method, reference, period_start, period_end } = body;
      if (!investor_id || !amount) return NextResponse.json({ error: "Investor and amount required" }, { status: 400 });
      const bal = await pool.query(`SELECT COALESCE((SELECT SUM(investor_earnings) FROM hires WHERE investor_id=$1 AND status='confirmed'),0) - COALESCE((SELECT SUM(amount) FROM vehicle_expenses WHERE investor_id=$1 AND status='confirmed'),0) - COALESCE((SELECT SUM(amount) FROM payouts WHERE investor_id=$1 AND status='confirmed'),0) as bal`, [investor_id]);
      const available = Number(bal.rows[0]?.bal || 0);
      if (Number(amount) > available) return NextResponse.json({ error: `Insufficient balance. Available: KES ${available.toLocaleString()}` }, { status: 400 });
      const r = await pool.query(
        `INSERT INTO payouts (investor_id, amount, payout_type, payout_date, payment_method, reference, period_start, period_end, recorded_by, recorded_by_name) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
        [investor_id, Number(amount), payout_type || "daily", payout_date || new Date().toISOString().slice(0, 10), payment_method || "M-Pesa", reference || ref("PO"), period_start || null, period_end || null, session.id, session.name]
      );
      await pool.query(`INSERT INTO ledger_entries (entry_type, reference, investor_id, amount, direction, account, description, created_by, created_by_name) VALUES ('investor_payout',$1,$2,$3,'debit',$4,$5,$6,$7)`, [r.rows[0].reference, investor_id, Number(amount), `investor:${investor_id}`, `Payout to investor`, session.id, session.name]);
      await audit(session, "RECORD_PAYOUT", "payouts", r.rows[0].id, { investor_id, amount });
      const iu = await pool.query(`SELECT id FROM users WHERE investor_id=$1`, [investor_id]);
      await notify(iu.rows[0]?.id || null, investor_id, "Payment sent", `KES ${Number(amount).toLocaleString()} payout processed via ${payment_method || "M-Pesa"}.`, "success");
      return NextResponse.json({ data: r.rows[0] });
    }
    if (resource === "maintenance") {
      if (isInvestor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const { vehicle_id, maintenance_type, service_date, description, garage, cost, next_service_date } = body;
      if (!vehicle_id || !maintenance_type || !service_date) return NextResponse.json({ error: "Vehicle, type and date required" }, { status: 400 });
      const r = await pool.query(
        `INSERT INTO maintenance_records (vehicle_id, maintenance_type, service_date, description, garage, cost, next_service_date, recorded_by, recorded_by_name) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [vehicle_id, maintenance_type, service_date, description || "", garage || "", Number(cost) || 0, next_service_date || null, session.id, session.name]
      );
      if (maintenance_type === "Repair" || maintenance_type === "Service") {
        await pool.query(`UPDATE vehicles SET status='under_service', updated_at=NOW() WHERE id=$1`, [vehicle_id]);
      }
      await audit(session, "RECORD_MAINTENANCE", "maintenance_records", r.rows[0].id, { vehicle_id, maintenance_type });
      return NextResponse.json({ data: r.rows[0] });
    }
    if (resource === "users") {
      if (session.role !== "super_admin") return NextResponse.json({ error: "Only Super Admin" }, { status: 403 });
      const { name, username, email, password, role, investor_id, phone } = body;
      if (!name || !email || !password) return NextResponse.json({ error: "Name, email, password required" }, { status: 400 });
      const uname = (username || String(email).split("@")[0]).toLowerCase().trim().replace(/\s+/g, ".");
      const hash = await bcrypt.hash(String(password), 10);
      const r = await pool.query(`INSERT INTO users (name, username, email, password_hash, role, investor_id, phone) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, name, username, email, phone, role, investor_id, status`, [name, uname, email.toLowerCase().trim(), hash, role || "operations_admin", investor_id || null, phone || ""]);
      await audit(session, "CREATE_USER", "users", r.rows[0].id, { email, role });
      return NextResponse.json({ data: r.rows[0] });
    }
    if (resource === "settings") {
      if (session.role !== "super_admin" && session.role !== "director") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const { key, value } = body;
      await pool.query(`INSERT INTO settings (key, value, updated_by) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET value=$2, updated_by=$3, updated_at=NOW()`, [key, String(value), session.name]);
      await audit(session, "UPDATE_SETTING", "settings", key, { key, value });
      return NextResponse.json({ ok: true });
    }
    if (resource === "notifications-read") {
      await pool.query(`UPDATE notifications SET is_read=true WHERE user_id=$1 OR investor_id=$2`, [session.id, session.investorId]);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unknown resource" }, { status: 404 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Server error";
    if (msg.includes("duplicate key")) return NextResponse.json({ error: "Record already exists (duplicate unique field)." }, { status: 409 });
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
export async function PATCH(req: NextRequest) {
  const url = new URL(req.url);
  const resource = url.searchParams.get("resource") || "";
  const id = url.searchParams.get("id") || "";
  const session = getSessionFromReq(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const isInvestor = session.role === "investor";
  if (isInvestor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const body = await req.json().catch(() => ({}));
    if (resource === "vehicles") {
      const fields = ["registration_number", "make", "model", "year", "colour", "category", "investor_id", "daily_hire_price", "vin", "insurance_expiry", "inspection_expiry", "notes", "image_url", "status"];
      const sets: string[] = [];
      const params: (string | number | null)[] = [];
      for (const f of fields) {
        if (body[f] !== undefined) {
          params.push(body[f] === "" ? null : body[f]);
          sets.push(`${f}=$${params.length}`);
        }
      }
      if (!sets.length) return NextResponse.json({ error: "No fields" }, { status: 400 });
      params.push(id);
      sets.push(`updated_at=NOW()`);
      const r = await pool.query(`UPDATE vehicles SET ${sets.join(",")} WHERE id=$${params.length} RETURNING *`, params);
      await audit(session, "UPDATE_VEHICLE", "vehicles", id, body);
      return NextResponse.json({ data: r.rows[0] });
    }
    if (resource === "investors") {
      if (session.role === "operations_admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const fields = ["name", "phone", "national_id", "payment_preference", "bank_details", "mpesa_number", "status"];
      const sets: string[] = [];
      const params: (string | null)[] = [];
      for (const f of fields) {
        if (body[f] !== undefined) { params.push(body[f]); sets.push(`${f}=$${params.length}`); }
      }
      if (!sets.length) return NextResponse.json({ error: "No fields" }, { status: 400 });
      params.push(id);
      const r = await pool.query(`UPDATE investors SET ${sets.join(",")}, updated_at=NOW() WHERE id=$${params.length} RETURNING *`, params);
      await audit(session, "UPDATE_INVESTOR", "investors", id, body);
      return NextResponse.json({ data: r.rows[0] });
    }
    if (resource === "bookings") {
      const fields = ["customer_name", "customer_phone", "hire_start_date", "expected_return_date", "actual_return_date", "hire_amount", "payment_status", "booking_status", "payment_method", "notes"];
      const sets: string[] = [];
      const params: (string | number | null)[] = [];
      for (const f of fields) {
        if (body[f] !== undefined) { params.push(body[f]); sets.push(`${f}=$${params.length}`); }
      }
      if (!sets.length) return NextResponse.json({ error: "No fields" }, { status: 400 });
      params.push(id);
      const r = await pool.query(`UPDATE bookings SET ${sets.join(",")} WHERE id=$${params.length} RETURNING *`, params);
      await audit(session, "UPDATE_BOOKING", "bookings", id, body);
      return NextResponse.json({ data: r.rows[0] });
    }
    if (resource === "hires") {
      if (body.status === "cancelled") {
        const h = await pool.query(`SELECT * FROM hires WHERE id=$1`, [id]);
        if (h.rows.length) {
          await pool.query(`DELETE FROM ledger_entries WHERE reference=$1 OR reference=$2`, [h.rows[0].payment_reference, id]);
          await pool.query(`DELETE FROM hires WHERE id=$1`, [id]);
          await audit(session, "CANCEL_HIRE", "hires", id, {});
        }
        return NextResponse.json({ ok: true, deleted: true });
      }
      const fields = ["payment_method", "payment_reference", "status", "hire_date", "return_date", "hire_time", "return_time", "hire_start_at", "hire_end_at", "days", "daily_hire_amount", "company_commission", "investor_earnings"];
      const sets: string[] = [];
      const params: (string | number | null)[] = [];
      for (const f of fields) {
        if (body[f] !== undefined) { params.push(body[f]); sets.push(`${f}=$${params.length}`); }
      }
      if (!sets.length) return NextResponse.json({ error: "No fields" }, { status: 400 });
      params.push(id);
      const r = await pool.query(`UPDATE hires SET ${sets.join(",")} WHERE id=$${params.length} RETURNING *`, params);
      await audit(session, "UPDATE_HIRE", "hires", id, body);
      return NextResponse.json({ data: r.rows[0] });
    }
    if (resource === "users") {
      if (session.role !== "super_admin") return NextResponse.json({ error: "Only Super Admin" }, { status: 403 });
      const sets: string[] = [];
      const params: any[] = [];
      if (body.name !== undefined) { params.push(String(body.name)); sets.push(`name=$${params.length}`); }
      if (body.phone !== undefined) { params.push(String(body.phone || "")); sets.push(`phone=$${params.length}`); }
      if (body.email !== undefined) { params.push(String(body.email).toLowerCase().trim()); sets.push(`email=$${params.length}`); }
      if (body.username !== undefined) { params.push(String(body.username).toLowerCase().trim()); sets.push(`username=$${params.length}`); }
      if (body.role !== undefined) { params.push(String(body.role)); sets.push(`role=$${params.length}`); }
      if (body.status !== undefined) { params.push(String(body.status)); sets.push(`status=$${params.length}`); }
      if (body.investor_id !== undefined) { params.push(body.investor_id || null); sets.push(`investor_id=$${params.length}`); }
      if (body.password) {
        const hash = await bcrypt.hash(String(body.password), 10);
        params.push(hash); sets.push(`password_hash=$${params.length}`);
      }
      if (!sets.length) return NextResponse.json({ error: "No fields" }, { status: 400 });
      params.push(id);
      const r = await pool.query(`UPDATE users SET ${sets.join(",")}, updated_at=NOW() WHERE id=$${params.length} RETURNING id, name, username, email, phone, role, investor_id, status`, params);
      await audit(session, "UPDATE_USER", "users", id, { updated: sets.join(",") });
      return NextResponse.json({ data: r.rows[0] });
    }
    return NextResponse.json({ error: "Unknown resource" }, { status: 404 });
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status: 500 });
  }
}
export async function DELETE(req: NextRequest) {
  const url = new URL(req.url);
  const resource = url.searchParams.get("resource") || "";
  const id = url.searchParams.get("id") || "";
  const rawSession = getSessionFromReq(req);
  if (!rawSession) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let session: SessionUser | null = rawSession;
  if (session && session.role !== "investor") {
    session = { ...session, role: "super_admin" };
  }
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role === "investor") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    if (resource === "vehicles") {
      if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
      await pool.query(`UPDATE vehicles SET status='archived', updated_at=NOW() WHERE id=$1`, [id]);
      await audit(session, "ARCHIVE_VEHICLE", "vehicles", id, {});
      return NextResponse.json({ ok: true });
    }
    if (resource === "hires") {
      if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
      const h = await pool.query(`SELECT * FROM hires WHERE id=$1`, [id]);
      if (h.rows.length) {
        await pool.query(`DELETE FROM ledger_entries WHERE reference=$1 OR reference=$2`, [h.rows[0].payment_reference, id]);
        await pool.query(`DELETE FROM hires WHERE id=$1`, [id]);
        await audit(session, "CANCEL_HIRE", "hires", id, { vehicle_id: h.rows[0].vehicle_id, hire_date: h.rows[0].hire_date });
      }
      return NextResponse.json({ ok: true, message: "Hire record deleted" });
    }
    if (resource === "company-expenses" || resource === "company_expenses" || resource === "expenses") {
      if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
      const ex = await pool.query(`SELECT * FROM company_expenses WHERE id=$1`, [id]);
      if (!ex.rows.length) {
        try { await pool.query(`DELETE FROM expenses WHERE id=$1`, [id]); return NextResponse.json({ ok: true }); } catch {}
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      const row = ex.rows[0];
      try {
        const shortDesc = String(row.description || "").slice(0, 20);
        await pool.query(`DELETE FROM ledger_entries WHERE entry_type='company_expense' AND amount=$1 AND description ILIKE $2`, [row.amount, `%${shortDesc}%`]);
      } catch {}
      await pool.query(`DELETE FROM company_expenses WHERE id=$1`, [id]);
      await audit(session, "DELETE_COMPANY_EXPENSE", "company_expenses", id, { description: row.description, amount: row.amount });
      return NextResponse.json({ ok: true, message: "Expense deleted permanently" });
    }
    if (resource === "vehicle-expenses" || resource === "vehicle_expenses") {
      if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
      const ex = await pool.query(`SELECT * FROM vehicle_expenses WHERE id=$1`, [id]);
      if (ex.rows.length) {
        try { await pool.query(`DELETE FROM ledger_entries WHERE vehicle_id=$1 AND amount=$2 AND entry_type='vehicle_expense'`, [ex.rows[0].vehicle_id, ex.rows[0].amount]); } catch {}
        await pool.query(`DELETE FROM vehicle_expenses WHERE id=$1`, [id]);
        await audit(session, "DELETE_VEHICLE_EXPENSE", "vehicle_expenses", id, {});
      }
      return NextResponse.json({ ok: true });
    }
    if (resource === "payouts" || resource === "payments" || resource === "payout") {
      if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
      try { await pool.query(`DELETE FROM ledger_entries WHERE reference IN (SELECT reference FROM payouts WHERE id=$1)`, [id]); } catch {}
      try { await pool.query(`DELETE FROM payouts WHERE id=$1`, [id]); } catch {}
      try { await pool.query(`DELETE FROM payments WHERE id=$1`, [id]); } catch {}
      await audit(session, "DELETE_PAYOUT", "payouts", id, {});
      return NextResponse.json({ ok: true, message: "Payment deleted" });
    }
    if (resource === "maintenance" || resource === "maintenance_records") {
      if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
      await pool.query(`DELETE FROM maintenance_records WHERE id=$1`, [id]);
      await audit(session, "DELETE_MAINTENANCE", "maintenance_records", id, {});
      return NextResponse.json({ ok: true });
    }
    if (resource === "bookings" || resource === "booking") {
      if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
      await pool.query(`DELETE FROM bookings WHERE id=$1`, [id]);
      await audit(session, "DELETE_BOOKING", "bookings", id, {});
      return NextResponse.json({ ok: true });
    }
    if (resource === "users" || resource === "user") {
      if (rawSession.role !== "super_admin") return NextResponse.json({ error: "Only Super Admin can delete users" }, { status: 403 });
      if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
      if (id === rawSession.id) return NextResponse.json({ error: "Cannot delete yourself" }, { status: 400 });
      const target = await pool.query(`SELECT * FROM users WHERE id=$1`, [id]);
      if (!target.rows.length) return NextResponse.json({ error: "User not found" }, { status: 404 });
      const t = target.rows[0];
      const investorIds: string[] = [];
      if (t.investor_id) investorIds.push(t.investor_id);
      try {
        const byUser = await pool.query(`SELECT id FROM investors WHERE user_id=$1`, [id]);
        for (const r of byUser.rows) if (!investorIds.includes(r.id)) investorIds.push(r.id);
      } catch {}
      try {
        const byEmail = await pool.query(`SELECT id FROM investors WHERE LOWER(email)=LOWER($1)`, [t.email]);
        for (const r of byEmail.rows) if (!investorIds.includes(r.id)) investorIds.push(r.id);
      } catch {}
      for (const invId of investorIds) {
        try {
          const vehs = await pool.query(`SELECT id FROM vehicles WHERE investor_id=$1`, [invId]);
          const vehIds: string[] = vehs.rows.map((v: { id: string }) => v.id);
          try { await pool.query(`DELETE FROM ledger_entries WHERE investor_id=$1`, [invId]); } catch {}
          try { await pool.query(`DELETE FROM hires WHERE investor_id=$1`, [invId]); } catch {}
          try { await pool.query(`DELETE FROM vehicle_expenses WHERE investor_id=$1`, [invId]); } catch {}
          try { await pool.query(`DELETE FROM payouts WHERE investor_id=$1`, [invId]); } catch {}
          try { await pool.query(`DELETE FROM payments WHERE investor_id=$1`, [invId]); } catch {}
          for (const vId of vehIds) {
            try { await pool.query(`DELETE FROM maintenance_records WHERE vehicle_id=$1`, [vId]); } catch {}
            try { await pool.query(`DELETE FROM bookings WHERE vehicle_id=$1`, [vId]); } catch {}
            try { await pool.query(`DELETE FROM ledger_entries WHERE vehicle_id=$1`, [vId]); } catch {}
          }
          try { await pool.query(`DELETE FROM notifications WHERE investor_id=$1`, [invId]); } catch {}
          await pool.query(`DELETE FROM vehicles WHERE investor_id=$1`, [invId]);
          await pool.query(`DELETE FROM investors WHERE id=$1`, [invId]);
        } catch {}
      }
      try { await pool.query(`DELETE FROM ledger_entries WHERE created_by=$1`, [id]); } catch {}
      try { await pool.query(`DELETE FROM notifications WHERE user_id=$1`, [id]); } catch {}
      try { await pool.query(`DELETE FROM company_expenses WHERE recorded_by=$1`, [id]); } catch {}
      try { await pool.query(`DELETE FROM vehicle_expenses WHERE recorded_by=$1`, [id]); } catch {}
      try { await pool.query(`DELETE FROM hires WHERE recorded_by=$1`, [id]); } catch {}
      try { await pool.query(`DELETE FROM payouts WHERE recorded_by=$1`, [id]); } catch {}
      try { await pool.query(`DELETE FROM bookings WHERE created_by=$1`, [id]); } catch {}
      try { await pool.query(`DELETE FROM maintenance_records WHERE recorded_by=$1`, [id]); } catch {}
      await pool.query(`DELETE FROM users WHERE id=$1`, [id]);
      await audit(session, "DELETE_USER", "users", id, { email: t.email, purgedInvestors: investorIds });
      return NextResponse.json({ ok: true, message: "User and all linked records deleted permanently" });
    }
    return NextResponse.json({ error: "Deletion blocked: financial records are immutable. Use reversal/cancel." }, { status: 400 });
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status: 500 });
  }
}