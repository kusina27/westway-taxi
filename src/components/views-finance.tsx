"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { apiGet, apiPost, apiPatch } from "./api";
import {
  Card,
  StatCard,
  Badge,
  StatusPill,
  Field,
  inputCls,
  Btn,
  Modal,
  Empty,
  Money,
  SectionTitle,
} from "./ui";

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  investorId?: string | null;
}

function formatDate(d: string | null | undefined): string {
  if (!d) return "—";
  try {
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return String(d);
    return dt.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(d);
  }
}

// ==========================================
// 1. COMPANY EXPENSES
// ==========================================
export function CompanyExpensesView({ user, onChanged }: { user?: User; onChanged?: () => void }) {
  const [expenses, setExpenses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [showAddModal, setShowAddModal] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState<any>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [me, setMe] = useState<any>(null);

  const [formData, setFormData] = useState({
    description: "",
    category: "Office & Admin",
    amount: "",
    expense_date: new Date().toISOString().slice(0, 10),
    payment_method: "M-Pesa",
    receipt_url: "",
  });

  useEffect(() => {
    apiGet("me").then((r: any) => setMe(r.user)).catch(() => {});
  }, []);

  const effectiveRole = user?.role || me?.role || "super_admin";

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiGet("company-expenses", { status: statusFilter });
      setExpenses(res.data || []);
    } catch (e) {
      console.error("Failed to load company expenses", e);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.description || !formData.amount) return;
    try {
      setActionLoading(true);
      await apiPost("company-expenses", {
        ...formData,
        amount: Number(formData.amount),
      });
      setShowAddModal(false);
      setFormData({
        description: "",
        category: "Office & Admin",
        amount: "",
        expense_date: new Date().toISOString().slice(0, 10),
        payment_method: "M-Pesa",
        receipt_url: "",
      });
      await loadData();
      onChanged?.();
    } catch (err: any) {
      alert(err.message || "Failed to create expense");
    } finally {
      setActionLoading(false);
    }
  };

  const handleApprove = async (id: string) => {
    try {
      setActionLoading(true);
      await apiPost("company-expense-action", { id, action: "approve" });
      await loadData();
      onChanged?.();
    } catch (err: any) {
      alert(err.message || "Failed to approve expense");
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!showRejectModal) return;
    try {
      setActionLoading(true);
      await apiPost("company-expense-action", {
        id: showRejectModal.id,
        action: "reject",
        reason: rejectReason,
      });
      setShowRejectModal(null);
      setRejectReason("");
      await loadData();
      onChanged?.();
    } catch (err: any) {
      alert(err.message || "Failed to reject expense");
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    if (!confirm("Delete this expense permanently? It will be removed forever and totals will update everywhere.")) return;
    try {
      setActionLoading(true);
      const r = await fetch(`/api/westway?resource=company-expenses&id=${id}`, { method: "DELETE" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Delete failed");
      await loadData();
      onChanged?.();
    } catch (err: any) {
      alert(err.message || "Failed to delete expense");
    } finally {
      setActionLoading(false);
    }
  };

  const isDirector = ["director", "super_admin", "company_admin", "operations_admin", "admin"].includes(effectiveRole);

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Company Expenses"
        sub="Track and approve operational & office expenditures"
        right={
          <div className="flex items-center gap-2">
            <Btn variant="outline" onClick={loadData}>
              ↻ Refresh
            </Btn>
            <Btn onClick={() => setShowAddModal(true)}>
              + Record Expense
            </Btn>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {["all", "approved", "pending_first", "pending_second", "rejected", "reversed"].map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-bold capitalize transition ${
              statusFilter === st
                ? "bg-[#0a1f44] text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            {st.replace("_", " ")}
          </button>
        ))}
      </div>

      <Card>
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] font-bold uppercase text-slate-400">
                <th className="py-3 px-2">Date</th>
                <th className="px-2">Description</th>
                <th className="px-2">Category</th>
                <th className="px-2">Amount</th>
                <th className="px-2">Method</th>
                <th className="px-2">Status</th>
                <th className="px-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expenses.map((exp) => (
                <tr key={exp.id} className="hover:bg-slate-50/60 transition">
                  <td className="py-3 px-2 text-xs font-medium text-slate-600">{formatDate(exp.expense_date)}</td>
                  <td className="px-2 font-medium text-slate-800">{exp.description}</td>
                  <td className="px-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                      {exp.category}
                    </span>
                  </td>
                  <td className="px-2 font-bold text-[#0a1f44]">
                    <Money n={Number(exp.amount) || 0} />
                  </td>
                  <td className="px-2 text-xs text-slate-500">{exp.payment_method || "M-Pesa"}</td>
                  <td className="px-2">
                    <StatusPill value={exp.status} />
                  </td>
                  <td className="px-2 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {isDirector && (exp.status === "pending_first" || exp.status === "pending_second") && (
                        <>
                          <Btn variant="primary" onClick={() => handleApprove(exp.id)} disabled={actionLoading} className="px-2.5 py-1 text-xs">
                            ✓ Approve
                          </Btn>
                          <Btn variant="danger" onClick={() => setShowRejectModal(exp)} disabled={actionLoading} className="px-2.5 py-1 text-xs">
                            ✕ Reject
                          </Btn>
                        </>
                      )}
                      {isDirector && (
                        <button
                          onClick={() => handleDeleteExpense(exp.id)}
                          disabled={actionLoading}
                          className="px-2.5 py-1 text-xs font-bold text-red-600 underline hover:text-red-800"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {expenses.length === 0 && !loading && (
          <Empty title="No expenses recorded" hint="Create a new expense record using the button above" />
        )}
      </Card>

      {showAddModal && (
        <Modal title="Record Company Expense" onClose={() => setShowAddModal(false)}>
          <form onSubmit={handleCreate} className="space-y-3.5">
            <Field label="Description *">
              <input
                className={inputCls}
                placeholder="e.g. Office Internet, Rent, Office Supplies"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                required
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Category">
                <select
                  className={inputCls}
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                >
                  <option value="Office & Admin">Office & Admin</option>
                  <option value="Salaries & Wages">Salaries & Wages</option>
                  <option value="Marketing">Marketing</option>
                  <option value="Software & IT">Software & IT</option>
                  <option value="Legal & Professional">Legal & Professional</option>
                  <option value="Utilities">Utilities</option>
                  <option value="Other">Other</option>
                </select>
              </Field>
              <Field label="Amount (KES) *">
                <input
                  className={inputCls}
                  type="number"
                  placeholder="e.g. 5000"
                  value={formData.amount}
                  onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  required
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Expense Date *">
                <input
                  className={inputCls}
                  type="date"
                  value={formData.expense_date}
                  onChange={(e) => setFormData({ ...formData, expense_date: e.target.value })}
                  required
                />
              </Field>
              <Field label="Payment Method">
                <select
                  className={inputCls}
                  value={formData.payment_method}
                  onChange={(e) => setFormData({ ...formData, payment_method: e.target.value })}
                >
                  <option value="M-Pesa">M-Pesa</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash">Cash</option>
                </select>
              </Field>
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <Btn variant="ghost" type="button" onClick={() => setShowAddModal(false)}>
                Cancel
              </Btn>
              <Btn type="submit" disabled={actionLoading}>
                Save Expense
              </Btn>
            </div>
          </form>
        </Modal>
      )}

      {showRejectModal && (
        <Modal title="Reject Expense" onClose={() => setShowRejectModal(null)}>
          <div className="space-y-3.5">
            <p className="text-sm text-slate-600">
              Please provide a reason for rejecting this expense.
            </p>
            <Field label="Rejection Reason *">
              <input
                className={inputCls}
                placeholder="e.g. Duplicate submission, unapproved item"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
            </Field>
            <div className="pt-2 flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setShowRejectModal(null)}>
                Cancel
              </Btn>
              <Btn variant="danger" onClick={handleReject} disabled={actionLoading || !rejectReason}>
                Confirm Rejection
              </Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ==========================================
// 2. VEHICLE EXPENSES
// ==========================================
export function VehicleExpensesView({ user, onChanged }: { user?: User; onChanged?: () => void }) {
  const [expenses, setExpenses] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    vehicle_id: "",
    description: "",
    category: "Repairs",
    amount: "",
    expense_date: new Date().toISOString().slice(0, 10),
    payment_method: "M-Pesa",
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [expRes, vehRes] = await Promise.all([
        apiGet("vehicle-expenses"),
        apiGet("vehicles"),
      ]);
      setExpenses(expRes.data || []);
      setVehicles(vehRes.data || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.vehicle_id || !form.description || !form.amount) return;
    try {
      setSaving(true);
      await apiPost("vehicle-expenses", {
        ...form,
        amount: Number(form.amount),
      });
      setShowModal(false);
      setForm({
        vehicle_id: "",
        description: "",
        category: "Repairs",
        amount: "",
        expense_date: new Date().toISOString().slice(0, 10),
        payment_method: "M-Pesa",
      });
      await loadData();
      onChanged?.();
    } catch (err: any) {
      alert(err.message || "Failed to record vehicle expense");
    } finally {
      setSaving(false);
    }
  };

  const isInvestor = user?.role === "investor";

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Vehicle Expenses & Deductions"
        sub="Track maintenance, fueling, repairs, and investor-charged vehicle expenses"
        right={
          !isInvestor && (
            <Btn onClick={() => setShowModal(true)}>
              + Record Vehicle Expense
            </Btn>
          )
        }
      />

      <Card>
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] font-bold uppercase text-slate-400">
                <th className="py-3 px-2">Date</th>
                <th className="px-2">Vehicle</th>
                <th className="px-2">Investor</th>
                <th className="px-2">Description</th>
                <th className="px-2">Category</th>
                <th className="px-2">Amount</th>
                <th className="px-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expenses.map((exp) => (
                <tr key={exp.id} className="hover:bg-slate-50/60 transition">
                  <td className="py-3 px-2 text-xs font-medium text-slate-600">{formatDate(exp.expense_date)}</td>
                  <td className="px-2 font-bold text-[#0a1f44]">{exp.reg || "Vehicle"}</td>
                  <td className="px-2 text-xs text-slate-600">{exp.investor_name || "Owner"}</td>
                  <td className="px-2 font-medium text-slate-800">{exp.description}</td>
                  <td className="px-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                      {exp.category}
                    </span>
                  </td>
                  <td className="px-2 font-bold text-rose-600">
                    <Money n={Number(exp.amount) || 0} />
                  </td>
                  <td className="px-2">
                    <StatusPill value={exp.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {expenses.length === 0 && !loading && (
          <Empty title="No vehicle expenses found" hint="Vehicle repairs, tyres, and service expenses will show here" />
        )}
      </Card>

      {showModal && (
        <Modal title="Record Vehicle Expense" onClose={() => setShowModal(false)}>
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <Field label="Vehicle *">
              <select
                className={inputCls}
                value={form.vehicle_id}
                onChange={(e) => setForm({ ...form, vehicle_id: e.target.value })}
                required
              >
                <option value="">Select vehicle...</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registration_number} — {v.make} {v.model}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Description *">
              <input
                className={inputCls}
                placeholder="e.g. Brake pad replacement, Oil change, New tyre"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                required
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Category">
                <select
                  className={inputCls}
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                >
                  <option value="Repairs">Repairs</option>
                  <option value="Service">Service</option>
                  <option value="Tyres">Tyres</option>
                  <option value="Fuel">Fuel</option>
                  <option value="Car Wash">Car Wash</option>
                  <option value="Other">Other</option>
                </select>
              </Field>
              <Field label="Amount (KES) *">
                <input
                  className={inputCls}
                  type="number"
                  placeholder="e.g. 4500"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  required
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Date *">
                <input
                  className={inputCls}
                  type="date"
                  value={form.expense_date}
                  onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
                  required
                />
              </Field>
              <Field label="Payment Method">
                <select
                  className={inputCls}
                  value={form.payment_method}
                  onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                >
                  <option value="M-Pesa">M-Pesa</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </Field>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <Btn variant="ghost" type="button" onClick={() => setShowModal(false)}>
                Cancel
              </Btn>
              <Btn type="submit" disabled={saving}>
                Save Expense
              </Btn>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

// ==========================================
// 3. MAINTENANCE RECORDS VIEW
// ==========================================
export function MaintenanceView({ user, onChanged }: { user?: User; onChanged?: () => void }) {
  const [records, setRecords] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    vehicle_id: "",
    maintenance_type: "Service",
    service_date: new Date().toISOString().slice(0, 10),
    description: "",
    garage: "",
    cost: "",
    next_service_date: "",
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [mRes, vRes] = await Promise.all([
        apiGet("maintenance"),
        apiGet("vehicles"),
      ]);
      setRecords(mRes.data || []);
      setVehicles(vRes.data || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.vehicle_id || !form.maintenance_type || !form.service_date) return;
    try {
      setSaving(true);
      await apiPost("maintenance", {
        ...form,
        cost: Number(form.cost) || 0,
      });
      setShowModal(false);
      setForm({
        vehicle_id: "",
        maintenance_type: "Service",
        service_date: new Date().toISOString().slice(0, 10),
        description: "",
        garage: "",
        cost: "",
        next_service_date: "",
      });
      await loadData();
      onChanged?.();
    } catch (err: any) {
      alert(err.message || "Failed to save maintenance record");
    } finally {
      setSaving(false);
    }
  };

  const isInvestor = user?.role === "investor";

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Fleet Maintenance & Service"
        sub="Scheduled servicing, inspections, and garage history"
        right={
          !isInvestor && (
            <Btn onClick={() => setShowModal(true)}>
              + Record Maintenance
            </Btn>
          )
        }
      />

      <Card>
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] font-bold uppercase text-slate-400">
                <th className="py-3 px-2">Service Date</th>
                <th className="px-2">Vehicle</th>
                <th className="px-2">Type</th>
                <th className="px-2">Garage</th>
                <th className="px-2">Description</th>
                <th className="px-2">Cost</th>
                <th className="px-2">Next Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/60 transition">
                  <td className="py-3 px-2 text-xs font-medium text-slate-600">{formatDate(m.service_date)}</td>
                  <td className="px-2 font-bold text-[#0a1f44]">{m.reg || "Vehicle"}</td>
                  <td className="px-2">
                    <Badge tone="blue">{m.maintenance_type}</Badge>
                  </td>
                  <td className="px-2 text-xs text-slate-600">{m.garage || "In-house"}</td>
                  <td className="px-2 text-xs text-slate-700">{m.description || "—"}</td>
                  <td className="px-2 font-bold text-slate-800">
                    <Money n={Number(m.cost) || 0} />
                  </td>
                  <td className="px-2 text-xs text-slate-500">{formatDate(m.next_service_date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {records.length === 0 && !loading && (
          <Empty title="No maintenance history" hint="Record garage visits and service maintenance schedules above" />
        )}
      </Card>

      {showModal && (
        <Modal title="Record Maintenance" onClose={() => setShowModal(false)}>
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <Field label="Vehicle *">
              <select
                className={inputCls}
                value={form.vehicle_id}
                onChange={(e) => setForm({ ...form, vehicle_id: e.target.value })}
                required
              >
                <option value="">Select vehicle...</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registration_number} — {v.make} {v.model}
                  </option>
                ))}
              </select>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Maintenance Type *">
                <select
                  className={inputCls}
                  value={form.maintenance_type}
                  onChange={(e) => setForm({ ...form, maintenance_type: e.target.value })}
                >
                  <option value="Service">Routine Service</option>
                  <option value="Repair">Mechanical Repair</option>
                  <option value="Inspection">Inspection</option>
                  <option value="Tyres">Tyres & Alignment</option>
                  <option value="Bodywork">Bodywork / Paint</option>
                </select>
              </Field>
              <Field label="Service Date *">
                <input
                  className={inputCls}
                  type="date"
                  value={form.service_date}
                  onChange={(e) => setForm({ ...form, service_date: e.target.value })}
                  required
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Garage / Mechanic">
                <input
                  className={inputCls}
                  placeholder="e.g. Westlands Auto Care"
                  value={form.garage}
                  onChange={(e) => setForm({ ...form, garage: e.target.value })}
                />
              </Field>
              <Field label="Cost (KES)">
                <input
                  className={inputCls}
                  type="number"
                  placeholder="e.g. 8500"
                  value={form.cost}
                  onChange={(e) => setForm({ ...form, cost: e.target.value })}
                />
              </Field>
            </div>

            <Field label="Description">
              <input
                className={inputCls}
                placeholder="e.g. Oil change, filter replacement, spark plugs"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </Field>

            <Field label="Next Service Due Date">
              <input
                className={inputCls}
                type="date"
                value={form.next_service_date}
                onChange={(e) => setForm({ ...form, next_service_date: e.target.value })}
              />
            </Field>

            <div className="pt-2 flex justify-end gap-2">
              <Btn variant="ghost" type="button" onClick={() => setShowModal(false)}>
                Cancel
              </Btn>
              <Btn type="submit" disabled={saving}>
                Save Record
              </Btn>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

// ==========================================
// 4. INVESTOR ACCOUNTS & PAYOUTS
// ==========================================
export function InvestorAccounts({ user, onChanged }: { user?: User; onChanged?: () => void }) {
  const [investors, setInvestors] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedInvestor, setSelectedInvestor] = useState<any>(null);
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutMethod, setPayoutMethod] = useState("M-Pesa");
  const [payoutModalOpen, setPayoutModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [invRes, payRes] = await Promise.all([
        apiGet("investors"),
        apiGet("payouts"),
      ]);
      setInvestors(invRes.data || []);
      setPayouts(payRes.data || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRecordPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvestor || !payoutAmount) return;
    try {
      setSubmitting(true);
      await apiPost("payouts", {
        investor_id: selectedInvestor.id,
        amount: Number(payoutAmount),
        payment_method: payoutMethod,
        payout_date: new Date().toISOString().slice(0, 10),
      });
      setPayoutModalOpen(false);
      setPayoutAmount("");
      setSelectedInvestor(null);
      await loadData();
      onChanged?.();
    } catch (err: any) {
      alert(err.message || "Failed to record payout");
    } finally {
      setSubmitting(false);
    }
  };

  const isInvestor = user?.role === "investor";

  return (
    <div className="space-y-6">
      <SectionTitle
        title="Investor Accounts & Payouts"
        sub="Live account balances, accumulated earnings, deductions & payout history"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {investors.map((inv) => {
          const balance = (Number(inv.total_earnings) || 0) - (Number(inv.total_expenses) || 0) - (Number(inv.total_payouts) || 0);
          return (
            <Card key={inv.id} className="relative overflow-hidden border border-slate-200">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-extrabold text-[#0a1f44] text-base">{inv.name}</h3>
                  <p className="text-xs text-slate-500">{inv.email} • {inv.phone || "No phone"}</p>
                </div>
                <Badge tone={balance > 0 ? "green" : balance < 0 ? "red" : "slate"}>
                  {inv.payment_preference || "daily"}
                </Badge>
              </div>

              <div className="my-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center">
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400">Earnings</p>
                  <p className="text-xs font-bold text-emerald-600">
                    <Money n={Number(inv.total_earnings) || 0} />
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400">Expenses</p>
                  <p className="text-xs font-bold text-rose-500">
                    <Money n={Number(inv.total_expenses) || 0} />
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400">Paid Out</p>
                  <p className="text-xs font-bold text-slate-700">
                    <Money n={Number(inv.total_payouts) || 0} />
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <div>
                  <span className="text-[11px] font-semibold text-slate-500">Available Balance:</span>
                  <p className="text-base font-black text-[#0a1f44]">
                    <Money n={balance} />
                  </p>
                </div>
                {!isInvestor && (
                  <Btn
                    disabled={balance <= 0}
                    onClick={() => {
                      setSelectedInvestor(inv);
                      setPayoutAmount(String(balance > 0 ? balance : ""));
                      setPayoutModalOpen(true);
                    }}
                    className="px-3 py-1.5 text-xs"
                  >
                    Disburse Payout
                  </Btn>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {investors.length === 0 && !loading && (
        <Empty title="No investors found" hint="Add investors from the Investors Management section" />
      )}

      <Card>
        <p className="mb-3 text-sm font-extrabold text-[#0a1f44]">Payout history & receipts</p>
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] font-bold uppercase text-slate-400">
                <th className="py-2.5 px-2">Date</th>
                <th className="px-2">Investor</th>
                <th className="px-2">Type</th>
                <th className="px-2">Amount</th>
                <th className="px-2">Method</th>
                <th className="px-2">Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payouts.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/60 transition">
                  <td className="py-2.5 px-2 text-xs font-medium text-slate-600">{formatDate(p.payout_date)}</td>
                  <td className="px-2 font-medium text-slate-800">{p.investor_name || "Investor"}</td>
                  <td className="px-2 text-xs uppercase text-slate-500">{p.payout_type || "daily"}</td>
                  <td className="px-2 font-bold text-emerald-600">
                    <Money n={Number(p.amount) || 0} />
                  </td>
                  <td className="px-2 text-xs text-slate-600">{p.payment_method || "M-Pesa"}</td>
                  <td className="px-2 font-mono text-xs text-slate-500">{p.reference || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {payouts.length === 0 && !loading && (
          <Empty title="No payouts yet" hint="Disbursed payouts will appear here with full audit history" />
        )}
      </Card>

      {payoutModalOpen && selectedInvestor && (
        <Modal title={`Disburse Payout — ${selectedInvestor.name}`} onClose={() => setPayoutModalOpen(false)}>
          <form onSubmit={handleRecordPayout} className="space-y-3.5">
            <Field label="Amount (KES) *">
              <input
                className={inputCls}
                type="number"
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(e.target.value)}
                required
              />
            </Field>
            <Field label="Payment Method">
              <select
                className={inputCls}
                value={payoutMethod}
                onChange={(e) => setPayoutMethod(e.target.value)}
              >
                <option value="M-Pesa">M-Pesa ({selectedInvestor?.mpesa_number || "Default"})</option>
                <option value="Bank Transfer">Bank Transfer ({selectedInvestor?.bank_details || "Default"})</option>
                <option value="Cash">Cash</option>
              </select>
            </Field>
            <div className="pt-2 flex justify-end gap-2">
              <Btn variant="ghost" type="button" onClick={() => setPayoutModalOpen(false)}>
                Cancel
              </Btn>
              <Btn type="submit" disabled={submitting}>
                Confirm Disbursal
              </Btn>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

// ==========================================
// 5. FINANCIAL REPORTS VIEW (MULTI-DAY)
// ==========================================
export function FinancialReportsView({ user }: { user?: User }) {
  const [reportType, setReportType] = useState<"company" | "investor" | "vehicle">("company");
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<any>({});
  const [loading, setLoading] = useState(false);

  const loadReport = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiGet("reports", { type: reportType, from, to, role: user?.role || "super_admin" });
      setData(res || {});
    } catch (e) {
      console.error("Failed to load reports", e);
    } finally {
      setLoading(false);
    }
  }, [reportType, from, to, user?.role]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handlePrint = () => {
    window.print();
  };

  const hires = data.hires || [];
  const expenses = data.expenses || [];
  const vehicles = data.vehicles || [];

  const totalRevenue = useMemo(() => hires.reduce((acc: number, h: any) => acc + (Number(h.daily_hire_amount) || 0), 0), [hires]);
  const totalCommission = useMemo(() => hires.reduce((acc: number, h: any) => acc + (Number(h.company_commission) || 0), 0), [hires]);
  const totalInvestorEarnings = useMemo(() => hires.reduce((acc: number, h: any) => acc + (Number(h.investor_earnings) || 0), 0), [hires]);
  const totalExpenses = useMemo(() => expenses.reduce((acc: number, e: any) => acc + (Number(e.amount) || 0), 0), [expenses]);
  const totalHireDays = useMemo(() => hires.reduce((acc: number, h: any) => acc + (Number(h.days) || 1), 0), [hires]);

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Financial Statements & Reports"
        sub="Comprehensive audit reports with multi-day duration and revenue tracking"
        right={
          <Btn variant="outline" onClick={handlePrint}>
            🖨 Print / Export PDF
          </Btn>
        }
      />

      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <Field label="Report Type">
            <select
              className={inputCls}
              value={reportType}
              onChange={(e) => setReportType(e.target.value as any)}
            >
              {user?.role !== "investor" && <option value="company">Westway Company Statement</option>}
              <option value="investor">Investor Earnings & Deductions</option>
              <option value="vehicle">Vehicle Performance Statement</option>
            </select>
          </Field>

          <Field label="Start Date">
            <input
              className={inputCls}
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </Field>

          <Field label="End Date">
            <input
              className={inputCls}
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </Field>

          <Btn onClick={loadReport} disabled={loading} className="w-full">
            Generate Statement
          </Btn>
        </div>
      </Card>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <StatCard label="Total Hire Revenue" value={`KES ${totalRevenue.toLocaleString()}`} sub={`${totalHireDays} billable days`} tone="blue" />
        {reportType === "company" ? (
          <>
            <StatCard label="Westway Commission" value={`KES ${totalCommission.toLocaleString()}`} sub="KES 1,000 / day rate" tone="green" />
            <StatCard label="Company Expenses" value={`KES ${totalExpenses.toLocaleString()}`} sub="Approved deductions" tone="red" />
            <StatCard label="Net Profit" value={`KES ${(totalCommission - totalExpenses).toLocaleString()}`} sub="Commission minus expenses" tone="navy" />
          </>
        ) : (
          <>
            <StatCard label="Investor Earnings" value={`KES ${totalInvestorEarnings.toLocaleString()}`} sub="Revenue minus commission" tone="green" />
            <StatCard label="Vehicle Expenses" value={`KES ${totalExpenses.toLocaleString()}`} sub="Maintenance & repairs" tone="red" />
            <StatCard label="Net Receivable" value={`KES ${(totalInvestorEarnings - totalExpenses).toLocaleString()}`} sub="Disbursable profit" tone="navy" />
          </>
        )}
      </div>

      {reportType === "company" && (
        <Card>
          <p className="mb-3 text-sm font-black text-[#0a1f44]">Hire Commissions Earned</p>
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-[11px] font-bold uppercase text-slate-400">
                  <th className="py-2.5 px-2">Hire Dates</th>
                  <th className="px-2">Duration</th>
                  <th className="px-2">Vehicle</th>
                  <th className="px-2">Gross Total</th>
                  <th className="px-2">Westway Commission</th>
                  <th className="px-2">Investor Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {hires.map((h: any) => {
                  const days = Number(h.days) || 1;
                  const hasRange = h.return_date && h.return_date !== h.hire_date;
                  return (
                    <tr key={h.id} className="hover:bg-slate-50/60 transition">
                      <td className="py-2.5 px-2 text-xs font-semibold text-slate-700">
                        {formatDate(h.hire_date)}
                        {hasRange && ` → ${formatDate(h.return_date)}`}
                      </td>
                      <td className="px-2">
                        <Badge tone="blue">
                          {days} {days === 1 ? "day" : "days"}
                        </Badge>
                      </td>
                      <td className="px-2 font-bold text-[#0a1f44]">{h.reg || "Vehicle"}</td>
                      <td className="px-2 font-medium text-slate-600">
                        <Money n={Number(h.daily_hire_amount) || 0} />
                      </td>
                      <td className="px-2 font-bold text-emerald-600">
                        <Money n={Number(h.company_commission) || 0} />
                      </td>
                      <td className="px-2 text-slate-700">
                        <Money n={Number(h.investor_earnings) || 0} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {hires.length === 0 && !loading && (
            <Empty title="No hires in this period" hint="Try expanding the start and end dates" />
          )}
        </Card>
      )}

      {reportType === "investor" && (
        <Card>
          <p className="mb-3 text-sm font-black text-[#0a1f44]">Investor Hire Statements</p>
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-[11px] font-bold uppercase text-slate-400">
                  <th className="py-2.5 px-2">Hire Dates</th>
                  <th className="px-2">Vehicle</th>
                  <th className="px-2">Duration</th>
                  <th className="px-2">Gross Total</th>
                  <th className="px-2">Commission (KES 1,000/d)</th>
                  <th className="px-2">Investor Earnings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {hires.map((h: any) => {
                  const days = Number(h.days) || 1;
                  const hasRange = h.return_date && h.return_date !== h.hire_date;
                  return (
                    <tr key={h.id} className="hover:bg-slate-50/60 transition">
                      <td className="py-2.5 px-2 text-xs font-semibold text-slate-700">
                        {formatDate(h.hire_date)}
                        {hasRange && ` → ${formatDate(h.return_date)}`}
                      </td>
                      <td className="px-2 font-bold text-[#0a1f44]">{h.reg || "Vehicle"}</td>
                      <td className="px-2">
                        <Badge tone="blue">
                          {days} {days === 1 ? "day" : "days"}
                        </Badge>
                      </td>
                      <td className="px-2 font-medium text-slate-600">
                        <Money n={Number(h.daily_hire_amount) || 0} />
                      </td>
                      <td className="px-2 font-medium text-slate-400">
                        -<Money n={Number(h.company_commission) || 0} />
                      </td>
                      <td className="px-2 font-bold text-emerald-600">
                        <Money n={Number(h.investor_earnings) || 0} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {hires.length === 0 && !loading && (
            <Empty title="No hire revenue found" hint="Select a broader date range or verify confirmed hires" />
          )}
        </Card>
      )}

      {reportType === "vehicle" && (
        <Card>
          <p className="mb-3 text-sm font-black text-[#0a1f44]">Fleet Vehicle Performance Overview</p>
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-[11px] font-bold uppercase text-slate-400">
                  <th className="py-2.5 px-2">Vehicle</th>
                  <th className="px-2">Owner / Investor</th>
                  <th className="px-2">Days Rented</th>
                  <th className="px-2">Total Revenue</th>
                  <th className="px-2">Commission</th>
                  <th className="px-2">Investor Net</th>
                  <th className="px-2">Expenses</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vehicles.map((v: any) => (
                  <tr key={v.id} className="hover:bg-slate-50/60 transition">
                    <td className="py-2.5 px-2 font-bold text-[#0a1f44]">{v.reg} <span className="text-xs font-normal text-slate-500">({v.make} {v.model})</span></td>
                    <td className="px-2 text-xs text-slate-600">{v.investor_name || "Company"}</td>
                    <td className="px-2 font-semibold text-sky-700">{v.days || 0} days</td>
                    <td className="px-2 font-bold text-slate-800">
                      <Money n={Number(v.revenue) || 0} />
                    </td>
                    <td className="px-2 text-xs text-slate-500">
                      <Money n={Number(v.commission) || 0} />
                    </td>
                    <td className="px-2 font-bold text-emerald-600">
                      <Money n={Number(v.earnings) || 0} />
                    </td>
                    <td className="px-2 text-xs text-rose-500">
                      <Money n={Number(v.expenses) || 0} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {vehicles.length === 0 && !loading && (
            <Empty title="No vehicle stats available" hint="Fleet performance metrics will appear here" />
          )}
        </Card>
      )}
    </div>
  );
}

// ==========================================
// 6. USERS MANAGEMENT VIEW
// ==========================================
export function UsersView({ user }: { user?: User }) {
  const [users, setUsers] = useState<any[]>([]);
  const [me, setMe] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [editForm, setEditForm] = useState({ name: "", phone: "", role: "operations_admin", password: "" });

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "operations_admin",
    phone: "",
  });

  useEffect(() => {
    apiGet("me").then((r: any) => setMe(r.user)).catch(() => {});
  }, []);

  const effectiveRole = user?.role || me?.role || "super_admin";
  const effectiveId = (user as any)?.id || me?.id;
  const isSuper = effectiveRole === "super_admin";

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiGet("users");
      setUsers(res.data || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.password) return;
    try {
      setSaving(true);
      await apiPost("users", form);
      setShowModal(false);
      setForm({ name: "", email: "", password: "", role: "operations_admin", phone: "" });
      await loadData();
    } catch (err: any) {
      alert(err.message || "Failed to create user");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = async (u: any) => {
    if (!confirm(`Delete ${u.name}? This will PERMANENTLY delete user, vehicles and all money records.`)) return;
    try {
      const r = await fetch(`/api/westway?resource=users&id=${u.id}`, { method: "DELETE" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Delete failed");
      await loadData();
    } catch (e: any) {
      alert(e.message || "Delete failed");
    }
  };

  const handleToggleStatus = async (u: any) => {
    const nextStatus = u.status === "active" ? "suspended" : "active";
    try {
      await apiPatch("users", u.id, { status: nextStatus });
      await loadData();
    } catch (err: any) {
      alert(err.message || "Failed to update user status");
    }
  };

  const openEdit = (u: any) => {
    setEditing(u);
    setEditForm({ name: u.name || "", phone: u.phone || "", role: u.role || "operations_admin", password: "" });
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      setSaving(true);
      const payload: any = { name: editForm.name, role: editForm.role, phone: editForm.phone };
      if (editForm.password) payload.password = editForm.password;
      await apiPatch("users", editing.id, payload);
      setEditing(null);
      await loadData();
    } catch (err: any) {
      alert(err.message || "Failed to update user");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionTitle
        title="User & Access Management"
        sub="Control staff accounts, director roles, and access credentials"
        right={isSuper && <Btn onClick={() => setShowModal(true)}>+ Add User</Btn>}
      />
      <Card>
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] font-bold uppercase text-slate-400">
                <th className="py-3 px-2">Name</th>
                <th className="px-2">Email</th>
                <th className="px-2">Role</th>
                <th className="px-2">Phone</th>
                <th className="px-2">Status</th>
                <th className="px-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/60 transition">
                  <td className="py-3 px-2 font-bold text-[#0a1f44]">{u.name}</td>
                  <td className="px-2 text-xs text-slate-600">{u.email}</td>
                  <td className="px-2">
                    <Badge tone={u.role === "super_admin" ? "navy" : u.role === "director" ? "blue" : "slate"}>
                      {u.role.replace("_", " ")}
                    </Badge>
                  </td>
                  <td className="px-2 text-xs text-slate-500">{u.phone || "—"}</td>
                  <td className="px-2"><StatusPill value={u.status || "active"} /></td>
                  <td className="px-2 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {isSuper && u.id !== effectiveId && (
                        <>
                          <button onClick={() => openEdit(u)} className="text-xs font-bold text-blue-700 underline">Edit</button>
                          <Btn variant={u.status === "active" ? "ghost" : "primary"} onClick={() => handleToggleStatus(u)} className="px-2.5 py-1 text-xs">
                            {u.status === "active" ? "Suspend" : "Activate"}
                          </Btn>
                          <button onClick={() => handleDeleteUser(u)} className="text-xs font-bold text-red-600 underline hover:text-red-800">Delete</button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {users.length === 0 && !loading && <Empty title="No users found" hint="Add users using the button above" />}
      </Card>

      {showModal && (
        <Modal title="Create New User" onClose={() => setShowModal(false)}>
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <Field label="Full Name *"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
            <Field label="Email Address *"><input className={inputCls} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Role *">
                <select className={inputCls} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  <option value="operations_admin">Operations Admin</option>
                  <option value="director">Director</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </Field>
              <Field label="Password *"><input className={inputCls} type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></Field>
            </div>
            <Field label="Phone Number"><input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <div className="pt-2 flex justify-end gap-2">
              <Btn variant="ghost" type="button" onClick={() => setShowModal(false)}>Cancel</Btn>
              <Btn type="submit" disabled={saving}>Create User</Btn>
            </div>
          </form>
        </Modal>
      )}

      {editing && (
        <Modal title={`Edit User — ${editing.name}`} onClose={() => setEditing(null)}>
          <form onSubmit={handleEditSave} className="space-y-3.5">
            <Field label="Full Name *"><input className={inputCls} value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} required /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Role *">
                <select className={inputCls} value={editForm.role} onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}>
                  <option value="operations_admin">Operations Admin</option>
                  <option value="director">Director</option>
                  <option value="super_admin">Super Admin</option>
                  <option value="investor">Investor</option>
                </select>
              </Field>
              <Field label="Phone"><input className={inputCls} value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} /></Field>
            </div>
            <Field label="New Password (leave blank to keep)">
              <input className={inputCls} type="password" placeholder="••••••••" value={editForm.password} onChange={(e) => setEditForm({ ...editForm, password: e.target.value })} />
            </Field>
            <div className="pt-2 flex justify-end gap-2">
              <Btn variant="ghost" type="button" onClick={() => setEditing(null)}>Cancel</Btn>
              <Btn type="submit" disabled={saving}>Save Changes</Btn>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

// ==========================================
// 7. SETTINGS VIEW
// ==========================================
export function SettingsView({ user }: { user?: User }) {
  const [settings, setSettings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [threshold, setThreshold] = useState("10000");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiGet("settings");
      const list = res.data || [];
      setSettings(list);
      const thresh = list.find((s: any) => s.key === "major_expense_threshold");
      if (thresh) setThreshold(thresh.value);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiPost("settings", {
        key: "major_expense_threshold",
        value: threshold,
      });
      alert("Settings saved successfully");
      await loadData();
    } catch (err: any) {
      alert(err.message || "Failed to update settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionTitle
        title="System Settings"
        sub="Financial approval thresholds and global configurations"
      />

      <Card className="max-w-xl">
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Major Expense Approval Threshold (KES)">
            <input
              className={inputCls}
              type="number"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              required
            />
            <p className="mt-1 text-xs text-slate-500">
              Company expenses at or above this amount require 2-director approval before deduction.
            </p>
          </Field>

          <Btn type="submit" disabled={saving}>
            Save Configuration
          </Btn>
        </form>
      </Card>
    </div>
  );
}

// ==========================================
// 8. AUDIT VIEW
// ==========================================
export function AuditView({ user }: { user?: User }) {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const res = await apiGet("audit");
        setLogs(res.data || []);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="space-y-4">
      <SectionTitle
        title="System Audit Trail"
        sub="Immutable chronological record of all administrative & financial transactions"
      />

      <Card>
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] font-bold uppercase text-slate-400">
                <th className="py-2.5 px-2">Timestamp</th>
                <th className="px-2">User / Actor</th>
                <th className="px-2">Action</th>
                <th className="px-2">Entity</th>
                <th className="px-2">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-xs">
              {logs.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/60 transition">
                  <td className="py-2.5 px-2 text-slate-500">{new Date(l.created_at).toLocaleString()}</td>
                  <td className="px-2 font-semibold text-slate-800">{l.actor_name} ({l.actor_role})</td>
                  <td className="px-2">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-bold text-slate-700">
                      {l.action}
                    </span>
                  </td>
                  <td className="px-2 text-slate-600">{l.entity}</td>
                  <td className="px-2 text-slate-500 truncate max-w-xs">{JSON.stringify(l.details)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {logs.length === 0 && !loading && (
          <Empty title="No audit logs recorded" hint="All actions taken across the system will be logged automatically" />
        )}
      </Card>
    </div>
  );
}

// Aliases for dashboard compatibility
export const CompanyExpenses = CompanyExpensesView;
export const ExpensesView = CompanyExpensesView;
export const VehicleExpenses = VehicleExpensesView;
export const ReportsView = FinancialReportsView;
export const InvestorPayoutsView = InvestorAccounts;
export function CompanyFinances({ overview }: any) {
  const metrics = overview?.metrics || {};
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-800">Company Finances</h2>
        <p className="text-sm text-slate-500">Overview of fleet earnings and commissions</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm">
          <p className="text-sm text-slate-500 font-medium">Total Revenue</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            KES {Number(metrics.totalRevenue || 0).toLocaleString()}
          </p>
        </div>
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm">
          <p className="text-sm text-slate-500 font-medium">Westway Commission</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">
            KES {Number(metrics.totalCommission || 0).toLocaleString()}
          </p>
        </div>
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm">
          <p className="text-sm text-slate-500 font-medium">Net Profit</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">
            KES {Number(metrics.netProfit || 0).toLocaleString()}
          </p>
        </div>
      </div>
    </div>
  );
}