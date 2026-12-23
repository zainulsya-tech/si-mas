import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { db, fetchAll, type Row } from "@/lib/db";
import { BED_TYPES, BUILDING_KIND, CATEGORY, FACILITY_KIND, ROOM_STATUS, ROOM_TYPES, listOpts, opts, rupiah } from "@/lib/sim";
import { useMe } from "@/hooks/use-me";
import { CrudTable, type CrudConfig } from "./crud";
import { PageHeader, Panel, StatusBadge } from "./kit";
import { cn } from "@/lib/utils";

const groups = [
  { label: "Master Data", items: [["rooms", "Kamar"], ["facilities", "Aula & Fasilitas"], ["buildings", "Gedung"], ["zones", "Zona"]] },
  { label: "Tarif", items: [["room_rates", "Tarif Kamar"], ["service_packages", "Paket Layanan"], ["period_rates", "Tarif Periode"]] },
  { label: "Referensi", items: [["item_units", "Satuan Barang"], ["checks", "Pemeriksaan Data"]] },
] as const;
type MasterKey = "rooms" | "facilities" | "buildings" | "zones" | "room_rates" | "service_packages" | "period_rates" | "item_units" | "checks";
const titles: Record<MasterKey, string> = { rooms: "Kamar", facilities: "Aula & Fasilitas", buildings: "Gedung", zones: "Zona", room_rates: "Tarif Kamar", service_packages: "Paket Layanan", period_rates: "Tarif Periode", item_units: "Satuan Barang", checks: "Pemeriksaan Data" };

export function MasterDataPage() {
  const { data: me } = useMe(); const [active, setActive] = useState<MasterKey>("rooms"); const [collapsed, setCollapsed] = useState(false);
  const tables = ["rooms", "facilities", "buildings", "zones", "room_rates", "service_packages", "period_rates", "item_units"];
  const counts = useQuery({ queryKey: ["counts", "master"], queryFn: async () => Object.fromEntries(await Promise.all(tables.map(async (t) => { const { count } = await db(t).select("*", { count: "exact", head: true }); return [t, count ?? 0]; }))) });
  const buildings = useQuery({ queryKey: ["buildings", "options"], queryFn: () => fetchAll(() => db("buildings").select("id,code,name").order("code")) });
  const zones = useQuery({ queryKey: ["zones", "options"], queryFn: () => fetchAll(() => db("zones").select("id,code,name").order("code")) });
  const canWrite = me?.can("master.edit") ?? false; const canDelete = me?.can("master.delete") ?? false;
  const bOpts = (buildings.data ?? []).map((b) => ({ value: b.id, label: `${b.code} — ${b.name}` }));
  const zOpts = (zones.data ?? []).map((z) => ({ value: z.id, label: `${z.code} — ${z.name}` }));
  const cfg = useMemo((): CrudConfig | null => {
    const base = { canWrite, canDelete, orderBy: "code" };
    if (active === "rooms") return { ...base, table: "rooms", entity: "Kamar", select: "*, buildings(code,name)", cols: [
      { key: "code", header: "Kamar", render: (r) => <><b>{r.code}</b><span className="block text-xs text-muted-foreground">Lt {r.floor}</span></> },
      { key: "building", header: "Gedung", render: (r) => r.buildings?.name ?? "-" }, { key: "type", header: "Tipe", render: (r) => `${r.room_type} · ${r.bed_type}` }, { key: "capacity", header: "Kap." },
      { key: "rate", header: "Tarif", render: (r) => `${rupiah(r.rate)}/${r.rate_unit}` }, { key: "status", header: "Status", render: (r) => <StatusBadge value={r.status} labels={ROOM_STATUS} /> },
    ], fields: [
      { name: "code", label: "Kode Kamar", required: true }, { name: "building_id", label: "Gedung", type: "select", options: bOpts, required: true }, { name: "floor", label: "Lantai", type: "number", def: "1", required: true },
      { name: "room_type", label: "Tipe Kamar", type: "select", options: listOpts(ROOM_TYPES), def: "Standar" }, { name: "bed_type", label: "Tempat Tidur", type: "select", options: listOpts(BED_TYPES), def: "2 Single Bed" }, { name: "capacity", label: "Kapasitas", type: "number", def: "2", required: true },
      { name: "rate", label: "Tarif", type: "number", def: "0", required: true }, { name: "rate_unit", label: "Satuan Tarif", type: "select", options: listOpts(["kmr", "org"]), def: "kmr" }, { name: "status", label: "Status", type: "select", options: opts(ROOM_STATUS), def: "READY" }, { name: "notes", label: "Catatan", type: "textarea", full: true },
    ], searchText: (r) => `${r.code} ${r.buildings?.name} ${r.room_type}`, filters: [{ label: "Gedung", options: (buildings.data ?? []).map((b) => ({ value: b.id, label: b.name })), get: (r) => r.building_id }, { label: "Status", options: opts(ROOM_STATUS), get: (r) => r.status }], nameOf: (r) => r.code };
    if (active === "facilities") return { ...base, table: "facilities", entity: "Aula & Fasilitas", select: "*, buildings(code,name)", cols: [{ key: "code", header: "Kode" }, { key: "name", header: "Nama" }, { key: "kind", header: "Jenis", render: (r) => FACILITY_KIND[r.kind] ?? r.kind }, { key: "building", header: "Gedung", render: (r) => r.buildings?.name ?? "-" }, { key: "capacity", header: "Kapasitas" }, { key: "rate", header: "Tarif", render: (r) => rupiah(r.rate) }], fields: [{ name: "code", label: "Kode", required: true }, { name: "name", label: "Nama", required: true }, { name: "kind", label: "Jenis", type: "select", options: opts(FACILITY_KIND), required: true }, { name: "building_id", label: "Gedung", type: "select", options: bOpts }, { name: "capacity", label: "Kapasitas", type: "number", def: "0" }, { name: "rate", label: "Tarif per Hari", type: "number", def: "0" }], searchText: (r) => `${r.code} ${r.name} ${r.kind}`, filters: [{ label: "Jenis", options: opts(FACILITY_KIND), get: (r) => r.kind }], nameOf: (r) => r.name };
    if (active === "buildings") return { ...base, table: "buildings", entity: "Gedung", select: "*, zones(code,name)", orderBy: "code", cols: [{ key: "code", header: "Kode" }, { key: "name", header: "Nama Gedung" }, { key: "zone", header: "Zona", render: (r) => r.zones?.name ?? "-" }, { key: "kind", header: "Jenis", render: (r) => BUILDING_KIND[r.kind] ?? r.kind }, { key: "floors", header: "Lantai" }], fields: [{ name: "code", label: "Kode", required: true }, { name: "name", label: "Nama", required: true }, { name: "zone_id", label: "Zona", type: "select", options: zOpts }, { name: "kind", label: "Jenis", type: "select", options: opts(BUILDING_KIND), def: "PENGINAPAN" }, { name: "floors", label: "Jumlah Lantai", type: "number", def: "1" }], searchText: (r) => `${r.code} ${r.name}`, nameOf: (r) => r.name };
    if (active === "zones") return { ...base, table: "zones", entity: "Zona", cols: [{ key: "code", header: "Kode" }, { key: "name", header: "Nama Zona" }, { key: "description", header: "Keterangan" }], fields: [{ name: "code", label: "Kode", required: true }, { name: "name", label: "Nama", required: true }, { name: "description", label: "Keterangan", type: "textarea", full: true }], searchText: (r) => `${r.code} ${r.name}`, nameOf: (r) => r.name };
    if (active === "room_rates") return { ...base, table: "room_rates", entity: "Tarif Kamar", cols: [{ key: "code", header: "Kode" }, { key: "room_type", header: "Tipe" }, { key: "bed_type", header: "Tempat Tidur" }, { key: "category", header: "Kategori", render: (r) => CATEGORY[r.category] ?? r.category }, { key: "rate", header: "Tarif", render: (r) => `${rupiah(r.rate)}/${r.unit}` }], fields: [{ name: "code", label: "Kode", required: true }, { name: "room_type", label: "Tipe", type: "select", options: listOpts(ROOM_TYPES), required: true }, { name: "bed_type", label: "Tempat Tidur", type: "select", options: listOpts(BED_TYPES), required: true }, { name: "category", label: "Kategori", type: "select", options: opts(CATEGORY), required: true }, { name: "rate", label: "Tarif", type: "number", required: true }, { name: "unit", label: "Satuan", type: "select", options: listOpts(["kmr", "org"]), def: "kmr" }], searchText: (r) => `${r.code} ${r.room_type} ${r.bed_type}`, nameOf: (r) => r.code };
    if (active === "service_packages") return { ...base, table: "service_packages", entity: "Paket Layanan", cols: [{ key: "code", header: "Kode" }, { key: "name", header: "Nama Paket" }, { key: "kind", header: "Jenis" }, { key: "price", header: "Harga", render: (r) => `${rupiah(r.price)}/${r.unit}` }], fields: [{ name: "code", label: "Kode", required: true }, { name: "name", label: "Nama", required: true }, { name: "kind", label: "Jenis", required: true }, { name: "price", label: "Harga", type: "number", required: true }, { name: "unit", label: "Satuan", required: true }], searchText: (r) => `${r.code} ${r.name} ${r.kind}`, nameOf: (r) => r.name };
    if (active === "period_rates") return { ...base, table: "period_rates", entity: "Tarif Periode", orderBy: "start_date", cols: [{ key: "name", header: "Nama Periode" }, { key: "start_date", header: "Mulai" }, { key: "end_date", header: "Selesai" }, { key: "percent", header: "Penyesuaian (%)", render: (r) => `${r.percent}%` }], fields: [{ name: "name", label: "Nama", required: true }, { name: "start_date", label: "Mulai", type: "date", required: true }, { name: "end_date", label: "Selesai", type: "date", required: true }, { name: "percent", label: "Persen", type: "number", def: "0" }], searchText: (r) => r.name, nameOf: (r) => r.name };
    if (active === "item_units") return { ...base, table: "item_units", entity: "Satuan Barang", orderBy: "name", cols: [{ key: "name", header: "Nama Satuan" }], fields: [{ name: "name", label: "Nama Satuan", required: true, full: true }], searchText: (r) => r.name, nameOf: (r) => r.name };
    return null;
  }, [active, canWrite, canDelete, buildings.data, zones.data]);
  return <><PageHeader title="Master Data" description={titles[active] ?? ""} /><div className="flex items-start gap-4"><aside className={cn("no-print shrink-0 rounded-xl border bg-card p-3 transition-all", collapsed ? "w-12" : "w-56")}><div className="mb-2 flex items-center justify-between"><span className={cn("text-[11px] font-bold tracking-wider text-muted-foreground", collapsed && "hidden")}>NAVIGASI</span><Button size="icon-sm" variant="ghost" aria-label={collapsed ? "Buka navigasi" : "Ciutkan navigasi"} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <ChevronRight /> : <ChevronLeft />}</Button></div>{groups.map((g) => <div key={g.label} className="mb-3">{!collapsed && <p className="mb-1 px-2 text-[11px] font-semibold text-muted-foreground">{g.label}</p>}{g.items.map(([key, label]) => <button key={key} title={label} onClick={() => setActive(key)} className={cn("flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-2 text-left text-sm hover:bg-accent", active === key && "bg-accent font-semibold")}>{collapsed ? label.charAt(0) : <><span>{label}</span>{key !== "checks" && <span className="text-xs text-muted-foreground">{counts.data?.[key] ?? "…"}</span>}</>}</button>)}</div>)}</aside><main className="min-w-0 flex-1">{active === "checks" ? <DataChecks /> : cfg && <CrudTable cfg={cfg} />}</main></div></>;
}

function DataChecks() {
  const q = useQuery({ queryKey: ["data-checks"], queryFn: async () => {
    const [rooms, facilities, buildings] = await Promise.all([fetchAll(() => db("rooms").select("*, buildings(code)")), fetchAll(() => db("facilities").select("*, buildings(code)")), fetchAll(() => db("buildings").select("*, zones(code)"))]);
    const issues: Row[] = [];
    for (const r of rooms) { if (!r.buildings?.code) issues.push({ id: `r-${r.id}`, type: "Kamar tanpa gedung", code: r.code }); if (Number(r.rate) < 0) issues.push({ id: `rr-${r.id}`, type: "Tarif negatif", code: r.code }); }
    for (const f of facilities) if (!f.buildings?.code) issues.push({ id: `f-${f.id}`, type: "Fasilitas tanpa gedung", code: f.code });
    for (const b of buildings) if (!b.zones?.code) issues.push({ id: `b-${b.id}`, type: "Gedung tanpa zona", code: b.code });
    return { issues, total: rooms.length + facilities.length + buildings.length };
  } });
  return <Panel title="Pemeriksaan Data"><p className="mb-4 text-sm text-muted-foreground">{q.data?.total ?? 0} data kamar, fasilitas, dan gedung diperiksa. {q.data?.issues.length ? `${q.data.issues.length} temuan perlu diperbaiki.` : "Tidak ada masalah relasi atau tarif negatif."}</p><div className="space-y-2">{(q.data?.issues ?? []).map((x) => <div key={x.id} className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm"><b>{x.code}</b> — {x.type}</div>)}</div></Panel>;
}
