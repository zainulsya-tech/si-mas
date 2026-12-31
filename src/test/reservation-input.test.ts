import { describe, expect, it } from "vitest";
import { billReductionError, reservationGuestSchema, reservationLineSchema } from "@/lib/reservation-input";

const guest = { kind: "PERORANGAN", category: "UMUM", guest_name: "Budi", phone: "0811", pax_count: 1, discount: 0 };
const line = { tab: "KAMAR", start_date: "2026-12-23", end_date: "2026-12-25", nights: 2, price: 300000, total: 600000, room_id: "7b0f0c56-3a0e-4a53-9d53-0d6f6b1c2a11" };

describe("Masukan ubah reservasi", () => {
  it("membuang jumlah dibayar, total, dan status kiriman petugas", () => {
    const out = reservationGuestSchema.parse({ ...guest, paid: 999999, total: 0, subtotal: 0, status: "CHECKOUT", code: "X" }) as Record<string, unknown>;
    expect(out).not.toHaveProperty("paid");
    expect(out).not.toHaveProperty("total");
    expect(out).not.toHaveProperty("subtotal");
    expect(out).not.toHaveProperty("status");
    expect(out).not.toHaveProperty("code");
    expect(out["guest_name"]).toBe("Budi");
  });
  it("menolak potongan negatif", () => {
    expect(reservationGuestSchema.safeParse({ ...guest, discount: -1 }).success).toBe(false);
  });
  it("menolak baris tanpa kamar atau fasilitas", () => {
    expect(reservationLineSchema.safeParse({ ...line, room_id: undefined }).success).toBe(false);
    expect(reservationLineSchema.safeParse(line).success).toBe(true);
  });
  it("menaikkan potongan memerlukan izin khusus, menurunkannya tidak", () => {
    expect(billReductionError({ discount: 0, pax_count: 10 }, { discount: 50000, pax_count: 10 }, false)).not.toBeNull();
    expect(billReductionError({ discount: 50000, pax_count: 10 }, { discount: 0, pax_count: 10 }, false)).toBeNull();
    expect(billReductionError({ discount: 50000, pax_count: 10 }, { discount: 50000, pax_count: 10 }, true)).toBeNull();
  });
  it("mengurangi peserta manasik memerlukan izin khusus", () => {
    expect(billReductionError({ discount: 0, pax_count: 40 }, { discount: 0, pax_count: 10 }, true)).not.toBeNull();
    expect(billReductionError({ discount: 0, pax_count: 40 }, { discount: 0, pax_count: 10 }, false)).toBeNull();
    expect(billReductionError({ discount: 0, pax_count: 10 }, { discount: 0, pax_count: 40 }, true)).toBeNull();
  });
});
