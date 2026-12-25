import { describe, expect, it } from "vitest";
import { canBulkClean, completeDailyChecklist, DAILY_CHECKLIST } from "@/lib/daily-cleaning";
describe("Pembersihan harian sesuai referensi", () => {
 it("kamar terisi wajib dikerjakan satu per satu", () => { expect(canBulkClean({ task_type: "TERISI", status: "BELUM", task_date: "2026-12-25" }, "2026-12-25")).toBe(false); expect(canBulkClean({ task_type: "KOSONG", status: "BELUM", task_date: "2026-12-25" }, "2026-12-25")).toBe(true); });
 it("riwayat tidak dapat ditandai selesai massal", () => { expect(canBulkClean({ task_type: "AREA", status: "BELUM", task_date: "2026-12-24" }, "2026-12-25")).toBe(false); });
 it("seluruh checklist harus lengkap", () => { expect(completeDailyChecklist("TERISI", {})).toBe(false); expect(completeDailyChecklist("TERISI", Object.fromEntries((DAILY_CHECKLIST['TERISI'] ?? []).map((s) => [s, true])))).toBe(true); });
});
