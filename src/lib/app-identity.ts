// Identitas aplikasi yang dapat diatur dari Pengaturan Sistem.
export type AppIdentity = {
  name: string;
  title: string;
  subtitle: string;
  ministry: string;
  footer: string;
  sessionHours: number;
};

export const DEFAULT_SESSION_HOURS = 12;

export const DEFAULT_IDENTITY: AppIdentity = {
  name: "SI - MAS",
  title: "SI - MAS (Sistem Informasi Manajemen Asrama Haji Jakarta)",
  subtitle: "Sistem Informasi Manajemen Asrama Haji Jakarta",
  ministry: "Kementerian Haji dan Umrah RI",
  footer: "Hak Cipta © 2026 Kementerian Haji dan Umrah Republik Indonesia",
  sessionHours: DEFAULT_SESSION_HOURS,
};

export const IDENTITY_KEYS: Record<Exclude<keyof AppIdentity, "sessionHours">, string> = {
  name: "app.name",
  title: "app.title",
  subtitle: "app.subtitle",
  ministry: "app.ministry",
  footer: "app.footer",
};

export const SESSION_HOURS_KEY = "policy.session_hours";

/** Nilai bawaan per kunci pengaturan, dipakai untuk mengisi formulir. */
export const IDENTITY_SETTING_DEFAULTS: Record<string, string> = Object.fromEntries(
  (Object.keys(IDENTITY_KEYS) as (keyof typeof IDENTITY_KEYS)[]).map((k) => [IDENTITY_KEYS[k], DEFAULT_IDENTITY[k]]),
);

/** Pengaturan instansi, rekening, dan kebijakan yang dipakai di seluruh aplikasi. */
export const PUBLIC_SETTING_DEFAULTS: Record<string, string> = {
  "org.name": "ASRAMA HAJI JAKARTA",
  "org.ministry": "KEMENTERIAN HAJI DAN UMRAH REPUBLIK INDONESIA",
  "org.address": "Jl. Raya Pondok Gede, Pinang Ranti, Makasar, Jakarta Timur",
  "org.helpdesk": "0816243154",
  "org.hours": "Senin–Jumat, 08.00–16.00 WIB",
  "bank.name": "",
  "bank.account": "",
  "bank.holder": "",
  "policy.checkin": "14.00",
  "policy.checkout": "12.00",
  "policy.session_hours": String(DEFAULT_SESSION_HOURS),
};

export const PUBLIC_SETTING_KEYS = Object.keys(PUBLIC_SETTING_DEFAULTS);

const pick = (v: unknown, fallback: string) => {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s : fallback;
};

/** Batas sesi dalam jam: bilangan bulat 1–72, bawaan 12. */
export function sessionHoursFrom(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return DEFAULT_SESSION_HOURS;
  return Math.min(72, Math.round(n));
}

/** Menyusun identitas dari peta kunci pengaturan; nilai kosong memakai bawaan. */
export function identityFromMap(map: Record<string, string | undefined>): AppIdentity {
  return {
    name: pick(map[IDENTITY_KEYS.name], DEFAULT_IDENTITY.name),
    title: pick(map[IDENTITY_KEYS.title], DEFAULT_IDENTITY.title),
    subtitle: pick(map[IDENTITY_KEYS.subtitle], DEFAULT_IDENTITY.subtitle),
    ministry: pick(map[IDENTITY_KEYS.ministry], DEFAULT_IDENTITY.ministry),
    footer: pick(map[IDENTITY_KEYS.footer], DEFAULT_IDENTITY.footer),
    sessionHours: sessionHoursFrom(map[SESSION_HOURS_KEY] ?? DEFAULT_SESSION_HOURS),
  };
}
