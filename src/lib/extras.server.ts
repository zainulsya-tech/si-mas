import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DEFAULT_ROLE_LIST, ID_TYPES, PAY_METHOD } from "./sim";
import { normalizeChecklists, type ChecklistLists } from "./daily-cleaning";
import { mergeFacilityRates, normalizeFacilityRates, type FacilityRates } from "./facility-rates";
import { IDENTITY_KEYS, PUBLIC_SETTING_DEFAULTS, PUBLIC_SETTING_KEYS, SESSION_HOURS_KEY, identityFromMap, type AppIdentity } from "./app-identity";

export type RefKind = "pay_methods" | "id_types" | "checklists" | "roles";

export type RefItem = { value: string; label: string };
export type PeriodPrice = {
  id: string;
  service_code: string;
  service_name: string;
  start_date: string;
  end_date: string;
  price: number;
};
export type StockRow = {
  id: string;
  code: string;
  name: string;
  unit: string;
  building_code: string;
  qty: number;
  min_qty: number;
  batch: string;
  expiry: string;
  note: string;
};
export type InvLine = { code: string; name: string; unit: string; qty: number; batch: string; expiry: string };
export type ReceiptRow = {
  id: string;
  no: string;
  date: string;
  building_code: string;
  supplier: string;
  kind: string;
  note: string;
  by: string;
  created_at: string;
  items: InvLine[];
};
export type IssueRow = {
  id: string;
  no: string;
  date: string;
  requester: string;
  building_code: string;
  status: string;
  kind: string;
  note: string;
  by: string;
  created_at: string;
  items: (InvLine & { stock_id?: string })[];
};
export type MaintPhoto = { before: string[]; after: string[] };

const KEYS = {
  pay: "ref.pay_methods",
  payRev: "ref.pay_methods.rev",
  id: "ref.id_types",
  idRev: "ref.id_types.rev",
  checklists: "ref.cleaning_checklists",
  checklistsRev: "ref.cleaning_checklists.rev",
  period: "rates.period",
  periodRev: "rates.period.rev",
  facRates: "rates.facility",
  facRatesRev: "rates.facility.rev",
  roles: "ref.roles",
  rolesRev: "ref.roles.rev",
} as const;

const STOCK_PREFIX = "inv.stock.";
const RECEIPT_PREFIX = "inv.receipt.";
const ISSUE_PREFIX = "inv.issue.";
const PHOTO_PREFIX = "maint.photos.";

type AnyClient = { from: (t: string) => any };
/** Uses the service-role client when configured; otherwise the caller's signed-in client (RLS applies). */
function clientOf(fallback?: unknown): AnyClient {
  if (process.env["SUPABASE_URL"] && process.env["SUPABASE_SERVICE_ROLE_KEY"]) return supabaseAdmin as unknown as AnyClient;
  if (fallback) return fallback as AnyClient;
  return supabaseAdmin as unknown as AnyClient;
}

type MutOut = { ok: boolean; error?: string; rev?: string; no?: string; count?: number; before?: number; after?: number };

/** Short fingerprint of a stored value, used as the optimistic-lock revision for list screens. */
function revOf(raw: string | undefined): string {
  if (!raw) return "0";
  let h = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}
const newToken = () => {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
};

async function readJson<T>(key: string, fallback: T, sb?: unknown): Promise<T> {
  const { data } = await clientOf(sb).from("app_settings").select("value").eq("key", key).maybeSingle();
  if (!data?.value) return fallback;
  try {
    return JSON.parse(data.value) as T;
  } catch {
    return fallback;
  }
}

/**
 * Read-modify-write one JSON value with compare-and-swap on its stored text.
 * The mutation is retried on a fresh copy when another officer saved at the same time,
 * so concurrent writes are merged instead of overwriting each other.
 */
async function mutateJson<T>(
  key: string,
  fallback: T,
  sb: unknown,
  fn: (cur: T, raw: string | undefined) => { next?: T; out: MutOut },
): Promise<MutOut> {
  const db = clientOf(sb);
  for (let attempt = 0; attempt < 12; attempt++) {
    const r = await db.from("app_settings").select("value").eq("key", key).maybeSingle();
    if (r.error) return { ok: false, error: "Data gagal dibaca." };
    const raw: string | undefined = typeof r.data?.value === "string" && r.data.value !== "" ? r.data.value : undefined;
    let cur = fallback;
    if (raw !== undefined) {
      try {
        cur = JSON.parse(raw) as T;
      } catch {
        cur = fallback;
      }
    }
    const step = fn(cur, raw);
    if (step.next === undefined) return step.out;
    const nextRaw = JSON.stringify(step.next);
    if (raw !== undefined && nextRaw === raw) return { ...step.out, rev: revOf(nextRaw) };
    if (raw === undefined) {
      const ins = await db.from("app_settings").insert({ key, value: nextRaw });
      if (!ins.error) return { ...step.out, rev: revOf(nextRaw) };
      if (ins.error.code === "23505") continue;
      return { ok: false, error: "Data gagal disimpan." };
    }
    const upd = await db.from("app_settings").update({ value: nextRaw }).eq("key", key).eq("value", raw).select("key");
    if (upd.error) return { ok: false, error: "Data gagal disimpan." };
    if ((upd.data ?? []).length > 0) return { ...step.out, rev: revOf(nextRaw) };
  }
  return { ok: false, error: "Data sedang diubah petugas lain. Coba lagi." };
}

/** Reads all `key,value` rows that start with a prefix, paging past the response cap. */
async function listByPrefix<T>(prefix: string, sb?: unknown): Promise<{ key: string; value: T }[]> {
  const db = clientOf(sb);
  const out: { key: string; value: T }[] = [];
  for (let from = 0; from < 100000; from += 1000) {
    const { data, error } = await db
      .from("app_settings")
      .select("key,value")
      .like("key", `${prefix}%`)
      .order("key")
      .range(from, from + 999);
    if (error) throw new Error("Data gagal dibaca.");
    const rows = (data ?? []) as { key: string; value: string }[];
    for (const row of rows) {
      try {
        out.push({ key: row.key, value: JSON.parse(row.value) as T });
      } catch {
        // skip malformed rows
      }
    }
    if (rows.length < 1000) break;
  }
  return out;
}

const defaultRef = (m: Record<string, string>): RefItem[] =>
  Object.entries(m).map(([value, label]) => ({ value, label }));

async function readRev(revKey: string, sb?: unknown): Promise<string> {
  const { data } = await clientOf(sb).from("app_settings").select("value").eq("key", revKey).maybeSingle();
  return typeof data?.value === "string" && data.value ? data.value : "0";
}

/**
 * Whole-document save with an optimistic lock: the caller must present the revision it read.
 * If another officer saved first, the save is rejected instead of silently overwriting.
 * The revision key is claimed with compare-and-swap before the document is written.
 */
async function saveWithRev<T>(key: string, revKey: string, baseRev: string | undefined, next: T, sb?: unknown): Promise<MutOut> {
  const db = clientOf(sb);
  const currentRev = await readRev(revKey, sb);
  if (baseRev !== undefined && baseRev !== currentRev) {
    return { ok: false, error: "Data sudah diubah petugas lain. Muat ulang halaman lalu simpan kembali." };
  }
  const token = newToken();
  let claimed = false;
  if (currentRev === "0") {
    const ins = await db.from("app_settings").insert({ key: revKey, value: token });
    if (!ins.error) claimed = true;
    else if (ins.error.code === "23505") {
      return { ok: false, error: "Data sudah diubah petugas lain. Muat ulang halaman lalu simpan kembali." };
    } else return { ok: false, error: "Data gagal disimpan." };
  } else {
    const upd = await db.from("app_settings").update({ value: token }).eq("key", revKey).eq("value", currentRev).select("key");
    if (upd.error) return { ok: false, error: "Data gagal disimpan." };
    if ((upd.data ?? []).length > 0) claimed = true;
    else return { ok: false, error: "Data sudah diubah petugas lain. Muat ulang halaman lalu simpan kembali." };
  }
  if (!claimed) return { ok: false, error: "Data gagal disimpan." };
  const write = await db.from("app_settings").upsert({ key, value: JSON.stringify(next) }, { onConflict: "key" });
  if (write.error) {
    // Release the claim so other officers can still save.
    if (currentRev === "0") await db.from("app_settings").delete().eq("key", revKey).eq("value", token);
    else await db.from("app_settings").update({ value: currentRev }).eq("key", revKey).eq("value", token);
    return { ok: false, error: "Data gagal disimpan." };
  }
  return { ok: true, rev: token };
}

const ROLE_KEY_RE = /^[A-Za-z0-9_.-]{2,60}$/;
function normalizeRoles(raw: unknown): RefItem[] {
  const arr = Array.isArray(raw) ? raw : null;
  if (!arr || !arr.length) return DEFAULT_ROLE_LIST.map((x) => ({ ...x }));
  const out: RefItem[] = [];
  const seen = new Set<string>();
  for (const x of arr as unknown[]) {
    if (!x || typeof x !== "object") continue;
    const r = x as { value?: unknown; label?: unknown };
    const value = String(r.value ?? "").trim();
    const label = String(r.label ?? "").trim();
    if (!ROLE_KEY_RE.test(value) || !label || seen.has(value)) continue;
    seen.add(value);
    out.push({ value, label: label.slice(0, 80) });
  }
  return out.length ? out : DEFAULT_ROLE_LIST.map((x) => ({ ...x }));
}

/** Daftar peran untuk formulir pengguna dan matriks hak akses. */
export async function getRoleList(sb?: unknown): Promise<RefItem[]> {
  const raw = await readJson<unknown>(KEYS.roles, null, sb);
  return normalizeRoles(raw);
}

/** Simpan daftar peran; peran yang masih dipakai pengguna tidak dapat dihapus. */
async function saveRoles(values: RefItem[], baseRev: string | undefined, sb?: unknown) {
  const next = normalizeRoles(values);
  if (next.length !== values.length || new Set(next.map((x) => x.value)).size !== next.length) {
    return { ok: false, error: "Data peran tidak valid atau ada kode peran ganda." };
  }
  if (!next.some((x) => x.value === "SUPER_ADMIN")) {
    return { ok: false, error: "Peran Super Admin wajib ada." };
  }
  const prev = await getRoleList(sb);
  const nextKeys = new Set(next.map((x) => x.value));
  const removed = prev.map((x) => x.value).filter((k) => !nextKeys.has(k));
  const adminDb = supabaseAdmin as unknown as AnyClient;
  if (removed.length) {
    const { data: used, error } = await adminDb.from("user_roles").select("role").in("role", removed);
    if (error) return { ok: false, error: "Pemakaian peran gagal diperiksa. Coba lagi." };
    const names = Array.from(new Set(((used ?? []) as { role: string }[]).map((x) => x.role)));
    if (names.length) {
      const labels = names.map((k) => prev.find((x) => x.value === k)?.label ?? k);
      return { ok: false, error: `Peran masih dipakai pengguna: ${labels.join(", ")}. Lepas peran dari pengguna dulu.` };
    }
  }
  const res = await saveWithRev(KEYS.roles, KEYS.rolesRev, baseRev, next, sb);
  if (!res.ok) return res;
  if (removed.length) await adminDb.from("role_permissions").delete().in("role", removed);
  return res;
}

export async function getRefData(sb?: unknown): Promise<{ pay_methods: RefItem[]; id_types: RefItem[]; checklists: ChecklistLists; facility_rates: FacilityRates; roles: RefItem[]; revs: { pay_methods: string; id_types: string; checklists: string; facility_rates: string; roles: string } }> {
  const [pay, id, checks, facRates, roles, payRev, idRev, checksRev, facRatesRev, rolesRev] = await Promise.all([
    readJson<RefItem[] | null>(KEYS.pay, null, sb),
    readJson<RefItem[] | null>(KEYS.id, null, sb),
    readJson<unknown>(KEYS.checklists, null, sb),
    readJson<unknown>(KEYS.facRates, null, sb),
    readJson<unknown>(KEYS.roles, null, sb),
    readRev(KEYS.payRev, sb),
    readRev(KEYS.idRev, sb),
    readRev(KEYS.checklistsRev, sb),
    readRev(KEYS.facRatesRev, sb),
    readRev(KEYS.rolesRev, sb),
  ]);
  return {
    pay_methods: pay?.length ? pay : defaultRef(PAY_METHOD),
    id_types: id?.length ? id : defaultRef(Object.fromEntries(ID_TYPES.map((x) => [x, x]))),
    checklists: normalizeChecklists(checks),
    facility_rates: mergeFacilityRates(normalizeFacilityRates(facRates)),
    roles: normalizeRoles(roles),
    revs: { pay_methods: payRev, id_types: idRev, checklists: checksRev, facility_rates: facRatesRev, roles: rolesRev },
  };
}

/** Identitas aplikasi (nama, judul tab, subjudul, kementerian, footer, batas sesi) untuk semua halaman, termasuk halaman masuk. */
export async function getAppIdentity(): Promise<AppIdentity> {
  const keys = [...Object.values(IDENTITY_KEYS), SESSION_HOURS_KEY];
  const { data } = await clientOf(undefined).from("app_settings").select("key,value").in("key", keys);
  const map: Record<string, string> = {};
  for (const row of (data ?? []) as { key: string; value: string }[]) map[row.key] = row.value;
  return identityFromMap(map);
}

/** Pengaturan instansi, rekening, dan kebijakan; nilai kosong memakai bawaan. */
export async function getPublicSettings(): Promise<Record<string, string>> {
  const { data } = await clientOf(undefined).from("app_settings").select("key,value").in("key", PUBLIC_SETTING_KEYS);
  const map: Record<string, string> = { ...PUBLIC_SETTING_DEFAULTS };
  for (const row of (data ?? []) as { key: string; value: string }[]) {
    if (typeof row.value === "string" && row.value.trim() !== "") map[row.key] = row.value;
  }
  return map;
}

export async function saveFacilityRates(rates: FacilityRates, baseRev: string | undefined, sb?: unknown) {
  return saveWithRev(KEYS.facRates, KEYS.facRatesRev, baseRev, normalizeFacilityRates(rates), sb);
}

export async function saveRefList(kind: RefKind, values: RefItem[] | ChecklistLists, baseRev: string | undefined, sb?: unknown) {
  if (kind === "checklists") return saveWithRev(KEYS.checklists, KEYS.checklistsRev, baseRev, normalizeChecklists(values), sb);
  if (kind === "roles") return saveRoles(values as RefItem[], baseRev, sb);
  const list = values as RefItem[];
  if (kind === "pay_methods") return saveWithRev(KEYS.pay, KEYS.payRev, baseRev, list, sb);
  return saveWithRev(KEYS.id, KEYS.idRev, baseRev, list, sb);
}

export async function getPeriodPrices(sb?: unknown): Promise<{ rows: PeriodPrice[]; rev: string }> {
  const [rows, rev] = await Promise.all([
    readJson<PeriodPrice[]>(KEYS.period, [], sb),
    readRev(KEYS.periodRev, sb),
  ]);
  return { rows: Array.isArray(rows) ? rows : [], rev };
}
export async function savePeriodPrices(rows: PeriodPrice[], baseRev: string | undefined, sb?: unknown) {
  return saveWithRev(KEYS.period, KEYS.periodRev, baseRev, rows, sb);
}

// ---------------------------------------------------------------------------
// Inventory: every stock row, receipt and issue is its own row so two officers
// never overwrite each other's document. Stock quantity changes use CAS and
// are rolled back if a later step fails.
// ---------------------------------------------------------------------------

export async function getInventoryDocs(sb?: unknown) {
  const [stock, receipts, issues] = await Promise.all([
    listByPrefix<StockRow>(STOCK_PREFIX, sb),
    listByPrefix<ReceiptRow>(RECEIPT_PREFIX, sb),
    listByPrefix<IssueRow>(ISSUE_PREFIX, sb),
  ]);
  return {
    stock: stock.map((x) => x.value),
    receipts: receipts.map((x) => x.value).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))),
    issues: issues.map((x) => x.value).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))),
  };
}

const stockKey = (id: string) => `${STOCK_PREFIX}${id}`;
const roundQty = (n: number) => Math.max(0, Math.round(Number(n) * 1000) / 1000);

async function setStockRow(row: StockRow, sb: unknown): Promise<MutOut> {
  return mutateJson<StockRow | null>(stockKey(row.id), null, sb, () => ({ next: row, out: { ok: true } }));
}

async function changeStockQty(id: string, delta: number, sb: unknown): Promise<{ ok: boolean; error?: string; before?: number; after?: number }> {
  const res = await mutateJson<StockRow | null>(stockKey(id), null, sb, (cur) => {
    if (!cur) return { out: { ok: false, error: "Stok barang tidak ditemukan." } };
    const before = Number(cur.qty ?? 0);
    const after = roundQty(before + delta);
    if (after < 0) return { out: { ok: false, error: `Stok ${cur.code} tidak cukup (sisa ${before}).` } };
    return { next: { ...cur, qty: after }, out: { ok: true, before, after } };
  });
  return {
    ok: res.ok,
    ...(res.error ? { error: res.error } : {}),
    ...(typeof res.before === "number" ? { before: res.before } : {}),
    ...(typeof res.after === "number" ? { after: res.after } : {}),
  };
}

/**
 * Next document number for a date. Uses an atomic counter row in app_settings
 * (compare-and-swap increment) so two officers saving at the same time never
 * get the same number. The first counter starts after the highest existing number.
 */
async function nextDocNo(prefix: string, listPrefix: string, date: string, sb: unknown): Promise<string | null> {
  const base = `${prefix}-${date.replaceAll("-", "")}-`;
  const rows = await listByPrefix<{ no?: string }>(listPrefix, sb);
  let max = 0;
  for (const r of rows) {
    const no = String(r.value.no ?? "");
    if (no.startsWith(base)) {
      const n = Number(no.slice(base.length));
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  const res = await mutateJson<{ n: number }>(`inv.seq.${base}`, { n: max }, sb, (cur) => {
    const n = Math.max(0, Number(cur?.n ?? 0)) + 1;
    return { next: { n }, out: { ok: true, count: n } };
  });
  if (!res.ok || typeof res.count !== "number") return null;
  return `${base}${String(res.count).padStart(3, "0")}`;
}

export type InventoryOp =
  | { op: "stock_upsert"; row: StockRow }
  | { op: "stock_delete"; id: string }
  | { op: "stock_copy"; from: string; to: string }
  | { op: "receipt_create"; doc: Omit<ReceiptRow, "no"> }
  | { op: "issue_create"; doc: Omit<IssueRow, "no"> };

export async function applyInventoryOp(op: InventoryOp, sb?: unknown): Promise<{ ok: boolean; error?: string; no?: string; count?: number }> {
  const db = clientOf(sb);
  if (op.op === "stock_upsert") {
    const row: StockRow = {
      id: op.row.id,
      code: op.row.code.trim(),
      name: op.row.name.trim(),
      unit: op.row.unit.trim(),
      building_code: op.row.building_code,
      qty: roundQty(op.row.qty),
      min_qty: roundQty(op.row.min_qty),
      batch: op.row.batch.trim(),
      expiry: op.row.expiry,
      note: op.row.note ?? "",
    };
    if (!row.id || !row.code || !row.name || !row.building_code) return { ok: false, error: "Lengkapi kode, nama barang, dan gedung." };
    const res = await setStockRow(row, sb);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? "Gagal menyimpan." };
  }
  if (op.op === "stock_delete") {
    const del = await db.from("app_settings").delete().eq("key", stockKey(op.id));
    return del.error ? { ok: false, error: "Gagal menghapus." } : { ok: true };
  }
  if (op.op === "stock_copy") {
    if (!op.from || !op.to || op.from === op.to) return { ok: false, error: "Pilih gedung asal dan gedung tujuan yang berbeda." };
    const rows = await listByPrefix<StockRow>(STOCK_PREFIX, sb);
    const targets = rows.map((x) => x.value).filter((x) => x.building_code === op.from);
    if (!targets.length) return { ok: false, error: "Gedung asal belum memiliki stok." };
    const taken = new Set(rows.map((x) => x.value).filter((x) => x.building_code === op.to).map((x) => `${x.code}::${x.batch}`));
    const copied = targets
      .filter((x) => !taken.has(`${x.code}::${x.batch}`))
      .map((x) => ({ ...x, id: newToken(), building_code: op.to }));
    if (!copied.length) return { ok: false, error: "Semua barang dari gedung asal sudah ada di gedung tujuan." };
    for (const row of copied) {
      const res = await setStockRow(row, sb);
      if (!res.ok) return { ok: false, error: "Gagal menyalin stok." };
    }
    return { ok: true, count: copied.length };
  }
  if (op.op === "receipt_create") {
    const doc = op.doc;
    const lines = doc.items.filter((l) => l.code.trim() && Number(l.qty) > 0).map((l) => ({ ...l, qty: roundQty(l.qty) }));
    if (!doc.id) return { ok: false, error: "Data pemasukan tidak lengkap." };
    if (!doc.building_code) return { ok: false, error: "Pilih gedung." };
    if (!doc.supplier.trim()) return { ok: false, error: "Isi nama pemasok." };
    if (!lines.length) return { ok: false, error: "Tambahkan minimal satu barang dengan jumlah lebih dari nol." };
    const no = await nextDocNo("PMS", RECEIPT_PREFIX, doc.date, sb);
    if (!no) return { ok: false, error: "Nomor pemasukan gagal dibuat. Coba lagi." };
    const receipt: ReceiptRow = { ...doc, no, items: lines };
    const ins = await db.from("app_settings").insert({ key: `${RECEIPT_PREFIX}${doc.id}`, value: JSON.stringify(receipt) });
    if (ins.error) {
      if (ins.error.code === "23505") return { ok: false, error: "Pemasukan ini sudah tersimpan." };
      return { ok: false, error: "Pemasukan gagal disimpan." };
    }
    const rollback: (() => Promise<unknown>)[] = [async () => db.from("app_settings").delete().eq("key", `${RECEIPT_PREFIX}${doc.id}`)];
    const existing = (await listByPrefix<StockRow>(STOCK_PREFIX, sb)).map((x) => x.value);
    for (const l of lines) {
      const hit = existing.find((s) => s.code === l.code && s.building_code === doc.building_code && (s.batch || "") === (l.batch || ""));
      if (hit) {
        const ch = await changeStockQty(hit.id, l.qty, sb);
        if (!ch.ok) {
          for (const fn of rollback.reverse()) await fn();
          return { ok: false, error: ch.error ?? "Stok gagal diperbarui." };
        }
        const prev = ch.before ?? 0;
        rollback.push(async () => changeStockQty(hit.id, prev - (ch.after ?? prev), sb));
        hit.qty = ch.after ?? hit.qty;
      } else {
        const row: StockRow = {
          id: newToken(), code: l.code, name: l.name, unit: l.unit, building_code: doc.building_code,
          qty: l.qty, min_qty: 0, batch: l.batch, expiry: l.expiry, note: "",
        };
        const res = await setStockRow(row, sb);
        if (!res.ok) {
          for (const fn of rollback.reverse()) await fn();
          return { ok: false, error: res.error ?? "Stok gagal diperbarui." };
        }
        existing.push(row);
        rollback.push(async () => db.from("app_settings").delete().eq("key", stockKey(row.id)));
      }
    }
    return { ok: true, no };
  }
  if (op.op === "issue_create") {
    const doc = op.doc;
    const lines = doc.items.filter((l) => (l.code.trim() || l.stock_id) && Number(l.qty) > 0).map((l) => ({ ...l, qty: roundQty(l.qty) }));
    if (!doc.id) return { ok: false, error: "Data pengambilan tidak lengkap." };
    if (!doc.building_code) return { ok: false, error: "Pilih gedung." };
    if (!doc.requester.trim()) return { ok: false, error: "Isi nama pemohon." };
    if (!lines.length) return { ok: false, error: "Tambahkan minimal satu barang dengan jumlah lebih dari nol." };
    const stock = (await listByPrefix<StockRow>(STOCK_PREFIX, sb)).map((x) => x.value);
    const plan: { line: (typeof lines)[number]; row: StockRow }[] = [];
    const simulated = new Map<string, number>();
    for (const l of lines) {
      const row = l.stock_id
        ? stock.find((s) => s.id === l.stock_id)
        : stock.find((s) => s.code === l.code && s.building_code === doc.building_code && (s.batch || "") === (l.batch || ""));
      if (!row) return { ok: false, error: `Stok ${l.code} tidak ditemukan di gedung ini.` };
      const left = simulated.get(row.id) ?? Number(row.qty ?? 0);
      if (left < l.qty) return { ok: false, error: `Stok ${l.code} tidak cukup (sisa ${left}).` };
      simulated.set(row.id, left - l.qty);
      plan.push({ line: l, row });
    }
    const no = await nextDocNo("PGL", ISSUE_PREFIX, doc.date, sb);
    if (!no) return { ok: false, error: "Nomor pengambilan gagal dibuat. Coba lagi." };
    const issue: IssueRow = {
      ...doc,
      no,
      items: plan.map(({ line, row }) => ({ ...line, code: row.code, name: line.name || row.name, unit: line.unit || row.unit, batch: row.batch, expiry: row.expiry })),
    };
    const rollback: (() => Promise<unknown>)[] = [];
    for (const { line, row } of plan) {
      const ch = await changeStockQty(row.id, -line.qty, sb);
      if (!ch.ok) {
        for (const fn of rollback.reverse()) await fn();
        return { ok: false, error: ch.error ?? "Stok gagal diperbarui." };
      }
      const applied = ch.before !== undefined && ch.after !== undefined ? ch.before - ch.after : line.qty;
      rollback.push(async () => changeStockQty(row.id, applied, sb));
    }
    rollback.push(async () => db.from("app_settings").delete().eq("key", `${ISSUE_PREFIX}${doc.id}`));
    const ins = await db.from("app_settings").insert({ key: `${ISSUE_PREFIX}${doc.id}`, value: JSON.stringify(issue) });
    if (ins.error) {
      for (const fn of rollback.reverse()) await fn();
      if (ins.error.code === "23505") return { ok: false, error: "Pengambilan ini sudah tersimpan." };
      return { ok: false, error: "Pengambilan gagal disimpan." };
    }
    return { ok: true, no };
  }
  return { ok: false, error: "Operasi tidak dikenal." };
}

// ---------------------------------------------------------------------------
// Maintenance before/after photos: one document per ticket, updated with CAS.
// ---------------------------------------------------------------------------

const photoKey = (ticketId: string) => `${PHOTO_PREFIX}${ticketId}`;
const normPhoto = (p: MaintPhoto | null | undefined): MaintPhoto => ({
  before: Array.isArray(p?.before) ? p!.before.filter((x) => typeof x === "string") : [],
  after: Array.isArray(p?.after) ? p!.after.filter((x) => typeof x === "string") : [],
});

export async function getMaintPhotos(sb?: unknown): Promise<Record<string, MaintPhoto>> {
  const rows = await listByPrefix<MaintPhoto>(PHOTO_PREFIX, sb);
  const out: Record<string, MaintPhoto> = {};
  for (const r of rows) out[r.key.slice(PHOTO_PREFIX.length)] = normPhoto(r.value);
  return out;
}

export async function saveMaintPhotoOp(
  ticketId: string,
  kind: "before" | "after",
  action: "add" | "remove",
  path: string,
  sb?: unknown,
): Promise<MutOut> {
  return mutateJson<MaintPhoto | null>(photoKey(ticketId), null, sb, (cur) => {
    const doc = normPhoto(cur);
    const list = doc[kind];
    if (action === "add") {
      if (list.includes(path)) return { out: { ok: true } };
      if (list.length >= 6) return { out: { ok: false, error: "Maksimal 6 foto." } };
      return { next: { ...doc, [kind]: [...list, path] }, out: { ok: true } };
    }
    const nextList = list.filter((x) => x !== path);
    if (nextList.length === list.length) return { out: { ok: true } };
    return { next: { ...doc, [kind]: nextList }, out: { ok: true } };
  });
}

export const STALE_DATA_ERROR = "Data sudah diubah petugas lain. Muat ulang halaman lalu simpan kembali.";

/** Columns compared so a save is rejected when another officer changed the reservation first. */
export const RESERVATION_LOCK_COLS = [
  "kind", "category", "guest_name", "pic_name", "id_type", "id_number", "address",
  "phone", "phone2", "letter_no", "pax_count", "notes", "subtotal", "discount", "total", "paid", "status",
] as const;

/** Replaces a saved reservation and all of its unit lines (server-side, permission checked by caller). */
export async function replaceReservation(
  id: string,
  guest: Record<string, unknown>,
  items: Record<string, unknown>[],
  base: Record<string, unknown> | undefined,
  sb?: unknown,
): Promise<{ ok: boolean; error?: string }> {
  const db = clientOf(sb);
  let q = db.from("reservations").update(guest as never).eq("id", id);
  // Compare-and-swap: the update only matches while every locked column still holds the value the officer loaded.
  const locked = !!base && RESERVATION_LOCK_COLS.every((c) => c in base);
  if (locked) {
    for (const c of RESERVATION_LOCK_COLS) {
      const v = base![c];
      q = v === null || v === undefined ? q.is(c, null) : q.eq(c, v);
    }
  }
  const { data: upd, error } = await q.select("id");
  if (error) return { ok: false, error: "Reservasi gagal diperbarui." };
  if ((upd ?? []).length === 0) {
    const { data: existing } = await db.from("reservations").select("id").eq("id", id).maybeSingle();
    return { ok: false, error: existing ? STALE_DATA_ERROR : "Reservasi tidak ditemukan." };
  }
  // Add the new lines first, then remove the old ones, so the database can keep prices already agreed for a unit.
  const { data: oldItems } = await db.from("reservation_items").select("id").eq("reservation_id", id);
  const oldIds = ((oldItems ?? []) as { id: string }[]).map((x) => x.id);
  const lines = items.map((x) => ({ ...x, reservation_id: id }));
  const ins = await db.from("reservation_items").insert(lines as never).select("id");
  if (ins.error) return { ok: false, error: "Rincian unit gagal disimpan. Rincian lama dipertahankan." };
  if (oldIds.length) {
    const del = await db.from("reservation_items").delete().in("id", oldIds);
    if (del.error) {
      const newIds = ((ins.data ?? []) as { id: string }[]).map((x) => x.id);
      const undo = newIds.length ? await db.from("reservation_items").delete().in("id", newIds) : { error: null };
      if (undo.error) return { ok: false, error: "Rincian unit lama gagal diganti. Periksa reservasi." };
      return { ok: false, error: "Rincian unit lama gagal diganti. Rincian lama dipertahankan." };
    }
  }
  return { ok: true };
}
