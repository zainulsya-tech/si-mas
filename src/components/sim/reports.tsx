import { getRouteApi } from "@tanstack/react-router";
import { DAILY_TYPES, DAILY_STATUS, DAILY_REASONS } from "@/lib/daily-cleaning";
import { useMe } from "@/hooks/use-me";
import { useMemo, useState } from "react";
import { Download, Printer, RefreshCw } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { db, fetchAll, type Row } from "@/lib/db";
import { CATEGORY, PAY_METHOD, RES_STATUS, fmtDate, num, rupiah, todayWIB } from "@/lib/sim";
import { downloadExcel } from "@/lib/export";
import { DataTable, Field, PageHeader, Panel, StatusBadge, type Col } from "./kit";
import { cn } from "@/lib/utils";

const groups = [
  { title: "Laporan Reservasi", items: ["Reservation Report", "Report Detail", "Report Finance", "Kendali Akomodasi"] },
  { title: "Keuangan & Operasional", items: ["Laporan Keuangan", "Buku Besar", "Laporan Operasional", "Ringkasan Zona", "Pembersihan Harian", "Berita Acara Harian"] },
];
const money = (r: Row, k: string) => rupiah(Number(r[k] ?? 0));
const baseCols: Col[] = [
  { key: "code", header: "No. Reservasi" }, { key: "reserved_at", header: "Tanggal", render: (r) => fmtDate(r.reserved_at) },
  { key: "guest_name", header: "Pelanggan" }, { key: "category", header: "Kategori", render: (r) => CATEGORY[r.category] ?? r.category },
  { key: "total", header: "Total", render: (r) => money(r, "total") }, { key: "paid", header: "Dibayar", render: (r) => money(r, "paid") },
  { key: "status", header: "Status", render: (r) => <StatusBadge value={r.status} labels={RES_STATUS} /> },
];
const detailCols: Col[] = [
  { key: "code", header: "No. Reservasi" }, { key: "guest_name", header: "Pelanggan" }, { key: "unit_code", header: "Unit" }, { key: "service_name", header: "Layanan" },
  { key: "start_date", header: "Mulai", render: (r) => fmtDate(r.start_date) }, { key: "end_date", header: "Selesai", render: (r) => fmtDate(r.end_date) },
  { key: "nights", header: "Malam/Hari" }, { key: "total", header: "Total", render: (r) => money(r, "total") },
];
const paymentCols: Col[] = [
  { key: "receipt_no", header: "No. Kwitansi" }, { key: "paid_at", header: "Tanggal", render: (r) => fmtDate(r.paid_at) }, { key: "code", header: "No. Reservasi" },
  { key: "guest_name", header: "Pelanggan" }, { key: "method", header: "Metode", render: (r) => PAY_METHOD[r.method] ?? r.method }, { key: "amount", header: "Jumlah", render: (r) => money(r, "amount") },
];
const ledgerCols: Col[] = [
  { key: "paid_at", header: "Tanggal", render: (r) => fmtDate(r.paid_at) }, { key: "receipt_no", header: "Bukti" }, { key: "guest_name", header: "Uraian", render: (r) => `Penerimaan ${r.guest_name}` },
  { key: "method", header: "Akun", render: (r) => PAY_METHOD[r.method] ?? r.method }, { key: "debit", header: "Debit", render: (r) => money(r, "amount") }, { key: "credit", header: "Kredit", render: () => rupiah(0) },
];

export function ReportsPage() {
  const { data: me } = useMe(); const api = getRouteApi("/_authenticated/laporan"); const search = api.useSearch(); const navigate = api.useNavigate();
  const month = todayWIB().slice(0, 7);
  const [exporting, setExporting] = useState(false);
  const active = search.report || "Reservation Report"; const setActive = (report: string) => { void navigate({ search: (p) => ({ ...p, report }) }); }; const [from, setFrom] = useState(`${month}-01`); const [to, setTo] = useState(todayWIB()); const [applied, setApplied] = useState({ from: `${month}-01`, to: todayWIB() });
  const q = useQuery({ queryKey: ["reports", active, applied.from, applied.to], queryFn: async () => {
    if (active === "Pembersihan Harian") return { reservations: [], items: [], payments: [], rooms: [], cleaning: await fetchAll(() => db("daily_cleaning_tasks").select("*").gte("task_date", applied.from).lte("task_date", applied.to).order("task_date").order("id")) };
    const [reservations, items, payments, rooms] = await Promise.all([
      fetchAll(() => db("reservations").select("*").gte("reserved_at", applied.from).lte("reserved_at", applied.to).order("reserved_at")),
      fetchAll(() => db("reservation_items").select("*, reservations(code,guest_name,status,category)").lte("start_date", applied.to).gte("end_date", applied.from).order("start_date")),
      fetchAll(() => db("payments").select("*, reservations(code,guest_name,status)").gte("paid_at", applied.from).lte("paid_at", applied.to).order("paid_at")),
      fetchAll(() => db("rooms").select("*, buildings(code,name,zones(code,name))")),
    ]);
    return { reservations, items, payments, rooms, cleaning: [] as Row[] };
  } });
  const result = useMemo(() => {
    if (active === "Pembersihan Harian") return { rows: q.data?.cleaning ?? [], cols: [{ key: "task_date", header: "Tanggal", render: (r: Row) => fmtDate(r.task_date) }, { key: "building_code", header: "Gedung" }, { key: "unit_code", header: "Unit / Area" }, { key: "task_type", header: "Jenis", render: (r: Row) => DAILY_TYPES[r.task_type] }, { key: "status", header: "Status", render: (r: Row) => DAILY_STATUS[r.status] }, { key: "completed_at", header: "Selesai pada" }, { key: "skip_reason", header: "Alasan", render: (r: Row) => DAILY_REASONS[r.skip_reason] ?? "-" }, { key: "notes", header: "Catatan" }], headers: ["Tanggal", "Gedung", "Unit / Area", "Jenis", "Status", "Selesai pada", "Alasan", "Catatan"], values: (r: Row) => [r.task_date, r.building_code ?? "", r.unit_code, DAILY_TYPES[r.task_type] ?? r.task_type, DAILY_STATUS[r.status] ?? r.status, r.completed_at ?? "", DAILY_REASONS[r.skip_reason] ?? "", r.notes ?? ""] };
    const reservations = q.data?.reservations ?? []; const items = (q.data?.items ?? []).map((x) => ({ ...x, code: x.reservations?.code, guest_name: x.reservations?.guest_name })); const payments = (q.data?.payments ?? []).map((x) => ({ ...x, code: x.reservations?.code, guest_name: x.reservations?.guest_name }));
    if (["Report Detail", "Kendali Akomodasi", "Berita Acara Harian"].includes(active)) return { rows: active === "Berita Acara Harian" ? items.filter((x) => x.start_date === applied.to) : items, cols: detailCols, headers: ["No. Reservasi", "Pelanggan", "Unit", "Layanan", "Mulai", "Selesai", "Malam/Hari", "Total"], values: (r: Row) => [r.code, r.guest_name, r.unit_code, r.service_name, r.start_date, r.end_date, r.nights, r.total] };
    if (["Laporan Keuangan"].includes(active)) return { rows: payments, cols: paymentCols, headers: ["No. Kwitansi", "Tanggal", "No. Reservasi", "Pelanggan", "Metode", "Jumlah"], values: (r: Row) => [r.receipt_no, r.paid_at, r.code, r.guest_name, PAY_METHOD[r.method] ?? r.method, r.amount] };
    if (active === "Buku Besar") return { rows: payments, cols: ledgerCols, headers: ["Tanggal", "Bukti", "Uraian", "Akun", "Debit", "Kredit"], values: (r: Row) => [r.paid_at, r.receipt_no, `Penerimaan ${r.guest_name}`, PAY_METHOD[r.method] ?? r.method, r.amount, 0] };
    if (active === "Laporan Operasional") return { rows: items, cols: [...detailCols, { key: "status", header: "Status", render: (r) => <StatusBadge value={r.reservations?.status ?? "BOOKING"} labels={RES_STATUS} /> }], headers: ["Reservasi", "Pelanggan", "Unit", "Layanan", "Mulai", "Selesai", "Malam/Hari", "Total"], values: (r: Row) => [r.code, r.guest_name, r.unit_code, r.service_name, r.start_date, r.end_date, r.nights, r.total] };
    if (active === "Ringkasan Zona") {
      const map = new Map<string, Row>(); for (const r of q.data?.rooms ?? []) { const z = r.buildings?.zones?.name ?? "Tanpa Zona"; const x = map.get(z) ?? { id: z, zone: z, rooms: 0, capacity: 0, ready: 0 }; x.rooms++; x.capacity += Number(r.capacity); if (r.status === "READY") x.ready++; map.set(z, x); }
      const rows = [...map.values()]; const cols: Col[] = [{ key: "zone", header: "Zona" }, { key: "rooms", header: "Jumlah Kamar" }, { key: "capacity", header: "Kapasitas" }, { key: "ready", header: "Siap Huni" }];
      return { rows, cols, headers: ["Zona", "Jumlah Kamar", "Kapasitas", "Siap Huni"], values: (r: Row) => [r.zone, r.rooms, r.capacity, r.ready] };
    }
    const rows = active === "Report Finance" ? reservations.map((r) => ({ ...r, due: Number(r.total) - Number(r.paid) })) : reservations;
    const cols = active === "Report Finance" ? [...baseCols.slice(0, -1), { key: "discount", header: "Potongan", render: (r: Row) => money(r, "discount") }, { key: "due", header: "Piutang", render: (r: Row) => money(r, "due") }, baseCols.at(-1)!] : baseCols;
    return { rows, cols, headers: ["No. Reservasi", "Tanggal", "Pelanggan", "Kategori", "Total", "Dibayar", "Potongan/Piutang", "Status"], values: (r: Row) => [r.code, r.reserved_at, r.guest_name, CATEGORY[r.category] ?? r.category, r.total, r.paid, active === "Report Finance" ? r.due : r.discount, RES_STATUS[r.status] ?? r.status] };
  }, [active, q.data, applied.to]);
  const totalValue = active === "Laporan Keuangan" || active === "Buku Besar" ? result.rows.reduce((s: number, r: Row) => s + Number(r.amount), 0) : result.rows.reduce((s: number, r: Row) => s + Number(r.total ?? 0), 0);
  return <><PageHeader title="Laporan" description={active}><Button variant="outline" onClick={() => window.print()}><Printer /> Cetak PDF</Button><Button disabled={q.isLoading || q.isError || exporting || !(me?.can("report.export") || me?.can("reservation.export"))} onClick={async () => { setExporting(true); try { await downloadExcel(`${active.toLowerCase().replaceAll(" ", "-")}-${applied.from}-${applied.to}.xlsx`, result.headers, result.rows.map(result.values)); } catch { toast.error("Excel gagal disiapkan. Silakan coba kembali."); } finally { setExporting(false); } }}><Download /> {exporting ? "Menyiapkan Excel" : "Unduh Excel"}</Button></PageHeader><div className="grid items-start gap-4 lg:grid-cols-[230px_minmax(0,1fr)]"><aside className="no-print rounded-xl border bg-card p-3">{groups.map((g) => <div key={g.title} className="mb-4"><h2 className="mb-1 px-2 text-xs font-bold text-muted-foreground">{g.title}</h2>{g.items.map((x) => <button key={x} onClick={() => setActive(x)} className={cn("block w-full cursor-pointer rounded-md px-2 py-2 text-left text-sm hover:bg-accent", active === x && "bg-accent font-semibold text-primary")}>{x}</button>)}</div>)}</aside><main className="min-w-0 space-y-3"><Panel><div className="no-print flex flex-wrap items-end gap-3"><Field label="Tanggal dari"><Input aria-label="Tanggal dari" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field><Field label="Tanggal sampai"><Input aria-label="Tanggal sampai" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></Field><Button onClick={() => { if (!from || !to || from > to) { toast.error("Pilih rentang tanggal yang benar."); return; } setApplied({ from, to }); }}><RefreshCw /> Muat</Button></div><div className="mt-4 hidden border-b pb-3 print:block"><h2 className="text-lg font-bold">ASRAMA HAJI JAKARTA — {active}</h2><p className="text-sm">Periode {fmtDate(applied.from)} sampai {fmtDate(applied.to)}</p></div></Panel><div className="mb-2 grid grid-cols-2 gap-3 sm:grid-cols-3"><div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Jumlah Data</p><p className="text-xl font-bold">{num(result.rows.length)}</p></div><div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Total Nilai</p><p className="text-xl font-bold">{rupiah(totalValue)}</p></div></div>{q.isError && <p role="alert" className="text-sm text-destructive">Laporan gagal dimuat. Coba Muat ulang.</p>}<DataTable cols={result.cols} rows={result.rows} loading={q.isLoading} onReload={() => void q.refetch()} /></main></div></>;
}
