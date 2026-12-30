import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { RoleKey } from "./sim";

/** Nama peran bebas; keanggotaan peran diperiksa oleh fungsi database set_active_role. */
const roleSchema = z.string().trim().min(1).max(60);

type RpcResult = { data: unknown; error: { message?: string; code?: string } | null };
type RpcClient = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<RpcResult> };

/**
 * Saves the active role on the server so database policies use only that role.
 * `applied: false` means the database migration for active roles is not installed yet.
 */
export const setActiveRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.object({ role: roleSchema }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: boolean; applied: boolean; error?: string }> => {
    const sb = context.supabase as unknown as RpcClient;
    const { data: res, error } = await sb.rpc("set_active_role", { _role: data.role });
    if (error) {
      const msg = error.message ?? "";
      if (error.code === "PGRST202" || /set_active_role/i.test(msg)) return { ok: true, applied: false };
      return { ok: false, applied: false, error: msg || "Gagal menyimpan peran aktif." };
    }
    if (res !== true) return { ok: false, applied: true, error: "Gagal menyimpan peran aktif." };
    return { ok: true, applied: true };
  });
