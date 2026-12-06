"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

const HERO = "https://images.pexels.com/photos/35417660/pexels-photo-35417660.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=1920&h=1080";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const login = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErr(""); setLoading(true);
    try {
      const r = await fetch("/api/westway?resource=login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const j = await r.json();
      if (!r.ok) { setErr(j.error || "Login failed"); return; }
      router.push("/dashboard");
    } catch { setErr("Network error. Please try again."); }
    finally { setLoading(false); }
  };

  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden px-4">
      {/* Full-screen high-resolution car background */}
      <img src={HERO} alt="" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-[#050c22]/60" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#050c22]/85 via-transparent to-[#050c22]/50" />

      <div className="relative z-10 w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-[#7fb0ff] to-[#155eef] text-3xl font-black text-[#050c22] shadow-[0_16px_40px_rgba(21,94,239,0.45)]">W</div>
          <h1 className="mt-4 text-3xl font-black tracking-tight text-[#c3d6ff]">WESTWAY</h1>
          <p className="mt-1 text-xs font-semibold uppercase tracking-[0.3em] text-[#6d8fd0]">Taxi & Car Hire</p>
        </div>

        <div className="rounded-3xl border border-white/25 bg-white/95 p-7 shadow-[0_32px_80px_rgba(3,8,25,0.6)] backdrop-blur-xl">
          <form onSubmit={login} className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">Username</span>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm"
                placeholder="Enter your username"
                autoComplete="username"
                required
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm"
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
            </label>
            {err && <p className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm font-semibold text-rose-700 ring-1 ring-rose-200">{err}</p>}
            <button disabled={loading} className="west-gradient w-full rounded-xl py-3.5 text-sm font-extrabold text-white transition hover:opacity-95 disabled:opacity-60">
              {loading ? "Signing in…" : "Sign In"}
            </button>
          </form>
          <details className="mt-4 text-center">
            <summary className="cursor-pointer text-[11px] font-bold text-[#155eef]">Demo accounts</summary>
            <div className="mt-2 space-y-1 rounded-xl bg-slate-50 p-3 text-left text-[11px] text-slate-600">
              <p><b>admin</b> / Admin123 — Super Admin</p>
              <p><b>director1</b> / Director123 — Co-Director</p>
              <p><b>operations</b> / Operations123 — Operations</p>
              <p><b>samuel.otieno</b> / Investor123 — Investor</p>
            </div>
          </details>
        </div>

        <p className="mt-5 text-center text-[11px] font-semibold text-[#5f83c7]">Secure fleet management system</p>
      </div>
    </main>
  );
}
