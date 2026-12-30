import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  createStaffUser,
  deleteStaffUser,
  ensureSuperAdmin,
  listUserMeta,
  rolesOf,
  revokeStaffSessions,
  updateStaffUser,
} from "./admin.server";
import { ROLE_KEYS, type RoleKey } from "./sim";

type Result = { ok: boolean; error?: string };

const roleSchema = z.custom<RoleKey>((v) => typeof v === "string" && ROLE_KEYS.includes(v as RoleKey));
const text = (max: number) => z.string().trim().max(max);
const optional = (max: number) =>
  text(max)
    .optional()
    .transform((v) => (v ? v : undefined));

/** One-time setup: creates the Super Admin account when none exists yet. Safe to call repeatedly. */
export const bootstrapSuperAdmin = createServerFn({ method: "POST" }).handler(async () => {
  const res = await ensureSuperAdmin();
  return { created: res.created, ready: !res.error };
});

type Caller = { supabase: { rpc: (fn: "has_role" | "is_admin", args: never) => PromiseLike<{ data: unknown }> }; userId: string };

async function callerLevel(ctx: Caller): Promise<"super" | "admin" | "none"> {
  const { data: sup } = await ctx.supabase.rpc("has_role", {
    _user_id: ctx.userId,
    _role: "SUPER_ADMIN",
  } as never);
  if (sup === true) return "super";
  const { data: adm } = await ctx.supabase.rpc("is_admin", { _user_id: ctx.userId } as never);
  return adm === true ? "admin" : "none";
}
const isPrivileged = (r: string) => r === "SUPER_ADMIN" || r === "ADMIN";

const userTypeSchema = z.enum(["LOCAL", "AD"]);

export const adminUserMeta = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase as unknown as { rpc: (fn: string, args: unknown) => PromiseLike<{ data: unknown }> };
    const { data } = await sb.rpc("has_permission", { _perm: "users.view" });
    if (data !== true) return {};
    return listUserMeta();
  });

export const adminCreateUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        username: z
          .string()
          .trim()
          .min(3)
          .max(40)
          .regex(/^[a-zA-Z0-9._-]+$/),
        fullName: text(120).min(1),
        nip: optional(40),
        phone: optional(30),
        buildingCode: optional(20),
        zoneCode: optional(20),
        roles: z.array(roleSchema).min(1).max(20),
        userType: userTypeSchema.default("LOCAL"),
        mustChangePassword: z.boolean().default(false),
        password: z.string().min(8).max(72),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<Result> => {
    const level = await callerLevel(context as unknown as Caller);
    if (level === "none") return { ok: false, error: "Anda tidak berhak mengelola pengguna." };
    if (data.roles.some(isPrivileged) && level !== "super")
      return { ok: false, error: "Hanya Super Admin yang bisa membuat akun Admin." };
    return createStaffUser({ ...data, roles: [...new Set(data.roles)] });
  });

export const adminUpdateUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        userId: z.string().uuid(),
        fullName: text(120).min(1),
        nip: optional(40),
        phone: optional(30),
        buildingCode: optional(20),
        zoneCode: optional(20),
        roles: z.array(roleSchema).min(1).max(20),
        userType: userTypeSchema.default("LOCAL"),
        mustChangePassword: z.boolean().default(false),
        active: z.boolean(),
        password: z
          .string()
          .max(72)
          .optional()
          .transform((v) => (v ? v : undefined)),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<Result> => {
    const level = await callerLevel(context as unknown as Caller);
    if (level === "none") return { ok: false, error: "Anda tidak berhak mengelola pengguna." };
    if (data.password && data.password.length < 8)
      return { ok: false, error: "Kata sandi minimal 8 karakter." };
    const current = await rolesOf(data.userId);
    const nextRoles = [...new Set(data.roles)];
    if ((current.some(isPrivileged) || nextRoles.some(isPrivileged)) && level !== "super")
      return { ok: false, error: "Hanya Super Admin yang bisa mengubah akun Admin." };
    if (data.userId === context.userId && level === "super" && (!data.active || !nextRoles.includes("SUPER_ADMIN")))
      return { ok: false, error: "Anda tidak bisa menonaktifkan atau menurunkan akun sendiri." };
    return updateStaffUser({ ...data, roles: nextRoles });
  });

export const adminDeleteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<Result> => {
    const level = await callerLevel(context as unknown as Caller);
    if (level === "none") return { ok: false, error: "Anda tidak berhak mengelola pengguna." };
    if (data.userId === context.userId) return { ok: false, error: "Anda tidak bisa menghapus akun sendiri." };
    const current = await rolesOf(data.userId);
    if (current.some(isPrivileged) && level !== "super")
      return { ok: false, error: "Hanya Super Admin yang bisa menghapus akun Admin." };
    return deleteStaffUser(data.userId);
  });

export const adminRevokeUserSessions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<Result> => {
    const level = await callerLevel(context as unknown as Caller);
    if (level === "none") return { ok: false, error: "Anda tidak berhak mengelola sesi." };
    return revokeStaffSessions(data.userId);
  });
