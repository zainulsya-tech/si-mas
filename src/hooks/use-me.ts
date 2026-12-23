import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_PERMS, LOCKED_PERMS, ROLE_KEYS, roleLabel, type RoleKey } from "@/lib/sim";

export type Me = {
  id: string;
  username: string;
  fullName: string;
  nip: string | null;
  phone: string | null;
  buildingCode: string | null;
  role: RoleKey | null;
  roleLabel: string;
  isAdmin: boolean;
  isSuper: boolean;
  can: (perm: string) => boolean;
};

async function loadMe(): Promise<Me | null> {
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return null;
  const [p, r] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", user.id),
  ]);
  const roles = (r.data ?? []).map((x) => x.role as RoleKey);
  const role = ROLE_KEYS.find((k) => roles.includes(k)) ?? null;
  const perms = new Set<string>(role ? DEFAULT_PERMS[role] : []);
  if (role) {
    const o = await supabase.from("role_permissions").select("perm, allowed").eq("role", role);
    for (const x of o.data ?? []) {
      if (x.allowed) perms.add(x.perm);
      else perms.delete(x.perm);
    }
    if (role !== "SUPER_ADMIN") for (const l of LOCKED_PERMS) perms.delete(l);
  }
  const isSuper = role === "SUPER_ADMIN";
  return {
    id: user.id,
    username: p.data?.username ?? "",
    fullName: p.data?.full_name ?? "Petugas",
    nip: p.data?.nip ?? null,
    phone: p.data?.phone ?? null,
    buildingCode: p.data?.building_code ?? null,
    role,
    roleLabel: roleLabel(role),
    isAdmin: isSuper || role === "ADMIN",
    isSuper,
    can: (perm) => isSuper || perms.has(perm),
  };
}

export const meQuery = { queryKey: ["me"], queryFn: loadMe, staleTime: 60_000 } as const;
export function useMe() {
  return useQuery(meQuery);
}
