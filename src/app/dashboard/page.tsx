"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiGet } from "@/components/api";
import { DashboardHome, VehiclesView, PerformanceView, InvestorsView, HiresView, BookingsView } from "@/components/views-main";
import { CompanyFinances, InvestorAccounts, CompanyExpenses, VehicleExpenses, MaintenanceView, ReportsView, UsersView, SettingsView, AuditView } from "@/components/views-finance";

type User = { id: string; name: string; email: string; role: string; investorId?: string | null };

const ALL_NAV = [
  { key: "dashboard", label: "Dashboard", icon: "◈", roles: ["super_admin", "director", "operations_admin", "investor"] },
  { key: "vehicles", label: "Vehicle Management", icon: "▣", roles: ["super_admin", "director", "operations_admin", "investor"] },
  { key: "performance", label: "Vehicle Performance", icon: "▲", roles: ["super_admin", "director", "operations_admin", "investor"] },
  { key: "investors", label: "Investors", icon: "◉", roles: ["super_admin", "director"] },
  { key: "hires", label: "Daily Hires", icon: "◍", roles: ["super_admin", "director", "operations_admin", "investor"] },
  { key: "bookings", label: "Bookings", icon: "▤", roles: ["super_admin", "director", "operations_admin"] },
  { key: "company-finances", label: "Company Finances", icon: "⬢", roles: ["super_admin", "director"] },
  { key: "investor-accounts", label: "Investor Accounts", icon: "⬣", roles: ["super_admin", "director", "operations_admin", "investor"] },
  { key: "approvals", label: "Approval Centre", icon: "✔", roles: ["super_admin", "director"] },
  { key: "company-expenses", label: "Company Expenses", icon: "▦", roles: ["super_admin", "director", "operations_admin"] },
  { key: "vehicle-expenses", label: "Vehicle Expenses", icon: "▧", roles: ["super_admin", "director", "operations_admin", "investor"] },
  { key: "maintenance", label: "Maintenance", icon: "⬒", roles: ["super_admin", "director", "operations_admin", "investor"] },
  { key: "payments", label: "Payments", icon: "◎", roles: ["super_admin", "director", "operations_admin", "investor"] },
  { key: "reports", label: "Reports", icon: "▨", roles: ["super_admin", "director", "operations_admin", "investor"] },
  { key: "users", label: "User Management", icon: "⛉", roles: ["super_admin"] },
  { key: "settings", label: "System Settings", icon: "⚙", roles: ["super_admin", "director"] },
  { key: "audit", label: "Audit Logs", icon: "☰", roles: ["super_admin", "director"] },
];

const ROLE_LABEL: Record<string, string> = { super_admin: "Super Admin", director: "Co-Director", operations_admin: "Operations Admin", investor: "Investor" };

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState("dashboard");
  const [overview, setOverview] = useState<any>(null);
  const [notifs, setNotifs] = useState<any[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    apiGet("me").then((j) => setUser(j.user)).catch(() => router.replace("/login"));
  }, [router]);

  const refresh = async () => {
    try { const o = await apiGet("overview"); setOverview(o); } catch {}
    try { const n = await apiGet("notifications"); setNotifs(n.data || []); } catch {}
  };
  useEffect(() => { if (user) refresh(); }, [user, tick]);
  const bump = () => setTick((t) => t + 1);

  const logout = async () => {
    await fetch("/api/westway?resource=logout", { method: "POST" });
    router.replace("/login");
  };

  if (!user) return <main className="west-gradient grid min-h-screen place-items-center text-white"><p className="animate-pulse font-bold">Loading WESTWAY…</p></main>;

  const nav = ALL_NAV.filter((n) => n.roles.includes(user.role));
  const unread = notifs.filter((n) => !n.is_read).length;

  const renderTab = () => {
    switch (tab) {
      case "dashboard": return <DashboardHome user={user} overview={overview} refresh={refresh} />;
      case "vehicles": return <VehiclesView user={user} onChanged={bump} />;
      case "performance": return <PerformanceView user={user} />;
      case "investors": return <InvestorsView user={user} onChanged={bump} />;
      case "hires": return <HiresView user={user} onChanged={bump} />;
      case "bookings": return <BookingsView user={user} onChanged={bump} />;
      case "company-finances": return <CompanyFinances overview={overview} />;
      case "investor-accounts": return <InvestorAccounts user={user} onChanged={bump} />;
      case "approvals": return <CompanyExpenses user={user} onChanged={bump} onlyApprovals />;
      case "company-expenses": return <CompanyExpenses user={user} onChanged={bump} />;
      case "vehicle-expenses": return <VehicleExpenses user={user} onChanged={bump} />;
      case "maintenance": return <MaintenanceView user={user} onChanged={bump} />;
      case "payments": return <InvestorAccounts user={user} onChanged={bump} />;
      case "reports": return <ReportsView user={user} />;
      case "users": return <UsersView onChanged={bump} />;
      case "settings": return <SettingsView onChanged={bump} />;
      case "audit": return <AuditView />;
      default: return null;
    }
  };

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 pb-5 pt-6">
        <div className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-xl font-black text-[#0a1f44]">W</div>
        <div><p className="text-lg font-black tracking-tight">WESTWAY</p><p className="text-[10px] uppercase tracking-[0.25em] text-blue-300">Taxi & Car Hire</p></div>
      </div>
      <div className="mx-4 mb-3 rounded-2xl bg-white/10 p-3 backdrop-blur">
        <p className="truncate text-sm font-extrabold">{user.name}</p>
        <p className="text-[11px] text-blue-200">{ROLE_LABEL[user.role] || user.role} • {user.email}</p>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto scroll-thin px-3 pb-4">
        {nav.map((n) => (
          <button key={n.key} onClick={() => { setTab(n.key); setDrawer(false); }} className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition ${tab === n.key ? "bg-white text-[#0a1f44] shadow" : "text-blue-100 hover:bg-white/10 hover:text-white"}`}>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/10 text-base">{n.icon}</span>{n.label}
            {n.key === "approvals" && overview?.company?.pendingCount > 0 && <span className="ml-auto rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-black text-[#0a1f44]">{overview.company.pendingCount}</span>}
          </button>
        ))}
      </nav>
      <div className="p-4">
        <button onClick={logout} className="w-full rounded-xl bg-white/10 py-2.5 text-sm font-bold text-white hover:bg-white/20">Sign out</button>
        <p className="mt-2 text-center text-[10px] text-blue-300">WESTWAY Fleet OS • v1.0</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-100 lg:grid lg:grid-cols-[264px_1fr]">
      <aside className="west-gradient hidden text-white lg:block lg:sticky lg:top-0 lg:h-screen">{sidebar}</aside>
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setDrawer(false)} />
          <aside className="west-gradient absolute left-0 top-0 h-full w-72 text-white">{sidebar}</aside>
        </div>
      )}
      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="flex items-center gap-3 px-4 py-3 md:px-6">
            <button onClick={() => setDrawer(true)} className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-xl lg:hidden">☰</button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-black text-[#0a1f44] md:text-lg">{nav.find((n) => n.key === tab)?.label}</h1>
              <p className="hidden text-xs text-slate-500 sm:block">Nairobi • {new Date().toLocaleDateString("en-KE", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</p>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <div className="relative">
                <button onClick={() => setShowNotifs(!showNotifs)} className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-lg">◐{unread > 0 && <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-rose-600 text-[10px] font-black text-white">{unread}</span>}</button>
                {showNotifs && (
                  <div className="absolute right-0 z-50 mt-2 max-h-96 w-80 overflow-auto rounded-2xl border border-slate-200 bg-white p-3 card-shadow-lg">
                    <div className="mb-2 flex items-center justify-between"><p className="text-sm font-extrabold">Notifications</p><button className="text-xs font-bold text-[#155eef]" onClick={async () => { await fetch("/api/westway?resource=notifications-read", { method: "POST" }); refresh(); }}>Mark all read</button></div>
                    {notifs.map((n) => <div key={n.id} className={`mb-1.5 rounded-xl p-2.5 text-xs ${n.is_read ? "bg-slate-50" : "bg-blue-50 ring-1 ring-blue-100"}`}><p className="font-bold">{n.title}</p><p className="text-slate-600">{n.message}</p></div>)}
                    {notifs.length === 0 && <p className="text-xs text-slate-400">No notifications.</p>}
                  </div>
                )}
              </div>
              <span className="hidden rounded-xl bg-[#0a1f44] px-3 py-2 text-xs font-bold text-white sm:block">{ROLE_LABEL[user.role]}</span>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl px-4 py-5 md:px-6">{renderTab()}</main>
      </div>
    </div>
  );
}
