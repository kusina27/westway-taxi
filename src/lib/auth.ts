import jwt from "jsonwebtoken";
import { cookies } from "next/headers";

const SECRET = process.env.JWT_SECRET || "westway-secret-key-change-in-production-2026";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  investorId?: string | null;
};

export function signToken(user: SessionUser) {
  return jwt.sign(user, SECRET, { expiresIn: "7d" });
}

export function verifyToken(token: string): SessionUser | null {
  try {
    return jwt.verify(token, SECRET) as SessionUser;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionUser | null> {
  try {
    const store = await cookies();
    const token = store.get("westway_session")?.value;
    if (!token) return null;
    return verifyToken(token);
  } catch {
    return null;
  }
}

export function roleRank(role: string): number {
  if (role === "super_admin") return 4;
  if (role === "director") return 3;
  if (role === "operations_admin") return 2;
  if (role === "investor") return 1;
  return 0;
}

export function canManageVehicles(role: string) {
  return ["super_admin", "director", "operations_admin"].includes(role);
}
export function canApprove(role: string) {
  return ["super_admin", "director"].includes(role);
}
export function canManageUsers(role: string) {
  return ["super_admin"].includes(role);
}
export function canManageFinances(role: string) {
  return ["super_admin", "director", "operations_admin"].includes(role);
}
