// Tarif khusus per fasilitas (disimpan di app_settings): durasi 8/12 jam untuk ruang pertemuan,
// dan tarif dewasa/anak untuk lapangan manasik. Tarif dasar tetap di kolom facilities.rate.
export type FacilityRateExtra = {
  rate_8: number | null;
  rate_12: number | null;
  rate_adult: number | null;
  rate_child: number | null;
};
export type FacilityRates = Record<string, FacilityRateExtra>;

export const MEETING_KINDS = ["SERBAGUNA", "AULA", "RUANG_RAPAT"] as const;
export const isMeetingKind = (kind: string) => (MEETING_KINDS as readonly string[]).includes(kind);

export const EMPTY_FACILITY_RATE: FacilityRateExtra = { rate_8: null, rate_12: null, rate_adult: null, rate_child: null };

const clean = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export const normalizeFacilityRates = (raw: unknown): FacilityRates => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: FacilityRates = {};
  for (const [code, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!code.trim() || !value || typeof value !== "object") continue;
    const v = value as Record<string, unknown>;
    out[code] = {
      rate_8: clean(v["rate_8"]),
      rate_12: clean(v["rate_12"]),
      rate_adult: clean(v["rate_adult"]),
      rate_child: clean(v["rate_child"]),
    };
  }
  return out;
};

export const facilityRateOf = (rates: FacilityRates, code: string): FacilityRateExtra => rates[code] ?? EMPTY_FACILITY_RATE;

export const MANASIK_CATEGORIES = [
  { value: "DEWASA", label: "Dewasa / Umum" },
  { value: "ANAK", label: "Anak-anak / Pelajar / Mahasiswa" },
] as const;
export type ManasikCategory = (typeof MANASIK_CATEGORIES)[number]["value"];
export const manasikLabel = (c: ManasikCategory) => (c === "ANAK" ? "Anak/Pelajar" : "Dewasa/Umum");
