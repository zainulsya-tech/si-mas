import { useMemo, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { num } from "@/lib/sim";
import type { Row } from "@/lib/db";

export type Opt = { value: string; label: string };

export function PageHeader(p: { title: string; description?: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight">{p.title}</h1>
        {p.description && <p className="mt-0.5 text-sm text-muted-foreground">{p.description}</p>}
      </div>
      {p.children && <div className="no-print flex flex-wrap items-center gap-2">{p.children}</div>}
    </div>
  );
}

export function Panel(p: { title?: string; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={cn("rounded-xl border bg-card p-4", p.className)}>
      {(p.title || p.actions) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {p.title && <h2 className="text-sm font-semibold">{p.title}</h2>}
          {p.actions}
        </div>
      )}
      {p.children}
    </section>
  );
}

export function Field(p: {
  label: string;
  required?: boolean;
  error?: string | undefined;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1", p.className)}>
      <Label className="text-xs font-semibold text-muted-foreground">
        {p.label}
        {p.required && <span className="text-destructive"> *</span>}
      </Label>
      {p.children}
      {p.error && <p className="text-xs text-destructive">{p.error}</p>}
    </div>
  );
}

export function SelectBox(p: {
  value: string;
  onChange: (v: string) => void;
  options: Opt[];
  placeholder?: string;
  className?: string;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <Select value={p.value} onValueChange={p.onChange} disabled={p.disabled ?? false}>
      <SelectTrigger className={cn("h-9", p.className)} aria-label={p.label ?? p.placeholder ?? "Pilih"}>
        <SelectValue placeholder={p.placeholder ?? "Pilih…"} />
      </SelectTrigger>
      <SelectContent>
        {p.options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const TONES: Record<string, string> = {
  ok: "bg-success/15 text-success border-success/30",
  warn: "bg-warning/20 text-accent-foreground border-warning/40",
  info: "bg-info/15 text-info border-info/30",
  bad: "bg-destructive/10 text-destructive border-destructive/30",
  mute: "bg-muted text-muted-foreground border-border",
};
const TONE_OF: Record<string, keyof typeof TONES> = {
  READY: "ok",
  LOLOS: "ok",
  RESOLVED: "ok",
  CHECKOUT: "mute",
  DIBEBASKAN: "mute",
  CLOSED: "mute",
  BATAL: "bad",
  DITOLAK: "bad",
  MAINTENANCE: "bad",
  TEMUAN: "bad",
  DENDA_DITETAPKAN: "bad",
  BERAT: "bad",
  DIRTY: "warn",
  PENDING: "warn",
  MENUNGGU_CEK: "warn",
  SEDANG: "warn",
  BOOKING: "info",
  CLEANING: "info",
  IN_PROGRESS: "info",
  WAITING_QC: "info",
  MENUNGGU_QC: "info",
  CHECKIN: "ok",
  RINGAN: "mute",
};
export function StatusBadge(p: { value: string; labels?: Record<string, string> }) {
  const tone = TONES[TONE_OF[p.value] ?? "mute"];
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium", tone)}>
      {p.labels?.[p.value] ?? p.value}
    </span>
  );
}

export type Col = {
  key: string;
  header: string;
  className?: string;
  render?: (r: Row) => ReactNode;
};

export function DataTable(p: {
  cols: Col[];
  rows: Row[];
  loading?: boolean;
  onReload?: () => void;
  empty?: string;
  rowKey?: (r: Row, i: number) => string;
  onRowClick?: (r: Row) => void;
}) {
  const [size, setSize] = useState(25);
  const [page, setPage] = useState(1);
  const total = p.rows.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const cur = Math.min(page, pages);
  const slice = useMemo(() => p.rows.slice((cur - 1) * size, cur * size), [p.rows, cur, size]);
  const from = total === 0 ? 0 : (cur - 1) * size + 1;
  const to = Math.min(total, cur * size);
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/60 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            <tr>
              {p.cols.map((c) => (
                <th key={c.key} className={cn("whitespace-nowrap px-3 py-2.5", c.className)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slice.map((r, i) => (
              <tr
                key={p.rowKey ? p.rowKey(r, i) : String(r["id"] ?? i)}
                className={cn("border-t hover:bg-accent/40", p.onRowClick && "cursor-pointer")}
                onClick={p.onRowClick ? () => p.onRowClick?.(r) : undefined}
              >
                {p.cols.map((c) => (
                  <td key={c.key} className={cn("px-3 py-2 align-middle", c.className)}>
                    {c.render ? c.render(r) : String(r[c.key] ?? "-")}
                  </td>
                ))}
              </tr>
            ))}
            {slice.length === 0 && (
              <tr>
                <td colSpan={p.cols.length} className="px-3 py-10 text-center text-sm text-muted-foreground">
                  {p.loading ? "Memuat data…" : (p.empty ?? "Belum ada data.")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
        <span className="tabular">
          Menampilkan {num(from)}–{num(to)} dari {num(total)} data
        </span>
        <div className="flex items-center gap-2">
          <SelectBox
            className="h-8 w-40 text-xs"
            label="Baris per halaman"
            value={String(size)}
            onChange={(v) => {
              setSize(Number(v));
              setPage(1);
            }}
            options={[25, 50, 100].map((n) => ({ value: String(n), label: `${n} baris per halaman` }))}
          />
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Halaman sebelumnya"
            disabled={cur <= 1}
            onClick={() => setPage(cur - 1)}
          >
            <ChevronLeft />
          </Button>
          <span className="tabular">
            Hal {cur} dari {pages}
          </span>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Halaman berikutnya"
            disabled={cur >= pages}
            onClick={() => setPage(cur + 1)}
          >
            <ChevronRight />
          </Button>
          {p.onReload && (
            <Button variant="outline" size="sm" onClick={p.onReload}>
              <RefreshCw /> Muat ulang
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
