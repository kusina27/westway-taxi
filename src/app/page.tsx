"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function RootPage() {
  const router = useRouter();
  useEffect(() => {
    fetch("/api/westway?resource=me").then((r) => {
      if (r.ok) router.replace("/dashboard");
      else router.replace("/login");
    }).catch(() => router.replace("/login"));
  }, [router]);
  return (
    <main className="west-gradient grid min-h-screen place-items-center px-6">
      <div className="text-center text-white">
        <p className="text-sm font-bold tracking-[0.3em] text-blue-200">WESTWAY</p>
        <h1 className="mt-3 text-3xl font-extrabold">Taxi & Car Hire Management System</h1>
        <p className="mt-2 animate-pulse text-blue-100">Loading your workspace…</p>
      </div>
    </main>
  );
}
