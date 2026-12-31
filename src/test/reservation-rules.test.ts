import { describe, expect, it } from "vitest";
import { bedCapacity, grandTotal, occupiesOn, overlaps, roomRateCode, unitsFor } from "@/lib/sim";

describe("Aturan reservasi", () => {
  it("menghitung kamar per malam dan fasilitas per hari termasuk kedua tanggal", () => {
    expect(unitsFor("KAMAR", "2026-12-23", "2026-12-25")).toBe(2);
    expect(unitsFor("RUANG_RAPAT", "2026-12-23", "2026-12-25")).toBe(3);
    expect(unitsFor("KAMAR", "2026-12-23", "2026-12-23")).toBe(1);
  });
  it("membolehkan kamar dipakai tamu berikutnya pada hari check-out", () => {
    expect(overlaps("KAMAR", "2026-12-25", "2026-12-27", "2026-12-23", "2026-12-25")).toBe(false);
    expect(overlaps("KAMAR", "2026-12-24", "2026-12-27", "2026-12-23", "2026-12-25")).toBe(true);
  });
  it("menandai kamar terpakai sampai malam sebelum check-out", () => {
    expect(occupiesOn("KAMAR", "2026-12-24", "2026-12-23", "2026-12-25")).toBe(true);
    expect(occupiesOn("KAMAR", "2026-12-25", "2026-12-23", "2026-12-25")).toBe(false);
  });
  it("tidak membuat total negatif setelah potongan", () => {
    expect(grandTotal(500000, 100000)).toBe(400000);
    expect(grandTotal(500000, 600000)).toBe(0);
  });
  it("menghitung kapasitas tempat tidur kamar terpilih per malam", () => {
    const rooms = [
      { room_id: "a", capacity: 2, start_date: "2026-12-23", end_date: "2026-12-25" },
      { room_id: "b", capacity: 2, start_date: "2026-12-23", end_date: "2026-12-25" },
    ];
    expect(bedCapacity(4, rooms)).toEqual({ rooms: 2, beds: 4, diff: 0 });
    expect(bedCapacity(6, rooms).diff).toBe(2);
    expect(bedCapacity(3, rooms).diff).toBe(-1);
  });
  it("tidak menghitung kamar yang sama dua kali pada malam yang sama", () => {
    const rooms = [
      { room_id: "a", capacity: 3, start_date: "2026-12-23", end_date: "2026-12-25" },
      { room_id: "a", capacity: 3, start_date: "2026-12-23", end_date: "2026-12-25" },
    ];
    expect(bedCapacity(3, rooms)).toEqual({ rooms: 1, beds: 3, diff: 0 });
  });
  it("memakai malam dengan tempat tidur paling sedikit", () => {
    const rooms = [
      { room_id: "a", capacity: 3, start_date: "2026-12-23", end_date: "2026-12-25" },
      { room_id: "b", capacity: 2, start_date: "2026-12-25", end_date: "2026-12-27" },
    ];
    // Malam 23 dan 24 hanya kamar a (3), malam 25 dan 26 hanya kamar b (2).
    expect(bedCapacity(5, rooms)).toEqual({ rooms: 2, beds: 2, diff: 3 });
  });
  it("memakai kode tarif dari tipe kamar dan tipe tempat tidur master", () => {
    const rates = [
      { code: "TK-05", room_type: "Standar", bed_type: "4 Single Bed", category: "UMUM" },
      { code: "TK-06", room_type: "Standar", bed_type: "3 Single Bed", category: "UMUM" },
      { code: "TK-01", room_type: "Standar", bed_type: "3 Single Bed", category: "JEMAAH" },
    ];
    expect(roomRateCode({ room_type: "Standar", bed_type: "4 Single Bed" }, rates)).toBe("TK-05");
    expect(roomRateCode({ room_type: "Standar", bed_type: "3 Single Bed" }, rates)).toBe("TK-06");
    expect(roomRateCode({ room_type: "Superior", bed_type: "Double Bed" }, rates)).toBe("");
    expect(roomRateCode(undefined, rates)).toBe("");
  });
});
