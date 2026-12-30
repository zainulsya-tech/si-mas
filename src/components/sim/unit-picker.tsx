import { useState } from "react";
import { Check, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { Row } from "@/lib/db";
import { FACILITY_STATUS, ROOM_STATUS, rupiah, unitBlocked, unitReady, type ResTab } from "@/lib/sim";
import { cn } from "@/lib/utils";

type Props = {
  units: Row[];
  tab: ResTab;
  validDates: boolean;
  priceOf: (u: Row) => number;
  isFree: (u: Row) => boolean;
  initialBuilding?: string;
  /** Mode pilih banyak (tambah beberapa unit sekaligus). */
  bulk?: boolean;
  picks?: string[];
  onTogglePick?: (id: string) => void;
  /** Mode pilih satu unit. */
  selectedId?: string;
  onSelect?: (id: string) => void;
};

/** Pemilih unit dua panel: gedung di kiri, lantai dan kartu unit di kanan. */
export function UnitPicker({ units, tab, validDates, priceOf, isFree, initialBuilding = "ALL", bulk = false, picks = [], onTogglePick, selectedId = "", onSelect }: Props) {
  const [building, setBuilding] = useState(units.some((u) => String(u.buildings?.code ?? "") === initialBuilding) ? initialBuilding : "ALL");
  const [floor, setFloor] = useState("ALL");
  const [q, setQ] = useState("");
  const [onlyFree, setOnlyFree] = useState(true);

  const codeOf = (u: Row) => String(u.buildings?.code ?? "");
  const nameOf = (u: Row) => String(u.buildings?.name ?? "") || "Tanpa gedung";
  const bList = [...new Map(units.map((u) => [codeOf(u), nameOf(u)])).entries()];
  const inBuilding = units.filter((u) => building === "ALL" || codeOf(u) === building);
  const floors = [...new Set(inBuilding.map((u) => String(u.floor ?? "")).filter(Boolean))].sort((a, b) => Number(a) - Number(b));
  const text = q.trim().toLowerCase();
  const visible = inBuilding.filter((u) =>
    (floor === "ALL" || String(u.floor ?? "") === floor) &&
    (!text || `${u.code} ${nameOf(u)} ${u.room_type ?? ""} ${u.bed_type ?? ""} ${u.name ?? ""}`.toLowerCase().includes(text)) &&
    // Unit yang belum siap tetap tampil (nonaktif), tidak ikut tersembunyi oleh filter ketersediaan.
    (!onlyFree || !validDates || !unitReady(u.status) || isFree(u)),
  );
  const candidates = validDates ? visible.filter((u) => unitReady(u.status) && isFree(u)) : [];
  const allPicked = bulk && candidates.length > 0 && candidates.every((u) => picks.includes(u.id));
  const toggleAll = () => {
    if (!onTogglePick) return;
    if (allPicked) picks.filter((id) => !candidates.some((u) => u.id === id)).forEach((id) => onTogglePick(id));
    else candidates.map((u) => u.id).filter((id) => !picks.includes(id)).forEach((id) => onTogglePick(id));
  };
  const countFor = (code: string) => {
    const list = units.filter((u) => code === "ALL" || codeOf(u) === code);
    const free = validDates ? list.filter(isFree).length : list.length;
    return `${free}/${list.length} tersedia`;
  };

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="rounded-lg border p-2" aria-label="Pilih gedung">
        <p className="mb-1.5 px-1 text-[11px] font-bold tracking-wider text-muted-foreground">GEDUNG</p>
        <div className="flex flex-wrap gap-1.5 md:flex-col">
          {[["ALL", "Semua gedung"] as [string, string], ...bList].map(([code, name]) => {
            const active = building === code;
            return (
              <button
                key={code || "NONE"}
                type="button"
                aria-pressed={active}
                onClick={() => { setBuilding(code); setFloor("ALL"); }}
                className={cn(
                  "w-full rounded-md border px-2.5 py-2 text-left text-sm transition-colors",
                  active ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-transparent hover:bg-muted/50",
                )}
              >
                <span className="block font-semibold leading-tight">{name}</span>
                <span className="block text-[11px] text-muted-foreground">{code ? `${code} · ` : ""}{countFor(code)}</span>
              </button>
            );
          })}
        </div>
      </aside>

      <div className="min-w-0 space-y-2">
        {floors.length > 0 && (
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Pilih lantai">
            {["ALL", ...floors].map((f) => (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={floor === f}
                onClick={() => setFloor(f)}
                className={cn(
                  "rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors",
                  floor === f ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {f === "ALL" ? "Semua lantai" : `Lt ${f}`}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input aria-label="Cari unit" className="pl-9" placeholder="Cari kode atau tipe unit" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {validDates && (
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} /> Hanya yang tersedia
            </label>
          )}
          {bulk && (
            <Button type="button" variant="outline" size="sm" className="ml-auto" onClick={toggleAll} disabled={!candidates.length}>
              {allPicked ? "Kosongkan" : "Pilih semua"}
            </Button>
          )}
        </div>
        <div className="max-h-[44dvh] overflow-auto rounded-lg border p-2">
          {visible.length === 0 ? (
            <p className="px-2 py-8 text-center text-sm text-muted-foreground">
              {validDates ? (onlyFree ? "Tidak ada unit tersedia pada tanggal dan filter ini." : "Tidak ada unit yang cocok dengan filter.") : "Pilih tanggal mulai dan selesai yang benar."}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
              {visible.map((u) => {
                const room = tab === "KAMAR";
                const ready = unitReady(u.status);
                const blocked = unitBlocked(tab, u.status);
                const free = validDates && ready && isFree(u);
                const picked = bulk ? picks.includes(u.id) : selectedId === u.id;
                const statusLabel = room ? (ROOM_STATUS[String(u.status ?? "READY")] ?? String(u.status)) : (FACILITY_STATUS[String(u.status ?? "READY")] ?? "Siap Pakai");
                const label = !validDates
                  ? "Pilih tanggal"
                  : !ready
                    ? statusLabel
                    : free
                      ? statusLabel
                      : "Terpakai";
                const cls = !ready
                  ? blocked
                    ? "border-destructive/30 bg-destructive/10 text-destructive"
                    : "border-warning/40 bg-warning/20 text-accent-foreground"
                  : free
                    ? "border-success/30 bg-success/15 text-success"
                    : "border-info/30 bg-info/15 text-info";
                return (
                  <button
                    key={u.id}
                    type="button"
                    aria-pressed={picked}
                    aria-label={`${bulk ? "Pilih" : "Pakai"} ${u.code}`}
                    disabled={!ready || (bulk && !free)}
                    onClick={() => (bulk ? onTogglePick?.(u.id) : onSelect?.(u.id))}
                    className={cn(
                      "relative rounded-lg border p-2.5 text-left transition-colors",
                      picked ? "border-primary bg-primary/5 ring-1 ring-primary" : "bg-card",
                      !ready || (bulk && !free) ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-muted/40",
                    )}
                  >
                    <span className="flex items-start justify-between gap-1">
                      <b className="text-sm">{u.code}</b>
                      {bulk ? (
                        <span className={cn("flex h-4 w-4 shrink-0 items-center justify-center rounded border", picked ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40")}>
                          {picked && <Check className="h-3 w-3" />}
                        </span>
                      ) : picked ? (
                        <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">Dipilih</span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-muted-foreground">
                      {room ? `${u.room_type} · ${u.bed_type} · ${u.capacity} org` : String(u.name ?? "-")}
                    </span>
                    <span className="mt-1 block text-[11px] text-muted-foreground">
                      {building === "ALL" ? `${nameOf(u)} · ` : ""}{room && u.floor ? `Lt ${u.floor} · ` : ""}{validDates ? `${rupiah(priceOf(u))}${room ? "/malam" : "/hari"}` : "-"}
                    </span>
                    <span className={cn("mt-1.5 inline-flex rounded-full border px-1.5 py-0.5 text-[10px] font-medium", cls)}>{label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
