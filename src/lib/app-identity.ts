// Identitas aplikasi yang dapat diatur dari Pengaturan Sistem.
export type AppIdentity = {
  name: string;
  title: string;
  subtitle: string;
  ministry: string;
  footer: string;
};

export const DEFAULT_IDENTITY: AppIdentity = {
  name: "SI - MAS",
  title: "SI - MAS (Sistem Informasi Manajemen Asrama Haji Jakarta)",
  subtitle: "Sistem Informasi Manajemen Asrama Haji Jakarta",
  ministry: "Kementerian Haji dan Umrah RI",
  footer: "Hak Cipta © 2026 Kementerian Haji dan Umrah Republik Indonesia",
};

export const IDENTITY_KEYS: Record<keyof AppIdentity, string> = {
  name: "app.name",
  title: "app.title",
  subtitle: "app.subtitle",
  ministry: "app.ministry",
  footer: "app.footer",
};

/** Nilai bawaan per kunci pengaturan, dipakai untuk mengisi formulir. */
export const IDENTITY_SETTING_DEFAULTS: Record<string, string> = Object.fromEntries(
  (Object.keys(IDENTITY_KEYS) as (keyof AppIdentity)[]).map((k) => [IDENTITY_KEYS[k], DEFAULT_IDENTITY[k]]),
);

const pick = (v: unknown, fallback: string) => {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s : fallback;
};

/** Menyusun identitas dari peta kunci pengaturan; nilai kosong memakai bawaan. */
export function identityFromMap(map: Record<string, string | undefined>): AppIdentity {
  return {
    name: pick(map[IDENTITY_KEYS.name], DEFAULT_IDENTITY.name),
    title: pick(map[IDENTITY_KEYS.title], DEFAULT_IDENTITY.title),
    subtitle: pick(map[IDENTITY_KEYS.subtitle], DEFAULT_IDENTITY.subtitle),
    ministry: pick(map[IDENTITY_KEYS.ministry], DEFAULT_IDENTITY.ministry),
    footer: pick(map[IDENTITY_KEYS.footer], DEFAULT_IDENTITY.footer),
  };
}
