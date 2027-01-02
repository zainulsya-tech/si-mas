import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarDays, Check, ClipboardCheck, Download, Eye, LogIn, LogOut, Pencil, Plus, Printer, RotateCcw, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { audit, db, fetchAll, type Row } from "@/lib/db";
import { CATEGORY, FACILITY_STATUS, PAY_METHOD, RES_STATUS, RES_TABS, ROOM_STATUS, addDays, bedCapacity, diffDays, fmtDate, fmtDateLong, fmtDateTimeWIB, grandTotal, invoiceNo, num, occupiesOn, officialDocNo, opts, overlaps, roomRateCode, rupiah, terbilang, todayWIB, unitBlocked, unitReady, unitsFor, type BedLine, type ResTab } from "@/lib/sim";
import { usePeriodPrices, useRefLists } from "@/hooks/use-refs";
import { facilityRateOf, isMeetingKind, manasikLabel, MANASIK_CATEGORIES, type ManasikCategory } from "@/lib/facility-rates";
import { reservationUpdate } from "@/lib/extras.functions";
import { cn } from "@/lib/utils";
import { useMe } from "@/hooks/use-me";
import { useAppSettings } from "@/hooks/use-app-settings";
import { DataTable, Field, PageHeader, Panel, PrintHeader, SelectBox, StatusBadge, roomCardClass, type Col } from "./kit";
import { UnitPicker } from "./unit-picker";
import { useExportPreview } from "./export-preview";

const emptyGuest = {
  kind: "INDIVIDU", category: "UMUM", guest_name: "", pic_name: "", id_type: "KTP", id_number: "",
  address: "", phone: "", phone2: "", letter_no: "", pax_count: "1", notes: "", discount: "0",
};
/** Reservation columns compared on save so a stale edit is rejected instead of overwriting another officer. */
const RES_LOCK = [
  "kind", "category", "guest_name", "pic_name", "id_type", "id_number", "address",
  "phone", "phone2", "letter_no", "pax_count", "notes", "subtotal", "discount", "total", "paid", "status",
] as const;
const STALE_MSG = "Data sudah diubah petugas lain. Muat ulang halaman lalu simpan kembali.";
type GuestForm = typeof emptyGuest;
type DraftItem = { key: string; tab: ResTab; start_date: string; end_date: string; nights: number; service_code: string; service_name: string; price: number; total: number; building_code: string; unit_code: string; room_id?: string; facility_id?: string; transit: boolean };

function bedVerdict(diff: number) {
  return diff > 0
    ? { text: `kekurangan ${num(diff)} tempat tidur`, cls: "text-warning" }
    : diff < 0
      ? { text: `kelebihan ${num(-diff)} tempat tidur`, cls: "text-info" }
      : { text: "sudah cukup", cls: "text-success" };
}

const sign2 = () => ({
  place: "Jakarta",
  date: fmtDateLong(todayWIB()),
  blocks: [
    { title: "Dibuat oleh,", role: "Koordinator Resepsionis" },
    { title: "Mengetahui,", role: "Manager Zona" },
  ],
});

export function ReservationForm({ reservationId }: { reservationId?: string } = {}) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const updateFn = useServerFn(reservationUpdate);
  const editMode = !!reservationId;
  const idRefs = useRefLists();
  const [guest, setGuest] = useState<GuestForm>(emptyGuest);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [tab, setTab] = useState<ResTab>("KAMAR");
  const [editing, setEditing] = useState<DraftItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [base, setBase] = useState<Record<string, unknown> | null>(null);
  const editQ = useQuery({
    queryKey: ["reservation", "edit", reservationId],
    enabled: editMode,
    queryFn: async () => {
      const { data, error } = await db("reservations").select("*, reservation_items(*)").eq("id", reservationId).maybeSingle();
      if (error || !data) throw new Error("Reservasi tidak ditemukan.");
      return data as Row;
    },
  });
  useEffect(() => {
    const r = editQ.data as Row | undefined;
    if (!r || loaded) return;
    setGuest({
      ...emptyGuest, kind: r.kind ?? "INDIVIDU", category: r.category ?? "UMUM", guest_name: r.guest_name ?? "",
      pic_name: r.pic_name ?? "", id_type: r.id_type ?? "KTP", id_number: r.id_number ?? "", address: r.address ?? "",
      phone: r.phone ?? "", phone2: r.phone2 ?? "", letter_no: r.letter_no ?? "", pax_count: String(r.pax_count ?? 1),
      notes: r.notes ?? "", discount: String(r.discount ?? 0),
    });
    setItems(((r.reservation_items ?? []) as Row[]).map((x) => ({
      key: String(x.id), tab: x.tab as ResTab, start_date: String(x.start_date), end_date: String(x.end_date),
      nights: Number(x.nights ?? 1), service_code: x.service_code ?? "", service_name: x.service_name ?? "",
      price: Number(x.price ?? 0), total: Number(x.total ?? 0), building_code: x.building_code ?? "",
      unit_code: x.unit_code ?? "", ...(x.room_id ? { room_id: x.room_id } : {}), ...(x.facility_id ? { facility_id: x.facility_id } : {}),
      transit: !!x.transit,
    })));
    setBase(Object.fromEntries(RES_LOCK.map((k) => [k, (r as Row)[k] ?? null])));
    setLoaded(true);
  }, [editQ.data, loaded]);
  const roomsQ = useQuery({ queryKey: ["rooms", "options"], queryFn: () => fetchAll(() => db("rooms").select("*, buildings(code,name)").order("code")) });
  const roomRatesQ = useQuery({ queryKey: ["room_rates", "umum"], queryFn: () => fetchAll(() => db("room_rates").select("code,room_type,bed_type,category").eq("category", "UMUM").order("code")) });
  const facilitiesQ = useQuery({ queryKey: ["facilities", "options"], queryFn: () => fetchAll(() => db("facilities").select("*, buildings(code,name)").eq("active", true).order("code")) });
  const bookedQ = useQuery({ queryKey: ["reservation_items", "active"], queryFn: () => fetchAll(() => db("reservation_items").select("*, reservations!inner(status)").neq("reservations.status", "BATAL")) });
  const subtotal = items.reduce((s, x) => s + x.total, 0);
  const total = grandTotal(subtotal, Number(guest.discount || 0));
  const set = (k: keyof GuestForm, v: string) => setGuest((p) => ({ ...p, [k]: v }));
  const range = items.length ? `${fmtDate(items.map((x) => x.start_date).sort()[0])} — ${fmtDate(items.map((x) => x.end_date).sort().at(-1))}` : "-";

  const available = (unit: Row, start: string, end: string, except?: string) => {
    const idKey = tab === "KAMAR" ? "room_id" : "facility_id";
    // Unit hanya dapat dipesan bila berstatus siap (READY).
    if (!unitReady(unit.status)) return false;
    const external = (bookedQ.data ?? []).some((b) => !(reservationId && b.reservation_id === reservationId) && b[idKey] === unit.id && overlaps(tab, start, end, b.start_date, b.end_date));
    const local = items.some((b) => b.key !== except && b[idKey] === unit.id && overlaps(tab, start, end, b.start_date, b.end_date));
    return !external && !local;
  };
  const save = async () => {
    if (!guest.guest_name.trim() || !guest.phone.trim() || Number(guest.pax_count) < 1) return toast.error("Lengkapi nama pelanggan, telepon, dan jumlah peserta.");
    if (guest.kind === "ROMBONGAN" && !guest.pic_name.trim()) return toast.error("Isi nama PIC / koordinator rombongan.");
    if (!items.length) return toast.error("Tambahkan minimal satu kamar atau fasilitas.");
    if (guest.discount && Number(guest.discount) < 0) return toast.error("Potongan tidak boleh negatif.");
    setSaving(true);
    const payload = { ...guest, pax_count: Number(guest.pax_count), discount: Number(guest.discount || 0), subtotal, total, created_by: me?.id ?? null };
    if (reservationId) {
      const lines = items.map(({ key: _key, ...x }) => ({ ...masterRoomLine(x) }));
      let res: { ok: boolean; error?: string };
      try {
        res = await updateFn({ data: { id: reservationId, guest: payload, items: lines, ...(base ? { base } : {}) } });
      } catch {
        setSaving(false);
        return toast.error("Reservasi gagal diperbarui. Coba lagi.");
      }
      setSaving(false);
      if (!res.ok) return toast.error(res.error ?? "Reservasi gagal diperbarui.");
      const code = String(editQ.data?.code ?? "");
      const before = (editQ.data?.reservation_items ?? []) as Row[];
      const unitsOf = (list: { tab: string; unit_code?: string | null }[]) => list.map((x) => `${x.tab}:${x.unit_code ?? ""}`).sort().join(",");
      const endOf = (list: { end_date?: string | null }[]) => list.map((x) => String(x.end_date ?? "")).sort().at(-1) ?? "";
      await audit("UBAH", "Reservasi", `${code} · ${guest.guest_name} · ${rupiah(total)}`);
      if (unitsOf(before) !== unitsOf(items)) await audit("PINDAH", "Reservasi", code);
      if (endOf(items) > endOf(before)) await audit("EXTEND", "Reservasi", code);
      toast.success(`Reservasi ${editQ.data?.code ?? ""} berhasil diperbarui.`);
      void qc.invalidateQueries();
      void navigate({ to: "/reservasi" });
      return;
    }
    const { data, error } = await db("reservations").insert(payload).select("id, code").single();
    if (error || !data) { setSaving(false); return toast.error("Reservasi gagal disimpan. Periksa hak akses Anda."); }
    const lines = items.map(({ key: _key, ...x }) => ({ ...masterRoomLine(x), reservation_id: data.id }));
    const lineRes = await db("reservation_items").insert(lines);
    setSaving(false);
    if (lineRes.error) {
      // Roll back so no reservation is left without unit lines.
      const del = await db("reservations").delete().eq("id", data.id);
      if (!del.error) return toast.error("Rincian unit gagal disimpan. Reservasi dibatalkan.");
      const cancel = await db("reservations").update({ status: "BATAL" }).eq("id", data.id);
      return toast.error(cancel.error
        ? `Reservasi ${data.code} tersimpan tanpa rincian unit. Batalkan lewat daftar reservasi.`
        : `Rincian unit gagal disimpan. Reservasi ${data.code} dibatalkan otomatis.`);
    }
    await audit("TAMBAH", "Reservasi", `${data.code} · ${guest.guest_name} · ${rupiah(total)}`);
    toast.success(`Reservasi ${data.code} berhasil disimpan.`);
    setGuest(emptyGuest); setItems([]);
    void qc.invalidateQueries();
    return;
  };
  const cols: Col[] = [
    { key: "no", header: "#", render: (r) => items.findIndex((x) => x.key === r.key) + 1 },
    { key: "start_date", header: "Mulai", render: (r) => fmtDate(r.start_date) },
    { key: "end_date", header: "Selesai", render: (r) => fmtDate(r.end_date) },
    { key: "nights", header: tab === "KAMAR" ? "Malam" : "Hari" },
    { key: "service", header: "Kode / Nama Layanan", render: (r) => { const room = r.tab === "KAMAR" && r.room_id ? (roomsQ.data ?? []).find((m) => m.id === r.room_id) : undefined; const code = room ? (roomRateCode(room, roomRatesQ.data ?? []) || r.service_code) : r.service_code; return <><b>{code}</b><span className="block text-xs text-muted-foreground">{room ? `${room.room_type} · ${room.bed_type}` : r.service_name}</span></>; } },
    { key: "price", header: "Harga", render: (r) => rupiah(r.price) },
    { key: "total", header: "Total", render: (r) => <b>{rupiah(r.total)}</b> },
    { key: "building_code", header: "Gedung" }, { key: "unit_code", header: "Unit" },
    { key: "transit", header: "Transit", render: (r) => r.transit ? "Ya" : "-" },
    { key: "aksi", header: "Aksi", render: (r) => <div className="flex gap-1"><Button size="icon-sm" variant="ghost" aria-label="Ubah baris" onClick={() => setEditing(r)}><Pencil /></Button><Button size="icon-sm" variant="ghost" aria-label="Hapus baris" onClick={() => setItems((p) => p.filter((x) => x.key !== r.key))}><Trash2 /></Button></div> },
  ];
  const tabItems = items.filter((x) => x.tab === tab);
  const roomCap = (roomId?: string) => Number((roomsQ.data ?? []).find((r) => r.id === roomId)?.capacity ?? 0);
  // Baris kamar selalu memakai kode tarif dan label dari master kamar, bukan label lama yang tersimpan.
  const masterRoomLine = <T extends { tab: ResTab; room_id?: string | undefined; service_code: string; service_name: string }>(x: T): T => {
    if (x.tab !== "KAMAR" || !x.room_id) return x;
    const room = (roomsQ.data ?? []).find((m) => m.id === x.room_id);
    if (!room) return x;
    const code = roomRateCode(room, roomRatesQ.data ?? []);
    return { ...x, service_code: code || x.service_code, service_name: `${room.room_type} · ${room.bed_type}` };
  };
  const roomLines = items.filter((x) => x.tab === "KAMAR").map((x) => ({ key: x.key, room_id: x.room_id, capacity: roomCap(x.room_id), start_date: x.start_date, end_date: x.end_date }));
  const otherRoomLines = editing && editing.tab === "KAMAR" ? roomLines.filter((x) => x.key !== editing.key) : roomLines;
  const paxNum = Number(guest.pax_count || 0);
  const bedPick = bedCapacity(paxNum, roomLines);
  const pickVerdict = bedVerdict(bedPick.diff);
  return <>
    <PageHeader title={editMode ? `Ubah Reservasi ${editQ.data?.code ?? ""}`.trim() : "Buat Reservasi"} description={editMode && editQ.isError ? "Reservasi gagal dimuat." : `Rentang pemakaian: ${range}`}>
      <Link to="/reservasi"><Button variant="outline">Daftar Reservasi</Button></Link>
      {!editMode && <Button variant="outline" onClick={() => { setGuest(emptyGuest); setItems([]); }}>Baru</Button>}
      <Button onClick={() => void save()} disabled={saving || (editMode && !loaded)}>{saving ? "Menyimpan…" : editMode ? "Simpan perubahan" : "Simpan"}</Button>
    </PageHeader>
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[200px_minmax(0,1fr)]">
      <aside className="no-print hidden rounded-xl border bg-card p-3 lg:block">
        <p className="mb-2 px-2 text-[11px] font-bold tracking-wider text-muted-foreground">NAVIGASI</p>
        <nav className="space-y-0.5 text-sm">
          <Link to="/reservasi/baru" className={cn("block rounded-md px-2 py-2 hover:bg-accent", !editMode && "bg-accent font-semibold")}>Buat Reservasi</Link>
          <Link to="/reservasi" className={cn("block rounded-md px-2 py-2 hover:bg-accent", editMode && "bg-accent font-semibold")}>Daftar Reservasi</Link>
          <Link to="/reservasi/denah" className="block rounded-md px-2 py-2 hover:bg-accent">Denah &amp; Ketersediaan</Link>
        </nav>
      </aside>
      <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
      <Panel title="Data Reservasi" className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="No. Reservasi"><Input value="Otomatis saat disimpan" disabled /></Field>
          <Field label="Tanggal"><Input value={fmtDate(todayWIB())} disabled /></Field>
          <Field label="Jenis"><SelectBox label="Jenis" value={guest.kind} onChange={(v) => set("kind", v)} options={[{ value: "INDIVIDU", label: "Individu" }, { value: "ROMBONGAN", label: "Rombongan" }]} /></Field>
          <Field label="Kategori" required><SelectBox label="Kategori" value={guest.category} onChange={(v) => set("category", v)} options={opts(CATEGORY)} /></Field>
        </div>
        <Field label="Nama Pelanggan" required><Input aria-label="Nama Pelanggan" value={guest.guest_name} onChange={(e) => set("guest_name", e.target.value)} /></Field>
        <Field label={guest.kind === "ROMBONGAN" ? "Penanggung Jawab / Koordinator Rombongan" : "Penanggung Jawab (PIC)"}><Input aria-label="Penanggung Jawab" value={guest.pic_name} onChange={(e) => set("pic_name", e.target.value)} /></Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><Field label="Jenis ID"><SelectBox label="Jenis ID" value={guest.id_type} onChange={(v) => set("id_type", v)} options={idRefs.id_types} /></Field><Field label="No. ID"><Input aria-label="No. ID" value={guest.id_number} onChange={(e) => set("id_number", e.target.value)} /></Field></div>
        <Field label="Alamat"><Textarea aria-label="Alamat" value={guest.address} onChange={(e) => set("address", e.target.value)} /></Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><Field label="No. Telepon" required><Input aria-label="No. Telepon" placeholder="08xxxxxxxxxx" value={guest.phone} onChange={(e) => set("phone", e.target.value)} /></Field><Field label="No. Telepon 2"><Input aria-label="No. Telepon 2" value={guest.phone2} onChange={(e) => set("phone2", e.target.value)} /></Field></div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><Field label={guest.kind === "ROMBONGAN" ? "No. Surat / Kode Kloter" : "No. Surat"}><Input aria-label="No. Surat" placeholder={guest.kind === "ROMBONGAN" ? "Contoh: KLOTER-12 / SURAT-001" : ""} value={guest.letter_no} onChange={(e) => set("letter_no", e.target.value)} /></Field><Field label="Jumlah Peserta" required><Input aria-label="Jumlah Peserta" type="number" min={1} value={guest.pax_count} onChange={(e) => set("pax_count", e.target.value)} /></Field></div>
        <Field label="Keterangan"><Textarea aria-label="Keterangan" placeholder="Permintaan khusus, jam tiba, dll." value={guest.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
        <div className="grid grid-cols-1 items-end gap-3 border-t pt-3 sm:grid-cols-2"><div><p className="text-xs text-muted-foreground">Total</p><p className="text-xl font-bold">{rupiah(total)}</p></div><Field label="Potongan"><Input aria-label="Potongan" type="number" min={0} value={guest.discount} disabled={!me?.can("checkout.override")} title={me?.can("checkout.override") ? undefined : "Potongan hanya dapat diberikan oleh petugas yang berwenang."} onChange={(e) => set("discount", e.target.value)} /></Field></div>
      </Panel>
      <Panel className="min-w-0">
        <Tabs value={tab} onValueChange={(v) => setTab(v as ResTab)}><TabsList className="mb-4 h-auto flex-wrap">{RES_TABS.map((t) => <TabsTrigger key={t.key} value={t.key}>{t.label}</TabsTrigger>)}</TabsList></Tabs>
        <div className="mb-3 flex flex-wrap gap-2"><Button onClick={() => setEditing({ key: "", tab, start_date: todayWIB(), end_date: tab === "KAMAR" ? todayWIB() : todayWIB(), nights: 1, service_code: "", service_name: "", price: 0, total: 0, building_code: "", unit_code: "", transit: false })}><Plus /> Tambah</Button><Button variant="outline" disabled={!items.some((x) => x.tab === tab)} onClick={() => { const r = items.find((x) => x.tab === tab); if (r) setEditing(r); }}><Pencil /> Ubah</Button><Button variant="outline" disabled={!tabItems.length} onClick={() => setItems((p) => p.filter((x) => x.tab !== tab))}><Trash2 /> Hapus</Button></div>
        <DataTable cols={cols} rows={tabItems} rowKey={(r) => r.key} empty={`Belum ada ${tab === "KAMAR" ? "kamar" : "fasilitas"} dipilih. Klik Tambah.`} />
        {tab === "KAMAR" && roomLines.length > 0 && paxNum > 0 && (
          <p className="mt-3 rounded-lg border bg-muted/40 px-3 py-2 text-sm">Peserta <b>{num(paxNum)} org</b> · Kamar terpilih <b>{num(bedPick.rooms)} kamar</b> · Kapasitas tempat tidur <b>{num(bedPick.beds)} org</b> · <span className={cn("font-semibold", pickVerdict.cls)}>{pickVerdict.text}</span></p>
        )}
        <p className="mt-3 text-sm text-muted-foreground">Draft · {items.length} baris pemakaian · Total Harga <b className="text-foreground">{rupiah(total)}</b></p>
      </Panel>
      </div>
    </div>
    <ItemDialog item={editing} rooms={roomsQ.data ?? []} facilities={facilitiesQ.data ?? []} pax={Number(guest.pax_count || 1)} otherRoomLines={otherRoomLines} available={available} onClose={() => setEditing(null)} onSave={(x) => { setItems((p) => { const found = p.some((i) => i.key === x.key); return found ? p.map((i) => i.key === x.key ? x : i) : [...p, x]; }); setEditing(null); }} onSaveMany={(xs) => { setItems((p) => [...p, ...xs]); setEditing(null); }} />
  </>;
}

function ItemDialog({ item, rooms, facilities, pax, otherRoomLines, available, onClose, onSave, onSaveMany }: { item: DraftItem | null; rooms: Row[]; facilities: Row[]; pax: number; otherRoomLines: BedLine[]; available: (u: Row, s: string, e: string, except?: string) => boolean; onClose: () => void; onSave: (x: DraftItem) => void; onSaveMany: (xs: DraftItem[]) => void }) {
  const [draft, setDraft] = useState<DraftItem | null>(item);
  const [unitId, setUnitId] = useState("");
  const [picks, setPicks] = useState<string[]>([]);
  const [transit, setTransit] = useState(false);
  const [duration, setDuration] = useState<"8" | "12">("8");
  const [manasikCat, setManasikCat] = useState<ManasikCategory>("DEWASA");
  const { priceFor } = usePeriodPrices();
  const { facility_rates } = useRefLists();
  if (item?.key !== draft?.key || item?.tab !== draft?.tab) {
    setDraft(item); setUnitId(item?.room_id ?? item?.facility_id ?? ""); setPicks([]); setTransit(false);
    setDuration(String(item?.service_name ?? "").includes("· 12 jam") ? "12" : "8");
    setManasikCat(String(item?.service_name ?? "").includes("· Anak/Pelajar") ? "ANAK" : "DEWASA");
  }
  if (!item || !draft) return <Dialog open={false} onOpenChange={onClose} />;
  const source = item.tab === "KAMAR" ? rooms : facilities.filter((f) => f.kind === item.tab);
  const unit = source.find((u) => u.id === unitId);
  const transitSingle = item.tab === "KAMAR" && draft.transit;
  const effectiveEnd = transitSingle ? draft.start_date : draft.end_date;
  const validDates = !!draft.start_date && !!effectiveEnd && effectiveEnd >= draft.start_date;
  const isAvailable = unit && validDates ? available(unit, draft.start_date, effectiveEnd, item.key) : false;
  const isRoom = item.tab === "KAMAR";
  const tabKey = item.tab;
  const meeting = isMeetingKind(tabKey);
  const manasik = tabKey === "MANASIK";
  const bulk = !item.key;
  const baseOf = (u: Row, dur: "8" | "12" = duration, cat: ManasikCategory = manasikCat) => {
    const x = facilityRateOf(facility_rates, String(u.code));
    if (meeting) return (dur === "12" ? x.rate_12 : x.rate_8) ?? 0;
    if (manasik) return (cat === "ANAK" ? x.rate_child : x.rate_adult) ?? 0;
    return Number(u.rate ?? 0);
  };
  const labelOf = (u: Row, dur: "8" | "12" = duration, cat: ManasikCategory = manasikCat) => {
    if (isRoom) return `${u.room_type} · ${u.bed_type}`;
    if (meeting) return `${u.name} · ${dur} jam`;
    if (manasik) return `${u.name} · ${manasikLabel(cat)}`;
    return String(u.name ?? "");
  };
  const priceOf = (u: Row, dur: "8" | "12" = duration, cat: ManasikCategory = manasikCat) =>
    priceFor(String(u.code), baseOf(u, dur, cat), draft.start_date) * (isRoom && u.rate_unit === "org" ? Number(u.capacity) : manasik ? pax : 1);
  const applyUnit = (u: Row, dur: "8" | "12" = duration, cat: ManasikCategory = manasikCat) => {
    const price = priceOf(u, dur, cat);
    setDraft((p) => p ? { ...p, service_code: u.code, service_name: labelOf(u, dur, cat), price, total: price * unitsFor(tabKey, p.start_date, p.end_date), building_code: u.buildings?.code ?? "", unit_code: u.code, ...(isRoom ? { room_id: u.id } : { facility_id: u.id }) } : p);
  };
  const choose = (id: string, dur: "8" | "12" = duration, cat: ManasikCategory = manasikCat) => {
    setUnitId(id);
    const u = source.find((x) => x.id === id);
    if (u) applyUnit(u, dur, cat);
  };
  const onDuration = (v: string) => {
    const d: "8" | "12" = v === "12" ? "12" : "8";
    setDuration(d);
    if (unitId) choose(unitId, d, manasikCat);
  };
  const onManasikCat = (v: string) => {
    const c: ManasikCategory = v === "ANAK" ? "ANAK" : "DEWASA";
    setManasikCat(c);
    if (unitId) choose(unitId, duration, c);
  };
  const togglePick = (id: string) => setPicks((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  if (bulk) {
    const useTransit = isRoom && transit;
    const end = useTransit ? draft.start_date : draft.end_date;
    const n = unitsFor(item.tab, draft.start_date, end);
    const freeOf = (u: Row) => validDates && available(u, draft.start_date, end);
    const chosen = source.filter((u) => picks.includes(u.id) && freeOf(u));
    const bulkPick = bedCapacity(pax, [...otherRoomLines, ...chosen.map((u) => ({ room_id: u.id, capacity: Number(u.capacity ?? 0), start_date: draft.start_date, end_date: end }))]);
    const bulkVerdict = bedVerdict(bulkPick.diff);
    const submitBulk = (): void => {
      if (!validDates) { toast.error("Pilih rentang tanggal yang benar."); return; }
      if (!chosen.length) { toast.error(`Pilih minimal satu ${isRoom ? "kamar" : "fasilitas"} yang tersedia.`); return; }
      onSaveMany(chosen.map((u) => {
        const price = priceOf(u);
        return {
          key: crypto.randomUUID(), tab: item.tab as ResTab, start_date: draft.start_date, end_date: end, nights: n,
          service_code: u.code, service_name: labelOf(u),
          price, total: price * n, building_code: u.buildings?.code ?? "", unit_code: u.code, transit: isRoom ? transit : false,
          ...(isRoom ? { room_id: u.id } : { facility_id: u.id }),
        };
      }));
    };
    const setStart = (s: string) => setDraft({ ...draft, start_date: s, end_date: !s ? s : draft.end_date < s ? s : draft.end_date });
    return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-4xl"><DialogHeader className="text-left"><DialogTitle>{isRoom ? "Tambah Kamar" : "Tambah Fasilitas"}</DialogTitle></DialogHeader>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label={isRoom ? "Check In" : "Mulai"} required><Input aria-label={isRoom ? "Check In" : "Mulai"} type="date" value={draft.start_date} onChange={(e) => setStart(e.target.value)} /></Field>
        {isRoom && <Field label="Durasi (malam)"><Input aria-label="Durasi (malam)" type="number" min={1} value={n} onChange={(e) => { const v = Math.max(1, Number(e.target.value) || 1); setTransit(false); setDraft({ ...draft, end_date: addDays(draft.start_date, v) }); }} /></Field>}
        <Field label={isRoom ? "Check Out" : "Selesai"} required><Input aria-label={isRoom ? "Check Out" : "Selesai"} type="date" min={draft.start_date} value={end} onChange={(e) => { if (isRoom) setTransit(false); setDraft({ ...draft, end_date: e.target.value < draft.start_date ? draft.start_date : e.target.value }); }} /></Field>
      </div>
      {isRoom && <label className="flex w-fit cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-primary" checked={transit} onChange={(e) => setTransit(e.target.checked)} /> Transit (1 hari)</label>}
      {(meeting || manasik) && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {meeting && <Field label="Durasi pakai" required><SelectBox label="Durasi pakai" value={duration} onChange={onDuration} options={[{ value: "8", label: "8 jam" }, { value: "12", label: "12 jam" }]} /></Field>}
          {manasik && <Field label="Kategori peserta" required><SelectBox label="Kategori peserta" value={manasikCat} onChange={onManasikCat} options={MANASIK_CATEGORIES.map((x) => ({ value: x.value, label: x.label }))} /></Field>}
        </div>
      )}
      <UnitPicker key={`bulk-${item.tab}`} units={source} tab={item.tab} validDates={validDates} priceOf={priceOf} isFree={freeOf} initialBuilding="ALL" bulk picks={picks} onTogglePick={togglePick} />
      <DialogFooter className="items-center sm:justify-between">
        <div className="mr-auto text-sm text-muted-foreground"><p>{chosen.length} dipilih · {n} {isRoom ? "malam" : "hari"}</p>{isRoom && <p className="mt-0.5 text-xs">Peserta {pax} org · {bulkPick.rooms} kamar terpilih · Kapasitas tempat tidur {bulkPick.beds} org · <span className={cn("font-semibold", bulkVerdict.cls)}>{bulkVerdict.text}</span></p>}</div>
        <Button variant="outline" onClick={onClose}>Batal</Button>
        <Button onClick={submitBulk} disabled={!picks.length}>Tambahkan</Button>
      </DialogFooter>
    </DialogContent></Dialog>;
  }
  const nights = unitsFor(item.tab, draft.start_date, effectiveEnd);
  const unitPrice = unit ? priceOf(unit) : 0;
  const singlePick = bedCapacity(pax, unit ? [...otherRoomLines, { room_id: unit.id, capacity: Number(unit.capacity ?? 0), start_date: draft.start_date, end_date: draft.end_date }] : otherRoomLines);
  const singleVerdict = bedVerdict(singlePick.diff);
  const submit = () => {
    if (!unit || !validDates) return toast.error("Pilih unit dan rentang tanggal yang benar.");
    if (!isAvailable) {
      const status = String(unit.status ?? "READY");
      const label = isRoom ? (ROOM_STATUS[status] ?? status) : (FACILITY_STATUS[status] ?? status);
      return toast.error(!unitReady(unit.status) ? `Unit belum siap dipakai (${label}).` : "Unit sudah terpakai pada rentang tersebut.");
    }
    onSave({ ...draft, end_date: effectiveEnd, key: draft.key || crypto.randomUUID(), nights, price: unitPrice, total: unitPrice * nights });
    return;
  };
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-4xl"><DialogHeader><DialogTitle>{item.key ? "Ubah" : "Tambah"} Pemakaian</DialogTitle><DialogDescription>Ketersediaan diperiksa terhadap reservasi aktif.</DialogDescription></DialogHeader><div className="grid grid-cols-1 gap-3">
    <UnitPicker key={`single-${item.key}-${item.tab}`} units={source} tab={item.tab} validDates={validDates} priceOf={priceOf} isFree={(u) => available(u, draft.start_date, draft.end_date, item.key)} initialBuilding={draft.building_code || "ALL"} selectedId={unitId} onSelect={choose} />
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><Field label="Mulai" required><Input aria-label="Mulai" type="date" value={draft.start_date} onChange={(e) => setDraft({ ...draft, start_date: e.target.value, ...(item.tab === "KAMAR" && draft.transit ? { end_date: e.target.value } : {}) })} /></Field><Field label="Selesai" required><Input aria-label="Selesai" type="date" value={effectiveEnd} min={draft.start_date} onChange={(e) => setDraft({ ...draft, end_date: e.target.value < draft.start_date ? draft.start_date : e.target.value, transit: false })} /></Field></div>
    {(meeting || manasik) && (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {meeting && <Field label="Durasi pakai" required><SelectBox label="Durasi pakai" value={duration} onChange={onDuration} options={[{ value: "8", label: "8 jam" }, { value: "12", label: "12 jam" }]} /></Field>}
        {manasik && <Field label="Kategori peserta" required><SelectBox label="Kategori peserta" value={manasikCat} onChange={onManasikCat} options={MANASIK_CATEGORIES.map((x) => ({ value: x.value, label: x.label }))} /></Field>}
      </div>
    )}
    {unit && <div className={`rounded-lg border p-3 text-sm ${isAvailable ? "border-success/30 bg-success/10" : "border-destructive/30 bg-destructive/10"}`}><b>{isAvailable ? "Unit tersedia" : "Unit tidak tersedia"}</b><p>{nights} {item.tab === "KAMAR" ? "malam" : "hari"} × {rupiah(unitPrice)} = <b>{rupiah(unitPrice * nights)}</b></p>{item.tab === "KAMAR" && <p className="mt-1 text-xs text-muted-foreground">Peserta {pax} org · {singlePick.rooms} kamar terpilih · Kapasitas tempat tidur {singlePick.beds} org · <span className={cn("font-semibold", singleVerdict.cls)}>{singleVerdict.text}</span></p>}</div>}
    {item.tab === "KAMAR" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.transit} onChange={(e) => setDraft({ ...draft, transit: e.target.checked, ...(e.target.checked ? { end_date: draft.start_date } : {}) })} /> Transit (1 hari)</label>}
  </div><DialogFooter><Button variant="outline" onClick={onClose}>Batal</Button><Button onClick={submit}>Simpan baris</Button></DialogFooter></DialogContent></Dialog>;
}

export function ReservationList() {
  const { data: me } = useMe(); const qc = useQueryClient();
  const [search, setSearch] = useState(""); const [tab, setTab] = useState("AKTIF"); const [category, setCategory] = useState("ALL"); const [pay, setPay] = useState("ALL"); const [fCode, setFCode] = useState(""); const [fGuest, setFGuest] = useState(""); const [fPhone, setFPhone] = useState(""); const [picks, setPicks] = useState<string[]>([]); const [page, setPage] = useState(1); const [size, setSize] = useState(25); const [selected, setSelected] = useState<Row | null>(null); const [payment, setPayment] = useState<Row | null>(null); const [cancel, setCancel] = useState<Row | null>(null); const [alloc, setAlloc] = useState<Row | null>(null);   const [confirm, setConfirm] = useState<{ title: string; detail: string; action: string; run: () => Promise<void> } | null>(null); const { openExcel, openPdf } = useExportPreview(); const settings = useAppSettings();
  const q = useQuery({ queryKey: ["reservations", "management"], queryFn: () => fetchAll(() => db("reservations").select("*, reservation_items(*), payments(*)").order("created_at", { ascending: false })) });
  const all = q.data ?? [];
  const statusOfTab = (r: Row, t: string) => t === "SEMUA" ? true : t === "AKTIF" ? ["BOOKING", "CHECKIN"].includes(String(r.status)) : t === "SELESAI" ? r.status === "CHECKOUT" : r.status === "BATAL";
  const dueOf = (r: Row) => Math.max(0, Number(r.total ?? 0) - Number(r.paid ?? 0));
  const payOf = (r: Row) => { const total = Number(r.total ?? 0); const paid = Number(r.paid ?? 0); return total <= 0 ? "BELUM" : paid >= total ? "LUNAS" : "BELUM"; };
  const payMatch = (r: Row) => pay === "ALL" || payOf(r) === pay;
  const keyword = search.trim().toLowerCase();
  const matchSearch = (r: Row) => !keyword || `${r.code} ${r.guest_name} ${r.phone} ${r.phone2 ?? ""} ${r.letter_no ?? ""}`.toLowerCase().includes(keyword);
  const base = all.filter((r) => matchSearch(r) && (category === "ALL" || r.category === category) && payMatch(r));
  const counts: Record<string, number> = { AKTIF: base.filter((r) => statusOfTab(r, "AKTIF")).length, SELESAI: base.filter((r) => statusOfTab(r, "SELESAI")).length, BATAL: base.filter((r) => statusOfTab(r, "BATAL")).length, SEMUA: base.length };
  const rows = base.filter((r) => statusOfTab(r, tab) && (!fCode.trim() || String(r.code ?? "").toLowerCase().includes(fCode.trim().toLowerCase())) && (!fGuest.trim() || String(r.guest_name ?? "").toLowerCase().includes(fGuest.trim().toLowerCase())) && (!fPhone.trim() || `${r.phone ?? ""} ${r.phone2 ?? ""}`.toLowerCase().includes(fPhone.trim().toLowerCase())));
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const cur = Math.min(page, pages);
  const pageRows = rows.slice((cur - 1) * size, cur * size);
  const resetFilter = () => { setSearch(""); setTab("AKTIF"); setCategory("ALL"); setPay("ALL"); setFCode(""); setFGuest(""); setFPhone(""); setPicks([]); setPage(1); };
  const apply = async (r: Row, action: string): Promise<void> => {
    const next = action === "CHECKIN" ? "CHECKIN" : action === "CHECKOUT" ? "CHECKOUT" : "BATAL";
    const failMsg = action === "CHECKIN" ? "Check-in gagal." : action === "CHECKOUT" ? "Check-out gagal." : "Pembatalan gagal.";
    // Compare-and-swap on status: reject when another officer already changed this reservation.
    const res = await db("reservations").update({ status: next }).eq("id", r.id).eq("status", r.status).select("id");
    if (res.error) {
      toast.error(failMsg);
      return;
    }
    if ((res.data ?? []).length === 0) {
      toast.error("Status reservasi sudah diubah petugas lain. Muat ulang halaman.");
      void qc.invalidateQueries();
      return;
    }
    if (action === "CHECKIN") {
      for (const x of r.reservation_items ?? []) if (x.room_id) await db("rooms").update({ status: "READY" }).eq("id", x.room_id);
    } else if (action === "CHECKOUT") {
      // Hindari baris pemeriksaan ganda bila unit sudah diminta cek sebelum check-out.
      const ex = await db("clearances").select("unit_code").eq("reservation_id", r.id);
      const have = new Set(((ex.data ?? []) as Row[]).map((x) => String(x.unit_code ?? "-")));
      for (const x of r.reservation_items ?? []) {
        if (x.room_id) await db("rooms").update({ status: "DIRTY" }).eq("id", x.room_id);
        // Fasilitas yang selesai dipakai perlu dibersihkan. Jangan ubah status perbaikan atau ditutup.
        if (x.facility_id) await db("facilities").update({ status: "DIRTY" }).eq("id", x.facility_id).in("status", ["READY", "DIRTY", "CLEANING"]);
        const unit = String(x.unit_code ?? "-");
        if (have.has(unit)) continue;
        const ins = await db("clearances").insert({ reservation_id: r.id, unit_code: unit });
        if (!ins.error) have.add(unit);
      }
    } else {
      setCancel(null);
    }
    await audit(action, "Reservasi", r.code); toast.success(`Status ${r.code} diperbarui.`); void qc.invalidateQueries();
    return;
  };
  const mutate = async (r: Row, action: string) => {
    if (action === "CHECKIN") {
      const units = (r.reservation_items ?? []).length;
      if (!units) {
        toast.error("Belum ada kamar/unit yang dialokasikan. Tambahkan unit terlebih dahulu.");
        return;
      }
      const list: Row[] = r.reservation_items ?? [];
      const roomIds = list.map((x) => x.room_id).filter(Boolean);
      const facIds = list.map((x) => x.facility_id).filter(Boolean);
      const [rs, fs] = await Promise.all([
        roomIds.length ? db("rooms").select("code,status").in("id", roomIds) : Promise.resolve({ data: [] as Row[], error: null }),
        facIds.length ? db("facilities").select("code,status").in("id", facIds) : Promise.resolve({ data: [] as Row[], error: null }),
      ]);
      const blocked = [
        ...((rs.data ?? []) as Row[]).filter((x) => unitBlocked("KAMAR", x.status)).map((x) => `${x.code} (${ROOM_STATUS[x.status] ?? x.status})`),
        ...((fs.data ?? []) as Row[]).filter((x) => unitBlocked("FASILITAS", x.status)).map((x) => `${x.code} (${FACILITY_STATUS[x.status] ?? x.status})`),
      ];
      if (blocked.length) {
        toast.error(`Check-in ditolak. Unit sedang perbaikan atau ditutup: ${blocked.join(", ")}.`);
        return;
      }
      if (r.kind === "ROMBONGAN") {
        setConfirm({ title: "Check-in rombongan?", detail: `Check-in rombongan ${r.guest_name} untuk ${units} unit?`, action: "Check-in rombongan", run: () => apply(r, "CHECKIN") });
        return;
      }
    } else if (action === "CHECKOUT") {
      if (Number(r.total) > Number(r.paid) && !me?.can("checkout.override")) {
        toast.error("Masih ada tagihan. Lakukan pelunasan sebelum check-out.");
        return;
      }
      if (Number(r.total) > Number(r.paid)) {
        setConfirm({ title: "Check-out dengan override?", detail: "Tagihan belum lunas. Tetap check-out dengan override?", action: "Check-out", run: () => apply(r, "CHECKOUT") });
        return;
      }
    }
    await apply(r, action);
  };
  const deletePermanent = async (r: Row): Promise<void> => {
    const res = await db("reservations").delete().eq("id", r.id).select("id");
    if (res.error || (res.data ?? []).length === 0) {
      toast.error("Reservasi gagal dihapus permanen. Periksa hak akses Anda.");
      return;
    }
    await audit("HAPUS", "Reservasi", `${r.code} · ${r.guest_name} (hapus permanen)`);
    toast.success(`Reservasi ${r.code} dihapus permanen.`);
    void qc.invalidateQueries();
  };
  const requestClearance = async (r: Row): Promise<void> => {
    const items = (r.reservation_items ?? []) as Row[];
    if (!items.length) {
      toast.error("Belum ada unit yang dapat diperiksa.");
      return;
    }
    const ex = await db("clearances").select("unit_code").eq("reservation_id", r.id);
    const have = new Set(((ex.data ?? []) as Row[]).map((x) => String(x.unit_code ?? "-")));
    const rows = items.filter((x) => !have.has(String(x.unit_code ?? "-"))).map((x) => ({ reservation_id: r.id, unit_code: x.unit_code ?? "-" }));
    if (!rows.length && !ex.error) {
      toast.info("Semua unit sudah masuk daftar pemeriksaan check-out.");
      return;
    }
    const list = rows.length ? rows : items.map((x) => ({ reservation_id: r.id, unit_code: x.unit_code ?? "-" }));
    const ins = await db("clearances").insert(list);
    if (ins.error) {
      toast.error("Permintaan cek gagal disimpan. Periksa hak akses Anda.");
      return;
    }
    await audit("MINTA CEK", "Check-out", `${r.code} · ${list.length} unit`);
    toast.success(`${list.length} unit dimasukkan ke daftar pemeriksaan check-out.`);
    void qc.invalidateQueries();
  };
  const exportSheet = () => {
    const filter = `Filter: ${tab === "SEMUA" ? "Semua status" : tab === "AKTIF" ? "Aktif" : tab === "SELESAI" ? "Selesai" : "Dibatalkan"}${category !== "ALL" ? ` · Kategori: ${CATEGORY[category]}` : ""}${pay !== "ALL" ? ` · Pembayaran: ${pay === "LUNAS" ? "Lunas" : "Belum lunas"}` : ""}${search.trim() ? ` · Pencarian: ${search.trim()}` : ""}`;
    const data: (string | number)[][] = rows.map((r) => {
      const its: Row[] = r.reservation_items ?? [];
      const starts = its.map((x) => String(x.start_date)).sort();
      const ends = its.map((x) => String(x.end_date)).sort();
      const total = Number(r.total ?? 0);
      const paid = Number(r.paid ?? 0);
      const due = Math.max(0, total - paid);
      return [
        r.code,
        invoiceNo(r.code, r.reserved_at),
        r.guest_name,
        CATEGORY[r.category] ?? r.category,
        Number(r.pax_count ?? 1),
        starts.length ? `${starts[0]} s/d ${ends.at(-1)}` : "-",
        RES_STATUS[r.status] ?? r.status,
        rupiah(total),
        rupiah(paid),
        rupiah(due),
        due <= 0 && total > 0 ? "Lunas" : paid > 0 ? "DP" : "Belum bayar",
      ];
    });
    const tTotal = rows.reduce((s, r) => s + Number(r.total ?? 0), 0);
    const tPaid = rows.reduce((s, r) => s + Number(r.paid ?? 0), 0);
    const tDue = rows.reduce((s, r) => s + Math.max(0, Number(r.total ?? 0) - Number(r.paid ?? 0)), 0);
    return {
      title: "Laporan Daftar Reservasi",
      filename: `daftar-reservasi-${todayWIB()}.xlsx`,
      subtitle: "Semua periode",
      lines: [filter],
      summary: [
        { label: "Jumlah reservasi", value: num(rows.length) },
        { label: "Total tagihan", value: rupiah(tTotal) },
        { label: "Dibayar", value: rupiah(tPaid) },
        { label: "Sisa", value: rupiah(tDue) },
      ],
      sections: [{
        headers: ["No. Transaksi", "No. Invoice", "Pemesan", "Kategori", "Jumlah Orang", "Periode", "Status", "Tagihan", "Dibayar", "Sisa Bayar", "Keterangan"],
        rows: data,
        total: ["TOTAL", "-", "-", "-", "-", "-", "-", rupiah(tTotal), rupiah(tPaid), rupiah(tDue), "-"],
      }],
      signatures: sign2(),
    };
  };
  const detailSheet = (r: Row) => {
    const inv = invoiceNo(r.code, r.reserved_at);
    const items: Row[] = r.reservation_items ?? [];
    const pays: Row[] = [...(r.payments ?? [])].sort((a, b) => String(a.created_at ?? a.paid_at ?? "").localeCompare(String(b.created_at ?? b.paid_at ?? "")));
    const subtotal = items.reduce((s, x) => s + Number(x.total ?? 0), 0) || Number(r.subtotal ?? 0);
    const total = Number(r.total ?? 0);
    const paid = Number(r.paid ?? 0);
    const due = Math.max(0, total - paid);
    const discount = Number(r.discount ?? 0);
    const starts = items.map((x) => String(x.start_date)).sort();
    const ends = items.map((x) => String(x.end_date)).sort();
    const period = starts.length ? `${fmtDateLong(starts[0])} – ${fmtDateLong(ends.at(-1))}` : "-";
    let cumulative = 0;
    const payRows: (string | number)[][] = pays.map((p) => {
      cumulative += Number(p.amount ?? 0);
      return [String(p.receipt_no ?? "-"), fmtDateTimeWIB(p.created_at ?? p.paid_at), String(PAY_METHOD[p.method] ?? p.method ?? "-"), rupiah(p.amount), cumulative >= total ? "Pelunasan" : "Pembayaran"];
    });
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return {
      title: "Invoice",
      filename: `invoice-${String(r.code).toLowerCase().replace(/[^a-z0-9]+/g, "-")}.xlsx`,
      subtitle: `Nomor: ${inv} · Ref. Transaksi: ${r.code}`,
      meta: [
        { label: "Ditagihkan kepada", value: String(r.guest_name ?? "-") },
        { label: "Penanggung jawab / No. HP", value: `${r.pic_name || "-"} / ${r.phone || "-"}` },
        { label: "Periode menginap / pemakaian", value: period },
        { label: "Kategori / Jumlah peserta", value: `${CATEGORY[r.category] ?? r.category} / ${r.pax_count ?? 1} orang` },
        { label: "Tanggal invoice", value: fmtDateLong(r.reserved_at) },
        { label: "Status", value: RES_STATUS[r.status] ?? String(r.status ?? "-") },
      ],
      sections: [
        {
          title: "A. Rincian Sewa",
          headers: ["No", "Unit", "Satuan", "Tarif", "Subtotal"],
          rows: items.map((x, i) => [i + 1, x.tab === "KAMAR" ? `Kamar ${x.unit_code ?? "-"}` : String(x.service_name || x.unit_code || "-"), `${x.nights ?? 1} ${x.tab === "KAMAR" ? "malam" : "hari"}`, rupiah(x.price), rupiah(x.total)]),
          total: ["", "Total sewa", "", "", rupiah(subtotal)],
        },
        {
          title: "Riwayat pembayaran",
          headers: ["No. Kwitansi", "Waktu (WIB)", "Metode", "Nominal", "Status"],
          rows: payRows,
          empty: "Belum ada pembayaran.",
        },
      ],
      totals: [
        { label: "Total sewa", value: rupiah(subtotal) },
        ...(discount > 0 ? [{ label: "Potongan", value: `- ${rupiah(discount)}` }] : []),
        { label: "TOTAL TAGIHAN", value: rupiah(total), strong: true },
        { label: "Sudah dibayar", value: rupiah(paid) },
        { label: "SISA TAGIHAN", value: rupiah(due), strong: true },
      ],
      note: [
        `Terbilang: ${terbilang(total)}`,
        `Pembayaran melalui rekening penampung resmi — Bank : ${settings["bank.name"] || "Hubungi Bagian Keuangan"}; No. Rek. : ${settings["bank.account"] || "Hubungi Bagian Keuangan"}; Atas nama : ${settings["bank.holder"] || "RPL BLU UPT Asrama Haji Jakarta"}.`,
        `Cantumkan nomor ${inv} pada berita transfer. Pembayaran sah dibuktikan dengan kwitansi KWT bernomor.`,
        `Verifikasi keaslian: ${origin}/verifikasi — nomor ${String(r.code ?? "-")}, kode verifikasi ${(String(r.verify_code ?? "").match(/.{1,4}/g) ?? ["-"]).join("-")}.`,
      ].join("\n"),
      signatures: {
        place: "Jakarta",
        date: fmtDateLong(todayWIB()),
        blocks: [
          { title: "Pemesan / Penanggung Jawab,", ...(r.guest_name ? { name: String(r.guest_name) } : {}) },
          { title: "Mengetahui,", role: "Bendahara Penerimaan" },
        ],
      },
    };
  };
  const toggleRow = (id: string) => setPicks((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const toggleAllPage = () => {
    const ids = pageRows.map((r) => String(r.id));
    setPicks((p) => (pageRows.length > 0 && ids.every((id) => p.includes(id)) ? p.filter((id) => !ids.includes(id)) : [...new Set([...p, ...ids])]));
  };
  const jadwalSheet = () => {
    const list = rows.filter((r) => picks.includes(String(r.id)));
    const data: (string | number)[][] = [];
    for (const r of list) for (const x of ((r.reservation_items ?? []) as Row[])) data.push([r.code, String(r.guest_name ?? "-"), fmtDate(x.start_date), fmtDate(x.end_date), x.tab === "KAMAR" ? `Kamar ${x.unit_code ?? "-"}` : String(x.service_name ?? x.unit_code ?? "-"), String(x.building_code ?? "-")]);
    return {
      title: "Jadwal Pemakaian Reservasi",
      filename: `jadwal-reservasi-${todayWIB()}.xlsx`,
      subtitle: `Dicetak ${fmtDateLong(todayWIB())}`,
      sections: [{ headers: ["No. Reservasi", "Pelanggan", "Mulai", "Selesai", "Unit / Layanan", "Gedung"], rows: data }],
      signatures: sign2(),
    };
  };
  const tabsList: [string, string][] = [["AKTIF", "Aktif"], ["SELESAI", "Selesai"], ["BATAL", "Dibatalkan"], ["SEMUA", "Semua"]];
  return <><PageHeader title="Daftar Reservasi" description="Cari, kelola check-in, permintaan cek unit, pelunasan, dan check-out manual."><Button variant="outline" onClick={() => openPdf(exportSheet())}><Printer /> Cetak PDF</Button><Button variant="outline" disabled={q.isLoading || q.isError || !rows.length} onClick={() => openExcel(exportSheet())}><Download /> Unduh laporan</Button>{me?.can("reservation.create") && <Link to="/reservasi/baru"><Button><Plus /> Reservasi baru</Button></Link>}</PageHeader><PrintHeader title="Daftar Reservasi" doc={officialDocNo("RSV")} lines={[`Filter: ${tab === "SEMUA" ? "Semua status" : tab === "AKTIF" ? "Aktif" : tab === "SELESAI" ? "Selesai" : "Dibatalkan"}${category !== "ALL" ? ` · Kategori: ${CATEGORY[category]}` : ""}${search.trim() ? ` · Pencarian: ${search.trim()}` : ""}`, `Dicetak: ${fmtDate(todayWIB())}`]} />
    <Panel>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Cari reservasi" className="pl-9" placeholder="Cari nama, No. Transaksi (TRX), No. Invoice, PIC, atau No. HP" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></div>
        <SelectBox label="Status bayar" className="w-full min-w-0 sm:w-44" value={pay} onChange={(v) => { setPay(v); setPage(1); }} options={[{ value: "ALL", label: "Semua status bayar" }, { value: "LUNAS", label: "Lunas" }, { value: "BELUM", label: "Belum lunas" }]} />
        <div className="flex flex-wrap items-center gap-0.5 rounded-lg border bg-muted/40 p-1">
          {tabsList.map(([k, l]) => <button key={k} type="button" onClick={() => { setTab(k); setPage(1); }} className={cn("inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors", tab === k ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-accent hover:text-foreground")}>{l} <span className={cn("rounded-full px-1.5 text-[11px]", tab === k ? "bg-primary-foreground/20" : "bg-background")}>{counts[k]}</span></button>)}
        </div>
        <Button variant="outline" size="sm" className="h-9" onClick={resetFilter}><RotateCcw /> Reset Filter</Button>
      </div>
      <div className="mb-3 flex flex-wrap gap-1 border-b">
        {([["ALL", "Semua kategori"], ...Object.entries(CATEGORY)] as [string, string][]).map(([k, l]) => {
          const n = all.filter((r) => matchSearch(r) && payMatch(r) && statusOfTab(r, tab) && (k === "ALL" || r.category === k)).length;
          return <button key={k} type="button" onClick={() => { setCategory(k); setPage(1); }} className={cn("cursor-pointer border-b-2 px-3 py-2 text-xs font-medium transition-colors", category === k ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{l} <span className="ml-1 text-[11px] text-muted-foreground">{n}</span></button>;
        })}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-muted/50 px-3 py-2">
        {me?.can("reservation.create") && <Link to="/reservasi/baru"><Button size="sm"><Plus /> Reservasi Baru</Button></Link>}
        <Button size="sm" variant="outline" disabled={!picks.length} onClick={() => { const r = rows.find((x) => picks.includes(String(x.id))); if (r) setSelected(r); }}><Eye /> Buka</Button>
        <Button size="sm" variant="outline" disabled={!picks.length} onClick={() => openPdf(jadwalSheet())}><Printer /> Cetak Jadwal</Button>
        <span className="ml-auto text-xs text-muted-foreground">Klik dua kali baris untuk membuka detail</span>
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="bg-muted/60 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="w-9 px-3 py-2.5"><input type="checkbox" aria-label="Pilih semua baris" className="h-4 w-4 accent-primary" checked={pageRows.length > 0 && pageRows.every((r) => picks.includes(String(r.id)))} onChange={toggleAllPage} /></th>
                <th className="px-2 py-2.5">#</th><th className="px-2 py-2.5">Kode Reservasi</th><th className="px-2 py-2.5">No. Kuitansi</th><th className="px-2 py-2.5">Tgl. Reservasi</th><th className="px-2 py-2.5">Tgl. Penggunaan</th><th className="px-2 py-2.5">Fasilitas Digunakan</th><th className="px-2 py-2.5">Nama Pelanggan</th><th className="px-2 py-2.5">No. Telepon</th><th className="px-2 py-2.5">Keterangan</th><th className="px-2 py-2.5 text-right">Total Harga</th><th className="px-2 py-2.5">Status</th>
              </tr>
              <tr className="border-t bg-card">
                <th></th><th></th>
                <th className="px-2 py-1.5"><Input aria-label="Filter kode reservasi" className="h-8 text-xs font-normal normal-case" placeholder="Cari kode…" value={fCode} onChange={(e) => { setFCode(e.target.value); setPage(1); }} /></th>
                <th></th><th></th><th></th><th></th>
                <th className="px-2 py-1.5"><Input aria-label="Filter nama pelanggan" className="h-8 text-xs font-normal normal-case" placeholder="Cari nama…" value={fGuest} onChange={(e) => { setFGuest(e.target.value); setPage(1); }} /></th>
                <th className="px-2 py-1.5"><Input aria-label="Filter no telepon" className="h-8 text-xs font-normal normal-case" placeholder="Cari telepon…" value={fPhone} onChange={(e) => { setFPhone(e.target.value); setPage(1); }} /></th>
                <th></th><th></th><th></th><th></th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((r, i) => {
                const its = (r.reservation_items ?? []) as Row[];
                const receipts = ((r.payments ?? []) as Row[]).map((p) => String(p.receipt_no ?? "")).filter(Boolean);
                const periods = [...new Set(its.map((x) => `${fmtDate(x.start_date)} - ${fmtDate(x.end_date)}`))];
                return <tr key={String(r.id)} className={cn("border-t align-top hover:bg-accent/40", picks.includes(String(r.id)) && "bg-accent/40")} onDoubleClick={() => setSelected(r)}>
                  <td className="px-3 py-3"><input type="checkbox" aria-label={`Pilih ${r.code}`} className="h-4 w-4 accent-primary" checked={picks.includes(String(r.id))} onChange={() => toggleRow(String(r.id))} /></td>
                  <td className="tabular px-2 py-3 text-muted-foreground">{(cur - 1) * size + i + 1}</td>
                  <td className="whitespace-nowrap px-2 py-3"><button type="button" className="font-mono text-xs font-semibold text-primary hover:underline" onClick={() => setSelected(r)}>{r.code}</button>{r.kind === "ROMBONGAN" && <span className="ml-1.5 rounded-full border border-info/40 bg-info/10 px-1.5 py-0.5 text-[10px] font-semibold text-info">Rombongan</span>}</td>
                  <td className="whitespace-nowrap px-2 py-3 font-mono text-xs">{receipts.length ? receipts.map((k) => <span key={k} className="block">{k}</span>) : "-"}</td>
                  <td className="whitespace-nowrap px-2 py-3">{fmtDate(r.reserved_at)}</td>
                  <td className="px-2 py-3">{periods.length ? periods.map((p) => <span key={p} className="block whitespace-nowrap text-xs">{p}</span>) : "-"}</td>
                  <td className="px-2 py-3">{its.length ? its.map((x, j) => <span key={j} className="block text-xs"><span className="text-muted-foreground">{x.tab === "KAMAR" ? "Kamar" : (RES_TABS.find((t) => t.key === x.tab)?.label ?? x.tab)} · </span>{x.tab === "KAMAR" ? `Kamar ${x.unit_code ?? "-"}` : String(x.service_name || x.unit_code || "-")}</span>) : "-"}</td>
                  <td className="px-2 py-3"><b>{r.guest_name}</b><span className="block text-xs text-muted-foreground">{CATEGORY[r.category] ?? r.category} · {r.pax_count} org</span></td>
                  <td className="whitespace-nowrap px-2 py-3 text-xs">{r.phone || "-"}{r.phone2 ? <span className="block text-muted-foreground">{r.phone2}</span> : null}</td>
                  <td className="max-w-[220px] px-2 py-3 text-xs text-muted-foreground">{r.notes || "-"}</td>
                  <td className="whitespace-nowrap px-2 py-3 text-right font-semibold tabular">{rupiah(r.total)}</td>
                  <td className="whitespace-nowrap px-2 py-3"><StatusBadge value={String(r.status)} labels={RES_STATUS} /></td>
                </tr>;
              })}
              {pageRows.length === 0 && <tr><td colSpan={12} className={cn("px-3 py-10 text-center text-sm", q.isError && !q.isLoading ? "text-destructive" : "text-muted-foreground")}>{q.isLoading ? "Memuat data…" : q.isError ? "Gagal memuat data. Coba lagi dengan tombol Muat ulang." : "Tidak ada reservasi yang cocok dengan filter."}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
          <span className="tabular">Menampilkan {rows.length === 0 ? 0 : (cur - 1) * size + 1}–{Math.min(rows.length, cur * size)} dari {num(rows.length)} data</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <SelectBox label="Baris per halaman" className="h-8 w-28 text-xs" value={String(size)} onChange={(v) => { setSize(Number(v)); setPage(1); }} options={[10, 25, 50, 100].map((n) => ({ value: String(n), label: `${n}` }))} />
            <Button variant="outline" size="icon-sm" aria-label="Halaman sebelumnya" disabled={cur <= 1} onClick={() => setPage(cur - 1)}>‹</Button>
            <span className="tabular px-1">Hal {cur} dari {pages}</span>
            <Button variant="outline" size="icon-sm" aria-label="Halaman berikutnya" disabled={cur >= pages} onClick={() => setPage(cur + 1)}>›</Button>
            <Button variant="outline" size="sm" onClick={() => void q.refetch()}>Muat ulang</Button>
          </div>
        </div>
      </div>
    </Panel>
    <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>{selected?.code}</DialogTitle><DialogDescription>{selected?.guest_name} · {selected?.phone}</DialogDescription></DialogHeader>{selected && <div className="space-y-4"><div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4"><span>{selected.kind === "ROMBONGAN" ? "PIC / Koordinator" : "PIC"}<br /><b>{selected.pic_name || "-"}</b></span><span>Peserta<br /><b>{selected.pax_count}</b></span>{selected.kind === "ROMBONGAN" && <span>No. Kloter / Surat<br /><b>{selected.letter_no || "-"}</b></span>}<span>Status<br /><StatusBadge value={String(selected.status)} labels={RES_STATUS} /></span><span>Total<br /><b>{rupiah(selected.total)}</b></span><span>Sisa<br /><b>{rupiah(dueOf(selected))}</b></span></div><DataTable cols={[{ key: "unit_code", header: "Unit" }, { key: "service_name", header: "Layanan" }, { key: "start_date", header: "Mulai", render: (r) => fmtDate(r.start_date) }, { key: "end_date", header: "Selesai", render: (r) => fmtDate(r.end_date) }, { key: "total", header: "Total", render: (r) => rupiah(r.total) }]} rows={selected.reservation_items ?? []} /><DataTable cols={[{ key: "receipt_no", header: "Kwitansi" }, { key: "paid_at", header: "Tanggal", render: (r) => fmtDate(r.paid_at) }, { key: "method", header: "Metode", render: (r) => PAY_METHOD[r.method] ?? r.method }, { key: "amount", header: "Jumlah", render: (r) => rupiah(r.amount) }]} rows={selected.payments ?? []} empty="Belum ada pembayaran." /><p className="whitespace-pre-wrap text-sm text-muted-foreground">{selected.notes}</p>{me?.isAdmin && <ReservationHistory code={String(selected.code ?? "")} />}</div>}<DialogFooter className="flex-wrap"><div className="mr-auto flex flex-wrap gap-2">{selected && ["BOOKING", "CHECKIN"].includes(String(selected.status)) && me?.can("reservation.update") && <Link to="/reservasi/$id/ubah" params={{ id: String(selected.id) }}><Button size="sm" variant="outline"><Pencil /> Ubah</Button></Link>}{selected?.status === "BOOKING" && selected.kind === "ROMBONGAN" && me?.can("reservation.update") && <Button size="sm" variant="outline" onClick={() => { const r = selected; setSelected(null); setAlloc(r); }}><Pencil /> Alokasi kamar</Button>}{selected && me?.can("payment.create") && selected.status !== "BATAL" && <Button size="sm" variant="outline" onClick={() => { const r = selected; setSelected(null); setPayment(r); }}>Bayar</Button>}{selected?.status === "BOOKING" && me?.can("reservation.checkin") && <Button size="sm" onClick={() => { const r = selected; setSelected(null); void mutate(r, "CHECKIN"); }}><LogIn /> {selected.kind === "ROMBONGAN" ? "Check-in rombongan" : "Check-in"}</Button>}{selected?.status === "CHECKIN" && me?.can("reservation.checkout") && <Button size="sm" onClick={() => { const r = selected; setSelected(null); void mutate(r, "CHECKOUT"); }}><LogOut /> Check-out</Button>}{selected?.status === "CHECKIN" && me?.can("clearance.request") && <Button size="sm" variant="outline" onClick={() => { const r = selected; void requestClearance(r); }}><ClipboardCheck /> Minta cek unit</Button>}{selected && ["BOOKING", "CHECKIN"].includes(String(selected.status)) && me?.can("reservation.cancel") && <Button size="sm" variant="outline" onClick={() => { const r = selected; setSelected(null); setCancel(r); }}><X /> Batalkan</Button>}{selected?.status === "BATAL" && me?.can("reservation.delete") && <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" onClick={() => { const r = selected; setSelected(null); setConfirm({ title: "Hapus permanen reservasi?", detail: `${r.code} beserta rincian unit, pembayaran, dan pemeriksaan check-out akan dihapus. Tindakan ini tidak bisa dibatalkan.`, action: "Hapus permanen", run: () => deletePermanent(r) }); }}><Trash2 /> Hapus permanen</Button>}</div><Button variant="outline" onClick={() => selected && openPdf(detailSheet(selected))}><Printer /> Cetak Invoice</Button><Button onClick={() => setSelected(null)}>Tutup</Button></DialogFooter></DialogContent></Dialog>
    <PaymentDialog reservation={payment} onClose={() => setPayment(null)} onSaved={() => { setPayment(null); void qc.invalidateQueries(); }} />
    <AllocDialog reservation={alloc} onClose={() => setAlloc(null)} onSaved={() => { setAlloc(null); void qc.invalidateQueries(); }} />
    <AlertDialog open={!!cancel} onOpenChange={(o) => !o && setCancel(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Batalkan reservasi?</AlertDialogTitle><AlertDialogDescription>{cancel?.code} akan berstatus Dibatalkan dan unit kembali tersedia.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Kembali</AlertDialogCancel><AlertDialogAction onClick={() => cancel && void mutate(cancel, "BATAL")}>Batalkan reservasi</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{confirm?.title}</AlertDialogTitle><AlertDialogDescription>{confirm?.detail}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Batal</AlertDialogCancel><AlertDialogAction onClick={() => { const c = confirm; setConfirm(null); if (c) void c.run(); }}>{confirm?.action}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </>;
}

const HISTORY_LABEL: Record<string, string> = {
  TAMBAH: "Tambah", UBAH: "Ubah", HAPUS: "Hapus", CHECKIN: "Check-in", CHECKOUT: "Check-out",
  PINDAH: "Pindah kamar", EXTEND: "Extend", BAYAR: "Pembayaran", VOID: "Void kwitansi",
};

/** Riwayat perubahan satu reservasi dari jejak audit. Hanya admin yang dapat membaca audit. */
function ReservationHistory({ code }: { code: string }) {
  const q = useQuery({
    queryKey: ["reservation-history", code],
    enabled: !!code,
    queryFn: async () => {
      if (!code) return [] as Row[];
      const rows = await fetchAll(() => db("audit_logs").select("id,created_at,actor_name,action,entity,detail").ilike("detail", `%${code}%`).order("created_at", { ascending: false }));
      return rows.filter((r) => String(r.detail ?? "").split(" ")[0]?.split("·")[0]?.trim() === code);
    },
  });
  return <div>
    <h3 className="mb-2 text-sm font-semibold">Riwayat Perubahan</h3>
    <DataTable cols={[
      { key: "created_at", header: "Waktu", render: (r) => fmtDateTimeWIB(r.created_at) },
      { key: "actor_name", header: "Petugas", render: (r) => r.actor_name || "-" },
      { key: "action", header: "Tindakan", render: (r) => HISTORY_LABEL[String(r.action)] ?? r.action },
      { key: "detail", header: "Rincian", render: (r) => r.detail || "-" },
    ]} rows={q.data ?? []} loading={q.isLoading} error={q.isError} onReload={() => void q.refetch()} empty="Belum ada riwayat perubahan." />
  </div>;
}

function AllocDialog({ reservation, onClose, onSaved }: { reservation: Row | null; onClose: () => void; onSaved: () => void }) {
  const open = !!reservation;
  const [start, setStart] = useState(todayWIB());
  const [end, setEnd] = useState(todayWIB());
  const [picks, setPicks] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!reservation) return;
    const ds = (reservation.reservation_items ?? []).map((x: Row) => x.start_date).sort();
    const de = (reservation.reservation_items ?? []).map((x: Row) => x.end_date).sort();
    setStart(ds[0] ?? todayWIB()); setEnd(de.at(-1) ?? todayWIB()); setPicks([]);
  }, [reservation]);
  const roomsQ = useQuery({ queryKey: ["rooms", "alloc"], enabled: open, queryFn: () => fetchAll(() => db("rooms").select("*, buildings(code,name)").order("code")) });
  const itemsQ = useQuery({ queryKey: ["reservation_items", "alloc"], enabled: open, queryFn: () => fetchAll(() => db("reservation_items").select("*, reservations!inner(status)").neq("reservations.status", "BATAL")) });
  const valid = !!start && !!end && end >= start;
  const own = new Set((reservation?.reservation_items ?? []).map((x: Row) => x.room_id).filter(Boolean));
  const allocRooms = valid ? (roomsQ.data ?? []).filter((r) => !own.has(r.id)) : [];
  const isTaken = (id: string) => (itemsQ.data ?? []).some((b) => b.room_id === id && overlaps("KAMAR", start, end, b.start_date, b.end_date));
  const free = allocRooms.filter((r) => unitReady(r.status) && !isTaken(r.id));
  const nights = unitsFor("KAMAR", start, end);
  const ownBeds = (roomsQ.data ?? []).filter((r) => own.has(r.id)).reduce((s, r) => s + Number(r.capacity ?? 0), 0);
  const pax = Number(reservation?.pax_count ?? 0);
  const chosen = free.filter((u) => picks.includes(u.id));
  const chosenBeds = chosen.reduce((s, u) => s + Number(u.capacity ?? 0), 0);
  const coveredBeds = ownBeds + chosenBeds;
  const bedDiff = pax - coveredBeds;
  const added = chosen.reduce((s, u) => s + Number(u.rate) * (u.rate_unit === "org" ? Number(u.capacity) : 1) * nights, 0);
  const toggle = (id: string) => setPicks((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const save = async () => {
    if (!reservation || !valid) return toast.error("Pilih rentang tanggal yang benar.");
    if (!chosen.length) return toast.error("Pilih minimal satu kamar.");
    setBusy(true);
    const lines = chosen.map((u) => {
      const price = Number(u.rate) * (u.rate_unit === "org" ? Number(u.capacity) : 1);
      return { reservation_id: reservation.id, tab: "KAMAR", start_date: start, end_date: end, nights, service_code: u.code, service_name: `${u.room_type} · ${u.bed_type}`, price, total: price * nights, building_code: u.buildings?.code ?? "", unit_code: u.code, room_id: u.id, transit: false };
    });
    const subtotal = Number(reservation.subtotal) + lines.reduce((s, x) => s + x.total, 0);
    const total = Math.max(0, subtotal - Number(reservation.discount ?? 0));
    // Compare-and-swap on the totals first, so a stale allocation does not overwrite a newer edit.
    const up = await db("reservations").update({ subtotal, total }).eq("id", reservation.id).eq("subtotal", reservation.subtotal).eq("total", reservation.total).select("id");
    if (up.error) { setBusy(false); return toast.error("Total reservasi gagal diperbarui."); }
    if ((up.data ?? []).length === 0) { setBusy(false); return toast.error(STALE_MSG); }
    const ins = await db("reservation_items").insert(lines);
    if (ins.error) {
      await db("reservations").update({ subtotal: reservation.subtotal, total: reservation.total }).eq("id", reservation.id).eq("subtotal", subtotal).eq("total", total);
      setBusy(false);
      return toast.error("Alokasi kamar gagal disimpan.");
    }
    setBusy(false);
    await audit("UBAH", "Reservasi", `${reservation.code} · alokasi ${chosen.length} kamar`);
    toast.success(`${chosen.length} kamar dialokasikan ke ${reservation.code}.`);
    onSaved();
    return;
  };
  return <Dialog open={open} onOpenChange={(o) => !o && onClose()}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>Alokasi kamar {reservation?.code}</DialogTitle><DialogDescription>{reservation?.guest_name} · Rombongan · {reservation?.pax_count} peserta</DialogDescription></DialogHeader><div className="grid grid-cols-1 gap-3">
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><Field label="Mulai" required><Input aria-label="Mulai" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></Field><Field label="Selesai" required><Input aria-label="Selesai" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} /></Field></div>
    <div className="flex items-center justify-between text-sm"><span>{free.length} kamar tersedia · {nights} malam</span><Button size="sm" variant="outline" type="button" onClick={() => setPicks(picks.length === free.length ? [] : free.map((u) => u.id))} disabled={!free.length}>{picks.length === free.length && free.length > 0 ? "Kosongkan" : "Pilih semua"}</Button></div>
    {free.length === 0 && <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">Tidak ada kamar siap huni pada rentang tanggal ini.</p>}
    <div className="grid max-h-64 grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2">{allocRooms.map((u) => { const ready = unitReady(u.status); const taken = isTaken(u.id); const canPick = ready && !taken; const statusLabel = !ready ? (ROOM_STATUS[String(u.status)] ?? String(u.status)) : taken ? "Terpakai" : null; return <label key={u.id} className={`flex items-start gap-2 rounded-md border p-2 text-sm ${canPick ? "cursor-pointer hover:bg-accent" : "cursor-not-allowed opacity-60"}`}><input type="checkbox" className="mt-0.5" disabled={!canPick} checked={picks.includes(u.id)} onChange={() => toggle(u.id)} /><span><b>{u.code}</b><span className="block text-xs text-muted-foreground">{u.buildings?.name} · Lt {u.floor}</span><span className="block text-xs text-muted-foreground">{u.room_type} · {u.capacity} orang</span><span className="block text-xs text-muted-foreground">{rupiah(Number(u.rate) * (u.rate_unit === "org" ? Number(u.capacity) : 1))} / malam</span>{statusLabel && <span className="mt-1 inline-flex rounded-full border border-warning/40 bg-warning/15 px-1.5 py-0.5 text-[10px] font-medium">{statusLabel}</span>}</span></label>; })}</div>
    {pax > 0 && <p className="rounded-lg border bg-muted/40 px-3 py-2 text-xs">Peserta <b>{pax} org</b> · Kapasitas kamar terpilih <b>{coveredBeds} org</b> · {bedDiff > 0 ? <span className="font-semibold text-warning">kurang {bedDiff} org</span> : bedDiff < 0 ? <span className="font-semibold text-info">lebih {-bedDiff} org</span> : <span className="font-semibold text-success">sudah cukup</span>}</p>}
    {chosen.length > 0 && <p className="text-sm">Tambahan tagihan: <b>{rupiah(added)}</b></p>}
  </div><DialogFooter><Button variant="outline" onClick={onClose}>Batal</Button><Button onClick={() => void save()} disabled={busy || !chosen.length}>{busy ? "Menyimpan…" : `Alokasikan ${chosen.length || ""} kamar`}</Button></DialogFooter></DialogContent></Dialog>;
}

export function PaymentDialog({ reservation, onClose, onSaved }: { reservation: Row | null; onClose: () => void; onSaved: () => void }) {
  const { data: me } = useMe(); const refs = useRefLists(); const [amount, setAmount] = useState(""); const [method, setMethod] = useState("TUNAI"); const [paidAt, setPaidAt] = useState(todayWIB()); const [note, setNote] = useState(""); const [busy, setBusy] = useState(false);
  const due = reservation ? Math.max(0, Number(reservation.total) - Number(reservation.paid)) : 0;
  const save = async () => {
    if (!reservation || Number(amount) <= 0) return toast.error("Jumlah pembayaran harus lebih dari nol.");
    setBusy(true);
    const amt = Number(amount);
    // The database adds every receipt to the paid amount, so only the receipt is saved here.
    const { data, error } = await db("payments").insert({ reservation_id: reservation.id, amount: amt, method, paid_at: paidAt, note: note || null, created_by: me?.id ?? null }).select("receipt_no").single();
    if (error) { setBusy(false); return toast.error(String(error.message ?? "").includes("dibatalkan") ? "Reservasi sudah dibatalkan. Pembayaran ditolak." : "Pembayaran gagal disimpan."); }
    await audit("BAYAR", "Kwitansi", `${data.receipt_no} · ${rupiah(amt)}`); setBusy(false); toast.success(`Kwitansi ${data.receipt_no} tersimpan.`); setAmount(""); setNote(""); onSaved(); return;
  };
  return <Dialog open={!!reservation} onOpenChange={(o) => !o && onClose()}><DialogContent><DialogHeader><DialogTitle>Pembayaran {reservation?.code}</DialogTitle><DialogDescription>Sisa tagihan {rupiah(due)}</DialogDescription></DialogHeader><div className="grid grid-cols-1 gap-3"><Field label="Jumlah" required><Input aria-label="Jumlah pembayaran" type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={String(due)} /></Field><Field label="Metode"><SelectBox label="Metode" value={method} onChange={setMethod} options={refs.pay_methods} /></Field><Field label="Tanggal Bayar"><Input aria-label="Tanggal Bayar" type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} /></Field><Field label="Keterangan"><Textarea aria-label="Keterangan pembayaran" value={note} onChange={(e) => setNote(e.target.value)} /></Field><Button variant="outline" onClick={() => setAmount(String(due))}>Isi pelunasan</Button></div><DialogFooter><Button variant="outline" onClick={onClose}>Batal</Button><Button onClick={() => void save()} disabled={busy}>{busy ? "Menyimpan…" : "Simpan pembayaran"}</Button></DialogFooter></DialogContent></Dialog>;
}

export function AvailabilityBoard() {
  const { data: me } = useMe();
  const [date, setDate] = useState(todayWIB()); const [building, setBuilding] = useState("ALL");
  const rooms = useQuery({ queryKey: ["rooms", "board"], queryFn: () => fetchAll(() => db("rooms").select("*, buildings(code,name)").order("code")) });
  const facilities = useQuery({ queryKey: ["facilities", "board"], queryFn: () => fetchAll(() => db("facilities").select("*, buildings(code,name)").order("code")) });
  const items = useQuery({ queryKey: ["reservation_items", "board", date], queryFn: () => fetchAll(() => db("reservation_items").select("*, reservations!inner(status,guest_name,code)").neq("reservations.status", "BATAL").lte("start_date", date).gte("end_date", date)) });
  const buildings = [...new Map([...(rooms.data ?? []), ...(facilities.data ?? [])].map((r) => [r.buildings?.code, r.buildings?.name])).entries()].filter(([, name]) => !!name);
  const filtered = (rooms.data ?? []).filter((r) => building === "ALL" || r.buildings?.code === building);
  const filteredFacilities = (facilities.data ?? []).filter((f) => building === "ALL" || f.buildings?.code === building);
  const occupied = (r: Row) => (items.data ?? []).find((x) => x.room_id === r.id && occupiesOn("KAMAR", date, x.start_date, x.end_date));
  const occupiedFacility = (f: Row) => (items.data ?? []).find((x) => x.facility_id === f.id && occupiesOn(String(x.tab ?? ""), date, x.start_date, x.end_date));
  return <><PageHeader title="Denah & Ketersediaan" description="Status kamar dan fasilitas per gedung dan tanggal">{me?.can("reservation.create") && <Link to="/reservasi/baru"><Button><Plus /> Reservasi baru</Button></Link>}</PageHeader><Panel><div className="mb-4 flex flex-wrap gap-3"><Field label="Tanggal"><Input aria-label="Tanggal ketersediaan" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field><Field label="Gedung"><SelectBox label="Gedung" className="w-full min-w-0 sm:w-56" value={building} onChange={setBuilding} options={[{ value: "ALL", label: "Semua gedung" }, ...buildings.map(([value, name]) => ({ value, label: name }))]} /></Field></div><div className="mb-4 flex flex-wrap gap-2 text-xs">{[["border-success/30 bg-success/10", "Siap Huni"], ["border-info/40 bg-info/10", "Terpakai"], ["border-warning/40 bg-warning/10", "Menunggu Bersih"], ["border-destructive/30 bg-destructive/10", "Perlu Perbaikan / Ditutup"]].map(([cls, l]) => <span key={l} className={`rounded-full border px-2 py-1 ${cls}`}>{l}</span>)}</div>{rooms.isError && <p role="alert" className="mb-3 text-sm text-destructive">Data ketersediaan gagal dimuat. Muat ulang halaman.</p>}<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">{filtered.map((r) => { const use = occupied(r); return <article key={r.id} className={`rounded-xl border p-3 ${roomCardClass(!!use, String(r.status))}`}><div className="flex items-start justify-between gap-2"><div><h2 className="font-bold">{r.code}</h2><p className="text-xs text-muted-foreground">{r.buildings?.name} · Lt {r.floor}</p></div><CalendarDays className="h-4 w-4 text-muted-foreground" /></div><p className="mt-2 text-xs">{r.room_type} · {r.capacity} orang</p><p className="mt-2 text-xs font-semibold">{use ? use.reservations.guest_name : ROOM_STATUS[r.status]}</p>{use && <p className="mt-1 text-[11px] text-muted-foreground">{use.reservations.code}</p>}</article>; })}</div></Panel><Panel title="Status Fasilitas" className="mt-4">{facilities.isError && <p role="alert" className="mb-3 text-sm text-destructive">Data fasilitas gagal dimuat. Muat ulang halaman.</p>}<div className="mb-3 flex flex-wrap gap-2 text-xs">{[["border-success/30 bg-success/10", "Siap Pakai"], ["border-info/40 bg-info/10", "Terpakai"], ["border-warning/40 bg-warning/10", "Menunggu / Sedang Dibersihkan"], ["border-destructive/30 bg-destructive/10", "Perbaikan / Ditutup"]].map(([cls, l]) => <span key={l} className={`rounded-full border px-2 py-1 ${cls}`}>{l}</span>)}</div>{filteredFacilities.length === 0 ? <p className="text-sm text-muted-foreground">Belum ada fasilitas.</p> : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">{filteredFacilities.map((f) => { const use = occupiedFacility(f); const st = String(f.status ?? "READY"); const blocked = unitBlocked("FASILITAS", st); return <article key={f.id} className={`rounded-xl border p-3 ${blocked ? "border-destructive/30 bg-destructive/10" : use ? "border-info/40 bg-info/10" : st === "READY" ? "border-success/30 bg-success/10" : "border-warning/40 bg-warning/10"}`}><div className="flex items-start justify-between gap-2"><div><h2 className="font-bold">{f.code}</h2><p className="text-xs text-muted-foreground">{f.buildings?.name ?? "-"}</p></div><CalendarDays className="h-4 w-4 text-muted-foreground" /></div><p className="mt-2 text-xs">{f.name}</p><p className="mt-2 text-xs font-semibold">{use ? use.reservations.guest_name : (FACILITY_STATUS[st] ?? st)}</p>{use && <p className="mt-1 text-[11px] text-muted-foreground">{use.reservations.code}</p>}</article>; })}</div>}</Panel></>;
}
