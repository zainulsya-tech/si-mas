import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CHECKLIST_KINDS, type ChecklistLists } from "./daily-cleaning";
import type { FacilityRates } from "./facility-rates";
import { billReductionError, reservationGuestSchema, reservationLineSchema } from "./reservation-input";
import {
  applyInventoryOp,
  getAppIdentity,
  getInventoryDocs,
  getMaintPhotos,
  getPeriodPrices,
  getPublicSettings,
  getRefData,
  replaceReservation,
  saveFacilityRates,
  saveMaintPhotoOp,
  savePeriodPrices,
  saveRefList,
  type InventoryOp,
  type PeriodPrice,
  type RefItem,
  type RefKind,
} from "./extras.server";

type Ctx = { supabase: unknown; userId: string };
async function can(ctx: Ctx, perms: string[]): Promise<boolean> {
  const sb = ctx.supabase as { rpc: (fn: string, args: unknown) => PromiseLike<{ data: unknown }> };
  for (const p of perms) {
    const { data } = await sb.rpc("has_permission", { _perm: p });
    if (data === true) return true;
  }
  return false;
}

const refItem = z.object({ value: z.string().trim().min(1).max(60), label: z.string().trim().min(1).max(80) });
const checklistLists = z.record(
  z.enum(CHECKLIST_KINDS),
  z.array(z.string().trim().min(1).max(160)).min(1).max(30),
);
const baseRev = z.string().max(80).optional();
const str = (max: number) => z.string().trim().max(max);
const invLine = z.object({
  code: str(60),
  name: str(160),
  unit: str(30),
  qty: z.number().min(0).max(1_000_000),
  batch: str(60),
  expiry: str(10),
});

/** Identitas aplikasi, dapat dibaca sebelum masuk. */
export const identityGet = createServerFn({ method: "GET" }).handler(async () => getAppIdentity());

/** Pengaturan instansi, rekening, dan kebijakan untuk layar yang membutuhkannya. */
export const settingsGet = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => getPublicSettings());

/** Payment methods and ID types, readable by every signed-in officer. */
export const refGet = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => getRefData(context.supabase));

export const refSave = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        kind: z.enum(["pay_methods", "id_types", "checklists", "roles"]),
        values: z.union([z.array(refItem).min(1).max(60), checklistLists]),
        baseRev,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    // The role list is part of access control: only holders of rbac.manage may change it.
    const perms = data.kind === "roles" ? ["rbac.manage"] : ["master.edit", "settings.manage"];
    if (!(await can(context as unknown as Ctx, perms)))
      return { ok: false, error: data.kind === "roles" ? "Anda tidak berhak mengelola peran." : "Anda tidak berhak mengubah data master." };
    const kind = data.kind as RefKind;
    const values = data.values as RefItem[] | ChecklistLists;
    return saveRefList(kind, values, data.baseRev, context.supabase);
  });

const optRate = z.number().min(0).max(1_000_000_000).nullable();
const facilityRatesSchema = z.record(
  z.string().min(1).max(60),
  z.object({ rate_8: optRate, rate_12: optRate, rate_adult: optRate, rate_child: optRate }),
);

/** Extra facility tariffs (8/12 hour meeting rooms and adult/child manasik field). */
export const facilityRateSave = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.object({ rates: facilityRatesSchema, baseRev }).parse(d))
  .handler(async ({ data, context }) => {
    if (!(await can(context as unknown as Ctx, ["master.edit", "settings.manage"])))
      return { ok: false, error: "Anda tidak berhak mengubah tarif." };
    return saveFacilityRates(data.rates as FacilityRates, data.baseRev, context.supabase);
  });

/** Service price per period, readable by every signed-in officer. */
export const periodPriceGet = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => getPeriodPrices(context.supabase));

export const periodPriceSave = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        baseRev,
        rows: z
          .array(
            z.object({
              id: z.string().min(1).max(80),
              service_code: z.string().trim().min(1).max(60),
              service_name: z.string().trim().max(160),
              start_date: z.string().min(4).max(10),
              end_date: z.string().min(4).max(10),
              price: z.number().min(0),
            }),
          )
          .max(500),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    if (!(await can(context as unknown as Ctx, ["master.edit", "settings.manage"])))
      return { ok: false, error: "Anda tidak berhak mengubah tarif." };
    return savePeriodPrices(data.rows as PeriodPrice[], data.baseRev, context.supabase);
  });

/** Inventory stock per building, receipts and issues. */
export const inventoryDocsGet = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await can(context as unknown as Ctx, ["inventory.view", "inventory.edit", "inventory.delete"])))
      throw new Error("Anda tidak berhak melihat inventaris.");
    return getInventoryDocs(context.supabase);
  });

const stockRowSchema = z.object({
  id: z.string().min(8).max(64),
  code: str(60).min(1),
  name: str(160).min(1),
  unit: str(30),
  building_code: str(30).min(1),
  qty: z.number().min(0).max(1_000_000),
  min_qty: z.number().min(0).max(1_000_000),
  batch: str(60),
  expiry: str(10),
  note: str(300),
});
const receiptDocSchema = z.object({
  id: z.string().min(8).max(64),
  date: z.string().min(4).max(10),
  building_code: str(30).min(1),
  supplier: str(160),
  kind: str(60),
  note: str(500),
  by: str(120),
  created_at: z.string().min(4).max(40),
  items: z.array(invLine).min(1).max(100),
});
const issueDocSchema = z.object({
  id: z.string().min(8).max(64),
  date: z.string().min(4).max(10),
  requester: str(160),
  building_code: str(30).min(1),
  status: str(30),
  kind: str(60),
  note: str(500),
  by: str(120),
  created_at: z.string().min(4).max(40),
  items: z.array(invLine.extend({ stock_id: z.string().max(64).optional() })).min(1).max(100),
});

/** Adds/edits stock, copies stock, or records a receipt/issue with stock changes applied on the server. */
export const inventoryOp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .discriminatedUnion("op", [
        z.object({ op: z.literal("stock_upsert"), row: stockRowSchema }),
        z.object({ op: z.literal("stock_delete"), id: z.string().min(8).max(64) }),
        z.object({ op: z.literal("stock_copy"), from: z.string().min(1).max(30), to: z.string().min(1).max(30) }),
        z.object({ op: z.literal("receipt_create"), doc: receiptDocSchema }),
        z.object({ op: z.literal("issue_create"), doc: issueDocSchema }),
      ])
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    if (!(await can(context as unknown as Ctx, ["inventory.edit"])))
      return { ok: false, error: "Anda tidak berhak mengubah inventaris." };
    return applyInventoryOp(data as InventoryOp, context.supabase);
  });

/** Before / after photos for maintenance tickets. */
export const maintPhotosGet = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await can(context as unknown as Ctx, ["maint.view", "maint.report", "maint.assign", "maint.work", "qc.inspect"])))
      throw new Error("Anda tidak berhak melihat pemeliharaan.");
    return getMaintPhotos(context.supabase);
  });

export const maintPhotoSave = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        ticketId: z.string().min(8).max(64),
        kind: z.enum(["before", "after"]),
        action: z.enum(["add", "remove"]),
        path: z.string().min(3).max(300),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    if (!(await can(context as unknown as Ctx, ["maint.report", "maint.assign", "maint.work"])))
      return { ok: false, error: "Anda tidak berhak mengubah foto pemeliharaan." };
    return saveMaintPhotoOp(data.ticketId, data.kind, data.action, data.path, context.supabase);
  });

/** Saves edits to an existing reservation and replaces its unit lines. */
export const reservationUpdate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        id: z.string().min(8).max(64),
        guest: reservationGuestSchema,
        items: z.array(reservationLineSchema).min(1).max(500),
        base: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    if (!(await can(context as unknown as Ctx, ["reservation.update"])))
      return { ok: false, error: "Anda tidak berhak mengubah reservasi." };
    // A larger discount or a smaller manasik group lowers the bill, so it needs the override permission.
    const sb = context.supabase as unknown as {
      from: (t: string) => { select: (c: string) => { eq: (c: string, v: string) => { maybeSingle: () => PromiseLike<{ data: { discount: number | null; pax_count: number | null } | null }> } } };
    };
    const { data: current } = await sb.from("reservations").select("discount, pax_count").eq("id", data.id).maybeSingle();
    if (!current) return { ok: false, error: "Reservasi tidak ditemukan." };
    const reduction = billReductionError(
      { discount: Number(current.discount ?? 0), pax_count: Number(current.pax_count ?? 1) },
      { discount: data.guest.discount, pax_count: data.guest.pax_count },
      data.items.some((x) => x.tab === "MANASIK"),
    );
    if (reduction && !(await can(context as unknown as Ctx, ["checkout.override"]))) return { ok: false, error: reduction };
    return replaceReservation(data.id, data.guest, data.items, data.base, context.supabase);
  });
