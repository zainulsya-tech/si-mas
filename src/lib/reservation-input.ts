import { z } from "zod";

const text = (max: number) => z.string().trim().max(max).nullish();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * Guest fields an officer may edit. Money and state columns (paid, subtotal, total, status, code)
 * are not listed, so they are dropped from the request and stay under database control.
 */
export const reservationGuestSchema = z.object({
  kind: z.string().trim().min(1).max(40),
  category: z.string().trim().min(1).max(60),
  guest_name: z.string().trim().min(1).max(200),
  pic_name: text(200),
  id_type: text(60),
  id_number: text(80),
  address: text(500),
  phone: z.string().trim().min(1).max(40),
  phone2: text(40),
  letter_no: text(120),
  pax_count: z.number().int().min(1).max(100_000),
  notes: text(2000),
  discount: z.number().min(0).max(1_000_000_000_000),
});

/** One unit line. The database recalculates nights, price and total from the master tariff. */
export const reservationLineSchema = z
  .object({
    tab: z.enum(["KAMAR", "SERBAGUNA", "AULA", "RUANG_RAPAT", "MANASIK", "MASJID"]),
    start_date: day,
    end_date: day,
    nights: z.number().int().min(1).max(3660),
    service_code: text(80),
    service_name: text(200),
    price: z.number().min(0).max(1_000_000_000_000),
    total: z.number().min(0).max(1_000_000_000_000_000),
    building_code: text(40),
    unit_code: text(80),
    room_id: z.string().uuid().nullish(),
    facility_id: z.string().uuid().nullish(),
    transit: z.boolean().default(false),
  })
  .refine((x) => !!x.room_id !== !!x.facility_id, { message: "Baris harus menunjuk satu kamar atau satu fasilitas." })
  .refine((x) => x.end_date >= x.start_date, { message: "Rentang tanggal tidak valid." });

/**
 * Returns the refusal message when an edit lowers the bill (bigger discount, or fewer
 * participants on a reservation with per-person manasik lines); such edits need checkout.override.
 */
export function billReductionError(
  prev: { discount: number; pax_count: number },
  next: { discount: number; pax_count: number },
  hasManasik: boolean,
): string | null {
  if (next.discount > prev.discount) return "Potongan hanya dapat diberikan oleh petugas yang berwenang.";
  if (hasManasik && next.pax_count < prev.pax_count) return "Jumlah peserta manasik hanya dapat dikurangi oleh petugas yang berwenang.";
  return null;
}
