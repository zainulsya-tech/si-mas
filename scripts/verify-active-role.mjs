#!/usr/bin/env node
// Verifies the active-role migration (docs/active-role-rls.sql) against the live database.
// Usage:
//   TEST_USERNAME=<akun dengan 2+ peran, mis. RESEPSIONIS + BENDAHARA> TEST_PASSWORD=<sandi> \
//   [SUPER_USERNAME=superadmin SUPER_PASSWORD=<sandi>] node scripts/verify-active-role.mjs
// Only reads data, except failed inserts (RLS / FK) that never create rows.

import { readFileSync } from "node:fs";

const ROLES = [
  "SUPER_ADMIN", "ADMIN", "MANAGER_ZONA", "ASISTEN_MANAGER", "KOORD_RESEPSIONIS",
  "KOORD_KEUANGAN", "KOORD_QC", "KOORD_TEKNISI", "RESEPSIONIS", "BENDAHARA",
  "STAFF_KEUANGAN", "QC", "TEKNISI", "PETUGAS_GEDUNG",
];

function loadEnv() {
  const out = { ...process.env };
  try {
    for (const line of readFileSync(new URL("../.env", import.meta.url), "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m && out[m[1]] === undefined) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    // .env is optional when variables come from the environment
  }
  return out;
}

const env = loadEnv();
const URL_ = (env.SUPABASE_URL ?? "").replace(/\/$/, "");
const KEY = env.SUPABASE_PUBLISHABLE_KEY ?? "";
if (!URL_ || !KEY) {
  console.error("SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY tidak ditemukan.");
  process.exit(1);
}

let failed = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failed++;
}

const emailOf = (u) => (u.includes("@") ? u : `${u.trim().toLowerCase()}@sim-asrama-haji.local`);

async function rest(path, { method = "GET", token, body, prefer } = {}) {
  const headers = { apikey: KEY, "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${URL_}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}

async function signIn(username, password) {
  const res = await fetch(`${URL_}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email: emailOf(username), password }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.access_token) {
    throw new Error(`Gagal masuk sebagai ${username}: ${data?.error_description ?? data?.msg ?? res.status}`);
  }
  return { token: data.access_token, uid: data.user.id };
}

const rpc = (token, fn, args) => rest(`/rest/v1/rpc/${fn}`, { method: "POST", token, body: args });

const BAD_RESERVATION = "00000000-0000-0000-0000-000000000000";
async function probePaymentInsert(token) {
  const r = await rest("/rest/v1/payments", {
    method: "POST",
    token,
    prefer: "return=minimal",
    body: { reservation_id: BAD_RESERVATION, amount: 1, method: "TUNAI", note: "probe hak akses" },
  });
  return { status: r.status, code: r.data?.code ?? "", message: r.data?.message ?? "" };
}

const rolePerms = async (token) => {
  const r = await rest("/rest/v1/role_permissions?select=role", { token });
  return (r.data ?? []).map((x) => x.role);
};
const activeRows = async (token) => {
  const r = await rest("/rest/v1/user_active_roles?select=role,user_id", { token });
  return r;
};

// Detect missing migration first (anonymous call: 404 means the function does not exist).
const probe = await rpc(undefined, "set_active_role", { _role: "RESEPSIONIS" });
if (probe.status === 404 || probe.data?.code === "PGRST202") {
  console.error("BELUM TERPASANG: fungsi set_active_role tidak ada. Jalankan docs/active-role-rls.sql lewat Lovable dulu.");
  process.exit(2);
}

const TEST_USERNAME = env.TEST_USERNAME;
const TEST_PASSWORD = env.TEST_PASSWORD;
if (!TEST_USERNAME || !TEST_PASSWORD) {
  console.error("Isi TEST_USERNAME dan TEST_PASSWORD (akun uji dengan 2+ peran, mis. RESEPSIONIS dan BENDAHARA) di .env atau environment.");
  process.exit(1);
}

const me = await signIn(TEST_USERNAME, TEST_PASSWORD);

const rolesRes = await rest(`/rest/v1/user_roles?select=role&user_id=eq.${me.uid}`, { token: me.token });
const roles = (rolesRes.data ?? []).map((x) => x.role);
console.log(`Akun uji: ${TEST_USERNAME} (${me.uid}) — peran: ${roles.join(", ") || "-"}`);
check("Akun uji punya minimal 2 peran", roles.length >= 2, roles.join(", "));
check("Akun uji punya peran RESEPSIONIS", roles.includes("RESEPSIONIS"));
check("Akun uji punya peran BENDAHARA", roles.includes("BENDAHARA"));
if (failed) process.exit(1);

const before = await activeRows(me.token);
if (before.status !== 200) {
  check("Tabel user_active_roles bisa dibaca", false, `${before.status} ${before.data?.message ?? ""}`);
  process.exit(1);
}
const originalRole = before.data?.[0]?.role ?? null;
console.log(`Peran aktif tersimpan sebelum uji: ${originalRole ?? "(belum ada)"}`);

let superCtx = null;
if (env.SUPER_USERNAME && env.SUPER_PASSWORD) {
  try {
    superCtx = await signIn(env.SUPER_USERNAME, env.SUPER_PASSWORD);
    const ar = await activeRows(superCtx.token);
    superCtx.before = ar.data?.[0]?.role ?? null;
    superCtx.beforeRows = ar.data?.length ?? -1;
  } catch (e) {
    console.log(`(lewati uji lintas akun: ${e.message})`);
    superCtx = null;
  }
}

async function verifyRole(role, another, expect) {
  const set = await rpc(me.token, "set_active_role", { _role: role });
  check(`set_active_role(${role}) berhasil`, set.status === 200 && set.data === true, JSON.stringify(set.data));

  const stored = await activeRows(me.token);
  const rows = stored.data ?? [];
  check(`Peran aktif tersimpan = ${role}`, rows.length === 1 && rows[0]?.role === role,
    `baris=${rows.length}, role=${rows.map((r) => r.role).join(",")}`);

  for (const [perm, want] of Object.entries(expect.perms)) {
    const p = await rpc(me.token, "has_permission", { _perm: perm });
    check(`has_permission('${perm}') = ${want} saat peran aktif ${role}`, p.data === want, `dapat ${JSON.stringify(p.data)}`);
  }

  const own = await rpc(me.token, "has_role", { _user_id: me.uid, _role: role });
  const other = await rpc(me.token, "has_role", { _user_id: me.uid, _role: another });
  check(`has_role(akun, ${role}) = true`, own.data === true, `dapat ${JSON.stringify(own.data)}`);
  check(`has_role(akun, ${another}) = false (peran lain tidak bocor)`, other.data === false, `dapat ${JSON.stringify(other.data)}`);

  const pr = await rolePerms(me.token);
  const foreign = pr.filter((r) => r !== role);
  check(`role_permissions hanya memperlihatkan peran ${role}`, foreign.length === 0,
    foreign.length ? `bocor: ${[...new Set(foreign)].join(",")}` : `${pr.length} baris`);

  const probe2 = await probePaymentInsert(me.token);
  if (expect.paymentInsert === "deny") {
    check(`RLS menolak INSERT payments saat peran aktif ${role}`,
      probe2.status === 403 && probe2.code === "42501",
      `${probe2.status} ${probe2.code} ${probe2.message}`.trim());
  } else {
    check(`RLS mengizinkan INSERT payments saat peran aktif ${role} (gagal di FK, bukan RLS)`,
      probe2.code === "23503",
      `${probe2.status} ${probe2.code} ${probe2.message}`.trim());
  }
}

// Peran A: RESEPSIONIS
await verifyRole("RESEPSIONIS", "BENDAHARA", {
  perms: {
    "reservation.create": true,
    "reservation.update": true,
    "payment.create": false,
    "payment.void": false,
    "reservation.delete": false,
    "rbac.manage": false,
  },
  paymentInsert: "deny",
});

// Peran B: BENDAHARA
await verifyRole("BENDAHARA", "RESEPSIONIS", {
  perms: {
    "payment.create": true,
    "payment.export": true,
    "reservation.create": false,
    "reservation.update": false,
    "payment.void": false,
    "master.edit": false,
  },
  paymentInsert: "allow-fk",
});

// Kembali ke RESEPSIONIS: izin harus kembali seperti semula.
const back = await rpc(me.token, "set_active_role", { _role: "RESEPSIONIS" });
check("Bisa kembali ke peran RESEPSIONIS", back.data === true);
const pc = await rpc(me.token, "has_permission", { _perm: "payment.create" });
const rc = await rpc(me.token, "has_permission", { _perm: "reservation.create" });
check("Setelah kembali: payment.create=false, reservation.create=true", pc.data === false && rc.data === true,
  `payment.create=${pc.data}, reservation.create=${rc.data}`);

// Peran yang tidak dimiliki harus ditolak.
const notOwned = ROLES.find((r) => !roles.includes(r));
if (notOwned) {
  const bad = await rpc(me.token, "set_active_role", { _role: notOwned });
  check(`set_active_role(${notOwned}) ditolak karena bukan milik akun`, bad.status >= 400,
    `${bad.status} ${bad.data?.message ?? ""}`.trim());
  const still = await activeRows(me.token);
  check("Peran aktif tidak berubah setelah penolakan", still.data?.[0]?.role === "RESEPSIONIS",
    `role=${still.data?.[0]?.role}`);
}

// Pengguna anonim tidak boleh memanggil set_active_role.
const anon = await rpc(undefined, "set_active_role", { _role: "RESEPSIONIS" });
check("Anonim ditolak memanggil set_active_role", anon.status >= 400 && anon.status !== 200, `${anon.status}`);

// Lintas akun: peran aktif akun lain tidak ikut berubah dan tidak bisa dibaca.
if (superCtx) {
  const after = await activeRows(superCtx.token);
  check("Peran aktif akun lain tidak berubah setelah akun uji berganti peran",
    after.data?.length === superCtx.beforeRows && (after.data?.[0]?.role ?? null) === superCtx.before,
    `sebelum=${superCtx.before}, sesudah=${after.data?.[0]?.role ?? null}`);

  const peek = await rest(`/rest/v1/user_active_roles?select=role,user_id&user_id=eq.${me.uid}`, { token: superCtx.token });
  check("Akun lain tidak bisa membaca peran aktif akun uji lewat tabel", (peek.data?.length ?? 0) === 0,
    `${peek.data?.length ?? 0} baris`);
}

// Pulihkan peran awal akun uji.
const restore = originalRole && roles.includes(originalRole) ? originalRole : "RESEPSIONIS";
const r = await rpc(me.token, "set_active_role", { _role: restore });
check(`Peran aktif akun uji dipulihkan ke ${restore}`, r.data === true);

console.log(failed ? `\n${failed} pemeriksaan GAGAL.` : "\nSemua pemeriksaan LULUS.");
process.exit(failed ? 1 : 0);
