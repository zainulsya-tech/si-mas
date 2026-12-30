import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { usernameToEmail } from "./sim";

export type UserInput = {
  username: string;
  fullName: string;
  nip?: string | undefined;
  phone?: string | undefined;
  buildingCode?: string | undefined;
  zoneCode?: string | undefined;
  roles: string[];
  userType?: string | undefined;
  mustChangePassword?: boolean | undefined;
  password: string;
};

type UntypedTable = {
  insert: (v: Record<string, unknown>) => Promise<{ error: { message?: string } | null }>;
  update: (v: Record<string, unknown>) => { eq: (c: string, v: string) => Promise<{ error: { message?: string } | null }> };
};
const profilesTable = () => supabaseAdmin.from("profiles") as unknown as UntypedTable;
const userRolesTable = () => supabaseAdmin.from("user_roles") as unknown as {
  insert: (v: Record<string, unknown>[]) => Promise<{ error: { message?: string } | null }>;
  delete: () => { eq: (c: string, v: string) => Promise<{ error: { message?: string } | null }> };
};

export async function createStaffUser(input: UserInput): Promise<{ ok: boolean; error?: string }> {
  const username = input.username.trim().toLowerCase();
  const { data: taken } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (taken) return { ok: false, error: "Nama pengguna sudah dipakai." };
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: usernameToEmail(username),
    password: input.password,
    email_confirm: true,
    user_metadata: {
      username,
      user_type: input.userType ?? "LOCAL",
      must_change_password: input.mustChangePassword ?? false,
    },
  });
  if (error || !data.user) {
    console.error("createUser failed", error?.message);
    return { ok: false, error: error?.message ?? "Gagal membuat akun." };
  }
  const id = data.user.id;
  const { error: pErr } = await profilesTable().insert({
    id,
    username,
    full_name: input.fullName,
    nip: input.nip ?? null,
    phone: input.phone ?? null,
    building_code: input.buildingCode ?? null,
    zone_code: input.zoneCode ?? null,
  });
  const { error: rErr } = await userRolesTable().insert(input.roles.map((role) => ({ user_id: id, role })));
  if (pErr || rErr) {
    console.error("profile/role insert failed", pErr?.message, rErr?.message);
    await supabaseAdmin.auth.admin.deleteUser(id);
    return { ok: false, error: "Gagal menyimpan profil pengguna." };
  }
  return { ok: true };
}

/** Creates the first Super Admin from the SUPERADMIN_PASSWORD secret. Does nothing once one exists. */
export async function ensureSuperAdmin(): Promise<{ created: boolean; error?: string }> {
  const { count } = await supabaseAdmin
    .from("user_roles")
    .select("id", { count: "exact", head: true })
    .eq("role", "SUPER_ADMIN");
  if ((count ?? 0) > 0) return { created: false };
  const password = process.env["SUPERADMIN_PASSWORD"];
  if (!password) return { created: false, error: "Kata sandi Super Admin belum diisi." };
  const res = await createStaffUser({
    username: "superadmin",
    fullName: "ADMINISTRATOR MANAGEMENT",
    roles: ["SUPER_ADMIN"],
    password,
  });
  return res.ok ? { created: true } : { created: false, error: res.error ?? "Gagal." };
}

export async function rolesOf(userId: string): Promise<string[]> {
  const { data } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", userId);
  return (data ?? []).map((r) => r.role);
}

export type UserPatch = {
  userId: string;
  fullName: string;
  nip?: string | undefined;
  phone?: string | undefined;
  buildingCode?: string | undefined;
  zoneCode?: string | undefined;
  roles: string[];
  userType?: string | undefined;
  mustChangePassword?: boolean | undefined;
  active: boolean;
  password?: string | undefined;
};

export async function updateStaffUser(p: UserPatch): Promise<{ ok: boolean; error?: string }> {
  const { error } = await profilesTable()
    .update({
      full_name: p.fullName,
      nip: p.nip ?? null,
      phone: p.phone ?? null,
      building_code: p.buildingCode ?? null,
      zone_code: p.zoneCode ?? null,
      active: p.active,
    })
    .eq("id", p.userId);
  if (error) return { ok: false, error: "Gagal menyimpan profil." };
  await userRolesTable().delete().eq("user_id", p.userId);
  await userRolesTable().insert(p.roles.map((role) => ({ user_id: p.userId, role })));
  const { data: currentUser } = await supabaseAdmin.auth.admin.getUserById(p.userId);
  const meta = {
    ...((currentUser.user?.user_metadata ?? {}) as Record<string, unknown>),
    ...(p.userType ? { user_type: p.userType } : {}),
    ...(p.mustChangePassword !== undefined ? { must_change_password: p.mustChangePassword } : {}),
  };
  const { error: aErr } = await supabaseAdmin.auth.admin.updateUserById(p.userId, {
    ban_duration: p.active ? "none" : "876000h",
    user_metadata: meta,
    ...(p.password ? { password: p.password } : {}),
  });
  if (aErr) return { ok: false, error: aErr.message };
  return { ok: true };
}

export async function deleteStaffUser(userId: string): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
  return error ? { ok: false, error: error.message } : { ok: true };
}

/** Local/AD account type and must-change-password flag live in auth user metadata. */
export async function listUserMeta(): Promise<Record<string, { userType: string; mustChangePassword: boolean }>> {
  const out: Record<string, { userType: string; mustChangePassword: boolean }> = {};
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) break;
    for (const u of data.users) {
      const m = (u.user_metadata ?? {}) as Record<string, unknown>;
      out[u.id] = { userType: String(m["user_type"] ?? "LOCAL"), mustChangePassword: m["must_change_password"] === true };
    }
    if (data.users.length < 1000) break;
  }
  return out;
}

export async function revokeStaffSessions(userId: string): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabaseAdmin.from("user_sessions").delete().eq("user_id", userId);
  if (error) return { ok: false, error: "Sesi perangkat gagal diakhiri." };
  return { ok: true };
}
