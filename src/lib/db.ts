/* eslint-disable @typescript-eslint/no-explicit-any */
// Loosely-typed data access used by the generic table/form screens.
import { supabase } from "@/integrations/supabase/client";

export type Row = Record<string, any>;

/** A table query without per-table typing, for screens driven by configuration. */
export const db = (table: string) => supabase.from(table as never) as any;

/** Reads every matching row, page by page, so long lists are never cut off at the response cap. */
export async function fetchAll(build: () => any, pageSize = 1000): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; from < 50000; from += pageSize) {
    const { data, error } = await build().range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Row[];
    out.push(...rows);
    if (rows.length < pageSize) break;
  }
  return out;
}

export async function countOf(table: string): Promise<number> {
  const { count, error } = await db(table).select("*", { count: "exact", head: true });
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** Records who did what in the audit trail. Never blocks the action it describes. */
export async function audit(action: string, entity: string, detail = ""): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user) return;
    const name = (user.user_metadata as Row | undefined)?.["username"] ?? user.email ?? "";
    await db("audit_logs").insert({ user_id: user.id, actor_name: name, action, entity, detail });
  } catch (e) {
    console.error("audit failed", e);
  }
}
