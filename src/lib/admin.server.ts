import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { usernameToEmail, type RoleKey } from "./sim";

export type UserInput = {
  username: string;
  fullName: string;
  nip?: string | undefined;
  phone?: string | undefined;
  buildingCode?: string | undefined;
  role: RoleKey;
  password: string;
};

export async function createStaffUser(input: UserInput): Promise<{ ok: boolean; error?: string }> {
  const username = input.username.trim().toLowerCase();
  const { data: taken } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (taken) return { ok: false, error: "Username sudah dipakai." };
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: usernameToEmail(username),
    password: input.password,
    email_confirm: true,
    user_metadata: { username },
  });
  if (error || !data.user) {
    console.error("createUser failed", error?.message);
    return { ok: false, error: error?.message ?? "Gagal membuat akun." };
  }
  const id = data.user.id;
  const { error: pErr } = await supabaseAdmin.from("profiles").insert({
    id,
    username,
    full_name: input.fullName,
    nip: input.nip ?? null,
    phone: input.phone ?? null,
    building_code: input.buildingCode ?? null,
  });
  const { error: rErr } = await supabaseAdmin
    .from("user_roles")
    .insert({ user_id: id, role: input.role });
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
    role: "SUPER_ADMIN",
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
  role: RoleKey;
  active: boolean;
  password?: string | undefined;
};

export async function updateStaffUser(p: UserPatch): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabaseAdmin
    .from("profiles")
    .update({
      full_name: p.fullName,
      nip: p.nip ?? null,
      phone: p.phone ?? null,
      building_code: p.buildingCode ?? null,
      active: p.active,
    })
    .eq("id", p.userId);
  if (error) return { ok: false, error: "Gagal menyimpan profil." };
  await supabaseAdmin.from("user_roles").delete().eq("user_id", p.userId).neq("role", p.role);
  await supabaseAdmin
    .from("user_roles")
    .upsert({ user_id: p.userId, role: p.role }, { onConflict: "user_id,role" });
  const { error: aErr } = await supabaseAdmin.auth.admin.updateUserById(p.userId, {
    ban_duration: p.active ? "none" : "876000h",
    ...(p.password ? { password: p.password } : {}),
  });
  if (aErr) return { ok: false, error: aErr.message };
  return { ok: true };
}

export async function deleteStaffUser(userId: string): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function revokeStaffSessions(userId: string): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabaseAdmin.auth.admin.signOut(userId, "global");
  if (error) return { ok: false, error: "Sesi perangkat gagal diakhiri." };
  await supabaseAdmin.from("user_sessions").delete().eq("user_id", userId);
  return { ok: true };
}
