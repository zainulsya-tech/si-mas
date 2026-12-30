import { describe, expect, it } from "vitest";
import { FACILITY_BLOCKED, ROOM_BLOCKED, facilityStatusOnTicket, roomStatusOnTicket, unitBlocked, unitReady } from "@/lib/sim";

describe("Status unit kamar dan fasilitas", () => {
  it("memblokir kamar dan fasilitas yang diperbaiki atau ditutup", () => {
    expect(ROOM_BLOCKED).toEqual(["MAINTENANCE", "CLOSED"]);
    expect(FACILITY_BLOCKED).toEqual(["MAINTENANCE", "CLOSED"]);
    expect(unitBlocked("KAMAR", "MAINTENANCE")).toBe(true);
    expect(unitBlocked("KAMAR", "CLOSED")).toBe(true);
    expect(unitBlocked("AULA", "MAINTENANCE")).toBe(true);
    expect(unitBlocked("SERBAGUNA", "CLOSED")).toBe(true);
  });

  it("mengizinkan kamar dan fasilitas yang siap atau menunggu dibersihkan", () => {
    expect(unitBlocked("KAMAR", "READY")).toBe(false);
    expect(unitBlocked("KAMAR", "DIRTY")).toBe(false);
    expect(unitBlocked("KAMAR", "WAITING_QC")).toBe(false);
    expect(unitBlocked("AULA", "READY")).toBe(false);
    expect(unitBlocked("MASJID", "CLEANING")).toBe(false);
    expect(unitBlocked("RUANG_RAPAT", null)).toBe(false);
  });

  it("hanya unit berstatus READY yang dapat dipilih untuk reservasi", () => {
    expect(unitReady("READY")).toBe(true);
    expect(unitReady(null)).toBe(true);
    expect(unitReady("DIRTY")).toBe(false);
    expect(unitReady("CLEANING")).toBe(false);
    expect(unitReady("WAITING_QC")).toBe(false);
    expect(unitReady("MAINTENANCE")).toBe(false);
    expect(unitReady("CLOSED")).toBe(false);
  });

  it("mengubah status fasilitas sesuai status tiket", () => {
    expect(facilityStatusOnTicket("RESOLVED")).toBe("DIRTY");
    expect(facilityStatusOnTicket("DITOLAK")).toBe("READY");
    expect(facilityStatusOnTicket("IN_PROGRESS")).toBe("MAINTENANCE");
    expect(facilityStatusOnTicket("MENUNGGU_QC")).toBe("MAINTENANCE");
    expect(facilityStatusOnTicket("PENDING")).toBe("MAINTENANCE");
  });

  it("hanya menandai kamar kotor setelah perbaikan selesai", () => {
    expect(roomStatusOnTicket("RESOLVED")).toBe("DIRTY");
    expect(roomStatusOnTicket("IN_PROGRESS")).toBeNull();
    expect(roomStatusOnTicket("MENUNGGU_QC")).toBeNull();
    expect(roomStatusOnTicket("DITOLAK")).toBeNull();
  });
});
