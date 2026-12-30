import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { db } from "@/lib/db";
import { LOCKED_PERMS, ROLE_KEYS, defaultPermsOf, roleLabel } from "@/lib/sim";

export type Me = {
  id: string;
  username: string;
  fullName: string;
  nip: string | null;
  phone: string | null;
  buildingCode: string | null;
  zoneCode: string | null;
  role: string | null;
  roleLabel: string;
  roles: string[];
  userType: string;
  mustChangePassword: boolean;
  isAdmin: boolean;
  isSuper: boolean;
  can: (perm: string) => boolean;
};

export const activeRoleKey = (userId: string) => `sim.activeRole.${userId}`;

/** The role key chosen at login, or the first valid role when none was chosen. */
export function pickActiveRole(userId: string, roles: string[]): string | null {
  if (!roles.length) return null;
  const stored = typeof localStorage !== "undefined" ? localStorage.getItem(activeRoleKey(userId)) : null;
  if (stored && roles.includes(stored)) return stored;
  if (roles.includes("SUPER_ADMIN")) return "SUPER_ADMIN";
  return ROLE_KEYS.find((k) => roles.includes(k)) ?? roles[0] ?? null;
}

async function loadMe(): Promise<Me | null> {
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return null;
  const [p, r, ar] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", user.id),
    db("user_active_roles").select("role").eq("user_id", user.id).maybeSingle(),
  ]);
  const raw = Array.from(new Set((r.data ?? []).map((x) => String(x.role))));
  // Peran kustom dari database tetap dipakai; urutan bawaan di depan agar pilihan awal stabil.
  const roles = [...ROLE_KEYS.filter((k) => raw.includes(k)), ...raw.filter((k) => !(ROLE_KEYS as string[]).includes(k)).sort()];
  // The server-side active role is authoritative once the active-role migration is installed.
  const serverRow = ar.error ? null : ((ar.data?.role as string | undefined) ?? null);
  const serverRole = serverRow && roles.includes(serverRow) ? serverRow : null;
  const role = serverRole ?? pickActiveRole(user.id, roles);
  if (role && typeof localStorage !== "undefined") localStorage.setItem(activeRoleKey(user.id), role);
  if (role && serverRole === null && !ar.error) {
    // No active role stored yet: save the role shown in the app so database access matches it.
    const rpc = supabase as unknown as { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<unknown> };
    await rpc.rpc("set_active_role", { _role: role });
  }
  const perms = new Set<string>(role ? defaultPermsOf(role) : []);
  if (role) {
    const o = await db("role_permissions").select("perm, allowed").eq("role", role);
    for (const x of o.data ?? []) {
      if (x.allowed) perms.add(x.perm);
      else perms.delete(x.perm);
    }
    if (role !== "SUPER_ADMIN") for (const l of LOCKED_PERMS) perms.delete(l);
  }
  const isSuper = role === "SUPER_ADMIN";
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  return {
    id: user.id,
    username: p.data?.username ?? "",
    fullName: p.data?.full_name ?? "Petugas",
    nip: p.data?.nip ?? null,
    phone: p.data?.phone ?? null,
    buildingCode: p.data?.building_code ?? null,
    zoneCode: ((p.data as Record<string, unknown> | null)?.["zone_code"] as string | null | undefined) ?? null,
    role,
    roleLabel: roleLabel(role),
    roles,
    userType: String(meta["user_type"] ?? "LOCAL"),
    mustChangePassword: meta["must_change_password"] === true,
    isAdmin: isSuper || role === "ADMIN",
    isSuper,
    can: (perm) => isSuper || perms.has(perm),
  };
}

export const meQuery = { queryKey: ["me"], queryFn: loadMe, staleTime: 60_000 } as const;
export function useMe() {
  return useQuery(meQuery);
}
