import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Camera, Check, ClipboardCheck, Download, Play, Printer, Wrench, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { audit, db, fetchAll, type Row } from "@/lib/db";
import { CLEARANCE_STATUS, MAINT_CATEGORY, MAINT_STATUS, ROOM_STATUS, SEVERITY, facilityStatusOnTicket, fmtDate, fmtDateTime, opts, roomStatusOnTicket, rupiah, todayWIB } from "@/lib/sim";
import { maintPhotoSave, maintPhotosGet } from "@/lib/extras.functions";
import { useMe } from "@/hooks/use-me";
import { CrudTable } from "./crud";
import { DataTable, Field, PageHeader, Panel, PrintHeader, SelectBox, StatusBadge, docNo, type Col } from "./kit";
import { useExportPreview } from "./export-preview";
import { StatusBoard, ViewToggle } from "./status-board";

/** Menyelaraskan status unit (kamar atau fasilitas) setelah tiket pemeliharaan berubah. */
async function syncUnitOnTicket(unitCode: string, ticketStatus: string): Promise<void> {
  const code = unitCode.trim();
  if (!code) return;
  const room = await db("rooms").select("id").eq("code", code).maybeSingle();
  if (room.data) {
    // Kamar: perbaikan selesai atau QC lolos membuat kamar kotor, siap dibersihkan.
    const nextRoom = roomStatusOnTicket(ticketStatus);
    if (nextRoom) await db("rooms").update({ status: nextRoom }).eq("id", room.data.id);
    return;
  }
  // Fasilitas: tiket aktif berarti perbaikan; selesai berarti perlu dibersihkan; ditolak kembali siap.
  await db("facilities").update({ status: facilityStatusOnTicket(ticketStatus) }).eq("code", code).select("id");
}

export function MaintenancePage() {
  const { data: me } = useMe(); const qc = useQueryClient();
  const [view, setView] = useState<"papan" | "tabel">("papan");
  const [photoTicket, setPhotoTicket] = useState<Row | null>(null);
  const boardQ = useQuery({ queryKey: ["maintenance", "board"], queryFn: () => fetchAll(() => db("maintenance_tickets").select("*").order("created_at", { ascending: false })) });
  const advance = async (r: Row, status: string) => {
    const { error } = await db("maintenance_tickets").update({ status, assignee: status === "DITOLAK" ? r.assignee : (r.assignee || me?.fullName), ...(status === "RESOLVED" ? { resolved_at: new Date().toISOString() } : {}) }).eq("id", r.id);
    if (error) return toast.error("Status gagal diperbarui.");
    if (["IN_PROGRESS", "MENUNGGU_QC", "RESOLVED", "DITOLAK"].includes(status)) await syncUnitOnTicket(String(r.unit_code ?? ""), status);
    await audit("UBAH", "Pemeliharaan", `${r.code} · ${MAINT_STATUS[status]}`);
    toast.success("Status pemeliharaan diperbarui.");
    void qc.invalidateQueries();
    return;
  };
  const ticketCard = (r: Row) => <><div className="flex items-start justify-between gap-2"><div className="min-w-0"><b>{r.unit_code}</b><span className="block text-xs text-muted-foreground">{r.building_code || "-"} · {r.code}</span></div><span className="shrink-0"><StatusBadge value={r.severity} labels={SEVERITY} /></span></div><p className="mt-2 text-xs text-muted-foreground">{MAINT_CATEGORY[r.category] ?? r.category} · {fmtDateTime(r.created_at)}</p><p className="mt-1.5 whitespace-pre-wrap break-words text-sm">{r.description}</p><p className="mt-1.5 text-xs text-muted-foreground">Teknisi: {r.assignee || "Belum ditugaskan"}</p><div className="mt-2 flex flex-wrap gap-1.5">{r.status === "PENDING" && me?.can("maint.assign") && <><Button size="sm" variant="outline" onClick={() => void advance(r, "IN_PROGRESS")}><Play /> Kerjakan</Button><Button size="sm" variant="ghost" onClick={() => void advance(r, "DITOLAK")}><X /> Tolak</Button></>}{r.status === "IN_PROGRESS" && me?.can("maint.work") && <Button size="sm" onClick={() => void advance(r, "MENUNGGU_QC")}><Check /> Kirim ke QC</Button>}{r.status === "MENUNGGU_QC" && me?.can("qc.inspect") && <><Button size="sm" onClick={() => void advance(r, "RESOLVED")}><ClipboardCheck /> Lolos QC</Button><Button size="sm" variant="outline" onClick={() => void advance(r, "IN_PROGRESS")}><Wrench /> Perbaiki lagi</Button></>}</div></>;
  const buildingsQ = useQuery({ queryKey: ["buildings", "options"], queryFn: () => fetchAll(() => db("buildings").select("id,code,name").order("code")) });
  const buildingName = (code: string | null | undefined) => {
    if (!code) return "-";
    const b = (buildingsQ.data ?? []).find((x) => x.code === code || x.id === code);
    return b ? `${b.code} — ${b.name}` : code;
  };
  const board = <StatusBoard cols={[{ key: "PENDING", title: "Menunggu" }, { key: "IN_PROGRESS", title: "Dikerjakan" }, { key: "MENUNGGU_QC", title: "Menunggu QC" }, { key: "RESOLVED", title: "Selesai" }, { key: "DITOLAK", title: "Ditolak" }]} items={boardQ.data ?? []} statusOf={(r) => String(r.status)} empty="Tidak ada tiket." loading={boardQ.isLoading} error={boardQ.isError} renderCard={ticketCard} />;
  return <><PageHeader title="Daftar Pemeliharaan" description="Papan status tiket kerusakan dan perbaikan"><ViewToggle value={view} onChange={setView} /></PageHeader>{view === "papan" ? board : <CrudTable cfg={{ table: "maintenance_tickets", entity: "Laporan Pemeliharaan", title: "Daftar Pemeliharaan", docPrefix: "MTC", orderBy: "created_at", canWrite: me?.can("maint.report") ?? false, canDelete: me?.isSuper ?? false, afterSave: async (r) => { await syncUnitOnTicket(String(r.unit_code ?? ""), String(r.status ?? "")); }, exportRows: (rs) => ({ headers: ["Kode Pemeliharaan", "Tanggal Laporan", "Pelapor", "Nama Pemeliharaan", "Gedung", "Fasilitas", "Lokasi", "Tanggal Mulai", "Tanggal Selesai", "Keterangan", "Status", "Tipe", "Teknisi"], values: rs.map((r) => [r.code, fmtDate(r.created_at), r.reported_by ?? "", MAINT_CATEGORY[r.category] ?? r.category, buildingName(r.building_code), r.unit_code, r.building_code ?? "", fmtDate(r.created_at), r.resolved_at ? fmtDate(r.resolved_at) : "-", r.description, MAINT_STATUS[r.status] ?? r.status, SEVERITY[r.severity] ?? r.severity, r.assignee ?? ""]) }), cols: [
    { key: "code", header: "Kode Pemeliharaan" }, { key: "created_at", header: "Tanggal Laporan", render: (r) => fmtDate(r.created_at) }, { key: "reported_by", header: "Pelapor", render: (r) => r.reported_by || "-" }, { key: "category", header: "Nama Pemeliharaan", render: (r) => MAINT_CATEGORY[r.category] ?? r.category }, { key: "building_code", header: "Gedung / Lokasi", render: (r) => buildingName(r.building_code) }, { key: "unit_code", header: "Fasilitas / Unit", render: (r) => <b>{r.unit_code}</b> }, { key: "start_date", header: "Tanggal Mulai", render: (r) => fmtDate(r.created_at) }, { key: "end_date", header: "Tanggal Selesai", render: (r) => (r.resolved_at ? fmtDate(r.resolved_at) : "-") }, { key: "description", header: "Keterangan" }, { key: "severity", header: "Tipe", render: (r) => <StatusBadge value={r.severity} labels={SEVERITY} /> }, { key: "assignee", header: "Teknisi", render: (r) => r.assignee || "Belum ditugaskan" }, { key: "status", header: "Status", render: (r) => <StatusBadge value={r.status} labels={MAINT_STATUS} /> },
  ], fields: [{ name: "unit_code", label: "Kode Unit", required: true }, { name: "building_code", label: "Kode Gedung" }, { name: "category", label: "Kategori", type: "select", options: opts(MAINT_CATEGORY), def: "LAINNYA" }, { name: "severity", label: "Tingkat", type: "select", options: opts(SEVERITY), def: "RINGAN" }, { name: "description", label: "Uraian Kerusakan", type: "textarea", required: true, full: true }, { name: "status", label: "Status", type: "select", options: opts(MAINT_STATUS), def: "PENDING" }, { name: "assignee", label: "Teknisi" }, { name: "reported_by", label: "Pelapor", def: me?.fullName ?? "" }], searchText: (r) => `${r.code} ${r.unit_code} ${r.description} ${r.assignee}`, filters: [{ label: "Status", options: opts(MAINT_STATUS), get: (r) => r.status }, { label: "Tingkat", options: opts(SEVERITY), get: (r) => r.severity }], nameOf: (r) => r.code, rowActions: (r) => <div className="flex gap-1">{r.status === "PENDING" && me?.can("maint.assign") && <><Button size="sm" variant="outline" onClick={() => void advance(r, "IN_PROGRESS")}><Play /> Kerjakan</Button><Button size="sm" variant="ghost" onClick={() => void advance(r, "DITOLAK")}><X /> Tolak</Button></>}{r.status === "IN_PROGRESS" && me?.can("maint.work") && <Button size="sm" onClick={() => void advance(r, "MENUNGGU_QC")}><Check /> Kirim ke QC</Button>}{r.status === "MENUNGGU_QC" && me?.can("qc.inspect") && <Button size="sm" onClick={() => void advance(r, "RESOLVED")}><ClipboardCheck /> Lolos QC</Button>}<Button size="sm" variant="ghost" onClick={() => setPhotoTicket(r)}><Camera /> Foto</Button></div> }} />}
    <MaintPhotoDialog ticket={photoTicket} onClose={() => setPhotoTicket(null)} /></>;
}

function PhotoThumb({ path, alt }: { path: string; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    void supabase.storage.from("housekeeping-photos").createSignedUrl(path, 300).then(({ data }) => {
      if (on && data) setUrl(data.signedUrl);
    });
    return () => { on = false; };
  }, [path]);
  return url
    ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={alt} className="h-24 w-32 rounded-lg border object-cover" /></a>
    : <span className="flex h-24 w-32 items-center justify-center rounded-lg border bg-muted text-xs text-muted-foreground">Memuat…</span>;
}

function MaintPhotoDialog({ ticket, onClose }: { ticket: Row | null; onClose: () => void }) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const getFn = useServerFn(maintPhotosGet);
  const saveFn = useServerFn(maintPhotoSave);
  const [busy, setBusy] = useState<string | null>(null);
  const canEdit = !!(me?.can("maint.report") || me?.can("maint.assign") || me?.can("maint.work"));
  const q = useQuery({ queryKey: ["maint-photos"], queryFn: () => getFn(), enabled: !!ticket });
  const photos = ticket ? q.data?.[String(ticket.id)] ?? { before: [], after: [] } : { before: [], after: [] };
  const upload = async (kind: "before" | "after", file: File) => {
    if (!ticket) return;
    if (photos[kind].length >= 6) return toast.error("Maksimal 6 foto.");
    setBusy(kind);
    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const path = `maintenance/${String(ticket.id)}/${kind}-${Date.now()}.${ext}`;
    const up = await supabase.storage.from("housekeeping-photos").upload(path, file, { upsert: false });
    if (up.error) { setBusy(null); return toast.error("Foto gagal diunggah."); }
    const res = await saveFn({ data: { ticketId: String(ticket.id), kind, action: "add", path } });
    setBusy(null);
    if (!res.ok) {
      await supabase.storage.from("housekeeping-photos").remove([path]);
      return toast.error(res.error ?? "Foto gagal disimpan.");
    }
    toast.success(kind === "before" ? "Foto sebelum tersimpan." : "Foto sesudah tersimpan.");
    void qc.invalidateQueries({ queryKey: ["maint-photos"] });
    return;
  };
  const remove = async (kind: "before" | "after", path: string) => {
    if (!ticket) return;
    const res = await saveFn({ data: { ticketId: String(ticket.id), kind, action: "remove", path } });
    if (!res.ok) return toast.error(res.error ?? "Foto gagal dihapus.");
    void supabase.storage.from("housekeeping-photos").remove([path]);
    void qc.invalidateQueries({ queryKey: ["maint-photos"] });
    return;
  };
  const section = (kind: "before" | "after", title: string) => (
    <div>
      <p className="mb-2 text-sm font-semibold">{title}</p>
      <div className="flex flex-wrap gap-2">
        {photos[kind].map((p) => (
          <div key={p} className="relative">
            <PhotoThumb path={p} alt={title} />
            {canEdit && <button type="button" aria-label={`Hapus ${title}`} onClick={() => void remove(kind, p)} className="absolute -right-1.5 -top-1.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-destructive text-[11px] font-bold text-destructive-foreground"><X className="h-3 w-3" /></button>}
          </div>
        ))}
        {!photos[kind].length && <span className="text-xs text-muted-foreground">Belum ada foto.</span>}
      </div>
      {canEdit && (
        <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-semibold hover:bg-accent">
          <Camera className="h-4 w-4" /> {busy === kind ? "Mengunggah…" : `Unggah ${title.toLowerCase()}`}
          <input type="file" accept="image/*" className="hidden" disabled={busy !== null} onChange={(e) => { const f = e.target.files?.[0]; e.currentTarget.value = ""; if (f) void upload(kind, f); }} />
        </label>
      )}
    </div>
  );
  return (
    <Dialog open={!!ticket} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Foto Pemeliharaan {ticket?.code}</DialogTitle>
          <DialogDescription>{ticket?.unit_code} · {MAINT_CATEGORY[ticket?.category ?? ""] ?? ticket?.category ?? "-"}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {section("before", "Foto Sebelum (Foto Lama)")}
          {section("after", "Foto Sesudah (Foto Baru)")}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function QualityControlPage() {
  const { data: me } = useMe(); const qc = useQueryClient(); const [photo, setPhoto] = useState<string | null>(null); const [view, setView] = useState<"papan" | "tabel">("papan");
  const rooms = useQuery({ queryKey: ["qc", "rooms"], queryFn: () => fetchAll(() => db("rooms").select("*, buildings(code,name)").in("status", ["WAITING_QC", "CLEANING"]).order("code")) });
  const tickets = useQuery({ queryKey: ["qc", "tickets"], queryFn: () => fetchAll(() => db("maintenance_tickets").select("*").in("status", ["IN_PROGRESS", "MENUNGGU_QC"]).order("created_at")) });
  const inspect = async (r: Row, pass: boolean) => { const { error } = await db("rooms").update({ status: pass ? "READY" : "CLEANING" }).eq("id", r.id); if (error) return toast.error("Hasil QC gagal disimpan."); await audit("QC", "Kamar", `${r.code} · ${pass ? "Lolos" : "Ulang"}`); toast.success(pass ? "Kamar siap huni." : "Kamar dikembalikan untuk dibersihkan ulang."); void qc.invalidateQueries(); return; };
  const ticket = async (r: Row, pass: boolean) => {
    await db("maintenance_tickets").update({ status: pass ? "RESOLVED" : "IN_PROGRESS", ...(pass ? { resolved_at: new Date().toISOString() } : {}) }).eq("id", r.id);
    await syncUnitOnTicket(String(r.unit_code ?? ""), pass ? "RESOLVED" : "IN_PROGRESS");
    toast.success(pass ? "Hasil QC perbaikan disimpan. Unit masuk daftar bersih pasca teknisi." : "Hasil QC disimpan. Perbaikan dikembalikan ke teknisi.");
    void qc.invalidateQueries();
  };
  const sendQc = async (r: Row) => { const { error } = await db("maintenance_tickets").update({ status: "MENUNGGU_QC" }).eq("id", r.id); if (error) return toast.error("Tiket gagal dikirim ke QC."); await syncUnitOnTicket(String(r.unit_code ?? ""), "MENUNGGU_QC"); await audit("UBAH", "Pemeliharaan", `${r.code} · Menunggu QC`); toast.success("Tiket dikirim ke QC."); void qc.invalidateQueries(); return; };
  const showPhoto = async (path: string) => { const { data, error } = await supabase.storage.from("housekeeping-photos").createSignedUrl(path, 120); if (error || !data) return toast.error("Foto belum tersedia."); setPhoto(data.signedUrl); return; };
  const cols: Col[] = [{ key: "code", header: "Kamar" }, { key: "building", header: "Gedung", render: (r) => r.buildings?.name }, { key: "checklist", header: "Daftar periksa", render: (r) => <pre className="max-w-md whitespace-pre-wrap font-sans text-xs">{r.cleaning_checklist || "Belum ada"}</pre> }, { key: "photo", header: "Foto", render: (r) => r.cleaning_photo_path ? <Button size="sm" variant="outline" onClick={() => void showPhoto(r.cleaning_photo_path)}><Camera /> Lihat Foto</Button> : "-" }, { key: "aksi", header: "Keputusan", className: "text-right", render: (r) => <div className="flex flex-wrap justify-end gap-1">{me?.can("qc.inspect") && <><Button size="sm" onClick={() => void inspect(r, true)}><Check /> Lolos QC</Button><Button size="sm" variant="outline" onClick={() => void inspect(r, false)}><X /> Minta bersihkan ulang</Button></>}</div> }];
  const cleaningBoard = <StatusBoard cols={[{ key: "WAITING_QC", title: "Menunggu QC" }, { key: "CLEANING", title: "Dibersihkan Ulang" }]} items={rooms.data ?? []} statusOf={(r) => String(r.status)} empty="Tidak ada kamar." loading={rooms.isLoading} error={rooms.isError} renderCard={(r) => <><div className="flex items-start justify-between gap-2"><div className="min-w-0"><b>{r.code}</b><span className="block text-xs text-muted-foreground">{r.buildings?.name}</span></div><StatusBadge value={r.status} labels={ROOM_STATUS} /></div><pre className="mt-2 max-h-24 overflow-y-auto whitespace-pre-wrap font-sans text-xs text-muted-foreground">{r.cleaning_checklist || "Belum ada daftar periksa"}</pre>{r.status === "WAITING_QC" ? <div className="mt-2 flex flex-wrap gap-1.5">{r.cleaning_photo_path && <Button size="sm" variant="outline" onClick={() => void showPhoto(r.cleaning_photo_path)}><Camera /> Foto</Button>}{me?.can("qc.inspect") && <><Button size="sm" onClick={() => void inspect(r, true)}><Check /> Lolos QC</Button><Button size="sm" variant="outline" onClick={() => void inspect(r, false)}><X /> Minta bersihkan ulang</Button></>}</div> : <p className="mt-2 text-xs text-muted-foreground">Menunggu petugas kebersihan membersihkan ulang.</p>}</>} />;
  const repairBoard = <StatusBoard cols={[{ key: "IN_PROGRESS", title: "Sedang Dikerjakan" }, { key: "MENUNGGU_QC", title: "Menunggu QC" }]} items={tickets.data ?? []} statusOf={(r) => String(r.status)} empty="Tidak ada tiket." loading={tickets.isLoading} error={tickets.isError} renderCard={(r) => <><div className="flex items-start justify-between gap-2"><div className="min-w-0"><b>{r.unit_code}</b><span className="block text-xs text-muted-foreground">{r.building_code || "-"} · {r.code}</span></div><span className="shrink-0"><StatusBadge value={r.severity} labels={SEVERITY} /></span></div><p className="mt-1.5 whitespace-pre-wrap break-words text-sm">{r.description}</p><p className="mt-1.5 text-xs text-muted-foreground">Teknisi: {r.assignee || "Belum ditugaskan"}</p><div className="mt-2 flex flex-wrap gap-1.5">{r.status === "IN_PROGRESS" && (me?.can("maint.work") || me?.can("qc.inspect")) && <Button size="sm" onClick={() => void sendQc(r)}><Check /> Kirim ke QC</Button>}{r.status === "MENUNGGU_QC" && <>{me?.can("qc.inspect") && <><Button size="sm" onClick={() => void ticket(r, true)}><Check /> Lolos QC</Button><Button size="sm" variant="outline" onClick={() => void ticket(r, false)}><Wrench /> Perbaiki lagi</Button></>}</>}</div></>} />;
  return <><PageHeader title="Kendali Mutu (QC)" description="Papan pemeriksaan kebersihan dan perbaikan"><ViewToggle value={view} onChange={setView} /></PageHeader>{view === "papan" ? <div className="space-y-4"><Panel title="Kebersihan Kamar">{cleaningBoard}</Panel><Panel title="Perbaikan">{repairBoard}</Panel></div> : <div className="space-y-4"><Panel title="Kebersihan Menunggu QC"><DataTable cols={cols} rows={(rooms.data ?? []).filter((r) => r.status === "WAITING_QC")} loading={rooms.isLoading} error={rooms.isError} onReload={() => void rooms.refetch()} empty="Tidak ada kebersihan yang menunggu QC." /></Panel><Panel title="Perbaikan Menunggu QC"><DataTable cols={[{ key: "code", header: "Kode" }, { key: "unit_code", header: "Unit" }, { key: "description", header: "Perbaikan" }, { key: "assignee", header: "Teknisi" }, { key: "aksi", header: "Keputusan", render: (r) => <div className="flex flex-wrap gap-1">{me?.can("qc.inspect") && <><Button size="sm" onClick={() => void ticket(r, true)}><Check /> Lolos QC</Button><Button size="sm" variant="outline" onClick={() => void ticket(r, false)}><Wrench /> Perbaiki lagi</Button></>}</div> }]} rows={(tickets.data ?? []).filter((r) => r.status === "MENUNGGU_QC")} loading={tickets.isLoading} error={tickets.isError} empty="Tidak ada perbaikan yang menunggu QC." /></Panel></div>}<Dialog open={!!photo} onOpenChange={(o) => !o && setPhoto(null)}><DialogContent className="sm:max-w-2xl"><DialogHeader><DialogTitle>Foto Bukti Kebersihan</DialogTitle></DialogHeader>{photo && <img src={photo} alt="Foto bukti kebersihan kamar" className="max-h-[70dvh] w-full rounded-lg object-contain" />}</DialogContent></Dialog></>;
}

export function ClearancePage() {
  const { data: me } = useMe(); const qc = useQueryClient(); const [selected, setSelected] = useState<Row | null>(null); const [status, setStatus] = useState("LOLOS"); const [findings, setFindings] = useState(""); const [fine, setFine] = useState("0"); const { openExcel, openPdf } = useExportPreview();
  const q = useQuery({ queryKey: ["clearances"], queryFn: () => fetchAll(() => db("clearances").select("*, reservations(code,guest_name,phone)").order("created_at", { ascending: false })) });
  const open = (r: Row) => { setSelected(r); setStatus(r.status); setFindings(r.findings ?? ""); setFine(String(r.fine ?? 0)); };
  const save = async () => { if (!selected) return; if (["TEMUAN", "DENDA_DITETAPKAN"].includes(status) && !findings.trim()) return toast.error("Uraikan temuan kamar."); const { error } = await db("clearances").update({ status, findings: findings || null, fine: Number(fine || 0) }).eq("id", selected.id); if (error) return toast.error("Hasil pemeriksaan gagal disimpan."); await audit("CLEARANCE", "Check-out", `${selected.reservations?.code} · ${selected.unit_code}`); toast.success("Hasil pemeriksaan check-out tersimpan."); setSelected(null); void qc.invalidateQueries(); return; };
  const cols: Col[] = [{ key: "reservation", header: "Reservasi", render: (r) => <><b>{r.reservations?.code}</b><span className="block text-xs text-muted-foreground">{r.reservations?.guest_name}</span></> }, { key: "unit_code", header: "Unit" }, { key: "status", header: "Status", render: (r) => <StatusBadge value={r.status} labels={CLEARANCE_STATUS} /> }, { key: "findings", header: "Temuan", render: (r) => r.findings || "-" }, { key: "fine", header: "Denda", render: (r) => rupiah(r.fine) }, { key: "aksi", header: "Aksi", render: (r) => me?.can("clearance.inspect") ? <Button size="sm" variant="outline" onClick={() => open(r)}><ClipboardCheck /> Periksa</Button> : "-" }];
  const exportRows = (rs: Row[]) => ({ headers: ["No. Reservasi", "Tamu", "Unit", "Status", "Temuan", "Denda"], values: rs.map((r) => [r.reservations?.code ?? "", r.reservations?.guest_name ?? "", r.unit_code ?? "", CLEARANCE_STATUS[r.status] ?? r.status, r.findings ?? "", Number(r.fine ?? 0)]) });
  const exportSheet = () => { const { headers, values } = exportRows(q.data ?? []); return { title: "Pemeriksaan Check-out", filename: `pemeriksaan-checkout-${todayWIB()}.xlsx`, doc: docNo("CLR"), lines: [`Dicetak: ${fmtDateTime(new Date().toISOString())}`], sections: [{ headers, rows: values }] }; };
  return <><PageHeader title="Pemeriksaan Check-out" description="Pemeriksaan kamar saat tamu check-out"><Button variant="outline" onClick={() => openPdf(exportSheet())}><Printer /> Cetak PDF</Button><Button variant="outline" disabled={q.isLoading || q.isError || !(q.data ?? []).length} onClick={() => openExcel(exportSheet())}><Download /> Unduh Excel</Button></PageHeader><PrintHeader title="Pemeriksaan Check-out" doc={docNo("CLR")} lines={[`Dicetak: ${fmtDateTime(new Date().toISOString())}`]} /><Panel><DataTable cols={cols} rows={q.data ?? []} loading={q.isLoading} error={q.isError} onReload={() => void q.refetch()} empty="Belum ada pemeriksaan check-out." /></Panel><Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}><DialogContent><DialogHeader><DialogTitle>Pemeriksaan {selected?.unit_code}</DialogTitle><DialogDescription>{selected?.reservations?.code} · {selected?.reservations?.guest_name}</DialogDescription></DialogHeader><div className="grid grid-cols-1 gap-3"><Field label="Hasil Pemeriksaan"><SelectStatus value={status} onChange={setStatus} /></Field><Field label="Temuan"><Textarea aria-label="Temuan" placeholder="Kerusakan atau barang hilang…" value={findings} onChange={(e) => setFindings(e.target.value)} /></Field><Field label="Denda"><Input aria-label="Denda" type="number" min={0} value={fine} disabled={!me?.can("clearance.fine")} onChange={(e) => setFine(e.target.value)} /></Field></div><DialogFooter><Button variant="outline" onClick={() => setSelected(null)}>Batal</Button><Button disabled={!me?.can("clearance.inspect")} onClick={() => void save()}>Simpan hasil</Button></DialogFooter></DialogContent></Dialog></>;
}
function SelectStatus({ value, onChange }: { value: string; onChange: (v: string) => void }) { return <SelectBox label="Hasil Pemeriksaan" value={value} onChange={onChange} options={opts(CLEARANCE_STATUS)} />; }

export function InventoryPage() {
  const { data: me } = useMe();
  return <><PageHeader title="Inventaris" description="Stok, kondisi, dan lokasi barang operasional" /><CrudTable cfg={{ table: "inventory_items", entity: "Barang", title: "Inventaris", docPrefix: "INV", orderBy: "code", canWrite: me?.can("inventory.edit") ?? false, canDelete: me?.can("inventory.delete") ?? false, exportRows: (rs) => ({ headers: ["Kode", "Nama Barang", "Kategori", "Stok", "Satuan", "Stok Minimum", "Lokasi", "Kondisi"], values: rs.map((r) => [r.code, r.name, r.category, Number(r.qty ?? 0), r.unit ?? "", Number(r.min_qty ?? 0), r.location ?? "", r.condition ?? ""]) }), cols: [{ key: "code", header: "Kode" }, { key: "name", header: "Nama Barang" }, { key: "category", header: "Kategori" }, { key: "stock", header: "Stok", render: (r) => <span className={Number(r.qty) <= Number(r.min_qty) ? "font-bold text-destructive" : ""}>{r.qty} {r.unit}</span> }, { key: "min_qty", header: "Stok Minimum" }, { key: "location", header: "Lokasi" }, { key: "condition", header: "Kondisi" }], fields: [{ name: "code", label: "Kode", required: true }, { name: "name", label: "Nama Barang", required: true }, { name: "category", label: "Kategori", required: true }, { name: "unit", label: "Satuan", required: true }, { name: "qty", label: "Jumlah", type: "number", def: "0" }, { name: "min_qty", label: "Stok Minimum", type: "number", def: "0" }, { name: "location", label: "Lokasi" }, { name: "condition", label: "Kondisi", type: "select", options: ["Baik", "Perlu Perbaikan", "Rusak"].map((value) => ({ value, label: value })), def: "Baik" }], searchText: (r) => `${r.code} ${r.name} ${r.category} ${r.location}`, filters: [{ label: "Kondisi", options: ["Baik", "Perlu Perbaikan", "Rusak"].map((value) => ({ value, label: value })), get: (r) => r.condition }], nameOf: (r) => r.name }} /></>;
}
