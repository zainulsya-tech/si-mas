// Shared labels, formatters and reference lists for SIM Asrama Haji (client-safe).

export const APP_VERSION = "v2.0.0";

/** Accounts sign in with a username; auth stores it as a synthetic address that never receives mail. */
export function usernameToEmail(username: string): string {
  const clean = username
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "");
  return `${clean}@sim-asrama-haji.local`;
}

export const DEPT = {
  PIMPINAN: "Pimpinan & Tata Usaha",
  ZONA: "Operasional Zona & Gedung",
  PELAYANAN: "Pelayanan & Resepsionis",
  KEUANGAN: "Keuangan & Perbendaharaan",
  QC: "Pengawasan Mutu (QC)",
  TEKNIK: "Pemeliharaan & Teknisi",
} as const;

export const ROLES = {
  SUPER_ADMIN: { label: "Super Admin", group: "Pimpinan & Sistem", dept: DEPT.PIMPINAN },
  ADMIN: { label: "Admin Sistem", group: "Pimpinan & Sistem", dept: DEPT.PIMPINAN },
  MANAGER_ZONA: { label: "Manager Zona", group: "Pimpinan Zona & Koordinator", dept: DEPT.ZONA },
  ASISTEN_MANAGER: {
    label: "Asisten Manager (Gedung)",
    group: "Pimpinan Zona & Koordinator",
    dept: DEPT.ZONA,
  },
  KOORD_RESEPSIONIS: {
    label: "Koordinator Resepsionis",
    group: "Pimpinan Zona & Koordinator",
    dept: DEPT.PELAYANAN,
  },
  KOORD_KEUANGAN: {
    label: "Koordinator Keuangan",
    group: "Pimpinan Zona & Koordinator",
    dept: DEPT.KEUANGAN,
  },
  KOORD_QC: { label: "Koordinator QC", group: "Pimpinan Zona & Koordinator", dept: DEPT.QC },
  KOORD_TEKNISI: {
    label: "Koordinator Teknisi",
    group: "Pimpinan Zona & Koordinator",
    dept: DEPT.TEKNIK,
  },
  RESEPSIONIS: {
    label: "Resepsionis (Front Office)",
    group: "Staf Pelayanan & Operasional",
    dept: DEPT.PELAYANAN,
  },
  BENDAHARA: {
    label: "Bendahara / Kasir",
    group: "Staf Pelayanan & Operasional",
    dept: DEPT.KEUANGAN,
  },
  STAFF_KEUANGAN: {
    label: "Staff Keuangan",
    group: "Staf Pelayanan & Operasional",
    dept: DEPT.KEUANGAN,
  },
  QC: { label: "Kendali Mutu (QC)", group: "Staf Pelayanan & Operasional", dept: DEPT.QC },
  TEKNISI: { label: "Teknisi & Sarpras", group: "Staf Pelayanan & Operasional", dept: DEPT.TEKNIK },
  PETUGAS_GEDUNG: {
    label: "Petugas Gedung",
    group: "Staf Pelayanan & Operasional",
    dept: DEPT.ZONA,
  },
} as const;
export type RoleKey = keyof typeof ROLES;
export const ROLE_KEYS = Object.keys(ROLES) as RoleKey[];
export type RoleOption = { value: string; label: string };
export const DEFAULT_ROLE_LIST: RoleOption[] = ROLE_KEYS.map((k) => ({
  value: k,
  label: ROLES[k].label,
}));
/** Label peran dari daftar master; peran bawaan dipakai bila daftar tidak diberikan. */
export const roleLabel = (r: string | null | undefined, list?: RoleOption[]) => {
  if (!r) return "-";
  const hit = list?.find((x) => x.value === r);
  if (hit) return hit.label;
  return r in ROLES ? ROLES[r as RoleKey].label : r;
};
/** Izin bawaan peran; peran kustom tidak punya izin bawaan. */
export const defaultPermsOf = (r: string): string[] =>
  (DEFAULT_PERMS as Record<string, string[]>)[r] ?? [];

export const PERM_GROUPS: { key: string; label: string; perms: [string, string][] }[] = [
  { key: "dashboard", label: "Dasbor", perms: [["dashboard.view", "Lihat"]] },
  {
    key: "reservation",
    label: "Reservasi",
    perms: [
      ["reservation.view", "Lihat"],
      ["reservation.create", "Buat"],
      ["reservation.update", "Ubah"],
      ["reservation.cancel", "Batalkan"],
      ["reservation.delete", "Hapus permanen"],
      ["reservation.export", "Ekspor"],
      ["reservation.checkin", "Check-in"],
      ["reservation.checkout", "Check-out"],
      ["checkout.override", "Loloskan meski ada piutang"],
    ],
  },
  {
    key: "clearance",
    label: "Pemeriksaan Check-out",
    perms: [
      ["clearance.request", "Minta cek"],
      ["clearance.inspect", "Periksa unit"],
      ["clearance.fine", "Tetapkan denda"],
    ],
  },
  {
    key: "payment",
    label: "Pembayaran & Kwitansi",
    perms: [
      ["payment.create", "Buat"],
      ["payment.void", "Batalkan (void)"],
      ["payment.export", "Ekspor"],
    ],
  },
  {
    key: "ledger",
    label: "Buku Besar Keuangan",
    perms: [
      ["ledger.view", "Lihat"],
      ["report.finance", "Laporan keuangan"],
    ],
  },
  {
    key: "master",
    label: "Data Master",
    perms: [
      ["master.view", "Lihat"],
      ["master.edit", "Buat / Ubah"],
      ["master.delete", "Hapus"],
    ],
  },
  {
    key: "hk",
    label: "Kebersihan Kamar",
    perms: [
      ["hk.view", "Lihat"],
      ["hk.clean", "Kerjakan"],
    ],
  },
  { key: "qc", label: "Kendali Mutu (QC)", perms: [["qc.inspect", "Periksa"]] },
  {
    key: "maint",
    label: "Pemeliharaan",
    perms: [
      ["maint.view", "Lihat"],
      ["maint.report", "Buat (lapor)"],
      ["maint.assign", "Tugaskan / Tolak"],
      ["maint.work", "Kerjakan"],
    ],
  },
  {
    key: "inventory",
    label: "Inventaris",
    perms: [
      ["inventory.view", "Lihat"],
      ["inventory.edit", "Buat / Ubah"],
      ["inventory.delete", "Hapus"],
    ],
  },
  { key: "notes", label: "Agenda & Catatan", perms: [["news.manage", "Kelola Pengumuman"]] },
  {
    key: "report",
    label: "Laporan Operasional",
    perms: [
      ["report.ops", "Lihat"],
      ["report.export", "Ekspor"],
    ],
  },
  {
    key: "users",
    label: "Pengguna",
    perms: [
      ["users.view", "Lihat"],
      ["users.manage", "Buat / Ubah / Hapus"],
    ],
  },
  {
    key: "system",
    label: "Sistem & Keamanan",
    perms: [
      ["settings.manage", "Pengaturan"],
      ["audit.view", "Jejak audit"],
      ["sessions.manage", "Sesi aktif"],
      ["rbac.manage", "Ubah matriks izin"],
    ],
  },
  { key: "chat", label: "Pesan Internal", perms: [["chat.use", "Gunakan"]] },
];
export const ALL_PERMS = PERM_GROUPS.flatMap((g) => g.perms.map((p) => p[0]));
/** Only Super Admin may ever hold these. */
export const LOCKED_PERMS = ["reservation.delete", "rbac.manage"];

const P = (prefixes: string[], extra: string[] = []) => [
  ...ALL_PERMS.filter((p) => prefixes.some((x) => p.startsWith(x))),
  ...extra,
];
const BASE = ["dashboard.view", "chat.use", "reservation.view", "master.view"];
/** Default permission matrix; the Matriks Hak Akses page stores overrides on top of it. */
export const DEFAULT_PERMS: Record<RoleKey, string[]> = {
  SUPER_ADMIN: ALL_PERMS,
  ADMIN: ALL_PERMS.filter((p) => !LOCKED_PERMS.includes(p)),
  MANAGER_ZONA: [
    ...BASE,
    ...P(["hk.", "qc.", "maint.", "inventory.view", "report.", "clearance."]),
    "reservation.export",
    "news.manage",
  ],
  ASISTEN_MANAGER: [...BASE, ...P(["hk.", "maint.", "inventory.view", "clearance."]), "report.ops"],
  KOORD_RESEPSIONIS: [
    ...BASE,
    "reservation.create",
    "reservation.update",
    "reservation.cancel",
    "reservation.export",
    "reservation.checkin",
    "reservation.checkout",
    "clearance.request",
    "maint.report",
    "report.ops",
    "news.manage",
  ],
  KOORD_KEUANGAN: [...BASE, ...P(["payment.", "ledger.", "report."]), "checkout.override"],
  KOORD_QC: [...BASE, ...P(["qc.", "hk.view", "clearance."]), "maint.view", "report.ops"],
  KOORD_TEKNISI: [...BASE, ...P(["maint.", "inventory."]), "report.ops"],
  RESEPSIONIS: [
    ...BASE,
    "reservation.create",
    "reservation.update",
    "reservation.cancel",
    "reservation.checkin",
    "reservation.checkout",
    "clearance.request",
    "maint.report",
  ],
  BENDAHARA: [...BASE, "payment.create", "payment.export", "ledger.view", "report.finance"],
  STAFF_KEUANGAN: [...BASE, "payment.export", "ledger.view", "report.finance"],
  QC: [...BASE, "qc.inspect", "hk.view", "clearance.inspect", "maint.view"],
  TEKNISI: [...BASE, "maint.view", "maint.work", "maint.report", "inventory.view"],
  PETUGAS_GEDUNG: [...BASE, "hk.view", "hk.clean", "maint.view", "maint.report"],
};

export const ROOM_STATUS: Record<string, string> = {
  READY: "Siap Huni",
  DIRTY: "Menunggu Bersih",
  CLEANING: "Sedang Dibersihkan",
  WAITING_QC: "Menunggu QC",
  MAINTENANCE: "Perlu Perbaikan",
  CLOSED: "Ditutup",
};
export const FACILITY_STATUS: Record<string, string> = {
  READY: "Siap Pakai",
  DIRTY: "Menunggu Dibersihkan",
  CLEANING: "Sedang Dibersihkan",
  MAINTENANCE: "Perbaikan",
  CLOSED: "Ditutup",
};
/** Status fasilitas yang tidak boleh dipesan. */
export const FACILITY_BLOCKED = ["MAINTENANCE", "CLOSED"];
/** Status kamar yang tidak boleh dipilih untuk reservasi baru atau check-in. */
export const ROOM_BLOCKED = ["MAINTENANCE", "CLOSED"];
/** Unit hanya dapat dipilih untuk reservasi bila statusnya READY (Siap Huni / Siap Pakai). */
export function unitReady(status: string | null | undefined): boolean {
  return String(status ?? "READY") === "READY";
}
/** Apakah unit (kamar atau fasilitas) sedang diperbaiki atau ditutup. */
export function unitBlocked(tab: string, status: string | null | undefined): boolean {
  const list = tab === "KAMAR" ? ROOM_BLOCKED : FACILITY_BLOCKED;
  return list.includes(String(status ?? "READY"));
}
/** Status fasilitas setelah tiket pemeliharaan berubah. */
export function facilityStatusOnTicket(ticketStatus: string): string {
  return ticketStatus === "RESOLVED" ? "DIRTY" : ticketStatus === "DITOLAK" ? "READY" : "MAINTENANCE";
}
/** Status kamar setelah tiket pemeliharaan berubah; null berarti status tidak diubah. */
export function roomStatusOnTicket(ticketStatus: string): string | null {
  return ticketStatus === "RESOLVED" ? "DIRTY" : null;
}
export const RES_STATUS: Record<string, string> = {
  BOOKING: "Dipesan",
  CHECKIN: "Menginap / Berlangsung",
  CHECKOUT: "Selesai",
  BATAL: "Dibatalkan",
};
export const CATEGORY: Record<string, string> = {
  JEMAAH: "Jemaah Haji / Umrah",
  INSTANSI: "Instansi / Lembaga",
  UMUM: "Tamu Umum",
};
export const MAINT_STATUS: Record<string, string> = {
  PENDING: "Menunggu",
  IN_PROGRESS: "Sedang Dikerjakan",
  MENUNGGU_QC: "Menunggu Cek QC",
  RESOLVED: "Selesai",
  DITOLAK: "Ditolak",
};
export const MAINT_CATEGORY: Record<string, string> = {
  LISTRIK: "Listrik",
  AIR: "Air & Sanitasi",
  AC: "AC / Pendingin",
  FURNITUR: "Furnitur",
  BANGUNAN: "Bangunan",
  KEBERSIHAN: "Kebersihan",
  LAINNYA: "Lainnya",
};
export const SEVERITY: Record<string, string> = { RINGAN: "Ringan", SEDANG: "Sedang", BERAT: "Berat" };
export const PAY_METHOD: Record<string, string> = {
  TUNAI: "Tunai",
  TRANSFER: "Transfer Bank",
  QRIS: "QRIS",
  PNBP: "Setoran PNBP / SIMPONI",
  KODE_BILLING: "Kode Billing",
  VIRTUAL_ACCOUNT: "Virtual Account",
};
export const CLEARANCE_STATUS: Record<string, string> = {
  MENUNGGU_CEK: "Menunggu Pemeriksaan",
  LOLOS: "Lengkap — Lolos",
  TEMUAN: "Ada Temuan (Rusak/Hilang)",
  DENDA_DITETAPKAN: "Denda Ditetapkan",
  DIBEBASKAN: "Temuan Dibebaskan",
};
export const BUILDING_KIND: Record<string, string> = {
  PENGINAPAN: "Penginapan",
  PERTEMUAN: "Ruang Pertemuan / Aula",
  MANASIK: "Lapangan Manasik",
  MASJID: "Masjid",
  KANTOR: "Perkantoran",
};
export const FACILITY_KIND: Record<string, string> = {
  SERBAGUNA: "Gedung Serbaguna",
  AULA: "Aula",
  RUANG_RAPAT: "Ruang Rapat",
  MANASIK: "Lapangan Manasik",
  MASJID: "Masjid",
};
export const ROOM_TYPES = ["Standard", "VIP", "Suite", "Ekonomi", "Standar", "Superior"];
export const BED_TYPES = [
  "Double Bed",
  "2 Single Bed",
  "3 Single Bed",
  "4 Single Bed",
  "6 Single Bed",
  "8 Single Bed",
];
export const ID_TYPES = ["KTP", "SIM", "Paspor", "Kartu Pegawai"];
export const USER_TYPES: Record<string, string> = { LOCAL: "Local", AD: "Active Directory (AD)" };
export const RES_TABS = [
  { key: "KAMAR", label: "Kamar" },
  { key: "SERBAGUNA", label: "Serbaguna" },
  { key: "AULA", label: "Aula" },
  { key: "RUANG_RAPAT", label: "Ruang Rapat" },
  { key: "MANASIK", label: "Manasik" },
  { key: "MASJID", label: "Masjid" },
] as const;
export type ResTab = (typeof RES_TABS)[number]["key"];

export const opts = (m: Record<string, string>) =>
  Object.entries(m).map(([value, label]) => ({ value, label }));
export const listOpts = (l: readonly string[]) => l.map((v) => ({ value: v, label: v }));

export const rupiah = (n: number | null | undefined) =>
  "Rp " + Math.round(Number(n ?? 0)).toLocaleString("id-ID");
export const num = (n: number | null | undefined) => Number(n ?? 0).toLocaleString("id-ID");

/** Today's date (YYYY-MM-DD) in Jakarta time. */
export function todayWIB(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}
export function fmtDate(
  iso: string | null | undefined,
  o: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", year: "numeric" },
): string {
  if (!iso) return "-";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00+07:00` : iso);
  return new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", ...o }).format(d);
}
export const fmtDateTime = (iso: string | null | undefined) =>
  fmtDate(iso, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
/** Tanggal dan jam WIB, contoh: 22 Des 2026, 11.19 WIB. */
export const fmtDateTimeWIB = (iso: string | null | undefined) => `${fmtDateTime(iso)} WIB`;
/** Tanggal panjang, contoh: 22 Desember 2026. */
export const fmtDateLong = (iso: string | null | undefined) =>
  fmtDate(iso, { day: "numeric", month: "long", year: "numeric" });
/** Tanggal kalender WIB (YYYY-MM-DD) dari sebuah timestamp. */
export function isoDateWIB(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(iso));
}
/** Nomor dokumen resmi, contoh: BA/KHU-UPTAHJ/20261222. */
export function officialDocNo(prefix: string, date = todayWIB()): string {
  return `${prefix}/KHU-UPTAHJ/${date.replaceAll("-", "")}`;
}
/** Nomor invoice reservasi, contoh: INV/KHU-UPTAHJ/2026/12/0002. */
export function invoiceNo(code: string, date: string | null | undefined): string {
  const d = (date ?? todayWIB()).slice(0, 10);
  const digits = String(code ?? "").match(/(\d+)\s*$/)?.[1] ?? "";
  const seq = digits.padStart(4, "0").slice(-4) || "0001";
  return `INV/KHU-UPTAHJ/${d.slice(0, 4)}/${d.slice(5, 7)}/${seq}`;
}
const TERBILANG_SATUAN = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];
function angkaTerbilang(n: number): string {
  if (n < 12) return TERBILANG_SATUAN[n] ?? "";
  if (n < 20) return `${angkaTerbilang(n - 10)} belas`;
  if (n < 100) return `${angkaTerbilang(Math.floor(n / 10))} puluh ${angkaTerbilang(n % 10)}`.trim();
  if (n < 200) return `seratus ${angkaTerbilang(n - 100)}`.trim();
  if (n < 1000) return `${angkaTerbilang(Math.floor(n / 100))} ratus ${angkaTerbilang(n % 100)}`.trim();
  if (n < 2000) return `seribu ${angkaTerbilang(n - 1000)}`.trim();
  if (n < 1_000_000) return `${angkaTerbilang(Math.floor(n / 1000))} ribu ${angkaTerbilang(n % 1000)}`.trim();
  if (n < 1_000_000_000) return `${angkaTerbilang(Math.floor(n / 1_000_000))} juta ${angkaTerbilang(n % 1_000_000)}`.trim();
  if (n < 1_000_000_000_000) return `${angkaTerbilang(Math.floor(n / 1_000_000_000))} miliar ${angkaTerbilang(n % 1_000_000_000)}`.trim();
  return `${angkaTerbilang(Math.floor(n / 1_000_000_000_000))} triliun ${angkaTerbilang(n % 1_000_000_000_000)}`.trim();
}
/** Angka dalam kata, contoh: 55000 -> "Lima puluh lima ribu rupiah". */
export function terbilang(n: number | null | undefined): string {
  const v = Math.round(Number(n ?? 0));
  if (!Number.isFinite(v) || v === 0) return "Nol rupiah";
  const words = `${v < 0 ? "minus " : ""}${angkaTerbilang(Math.abs(v)).replace(/\s+/g, " ").trim()}`;
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} rupiah`;
}
export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function diffDays(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

/**
 * Billing rules for one reservation line.
 * Rooms are charged per night (minimum 1); other facilities per day, both dates included.
 */
export function unitsFor(tab: string, start: string, end: string): number {
  const d = diffDays(start, end);
  return tab === "KAMAR" ? Math.max(1, d) : Math.max(1, d + 1);
}
/** Whether an existing booking [bStart,bEnd] blocks a requested stay on the same unit. */
export function overlaps(tab: string, start: string, end: string, bStart: string, bEnd: string) {
  // A room frees up on its check-out day; a hall is taken on every day of its booking.
  return tab === "KAMAR" ? start < bEnd && end > bStart : start <= bEnd && end >= bStart;
}
/** Whether a booking line occupies its unit on a given day. */
export function occupiesOn(tab: string, day: string, bStart: string, bEnd: string) {
  return tab === "KAMAR"
    ? bStart <= day && (day < bEnd || bStart === bEnd)
    : bStart <= day && day <= bEnd;
}
/** Kode tarif kamar (kategori UMUM) yang cocok dengan tipe kamar dan tipe tempat tidur master. */
export function roomRateCode(
  room: { room_type?: unknown; bed_type?: unknown } | undefined,
  rates: { code?: unknown; room_type?: unknown; bed_type?: unknown; category?: unknown }[],
): string {
  if (!room) return "";
  const hit = rates.find((r) => r.category === "UMUM" && r.room_type === room.room_type && r.bed_type === room.bed_type);
  return hit ? String(hit.code ?? "") : "";
}
/** Satu baris kamar untuk menghitung kapasitas tempat tidur. */
export type BedLine = { room_id?: string | null | undefined; capacity: number; start_date: string; end_date: string };

/**
 * Kapasitas tempat tidur per malam dari kamar yang dipilih.
 * Kamar yang sama dihitung satu kali pada malam yang sama. Nilai yang dipakai
 * ialah malam dengan tempat tidur paling sedikit, sebab peserta perlu tidur
 * setiap malam selama rentang reservasi.
 */
export function bedCapacity(pax: number, rooms: BedLine[]) {
  const lines = new Map<string, { id: string; capacity: number; start: string; end: string }>();
  rooms.forEach((r, i) => {
    const start = String(r.start_date ?? "");
    const endRaw = String(r.end_date ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(endRaw)) return;
    const end = endRaw > start ? endRaw : addDays(start, 1);
    const id = r.room_id ?? `baris-${i}`;
    lines.set(`${id}|${start}|${end}`, { id, capacity: Math.max(0, Number(r.capacity) || 0), start, end });
  });
  const list = [...lines.values()];
  const roomCount = new Set(list.map((x) => x.id)).size;
  if (!list.length) return { rooms: 0, beds: 0, diff: Math.max(0, Number(pax) || 0) };
  const first = list.map((x) => x.start).sort()[0] ?? "";
  const last = list.map((x) => x.end).sort().at(-1) ?? "";
  let beds = Infinity;
  for (let day = first; day < last; day = addDays(day, 1)) {
    const night = new Map<string, number>();
    for (const x of list) if (x.start <= day && day < x.end) night.set(x.id, x.capacity);
    beds = Math.min(beds, [...night.values()].reduce((s, v) => s + v, 0));
  }
  const total = Number.isFinite(beds) ? beds : 0;
  return { rooms: roomCount, beds: total, diff: (Number(pax) || 0) - total };
}
export function grandTotal(subtotal: number, discount: number): number {
  return Math.max(0, subtotal - Math.max(0, discount));
}

/** Head tags for a signed-in screen. Judul tab memakai identitas aplikasi saja. */
export function pageHead(title: string, description: string) {
  const full = "SI - MAS (Sistem Informasi Manajemen Asrama Haji Jakarta)";
  return {
    meta: [
      { title: full },
      { name: "description", content: description },
      { property: "og:title", content: full },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  };
}
