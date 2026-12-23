import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Check, LogIn, LogOut, Pencil, Plus, Printer, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { audit, db, fetchAll, type Row } from "@/lib/db";
import { CATEGORY, ID_TYPES, PAY_METHOD, RES_STATUS, RES_TABS, ROOM_STATUS, fmtDate, grandTotal, listOpts, occupiesOn, opts, overlaps, rupiah, todayWIB, unitsFor, type ResTab } from "@/lib/sim";
import { useMe } from "@/hooks/use-me";
import { DataTable, Field, PageHeader, Panel, SelectBox, StatusBadge, type Col } from "./kit";

const emptyGuest = {
  kind: "INDIVIDU", category: "UMUM", guest_name: "", pic_name: "", id_type: "KTP", id_number: "",
  address: "", phone: "", phone2: "", letter_no: "", pax_count: "1", notes: "", discount: "0",
};
type GuestForm = typeof emptyGuest;
type DraftItem = { key: string; tab: ResTab; start_date: string; end_date: string; nights: number; service_code: string; service_name: string; price: number; total: number; building_code: string; unit_code: string; room_id?: string; facility_id?: string; transit: boolean };

export function ReservationForm() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [guest, setGuest] = useState<GuestForm>(emptyGuest);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [tab, setTab] = useState<ResTab>("KAMAR");
  const [editing, setEditing] = useState<DraftItem | null>(null);
  const [saving, setSaving] = useState(false);
  const roomsQ = useQuery({ queryKey: ["rooms", "options"], queryFn: () => fetchAll(() => db("rooms").select("*, buildings(code,name)").order("code")) });
  const facilitiesQ = useQuery({ queryKey: ["facilities", "options"], queryFn: () => fetchAll(() => db("facilities").select("*, buildings(code,name)").eq("active", true).order("code")) });
  const bookedQ = useQuery({ queryKey: ["reservation_items", "active"], queryFn: () => fetchAll(() => db("reservation_items").select("*, reservations!inner(status)").neq("reservations.status", "BATAL")) });
  const subtotal = items.reduce((s, x) => s + x.total, 0);
  const total = grandTotal(subtotal, Number(guest.discount || 0));
  const set = (k: keyof GuestForm, v: string) => setGuest((p) => ({ ...p, [k]: v }));
  const range = items.length ? `${fmtDate(items.map((x) => x.start_date).sort()[0])} — ${fmtDate(items.map((x) => x.end_date).sort().at(-1))}` : "-";

  const available = (unit: Row, start: string, end: string, except?: string) => {
    const idKey = tab === "KAMAR" ? "room_id" : "facility_id";
    const external = (bookedQ.data ?? []).some((b) => b[idKey] === unit.id && overlaps(tab, start, end, b.start_date, b.end_date));
    const local = items.some((b) => b.key !== except && b[idKey] === unit.id && overlaps(tab, start, end, b.start_date, b.end_date));
    return !external && !local;
  };
  const save = async () => {
    if (!guest.guest_name.trim() || !guest.phone.trim() || Number(guest.pax_count) < 1) return toast.error("Lengkapi nama pelanggan, telepon, dan jumlah peserta.");
    if (!items.length) return toast.error("Tambahkan minimal satu kamar atau fasilitas.");
    if (guest.discount && Number(guest.discount) < 0) return toast.error("Potongan tidak boleh negatif.");
    setSaving(true);
    const payload = { ...guest, pax_count: Number(guest.pax_count), discount: Number(guest.discount || 0), subtotal, total, created_by: me?.id ?? null };
    const { data, error } = await db("reservations").insert(payload).select("id, code").single();
    if (error || !data) { setSaving(false); return toast.error("Reservasi gagal disimpan. Periksa hak akses Anda."); }
    const lines = items.map(({ key: _key, ...x }) => ({ ...x, reservation_id: data.id }));
    const lineRes = await db("reservation_items").insert(lines);
    setSaving(false);
    if (lineRes.error) return toast.error(`Reservasi ${data.code} tersimpan, tetapi rincian unit gagal. Periksa daftar reservasi.`);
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
    { key: "service", header: "Kode / Nama Layanan", render: (r) => <><b>{r.service_code}</b><span className="block text-xs text-muted-foreground">{r.service_name}</span></> },
    { key: "price", header: "Harga", render: (r) => rupiah(r.price) },
    { key: "total", header: "Total", render: (r) => <b>{rupiah(r.total)}</b> },
    { key: "building_code", header: "Gedung" }, { key: "unit_code", header: "Unit" },
    { key: "transit", header: "Transit", render: (r) => r.transit ? "Ya" : "-" },
    { key: "aksi", header: "Aksi", render: (r) => <div className="flex gap-1"><Button size="icon-sm" variant="ghost" aria-label="Ubah baris" onClick={() => setEditing(r)}><Pencil /></Button><Button size="icon-sm" variant="ghost" aria-label="Hapus baris" onClick={() => setItems((p) => p.filter((x) => x.key !== r.key))}><Trash2 /></Button></div> },
  ];
  const tabItems = items.filter((x) => x.tab === tab);
  return <>
    <PageHeader title="Buat Reservasi" description={`Rentang pemakaian: ${range}`}>
      <Link to="/reservasi/daftar"><Button variant="outline">Daftar Reservasi</Button></Link>
      <Button variant="outline" onClick={() => { setGuest(emptyGuest); setItems([]); }}>Baru</Button>
      <Button onClick={() => void save()} disabled={saving}>{saving ? "Menyimpan…" : "Simpan"}</Button>
    </PageHeader>
    <div className="grid items-start gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
      <Panel title="Data Reservasi" className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="No. Reservasi"><Input value="Otomatis saat disimpan" disabled /></Field>
          <Field label="Tanggal"><Input value={fmtDate(todayWIB())} disabled /></Field>
          <Field label="Jenis"><SelectBox label="Jenis" value={guest.kind} onChange={(v) => set("kind", v)} options={listOpts(["INDIVIDU", "ROMBONGAN"])} /></Field>
          <Field label="Kategori" required><SelectBox label="Kategori" value={guest.category} onChange={(v) => set("category", v)} options={opts(CATEGORY)} /></Field>
        </div>
        <Field label="Nama Pelanggan" required><Input aria-label="Nama Pelanggan" value={guest.guest_name} onChange={(e) => set("guest_name", e.target.value)} /></Field>
        <Field label="Penanggung Jawab (PIC)"><Input aria-label="Penanggung Jawab" value={guest.pic_name} onChange={(e) => set("pic_name", e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Jenis ID"><SelectBox label="Jenis ID" value={guest.id_type} onChange={(v) => set("id_type", v)} options={listOpts(ID_TYPES)} /></Field><Field label="No. ID"><Input aria-label="No. ID" value={guest.id_number} onChange={(e) => set("id_number", e.target.value)} /></Field></div>
        <Field label="Alamat"><Textarea aria-label="Alamat" value={guest.address} onChange={(e) => set("address", e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="No. Telepon" required><Input aria-label="No. Telepon" placeholder="08xxxxxxxxxx" value={guest.phone} onChange={(e) => set("phone", e.target.value)} /></Field><Field label="No. Telepon 2"><Input aria-label="No. Telepon 2" value={guest.phone2} onChange={(e) => set("phone2", e.target.value)} /></Field></div>
        <div className="grid grid-cols-2 gap-3"><Field label="No. Surat"><Input aria-label="No. Surat" value={guest.letter_no} onChange={(e) => set("letter_no", e.target.value)} /></Field><Field label="Jumlah Peserta" required><Input aria-label="Jumlah Peserta" type="number" min={1} value={guest.pax_count} onChange={(e) => set("pax_count", e.target.value)} /></Field></div>
        <Field label="Keterangan"><Textarea aria-label="Keterangan" placeholder="Permintaan khusus, jam tiba, dll." value={guest.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
        <div className="grid grid-cols-2 items-end gap-3 border-t pt-3"><div><p className="text-xs text-muted-foreground">Total</p><p className="text-xl font-bold">{rupiah(total)}</p></div><Field label="Potongan"><Input aria-label="Potongan" type="number" min={0} value={guest.discount} onChange={(e) => set("discount", e.target.value)} /></Field></div>
      </Panel>
      <Panel className="min-w-0">
        <Tabs value={tab} onValueChange={(v) => setTab(v as ResTab)}><TabsList className="mb-4 h-auto flex-wrap">{RES_TABS.map((t) => <TabsTrigger key={t.key} value={t.key}>{t.label}</TabsTrigger>)}</TabsList></Tabs>
        <div className="mb-3 flex gap-2"><Button onClick={() => setEditing({ key: "", tab, start_date: todayWIB(), end_date: tab === "KAMAR" ? todayWIB() : todayWIB(), nights: 1, service_code: "", service_name: "", price: 0, total: 0, building_code: "", unit_code: "", transit: false })}><Plus /> Tambah</Button><Button variant="outline" disabled={!items.some((x) => x.tab === tab)} onClick={() => { const r = items.find((x) => x.tab === tab); if (r) setEditing(r); }}><Pencil /> Ubah</Button><Button variant="outline" disabled={!tabItems.length} onClick={() => setItems((p) => p.filter((x) => x.tab !== tab))}><Trash2 /> Hapus</Button></div>
        <DataTable cols={cols} rows={tabItems} rowKey={(r) => r.key} empty={`Belum ada ${tab === "KAMAR" ? "kamar" : "fasilitas"} dipilih. Klik Tambah.`} />
        <p className="mt-3 text-sm text-muted-foreground">Draft · {items.length} baris pemakaian · Total Harga <b className="text-foreground">{rupiah(total)}</b></p>
      </Panel>
    </div>
    <ItemDialog item={editing} rooms={roomsQ.data ?? []} facilities={facilitiesQ.data ?? []} pax={Number(guest.pax_count || 1)} available={available} onClose={() => setEditing(null)} onSave={(x) => { setItems((p) => { const found = p.some((i) => i.key === x.key); return found ? p.map((i) => i.key === x.key ? x : i) : [...p, x]; }); setEditing(null); }} />
  </>;
}

function ItemDialog({ item, rooms, facilities, pax, available, onClose, onSave }: { item: DraftItem | null; rooms: Row[]; facilities: Row[]; pax: number; available: (u: Row, s: string, e: string, except?: string) => boolean; onClose: () => void; onSave: (x: DraftItem) => void }) {
  const [draft, setDraft] = useState<DraftItem | null>(item);
  const [unitId, setUnitId] = useState("");
  if (item?.key !== draft?.key || item?.tab !== draft?.tab) { setDraft(item); setUnitId(item?.room_id ?? item?.facility_id ?? ""); }
  if (!item || !draft) return <Dialog open={false} onOpenChange={onClose} />;
  const source = item.tab === "KAMAR" ? rooms : facilities.filter((f) => f.kind === item.tab);
  const unit = source.find((u) => u.id === unitId);
  const nights = unitsFor(item.tab, draft.start_date, draft.end_date);
  const unitPrice = unit ? Number(unit.rate) * (item.tab === "KAMAR" && unit.rate_unit === "org" ? Number(unit.capacity) : item.tab === "MANASIK" ? pax : 1) : 0;
  const validDates = draft.start_date && draft.end_date && draft.end_date >= draft.start_date;
  const isAvailable = unit && validDates ? available(unit, draft.start_date, draft.end_date, item.key) : false;
  const choose = (id: string) => {
    setUnitId(id);
    const u = source.find((x) => x.id === id);
    if (!u) return;
    const price = Number(u.rate) * (item.tab === "KAMAR" && u.rate_unit === "org" ? Number(u.capacity) : item.tab === "MANASIK" ? pax : 1);
    setDraft((p) => p ? { ...p, service_code: u.code, service_name: item.tab === "KAMAR" ? `${u.room_type} · ${u.bed_type}` : u.name, price, total: price * unitsFor(item.tab, p.start_date, p.end_date), building_code: u.buildings?.code ?? "", unit_code: u.code, ...(item.tab === "KAMAR" ? { room_id: u.id } : { facility_id: u.id }) } : p);
  };
  const submit = () => {
    if (!unit || !validDates) return toast.error("Pilih unit dan rentang tanggal yang benar.");
    if (!isAvailable) return toast.error("Unit sudah terpakai pada rentang tersebut.");
    onSave({ ...draft, key: draft.key || crypto.randomUUID(), nights, price: unitPrice, total: unitPrice * nights });
    return;
  };
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>{item.key ? "Ubah" : "Tambah"} Pemakaian</DialogTitle><DialogDescription>Ketersediaan diperiksa terhadap reservasi aktif.</DialogDescription></DialogHeader><div className="grid gap-3">
    <Field label="Kamar / Fasilitas" required><SelectBox label="Kamar / Fasilitas" value={unitId} onChange={choose} options={source.map((u) => ({ value: u.id, label: `${u.code} — ${item.tab === "KAMAR" ? `${u.room_type} · ${rupiah(u.rate)}/${u.rate_unit}` : u.name}` }))} placeholder="Pilih unit" /></Field>
    <div className="grid grid-cols-2 gap-3"><Field label="Mulai" required><Input aria-label="Mulai" type="date" value={draft.start_date} onChange={(e) => setDraft({ ...draft, start_date: e.target.value })} /></Field><Field label="Selesai" required><Input aria-label="Selesai" type="date" value={draft.end_date} min={draft.start_date} onChange={(e) => setDraft({ ...draft, end_date: e.target.value })} /></Field></div>
    {unit && <div className={`rounded-lg border p-3 text-sm ${isAvailable ? "border-success/30 bg-success/10" : "border-destructive/30 bg-destructive/10"}`}><b>{isAvailable ? "Unit tersedia" : "Unit tidak tersedia"}</b><p>{nights} {item.tab === "KAMAR" ? "malam" : "hari"} × {rupiah(unitPrice)} = <b>{rupiah(unitPrice * nights)}</b></p></div>}
    {item.tab === "KAMAR" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.transit} onChange={(e) => setDraft({ ...draft, transit: e.target.checked })} /> Transit</label>}
  </div><DialogFooter><Button variant="outline" onClick={onClose}>Batal</Button><Button onClick={submit}>Simpan Baris</Button></DialogFooter></DialogContent></Dialog>;
}

export function ReservationList() {
  const { data: me } = useMe(); const qc = useQueryClient();
  const [search, setSearch] = useState(""); const [status, setStatus] = useState("ALL"); const [selected, setSelected] = useState<Row | null>(null); const [payment, setPayment] = useState<Row | null>(null); const [cancel, setCancel] = useState<Row | null>(null);
  const q = useQuery({ queryKey: ["reservations", "management"], queryFn: () => fetchAll(() => db("reservations").select("*, reservation_items(*), payments(*)").order("created_at", { ascending: false })) });
  const rows = (q.data ?? []).filter((r) => (!search || `${r.code} ${r.guest_name} ${r.phone}`.toLowerCase().includes(search.toLowerCase())) && (status === "ALL" || r.status === status));
  const mutate = async (r: Row, action: string) => {
    if (action === "CHECKIN") {
      const res = await db("reservations").update({ status: "CHECKIN" }).eq("id", r.id);
      if (res.error) return toast.error("Check-in gagal.");
      for (const x of r.reservation_items ?? []) if (x.room_id) await db("rooms").update({ status: "READY" }).eq("id", x.room_id);
    } else if (action === "CHECKOUT") {
      if (Number(r.total) > Number(r.paid) && !me?.can("checkout.override")) return toast.error("Masih ada tagihan. Lakukan pelunasan sebelum check-out.");
      if (Number(r.total) > Number(r.paid) && !window.confirm("Tagihan belum lunas. Tetap check-out dengan override?")) return;
      const res = await db("reservations").update({ status: "CHECKOUT" }).eq("id", r.id);
      if (res.error) return toast.error("Check-out gagal.");
      for (const x of r.reservation_items ?? []) {
        if (x.room_id) await db("rooms").update({ status: "DIRTY" }).eq("id", x.room_id);
        await db("clearances").insert({ reservation_id: r.id, unit_code: x.unit_code ?? "-" });
      }
    } else {
      const res = await db("reservations").update({ status: "BATAL" }).eq("id", r.id);
      if (res.error) return toast.error("Pembatalan gagal."); setCancel(null);
    }
    await audit(action, "Reservasi", r.code); toast.success(`Status ${r.code} diperbarui.`); void qc.invalidateQueries();
    return;
  };
  const cols: Col[] = [
    { key: "code", header: "No. Reservasi", render: (r) => <button className="font-semibold text-primary hover:underline" onClick={() => setSelected(r)}>{r.code}</button> },
    { key: "guest_name", header: "Pelanggan", render: (r) => <><b>{r.guest_name}</b><span className="block text-xs text-muted-foreground">{r.phone}</span></> },
    { key: "schedule", header: "Pemakaian", render: (r) => { const ds = (r.reservation_items ?? []).map((x: Row) => x.start_date).sort(); return ds.length ? `${fmtDate(ds[0])} · ${r.reservation_items.length} unit` : "-"; } },
    { key: "total", header: "Total", render: (r) => <><b>{rupiah(r.total)}</b><span className="block text-xs text-muted-foreground">Dibayar {rupiah(r.paid)}</span></> },
    { key: "status", header: "Status", render: (r) => <StatusBadge value={r.status} labels={RES_STATUS} /> },
    { key: "aksi", header: "Aksi", className: "text-right", render: (r) => <div className="flex flex-wrap justify-end gap-1"><Button size="sm" variant="outline" onClick={() => setPayment(r)} disabled={r.status === "BATAL"}>Bayar</Button>{r.status === "BOOKING" && <Button size="sm" onClick={() => void mutate(r, "CHECKIN")}><LogIn /> Check-in</Button>}{r.status === "CHECKIN" && <Button size="sm" onClick={() => void mutate(r, "CHECKOUT")}><LogOut /> Check-out</Button>}{["BOOKING", "CHECKIN"].includes(r.status) && <Button size="icon-sm" variant="ghost" aria-label={`Batalkan ${r.code}`} onClick={() => setCancel(r)}><X /></Button>}</div> },
  ];
  return <><PageHeader title="Daftar Reservasi" description="Semua reservasi, check-in, pelunasan, dan check-out"><Link to="/reservasi/buat"><Button><Plus /> Reservasi baru</Button></Link></PageHeader><Panel><div className="mb-3 flex flex-wrap gap-2"><div className="relative min-w-52 flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Cari reservasi" className="pl-9" placeholder="Cari nomor, nama, telepon…" value={search} onChange={(e) => setSearch(e.target.value)} /></div><SelectBox label="Status" className="w-48" value={status} onChange={setStatus} options={[{ value: "ALL", label: "Semua status" }, ...opts(RES_STATUS)]} /></div><DataTable cols={cols} rows={rows} loading={q.isLoading} onReload={() => void q.refetch()} /></Panel>
    <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>{selected?.code}</DialogTitle><DialogDescription>{selected?.guest_name} · {selected?.phone}</DialogDescription></DialogHeader>{selected && <div className="space-y-4"><div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4"><span>PIC<br /><b>{selected.pic_name || "-"}</b></span><span>Peserta<br /><b>{selected.pax_count}</b></span><span>Total<br /><b>{rupiah(selected.total)}</b></span><span>Sisa<br /><b>{rupiah(Number(selected.total) - Number(selected.paid))}</b></span></div><DataTable cols={[{ key: "unit_code", header: "Unit" }, { key: "service_name", header: "Layanan" }, { key: "start_date", header: "Mulai", render: (r) => fmtDate(r.start_date) }, { key: "end_date", header: "Selesai", render: (r) => fmtDate(r.end_date) }, { key: "total", header: "Total", render: (r) => rupiah(r.total) }]} rows={selected.reservation_items ?? []} /><DataTable cols={[{ key: "receipt_no", header: "Kwitansi" }, { key: "paid_at", header: "Tanggal", render: (r) => fmtDate(r.paid_at) }, { key: "method", header: "Metode", render: (r) => PAY_METHOD[r.method] ?? r.method }, { key: "amount", header: "Jumlah", render: (r) => rupiah(r.amount) }]} rows={selected.payments ?? []} empty="Belum ada pembayaran." /><p className="whitespace-pre-wrap text-sm text-muted-foreground">{selected.notes}</p></div>}<DialogFooter><Button variant="outline" onClick={() => window.print()}><Printer /> Cetak</Button><Button onClick={() => setSelected(null)}>Tutup</Button></DialogFooter></DialogContent></Dialog>
    <PaymentDialog reservation={payment} onClose={() => setPayment(null)} onSaved={() => { setPayment(null); void qc.invalidateQueries(); }} />
    <AlertDialog open={!!cancel} onOpenChange={(o) => !o && setCancel(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Batalkan reservasi?</AlertDialogTitle><AlertDialogDescription>{cancel?.code} akan berstatus Dibatalkan dan unit kembali tersedia.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Kembali</AlertDialogCancel><AlertDialogAction onClick={() => cancel && void mutate(cancel, "BATAL")}>Batalkan Reservasi</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </>;
}

function PaymentDialog({ reservation, onClose, onSaved }: { reservation: Row | null; onClose: () => void; onSaved: () => void }) {
  const { data: me } = useMe(); const [amount, setAmount] = useState(""); const [method, setMethod] = useState("TUNAI"); const [paidAt, setPaidAt] = useState(todayWIB()); const [note, setNote] = useState(""); const [busy, setBusy] = useState(false);
  const due = reservation ? Math.max(0, Number(reservation.total) - Number(reservation.paid)) : 0;
  const save = async () => {
    if (!reservation || Number(amount) <= 0) return toast.error("Jumlah pembayaran harus lebih dari nol.");
    setBusy(true); const { data, error } = await db("payments").insert({ reservation_id: reservation.id, amount: Number(amount), method, paid_at: paidAt, note: note || null, created_by: me?.id ?? null }).select("receipt_no").single();
    if (error) { setBusy(false); return toast.error("Pembayaran gagal disimpan."); }
    const paid = Number(reservation.paid) + Number(amount); await db("reservations").update({ paid }).eq("id", reservation.id); await audit("BAYAR", "Kwitansi", `${data.receipt_no} · ${rupiah(Number(amount))}`); setBusy(false); toast.success(`Kwitansi ${data.receipt_no} tersimpan.`); setAmount(""); setNote(""); onSaved(); return;
  };
  return <Dialog open={!!reservation} onOpenChange={(o) => !o && onClose()}><DialogContent><DialogHeader><DialogTitle>Pembayaran {reservation?.code}</DialogTitle><DialogDescription>Sisa tagihan {rupiah(due)}</DialogDescription></DialogHeader><div className="grid gap-3"><Field label="Jumlah" required><Input aria-label="Jumlah pembayaran" type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={String(due)} /></Field><Field label="Metode"><SelectBox label="Metode" value={method} onChange={setMethod} options={opts(PAY_METHOD)} /></Field><Field label="Tanggal Bayar"><Input aria-label="Tanggal Bayar" type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} /></Field><Field label="Keterangan"><Textarea aria-label="Keterangan pembayaran" value={note} onChange={(e) => setNote(e.target.value)} /></Field><Button variant="outline" onClick={() => setAmount(String(due))}>Isi pelunasan</Button></div><DialogFooter><Button variant="outline" onClick={onClose}>Batal</Button><Button onClick={() => void save()} disabled={busy}>{busy ? "Menyimpan…" : "Simpan Pembayaran"}</Button></DialogFooter></DialogContent></Dialog>;
}

export function AvailabilityBoard() {
  const [date, setDate] = useState(todayWIB()); const [building, setBuilding] = useState("ALL");
  const rooms = useQuery({ queryKey: ["rooms", "board"], queryFn: () => fetchAll(() => db("rooms").select("*, buildings(code,name)").order("code")) });
  const items = useQuery({ queryKey: ["reservation_items", "board", date], queryFn: () => fetchAll(() => db("reservation_items").select("*, reservations!inner(status,guest_name,code)").neq("reservations.status", "BATAL").lte("start_date", date).gte("end_date", date)) });
  const buildings = [...new Map((rooms.data ?? []).map((r) => [r.buildings?.code, r.buildings?.name])).entries()];
  const filtered = (rooms.data ?? []).filter((r) => building === "ALL" || r.buildings?.code === building);
  const occupied = (r: Row) => (items.data ?? []).find((x) => x.room_id === r.id && occupiesOn("KAMAR", date, x.start_date, x.end_date));
  return <><PageHeader title="Denah & Ketersediaan" description="Status kamar per gedung, lantai, dan kalender"><Link to="/reservasi/buat"><Button><Plus /> Reservasi baru</Button></Link></PageHeader><Panel><div className="mb-4 flex flex-wrap gap-3"><Field label="Tanggal"><Input aria-label="Tanggal ketersediaan" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field><Field label="Gedung"><SelectBox label="Gedung" className="w-56" value={building} onChange={setBuilding} options={[{ value: "ALL", label: "Semua gedung" }, ...buildings.map(([value, name]) => ({ value, label: name }))]} /></Field></div><div className="mb-4 flex flex-wrap gap-2 text-xs">{[["READY", "Siap Huni"], ["OCCUPIED", "Terpakai"], ["DIRTY", "Menunggu Bersih"], ["MAINTENANCE", "Perlu Perbaikan"]].map(([k, l]) => <span key={k} className="rounded-full border px-2 py-1">{l}</span>)}</div><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">{filtered.map((r) => { const use = occupied(r); return <article key={r.id} className={`rounded-xl border p-3 ${use ? "border-info/40 bg-info/10" : r.status === "READY" ? "border-success/30 bg-success/10" : "border-warning/40 bg-warning/10"}`}><div className="flex items-start justify-between gap-2"><div><h2 className="font-bold">{r.code}</h2><p className="text-xs text-muted-foreground">{r.buildings?.name} · Lt {r.floor}</p></div><CalendarDays className="h-4 w-4 text-muted-foreground" /></div><p className="mt-2 text-xs">{r.room_type} · {r.capacity} orang</p><p className="mt-2 text-xs font-semibold">{use ? use.reservations.guest_name : ROOM_STATUS[r.status]}</p>{use && <p className="mt-1 text-[11px] text-muted-foreground">{use.reservations.code}</p>}</article>; })}</div></Panel></>;
}
