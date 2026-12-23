import { beforeEach, describe, expect, it, vi } from "vitest";
const { eq, remove, from } = vi.hoisted(() => {
  const eq = vi.fn();
  const remove = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ delete: remove }));
  return { eq, remove, from };
});
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from } }));
import { revokeStaffSessions } from "@/lib/admin.server";
describe("Pengeluaran perangkat", () => {
  beforeEach(() => vi.clearAllMocks());
  it("menghapus seluruh sesi hanya milik petugas yang dipilih", async () => {
    eq.mockResolvedValue({ error: null });
    expect(await revokeStaffSessions("staff-123")).toEqual({ ok: true });
    expect(from).toHaveBeenCalledWith("user_sessions");
    expect(remove).toHaveBeenCalledOnce();
    expect(eq).toHaveBeenCalledWith("user_id", "staff-123");
  });
  it("tidak mengaku berhasil jika sesi gagal dihapus", async () => {
    eq.mockResolvedValue({ error: { message: "failure" } });
    expect((await revokeStaffSessions("staff-123")).ok).toBe(false);
  });
});
