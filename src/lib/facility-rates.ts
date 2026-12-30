// Tarif resmi per fasilitas: 8/12 jam untuk ruang pertemuan dan dewasa/anak untuk lapangan manasik.
// Nilai ini menjadi bawaan tetap. Petugas dengan hak akses master data tetap dapat mengubahnya.
export type FacilityRateExtra = {
  rate_8: number | null;
  rate_12: number | null;
  rate_adult: number | null;
  rate_child: number | null;
};
export type FacilityRates = Record<string, FacilityRateExtra>;

export const MEETING_KINDS = ["SERBAGUNA", "AULA", "RUANG_RAPAT"] as const;
export const isMeetingKind = (kind: string) => (MEETING_KINDS as readonly string[]).includes(kind);

const meeting = (rate8: number, rate12: number): FacilityRateExtra => ({ rate_8: rate8, rate_12: rate12, rate_adult: null, rate_child: null });
const manasik = (adult: number, child: number): FacilityRateExtra => ({ rate_8: null, rate_12: null, rate_adult: adult, rate_child: child });

/** Tarif resmi sesuai Lampiran PMA No. 13 Tahun 2023 (Zona A). */
export const DEFAULT_FACILITY_RATES: FacilityRates = {
  "SG-1": meeting(10_000_000, 16_875_000),
  "SG-2": meeting(15_000_000, 18_750_000),
  "SG-3": meeting(5_000_000, 9_000_000),
  "RR-SEK-L3": meeting(1_500_000, 1_950_000),
  "RR-SEK-L4": meeting(600_000, 780_000),
  "RR-SEK-L5": meeting(600_000, 780_000),
  "RR-SG2-L1-101": meeting(1_000_000, 1_300_000),
  "RR-SG2-L1-102": meeting(400_000, 520_000),
  "RR-SG2-L2": meeting(1_000_000, 1_300_000),
  "RR-D3-L3": meeting(500_000, 650_000),
  "RR-D1-L1": meeting(600_000, 780_000),
  "RR-D4-L3": meeting(600_000, 780_000),
  "RR-C": meeting(500_000, 650_000),
  "RR-E-L3": meeting(500_000, 650_000),
  "RR-E-L2": meeting(500_000, 650_000),
  "RR-GU-L1": meeting(500_000, 650_000),
  "MNS-1": manasik(10_000, 5_000),
};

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

/** Gabungkan tarif tersimpan dengan tarif resmi. Isian tersimpan yang terisi dipakai lebih dulu. */
export const mergeFacilityRates = (saved: FacilityRates): FacilityRates => {
  const out: FacilityRates = {};
  for (const [code, d] of Object.entries(DEFAULT_FACILITY_RATES)) {
    const s = saved[code];
    out[code] = {
      rate_8: s?.rate_8 ?? d.rate_8,
      rate_12: s?.rate_12 ?? d.rate_12,
      rate_adult: s?.rate_adult ?? d.rate_adult,
      rate_child: s?.rate_child ?? d.rate_child,
    };
  }
  for (const [code, s] of Object.entries(saved)) {
    if (!out[code]) out[code] = s;
  }
  return out;
};

export const facilityRateOf = (rates: FacilityRates, code: string): FacilityRateExtra => rates[code] ?? DEFAULT_FACILITY_RATES[code] ?? EMPTY_FACILITY_RATE;

export const MANASIK_CATEGORIES = [
  { value: "DEWASA", label: "Dewasa / Umum" },
  { value: "ANAK", label: "Anak-anak / Pelajar / Mahasiswa" },
] as const;
export type ManasikCategory = (typeof MANASIK_CATEGORIES)[number]["value"];
export const manasikLabel = (c: ManasikCategory) => (c === "ANAK" ? "Anak/Pelajar" : "Dewasa/Umum");
