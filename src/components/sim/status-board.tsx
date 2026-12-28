import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { Row } from "@/lib/db";
import { cn } from "@/lib/utils";

/** Toggle between the card board and the table view. */
export function ViewToggle({ value, onChange }: { value: "papan" | "tabel"; onChange: (v: "papan" | "tabel") => void }) {
  return (
    <div className="flex rounded-md border p-0.5" role="group" aria-label="Tampilan">
      {(["papan", "tabel"] as const).map((v) => (
        <Button key={v} size="sm" variant={value === v ? "default" : "ghost"} aria-pressed={value === v} onClick={() => onChange(v)}>
          {v === "papan" ? "Papan" : "Tabel"}
        </Button>
      ))}
    </div>
  );
}

/** Cards grouped into columns by status. */
export function StatusBoard({
  cols,
  items,
  statusOf,
  renderCard,
  empty,
  loading,
  error,
}: {
  cols: { key: string; title: string }[];
  items: Row[];
  statusOf: (r: Row) => string;
  renderCard: (r: Row) => ReactNode;
  empty: string;
  loading?: boolean;
  error?: boolean;
}) {
  const grid = cols.length >= 5 ? "xl:grid-cols-5" : cols.length === 4 ? "xl:grid-cols-4" : cols.length === 3 ? "xl:grid-cols-3" : "xl:grid-cols-2";
  return (
    <div className={cn("grid grid-cols-1 gap-3 sm:grid-cols-2", grid)}>
      {cols.map((c) => {
        const list = items.filter((r) => statusOf(r) === c.key);
        return (
          <section key={c.key} className="min-w-0 rounded-xl border bg-muted/30 p-2">
            <h2 className="mb-2 flex items-center justify-between gap-2 px-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">
              <span className="truncate">{c.title}</span>
              <span className="rounded-full bg-background px-2 py-0.5 text-[11px] font-semibold text-foreground">{list.length}</span>
            </h2>
            <div className="space-y-2">
              {list.length === 0 ? (
                <p className={cn("rounded-lg border border-dashed p-3 text-center text-xs", error && !loading ? "text-destructive" : "text-muted-foreground")}>
                  {loading ? "Memuat…" : error ? "Gagal memuat data. Coba lagi dengan Muat ulang." : empty}
                </p>
              ) : (
                list.map((r) => (
                  <article key={String(r["id"])} className="rounded-lg border bg-card p-3 text-sm shadow-sm">
                    {renderCard(r)}
                  </article>
                ))
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
