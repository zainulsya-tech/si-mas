import { useNavigate, useSearch } from "@tanstack/react-router";
import { DAILY_TYPES, DAILY_STATUS, DAILY_REASONS } from "@/lib/daily-cleaning";
import { useMe } from "@/hooks/use-me";
import { useMemo, useState } from "react";
import { Download, Printer, RefreshCw } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { db, fetchAll, type Row } from "@/lib/db";
import {
  CATEGORY,
  FACILITY_STATUS,
  MAINT_STATUS,
  PAY_METHOD,
  RES_STATUS,
  ROOM_STATUS,
  SEVERITY,
  addDays,
  diffDays,
  fmtDate,
  fmtDateLong,
  fmtDateTimeWIB,
  invoiceNo,
  isoDateWIB,
  num,
  occupiesOn,
  officialDocNo,
  rupiah,
  todayWIB,
} from "@/lib/sim";
import { DataTable, Field, PageHeader, Panel, PrintHeader, SelectBox, StatusBadge, type Col } from "./kit";
import { useExportPreview, type ExportSection, type ExportSheet, type ExportSignatures } from "./export-preview";
import { cn } from "@/lib/utils";

type ReportCfg = { name: string; building?: boolean; status?: boolean; perm?: string };
const GROUPS: { title: string; items: ReportCfg[] }[] = [
  {
    title: "Ringkasan",
    items: [{ name: "Laporan Ringkas Periode", building: true }],
  },
  {
    title: "Reservasi",
    items: [
      { name: "Laporan Reservasi", status: true },
      { name: "Laporan Detail Reservasi", building: true, status: true },
      { name: "Laporan Piutang & Potongan", status: true },
      { name: "Kendali Akomodasi", building: true, status: true },
    ],
  },
  {
    title: "Keuangan",
    items: [{ name: "Laporan Keuangan" }, { name: "Buku Besar" }],
  },
  {
    title: "Operasional",
    items: [
      { name: "Laporan Operasional", building: true, status: true },
      { name: "Ringkasan Zona", building: true },
      { name: "Pembersihan Harian", building: true },
      { name: "Berita Acara Harian", building: true, status: true },
      { name: "Riwayat Status Unit", perm: "audit.view" },
    ],
  },
];
const ALL_REPORTS = GROUPS.flatMap((g) => g.items);
/** Old English report names still work from bookmarks and links. */
const ALIAS: Record<string, string> = {
  "Reservation Report": "Laporan Reservasi",
  "Report Detail": "Laporan Detail Reservasi",
  "Report Finance": "Laporan Piutang & Potongan",
};
const cfgOf = (name: string): ReportCfg => ALL_REPORTS.find((x) => x.name === name) ?? { name: "Laporan Reservasi", status: true };
const money = (r: Row, k: string) => rupiah(Number(r[k] ?? 0));
const baseCols: Col[] = [
  { key: "code", header: "No. Reservasi" }, { key: "reserved_at", header: "Tanggal", render: (r) => fmtDate(r.reserved_at) },
  { key: "guest_name", header: "Pelanggan" }, { key: "category", header: "Kategori", render: (r) => CATEGORY[r.category] ?? r.category },
  { key: "pax_count", header: "Jumlah Orang", render: (r) => `${num(Number(r.pax_count ?? 1))} org` },
  { key: "total", header: "Total", render: (r) => money(r, "total") }, { key: "paid", header: "Dibayar", render: (r) => money(r, "paid") },
  { key: "status", header: "Status", render: (r) => <StatusBadge value={r.status} labels={RES_STATUS} /> },
];
const detailCols: Col[] = [
  { key: "code", header: "No. Reservasi" }, { key: "guest_name", header: "Pelanggan" }, { key: "pax_count", header: "Jumlah Orang", render: (r) => `${num(Number(r.pax_count ?? 1))} org` }, { key: "building_code", header: "Gedung" }, { key: "unit_code", header: "Unit" }, { key: "service_name", header: "Layanan" },
  { key: "start_date", header: "Mulai", render: (r) => fmtDate(r.start_date) }, { key: "end_date", header: "Selesai", render: (r) => fmtDate(r.end_date) },
  { key: "nights", header: "Malam/Hari" }, { key: "total", header: "Total", render: (r) => money(r, "total") },
];
const detailHeaders = ["No. Reservasi", "Pelanggan", "Jumlah Orang", "Gedung", "Unit", "Layanan", "Mulai", "Selesai", "Malam/Hari", "Total"];
const paymentCols: Col[] = [
  { key: "receipt_no", header: "No. Kwitansi" }, { key: "paid_at", header: "Tanggal", render: (r) => fmtDate(r.paid_at) }, { key: "code", header: "No. Reservasi" },
  { key: "guest_name", header: "Pelanggan" }, { key: "method", header: "Metode", render: (r) => PAY_METHOD[r.method] ?? r.method }, { key: "amount", header: "Jumlah", render: (r) => money(r, "amount") },
];
const ledgerCols: Col[] = [
  { key: "paid_at", header: "Tanggal", render: (r) => fmtDate(r.paid_at) }, { key: "receipt_no", header: "Bukti" }, { key: "guest_name", header: "Uraian", render: (r) => `Penerimaan ${r.guest_name}` },
  { key: "method", header: "Akun", render: (r) => PAY_METHOD[r.method] ?? r.method }, { key: "debit", header: "Debit", render: (r) => money(r, "amount") }, { key: "credit", header: "Kredit", render: () => rupiah(0) },
];

/** Tanda tangan dua kolom: pembuat laporan dan manager zona. */
const sign2 = (): ExportSignatures => ({
  place: "Jakarta",
  date: fmtDateLong(todayWIB()),
  blocks: [
    { title: "Dibuat oleh,", role: "Koordinator Resepsionis" },
    { title: "Mengetahui,", role: "Manager Zona" },
  ],
});
/** Tanda tangan tiga kolom untuk berita acara. */
const sign3 = (date: string): ExportSignatures => ({
  place: "Jakarta",
  date: fmtDateLong(date),
  blocks: [
    { title: "Dibuat oleh,", role: "Koordinator Resepsionis" },
    { title: "Diperiksa oleh,", role: "Manager Zona" },
    { title: "Mengetahui,", role: "Kepala UPT Asrama Haji" },
  ],
});

export function ReportsPage({ defaultReport }: { defaultReport?: string } = {}) {
  const { data: me } = useMe();
  const search = useSearch({ strict: false }) as { report?: string };
  const navigate = useNavigate();
  const month = todayWIB().slice(0, 7);
  const { openExcel, openPdf } = useExportPreview();
  const raw = search.report || defaultReport || "Laporan Reservasi";
  const active = ALIAS[raw] ?? raw;
  const cfg = cfgOf(active);
  const lockedBuilding = me?.buildingCode ?? "";
  const lockedZone = me?.zoneCode ?? "";
  const [buildingPick, setBuilding] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const setActive = (report: string) => { setBuilding("ALL"); setStatus("ALL"); void navigate({ to: "/laporan", search: { report } }); };
  const [from, setFrom] = useState(`${month}-01`);
  const [to, setTo] = useState(todayWIB());
  const [applied, setApplied] = useState({ from: `${month}-01`, to: todayWIB() });
  const setRange = (f: string, t: string) => { setFrom(f); setTo(t); setApplied({ from: f, to: t }); };

  const q = useQuery({
    queryKey: ["reports", active, applied.from, applied.to],
    queryFn: async () => {
      if (active === "Pembersihan Harian") return { reservations: [], items: [], payments: [], rooms: [], facilities: [] as Row[], cleaning: await fetchAll(() => db("daily_cleaning_tasks").select("*").gte("task_date", applied.from).lte("task_date", applied.to).order("task_date").order("id")), maintenance: [] as Row[], clearances: [] as Row[], history: [] as Row[], audit: [] as Row[] };
      if (active === "Riwayat Status Unit") return { reservations: [], items: [], payments: [], rooms: [] as Row[], facilities: [] as Row[], cleaning: [] as Row[], maintenance: [] as Row[], clearances: [] as Row[], audit: [] as Row[], history: await fetchAll(() => db("audit_logs").select("*").in("entity", ["Kamar", "Aula & Fasilitas", "PEMBERSIHAN HARIAN", "Pemeliharaan"]).gte("created_at", `${addDays(applied.from, -1)}T17:00:00Z`).lt("created_at", `${addDays(applied.to, 1)}T17:00:00Z`).order("created_at", { ascending: false })) };
      const allPays = ["Laporan Detail Reservasi", "Kendali Akomodasi"].includes(active);
      const [reservations, items, payments, rooms, facilities] = await Promise.all([
        fetchAll(() => db("reservations").select("*, reservation_items(*)").gte("reserved_at", applied.from).lte("reserved_at", applied.to).order("reserved_at")),
        fetchAll(() => db("reservation_items").select("*, reservations(code,guest_name,status,category,notes,created_at,total,paid,pax_count)").lte("start_date", applied.to).gte("end_date", applied.from).order("start_date")),
        fetchAll(() => allPays
          ? db("payments").select("*, reservations(code,guest_name,status,total,paid)").order("paid_at")
          : db("payments").select("*, reservations(code,guest_name,status,total,paid)").gte("paid_at", applied.from).lte("paid_at", applied.to).order("paid_at")),
        fetchAll(() => db("rooms").select("*, buildings(code,name,zones(code,name))")),
        fetchAll(() => db("facilities").select("*, buildings(code,name)")),
      ]);
      const extra = active === "Berita Acara Harian"
        ? await Promise.all([
            fetchAll(() => db("maintenance_tickets").select("*").order("created_at")),
            fetchAll(() => db("clearances").select("*").order("created_at")),
            fetchAll(() => db("daily_cleaning_tasks").select("*").gte("task_date", applied.from).lte("task_date", applied.to).order("task_date")),
            fetchAll(() => db("audit_logs").select("*").in("action", ["CHECKIN", "CHECKOUT", "PINDAH", "EXTEND"]).gte("created_at", `${addDays(applied.from, -1)}T17:00:00Z`).lte("created_at", `${applied.to}T17:00:00Z`).order("created_at")),
          ])
        : [[] as Row[], [] as Row[], [] as Row[], [] as Row[]];
      return { reservations, items, payments, rooms, facilities, cleaning: extra[2] as Row[], maintenance: extra[0] as Row[], clearances: extra[1] as Row[], history: [] as Row[], audit: extra[3] as Row[] };
    },
  });
  const buildings = useMemo(
    () => [...new Map((q.data?.rooms ?? []).map((r) => [r.buildings?.code, r.buildings])).entries()]
      .filter(([code]) => !!code)
      .filter(([, b]) => !lockedZone || b?.zones?.code === lockedZone)
      .map(([code, b]) => [String(code), String(b?.name ?? code)] as [string, string]),
    [q.data?.rooms, lockedZone],
  );
  const building = lockedBuilding || (buildings.some(([c]) => c === buildingPick) ? buildingPick : "ALL");

  /** Ringkasan periode: hunian, pendapatan, dan jumlah jamaah. */
  const ringkasan = useMemo(() => {
    const empty = { days: 0, rooms: 0, roomNights: 0, occupancy: 0, reservations: 0, pax: 0, total: 0, paid: 0, due: 0, received: 0, byCategory: [] as Row[] };
    const data = q.data;
    if (!data || active !== "Laporan Ringkas Periode") return empty;
    const zoneCodes = new Set(buildings.map(([c]) => c));
    const inScope = (code: string) => lockedBuilding ? code === lockedBuilding : lockedZone ? (building === "ALL" ? zoneCodes.has(code) : code === building) : (building === "ALL" || code === building);
    const days = Math.max(1, diffDays(applied.from, applied.to) + 1);
    const from = applied.from;
    const toEx = addDays(applied.to, 1);
    const rooms = (data.rooms as Row[]).filter((rm) => inScope(String(rm.buildings?.code ?? rm.building_code ?? "")));
    const items = (data.items as Row[]).filter((x) => String(x.reservations?.status ?? "") !== "BATAL" && inScope(String(x.building_code ?? "")));
    const nightsOf = (x: Row) => {
      if (x.tab !== "KAMAR") return 0;
      const s = String(x.start_date ?? "");
      if (!s) return 0;
      const e0 = String(x.end_date ?? "");
      const e = e0 > s ? e0 : addDays(s, 1);
      const a = s > from ? s : from;
      const b = e < toEx ? e : toEx;
      return a < b ? diffDays(a, b) : 0;
    };
    const resMap = new Map<string, Row>();
    const nightsByRes = new Map<string, number>();
    for (const x of items) {
      const id = String(x.reservation_id ?? "");
      if (!id) continue;
      if (!resMap.has(id)) resMap.set(id, x.reservations ?? {});
      nightsByRes.set(id, (nightsByRes.get(id) ?? 0) + nightsOf(x));
    }
    const cats = new Map<string, Row>();
    let pax = 0;
    let total = 0;
    let paid = 0;
    let due = 0;
    for (const [id, r] of resMap) {
      const cat = String(r.category ?? "UMUM");
      const row = cats.get(cat) ?? { id: cat, category: CATEGORY[cat] ?? cat, reservations: 0, pax_count: 0, nights: 0, total: 0, paid: 0, due: 0 };
      const t = Number(r.total ?? 0);
      const p = Number(r.paid ?? 0);
      const d = Math.max(0, t - p);
      row.reservations = Number(row.reservations) + 1;
      row.pax_count = Number(row.pax_count) + Number(r.pax_count ?? 1);
      row.nights = Number(row.nights) + (nightsByRes.get(id) ?? 0);
      row.total = Number(row.total) + t;
      row.paid = Number(row.paid) + p;
      row.due = Number(row.due) + d;
      cats.set(cat, row);
      pax += Number(r.pax_count ?? 1);
      total += t;
      paid += p;
      due += d;
    }
    const scoped = !!(lockedBuilding || lockedZone || building !== "ALL");
    const scopeIds = new Set(resMap.keys());
    const received = (data.payments as Row[]).filter((p) => {
      const day = String(p.paid_at ?? "").slice(0, 10);
      if (day < from || day > applied.to) return false;
      return !scoped || scopeIds.has(String(p.reservation_id ?? ""));
    }).reduce((s, p) => s + Number(p.amount ?? 0), 0);
    const roomNights = [...nightsByRes.values()].reduce((s, n) => s + n, 0);
    const capacity = rooms.length * days;
    return { days, rooms: rooms.length, roomNights, occupancy: capacity > 0 ? (roomNights / capacity) * 100 : 0, reservations: resMap.size, pax, total, paid, due, received, byCategory: [...cats.values()].sort((a, b) => Number(b.reservations) - Number(a.reservations)) };
  }, [q.data, active, applied.from, applied.to, building, buildings, lockedBuilding, lockedZone]);

  const result = useMemo(() => {
    const zoneCodes = new Set(buildings.map(([c]) => c));
    // Baris kamar tidak punya building_code; ambil dari relasi buildings(code).
    const rowBuilding = (r: Row) => String(r.building_code ?? r.buildings?.code ?? "");
    const byBuilding = (r: Row) => lockedBuilding
      ? rowBuilding(r) === lockedBuilding
      : lockedZone
        ? (building === "ALL" ? zoneCodes.has(rowBuilding(r)) : rowBuilding(r) === building)
        : (building === "ALL" || rowBuilding(r) === building);
    if (active === "Riwayat Status Unit") {
      const rows = q.data?.history ?? [];
      return { rows, cols: [{ key: "created_at", header: "Waktu", render: (r: Row) => fmtDateTimeWIB(r.created_at) }, { key: "actor_name", header: "Petugas" }, { key: "entity", header: "Modul" }, { key: "action", header: "Tindakan" }, { key: "detail", header: "Rincian" }] as Col[], headers: ["Waktu", "Petugas", "Modul", "Tindakan", "Rincian"], values: (r: Row) => [r.created_at, r.actor_name ?? "", r.entity ?? "", r.action ?? "", r.detail ?? ""] };
    }
    if (active === "Pembersihan Harian") {
      const rows = (q.data?.cleaning ?? []).filter(byBuilding);
      return { rows, cols: [{ key: "task_date", header: "Tanggal", render: (r: Row) => fmtDate(r.task_date) }, { key: "building_code", header: "Gedung" }, { key: "unit_code", header: "Unit / Area" }, { key: "task_type", header: "Jenis", render: (r: Row) => DAILY_TYPES[r.task_type] }, { key: "status", header: "Status", render: (r: Row) => DAILY_STATUS[r.status] }, { key: "completed_at", header: "Selesai pada" }, { key: "skip_reason", header: "Alasan", render: (r: Row) => DAILY_REASONS[r.skip_reason] ?? "-" }, { key: "notes", header: "Catatan" }] as Col[], headers: ["Tanggal", "Gedung", "Unit / Area", "Jenis", "Status", "Selesai pada", "Alasan", "Catatan"], values: (r: Row) => [r.task_date, r.building_code ?? "", r.unit_code, DAILY_TYPES[r.task_type] ?? r.task_type, DAILY_STATUS[r.status] ?? r.status, r.completed_at ?? "", DAILY_REASONS[r.skip_reason] ?? "", r.notes ?? ""] };
    }
    const reservations = q.data?.reservations ?? [];
    const items = (q.data?.items ?? []).map((x) => ({ ...x, code: x.reservations?.code, guest_name: x.reservations?.guest_name, pax_count: x.reservations?.pax_count, res_status: x.reservations?.status })).filter(byBuilding).filter((x) => status === "ALL" || x.res_status === status);
    const payments = (q.data?.payments ?? []).map((x) => ({ ...x, code: x.reservations?.code, guest_name: x.reservations?.guest_name }));
    const paysByRes = new Map<string, Row[]>();
    for (const p of (q.data?.payments ?? []) as Row[]) {
      const k = String(p.reservation_id ?? "");
      const l = paysByRes.get(k) ?? [];
      l.push(p);
      paysByRes.set(k, l);
    }
    for (const l of paysByRes.values()) l.sort((a, b) => String(a.paid_at ?? a.created_at ?? "").localeCompare(String(b.paid_at ?? b.created_at ?? "")));
    /** DP is the first payment; pelunasan is the final payment once the bill is fully paid. */
    const payInfo = (resId: string, total: number) => {
      const pays = paysByRes.get(resId) ?? [];
      const paid = pays.reduce((sum, p) => sum + Number(p.amount ?? 0), 0);
      const sisa = Math.max(0, total - paid);
      if (!pays.length) return { dpDate: "", dp: 0, pelunasanDate: "", pelunasan: 0, paid, sisa };
      if (pays.length === 1 && paid >= total) return { dpDate: "", dp: 0, pelunasanDate: pays[0].paid_at, pelunasan: Number(pays[0].amount ?? 0), paid, sisa };
      const first = pays[0], last = pays[pays.length - 1];
      const lunas = paid >= total;
      return { dpDate: first.paid_at, dp: Number(first.amount ?? 0), pelunasanDate: lunas ? last.paid_at : "", pelunasan: lunas ? Number(last.amount ?? 0) : 0, paid, sisa };
    };
    if (active === "Laporan Detail Reservasi") {
      const rows = items.map((x) => ({ ...x, ...payInfo(String(x.reservation_id ?? ""), Number(x.reservations?.total ?? x.total ?? 0)) }));
      const cols: Col[] = [
        ...detailCols,
        { key: "dpDate", header: "Tanggal DP", render: (r: Row) => (r.dpDate ? fmtDate(r.dpDate) : "-") },
        { key: "dp", header: "Total DP", render: (r: Row) => rupiah(r.dp) },
        { key: "pelunasanDate", header: "Tanggal Pelunasan", render: (r: Row) => (r.pelunasanDate ? fmtDate(r.pelunasanDate) : "-") },
        { key: "pelunasan", header: "Pelunasan", render: (r: Row) => rupiah(r.pelunasan) },
        { key: "sisa", header: "Sisa Pembayaran", render: (r: Row) => rupiah(r.sisa) },
      ];
      const headers = [...detailHeaders, "Tanggal DP", "Total DP", "Tanggal Pelunasan", "Pelunasan", "Sisa Pembayaran"];
      return { rows, cols, headers, values: (r: Row) => [r.code, r.guest_name, r.pax_count ?? 1, r.building_code, r.unit_code, r.service_name, r.start_date, r.end_date, r.nights, r.total, r.dpDate || "-", r.dp, r.pelunasanDate || "-", r.pelunasan, r.sisa] };
    }
    if (active === "Kendali Akomodasi") {
      const bCodes = [...new Set(((q.data?.items ?? []) as Row[]).map((x) => String(x.building_code ?? "")).filter(Boolean))].sort();
      const bName = new Map(((q.data?.rooms ?? []) as Row[]).map((rm) => [String(rm.buildings?.code ?? ""), String(rm.buildings?.name ?? "")]));
      const resById = new Map(((q.data?.reservations ?? []) as Row[]).map((r) => [String(r.id), r]));
      const byRes = new Map<string, Row[]>();
      for (const x of items) {
        const k = String(x.reservation_id ?? "");
        const l = byRes.get(k) ?? [];
        l.push(x);
        byRes.set(k, l);
      }
      const rows: Row[] = [];
      for (const [rid, list] of byRes) {
        const res = (resById.get(rid) ?? list[0]?.reservations ?? {}) as Row;
        if (status !== "ALL" && res.status !== status) continue;
        const info = payInfo(rid, Number(res.total ?? 0));
        const row: Row = { id: rid, code: res.code ?? list[0]?.code ?? "-", guest_name: res.guest_name ?? list[0]?.guest_name ?? "-", pax_count: Number(res.pax_count ?? list[0]?.pax_count ?? 1), total: Number(res.total ?? 0), paid: info.paid };
        for (const b of bCodes) row[`b_${b}`] = list.filter((x) => x.tab === "KAMAR" && x.building_code === b).length;
        row.aula = list.filter((x) => ["AULA", "SERBAGUNA", "RUANG_RAPAT"].includes(String(x.tab))).length;
        row.manasik = list.filter((x) => x.tab === "MANASIK").length;
        row.masjid = list.filter((x) => x.tab === "MASJID").length;
        row.totalPenggunaan = list.length;
        row.dpDate = info.dpDate;
        row.dp = info.dp;
        row.sisa = info.sisa;
        row.pelunasanDate = info.pelunasanDate;
        row.pelunasan = info.pelunasan;
        row.keterangan = res.notes || (info.sisa <= 0 && info.paid > 0 ? "Lunas" : info.paid > 0 ? "DP" : "Belum bayar");
        rows.push(row);
      }
      const headers = ["No. Reservasi", "Pelanggan", "Jumlah Orang", ...bCodes.map((b) => `Kamar ${bName.get(b) ?? b}`), "Aula / Serbaguna", "Manasik", "Masjid", "Total Penggunaan", "Tanggal DP", "Total DP", "Sisa Pembayaran", "Tanggal Pelunasan", "Pelunasan", "Keterangan"];
      const cols: Col[] = [
        { key: "code", header: "No. Reservasi" },
        { key: "guest_name", header: "Pelanggan" },
        { key: "pax_count", header: "Jumlah Orang", render: (r: Row) => `${num(Number(r.pax_count ?? 1))} org` },
        ...bCodes.map((b) => ({ key: `b_${b}`, header: `Kamar ${bName.get(b) ?? b}` })),
        { key: "aula", header: "Aula/SG" },
        { key: "manasik", header: "Manasik" },
        { key: "masjid", header: "Masjid" },
        { key: "totalPenggunaan", header: "Total" },
        { key: "dpDate", header: "Tgl. DP", render: (r: Row) => (r.dpDate ? fmtDate(r.dpDate) : "-") },
        { key: "dp", header: "Total DP", render: (r: Row) => rupiah(r.dp) },
        { key: "sisa", header: "Sisa Bayar", render: (r: Row) => rupiah(r.sisa) },
        { key: "pelunasanDate", header: "Tgl. Pelunasan", render: (r: Row) => (r.pelunasanDate ? fmtDate(r.pelunasanDate) : "-") },
        { key: "pelunasan", header: "Pelunasan", render: (r: Row) => rupiah(r.pelunasan) },
        { key: "keterangan", header: "Keterangan" },
      ];
      return { rows, cols, headers, values: (r: Row) => [r.code, r.guest_name, r.pax_count ?? 1, ...bCodes.map((b) => r[`b_${b}`]), r.aula, r.manasik, r.masjid, r.totalPenggunaan, r.dpDate || "-", r.dp, r.sisa, r.pelunasanDate || "-", r.pelunasan, r.keterangan] };
    }
    if (active === "Laporan Ringkas Periode") {
      const rows = ringkasan.byCategory;
      const headers = ["Kategori", "Jumlah Reservasi", "Jumlah Jamaah / Peserta", "Kamar Terisi (malam)", "Total Tagihan", "Dibayar", "Piutang"];
      const cols: Col[] = [
        { key: "category", header: "Kategori" },
        { key: "reservations", header: "Jumlah Reservasi", render: (r: Row) => num(Number(r.reservations ?? 0)) },
        { key: "pax_count", header: "Jumlah Jamaah / Peserta", render: (r: Row) => `${num(Number(r.pax_count ?? 0))} org` },
        { key: "nights", header: "Kamar Terisi (malam)", render: (r: Row) => num(Number(r.nights ?? 0)) },
        { key: "total", header: "Total Tagihan", render: (r: Row) => rupiah(Number(r.total ?? 0)) },
        { key: "paid", header: "Dibayar", render: (r: Row) => rupiah(Number(r.paid ?? 0)) },
        { key: "due", header: "Piutang", render: (r: Row) => rupiah(Number(r.due ?? 0)) },
      ];
      return { rows, cols, headers, values: (r: Row) => [r.category, r.reservations, r.pax_count, r.nights, r.total, r.paid, r.due] };
    }
    if (active === "Berita Acara Harian") {
      const rows = items.filter((x) => occupiesOn(x.tab, applied.to, x.start_date, x.end_date));
      return { rows, cols: detailCols, headers: detailHeaders, values: (r: Row) => [r.code, r.guest_name, r.pax_count ?? 1, r.building_code, r.unit_code, r.service_name, r.start_date, r.end_date, r.nights, r.total] };
    }
    if (active === "Laporan Keuangan") return { rows: payments, cols: paymentCols, headers: ["No. Kwitansi", "Tanggal", "No. Reservasi", "Pelanggan", "Metode", "Jumlah"], values: (r: Row) => [r.receipt_no, r.paid_at, r.code, r.guest_name, PAY_METHOD[r.method] ?? r.method, r.amount] };
    if (active === "Buku Besar") return { rows: payments, cols: ledgerCols, headers: ["Tanggal", "Bukti", "Uraian", "Akun", "Debit", "Kredit"], values: (r: Row) => [r.paid_at, r.receipt_no, `Penerimaan ${r.guest_name}`, PAY_METHOD[r.method] ?? r.method, r.amount, 0] };
    if (active === "Laporan Operasional") {
      const roomByCode = new Map(((q.data?.rooms ?? []) as Row[]).map((rm) => [String(rm.code), rm]));
      const facById = new Map(((q.data?.facilities ?? []) as Row[]).map((f) => [String(f.id), f]));
      const facByCode = new Map(((q.data?.facilities ?? []) as Row[]).map((f) => [String(f.code), f]));
      const rows = items.map((x) => {
        const unit = x.tab === "KAMAR"
          ? roomByCode.get(String(x.unit_code ?? ""))
          : (facById.get(String(x.facility_id ?? "")) ?? facByCode.get(String(x.unit_code ?? "")));
        const unitStatus = x.tab === "KAMAR"
          ? (ROOM_STATUS[unit?.status] ?? unit?.status ?? "-")
          : (FACILITY_STATUS[unit?.status ?? "READY"] ?? unit?.status ?? "-");
        return { ...x, unit_status: unitStatus };
      });
      return {
        rows,
        cols: [...detailCols, { key: "unit_status", header: "Status Unit", render: (r: Row) => r.unit_status }, { key: "status", header: "Status", render: (r) => <StatusBadge value={r.res_status ?? "BOOKING"} labels={RES_STATUS} /> }],
        headers: [...detailHeaders, "Status Unit", "Status"],
        values: (r: Row) => [r.code, r.guest_name, r.pax_count ?? 1, r.building_code, r.unit_code, r.service_name, r.start_date, r.end_date, r.nights, r.total, r.unit_status, RES_STATUS[String(r.res_status ?? "")] ?? r.res_status ?? "-"],
      };
    }
    if (active === "Ringkasan Zona") {
      const map = new Map<string, Row>();
      for (const r of (q.data?.rooms ?? []).filter(byBuilding)) { const z = r.buildings?.zones?.name ?? "Tanpa Zona"; const x = map.get(z) ?? { id: z, zone: z, rooms: 0, capacity: 0, ready: 0 }; x.rooms++; x.capacity += Number(r.capacity); if (r.status === "READY") x.ready++; map.set(z, x); }
      const rows = [...map.values()];
      const cols: Col[] = [{ key: "zone", header: "Zona" }, { key: "rooms", header: "Jumlah Kamar" }, { key: "capacity", header: "Kapasitas" }, { key: "ready", header: "Siap Huni" }];
      return { rows, cols, headers: ["Zona", "Jumlah Kamar", "Kapasitas", "Siap Huni"], values: (r: Row) => [r.zone, r.rooms, r.capacity, r.ready] };
    }
    const rows = reservations.filter((r) => status === "ALL" || r.status === status).map((r) => ({ ...r, due: Number(r.total) - Number(r.paid) }));
    const piutang = active === "Laporan Piutang & Potongan";
    const cols: Col[] = piutang
      ? [...baseCols.slice(0, -1), { key: "discount", header: "Potongan", render: (r: Row) => money(r, "discount") }, { key: "due", header: "Piutang", render: (r: Row) => money(r, "due") }, baseCols.at(-1)!]
      : baseCols;
    const headers = piutang
      ? ["No. Reservasi", "Tanggal", "Pelanggan", "Kategori", "Jumlah Orang", "Total", "Dibayar", "Potongan", "Piutang", "Status"]
      : ["No. Reservasi", "Tanggal", "Pelanggan", "Kategori", "Jumlah Orang", "Total", "Dibayar", "Status"];
    return {
      rows,
      cols,
      headers,
      values: (r: Row) => piutang
        ? [r.code, r.reserved_at, r.guest_name, CATEGORY[r.category] ?? r.category, r.pax_count ?? 1, r.total, r.paid, r.discount, r.due, RES_STATUS[r.status] ?? r.status]
        : [r.code, r.reserved_at, r.guest_name, CATEGORY[r.category] ?? r.category, r.pax_count ?? 1, r.total, r.paid, RES_STATUS[r.status] ?? r.status],
    };
  }, [active, q.data, applied.to, building, status, buildings, lockedBuilding, lockedZone, ringkasan]);

  const totalValue = ["Laporan Keuangan", "Buku Besar"].includes(active)
    ? result.rows.reduce((s: number, r: Row) => s + Number(r.amount), 0)
    : result.rows.reduce((s: number, r: Row) => s + Number(r.total ?? 0), 0);
  const hasFilter = !!cfg.building || !!cfg.status;

  const periodLabel = `Periode ${fmtDateLong(applied.from)} – ${fmtDateLong(applied.to)}`;
  const buildingName = buildings.find(([c]) => c === building)?.[1] ?? building;
  const filterLabel = hasFilter && (building !== "ALL" || status !== "ALL")
    ? `Filter: ${building !== "ALL" ? `Gedung ${buildingName}` : "Semua gedung"}${status !== "ALL" ? ` · Status ${RES_STATUS[status] ?? status}` : ""}`
    : "";

  /** Laporan Daftar Reservasi dengan ringkasan dan tanda tangan. */
  const reservasiSheet = (filename: string): Omit<ExportSheet, "kind"> => {
    const itemsByRes = new Map<string, Row[]>();
    for (const it of q.data?.items ?? []) {
      const key = String(it.reservation_id ?? "");
      const list = itemsByRes.get(key) ?? [];
      list.push(it);
      itemsByRes.set(key, list);
    }
    const resRows = (q.data?.reservations ?? []).filter((r: Row) => status === "ALL" || r.status === status);
    const data: (string | number)[][] = resRows.map((r: Row) => {
      const its: Row[] = r.reservation_items?.length ? r.reservation_items : (itemsByRes.get(String(r.id)) ?? []);
      const starts = its.map((x: Row) => String(x.start_date)).sort();
      const ends = its.map((x: Row) => String(x.end_date)).sort();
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
    const tTotal = resRows.reduce((s: number, r: Row) => s + Number(r.total ?? 0), 0);
    const tPaid = resRows.reduce((s: number, r: Row) => s + Number(r.paid ?? 0), 0);
    const tDue = resRows.reduce((s: number, r: Row) => s + Math.max(0, Number(r.total ?? 0) - Number(r.paid ?? 0)), 0);
    return {
      title: "Laporan Daftar Reservasi",
      filename,
      subtitle: periodLabel,
      lines: filterLabel ? [filterLabel] : [],
      summary: [
        { label: "Jumlah reservasi", value: num(resRows.length) },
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

  /** Berita Acara Rekapitulasi Harian Operasional lengkap dengan 5 bagian. */
  const beritaAcaraSheet = (filename: string): Omit<ExportSheet, "kind"> => {
    const D = applied.to;
    const nowIso = new Date().toISOString();
    const roomB = (rm: Row) => String(rm.buildings?.code ?? "");
    const roomsF = (q.data?.rooms ?? []).filter((rm: Row) => building === "ALL" || roomB(rm) === building);
    const itemsAll: Row[] = q.data?.items ?? [];
    const activeDay = itemsAll.filter((x: Row) => x.reservations?.status !== "BATAL" && occupiesOn(x.tab, D, x.start_date, x.end_date));
    const roomBuilding = new Map((q.data?.rooms ?? []).map((rm: Row) => [String(rm.code), String(rm.buildings?.code ?? "")]));
    const occupiedRoom = (rm: Row) => activeDay.some((x: Row) => x.tab === "KAMAR" && (x.room_id === rm.id || x.unit_code === rm.code));

    const occMap = new Map<string, { name: string; total: number; terisi: number; siap: number; kotor: number; perbaikan: number }>();
    for (const rm of roomsF) {
      const key = roomB(rm) || "-";
      const o = occMap.get(key) ?? { name: String(rm.buildings?.name ?? key), total: 0, terisi: 0, siap: 0, kotor: 0, perbaikan: 0 };
      o.total++;
      if (occupiedRoom(rm)) o.terisi++;
      else if (rm.status === "READY") o.siap++;
      else if (["DIRTY", "WAITING_QC", "CLEANING"].includes(String(rm.status))) o.kotor++;
      else if (["MAINTENANCE", "CLOSED"].includes(String(rm.status))) o.perbaikan++;
      occMap.set(key, o);
    }
    const occRows: (string | number)[][] = [...occMap.values()].map((o) => [
      o.name, o.total, o.terisi, o.total - o.terisi, o.siap, o.kotor, o.perbaikan, `${Math.round((o.terisi / Math.max(1, o.total)) * 100)}%`,
    ]);

    // Waktu dan petugas check-in/out/pindah/extend diambil dari jejak audit (jam server).
    const dayAudit: Row[] = (((q.data ?? {}) as { audit?: Row[] }).audit ?? []).filter((a: Row) => isoDateWIB(a.created_at) === D);
    const codeOf = (a: Row) => String(a.detail ?? "").split(" ")[0]?.split("·")[0]?.trim() ?? "";
    const resByCode = new Map<string, { res: Row; units: string[] }>();
    for (const x of itemsAll) {
      if (x.tab !== "KAMAR") continue;
      const code = String(x.reservations?.code ?? "");
      if (!code) continue;
      const cur = resByCode.get(code) ?? { res: x.reservations ?? {}, units: [] };
      if (x.unit_code && !cur.units.includes(String(x.unit_code))) cur.units.push(String(x.unit_code));
      resByCode.set(code, cur);
    }
    const ACTION_LABEL: Record<string, string> = { CHECKIN: "Check-in", CHECKOUT: "Check-out", PINDAH: "Pindah Kamar", EXTEND: "Extend" };
    const movementRows: (string | number)[][] = [];
    const seen = new Set<string>();
    const inBuilding = (code: string) => building === "ALL" || itemsAll.some((x: Row) => String(x.reservations?.code ?? "") === code && x.building_code === building);
    for (const a of dayAudit) {
      const kind = ACTION_LABEL[String(a.action ?? "")];
      if (!kind) continue;
      const code = codeOf(a);
      if (!inBuilding(code)) continue;
      const info = resByCode.get(code);
      seen.add(`${code}:${a.action}`);
      movementRows.push([fmtDateTimeWIB(a.created_at), kind, code || "-", info?.res.guest_name ?? "-", info?.units.map((u) => `Kamar ${u}`).join(", ") || "-", info?.res.notes || "-", String(a.actor_name || "-")]);
    }
    // Reservasi lama yang belum punya catatan audit tetap tampil tanpa waktu dan petugas.
    const addFallback = (x: Row, type: "CHECKIN" | "CHECKOUT") => {
      const code = String(x.reservations?.code ?? "");
      if (!code || seen.has(`${code}:${type}`) || !inBuilding(code)) return;
      seen.add(`${code}:${type}`);
      const info = resByCode.get(code);
      movementRows.push(["-", ACTION_LABEL[type], code, info?.res.guest_name ?? "-", info?.units.map((u) => `Kamar ${u}`).join(", ") || "-", info?.res.notes || "-", "-"]);
    };
    for (const x of itemsAll) {
      const st = String(x.reservations?.status ?? "");
      if (st === "BATAL" || x.tab !== "KAMAR") continue;
      if (x.start_date === D && (st === "CHECKIN" || st === "CHECKOUT")) addFallback(x, "CHECKIN");
      if (x.end_date === D && st === "CHECKOUT") addFallback(x, "CHECKOUT");
    }
    movementRows.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    const checkinCount = movementRows.filter((r) => String(r[1]) === "Check-in").length;
    const checkoutCount = movementRows.filter((r) => String(r[1]) === "Check-out").length;
    const moveCount = new Set(dayAudit.filter((a: Row) => a.action === "PINDAH" || a.action === "EXTEND").map(codeOf)).size;

    const dayPays: Row[] = (q.data?.payments ?? []).filter((p: Row) => p.paid_at === D);
    const payRows: (string | number)[][] = dayPays.map((p: Row) => {
      const total = Number(p.reservations?.total ?? 0);
      const paid = Number(p.reservations?.paid ?? 0);
      return [p.receipt_no, p.reservations?.code ?? "-", p.reservations?.guest_name ?? "-", Number(p.amount ?? 0), 0, Number(p.amount ?? 0), total > 0 && paid >= total ? "LUNAS" : "DP"];
    });
    const payTotal = dayPays.reduce((s: number, p: Row) => s + Number(p.amount ?? 0), 0);

    const cleanRooms = roomsF.filter((rm: Row) => ["DIRTY", "WAITING_QC", "CLEANING"].includes(String(rm.status)));
    const cleanRows: (string | number)[][] = cleanRooms.map((rm: Row) => [rm.code, rm.buildings?.name ?? "-", ROOM_STATUS[rm.status] ?? rm.status, "-", "-", "-"]);

    const facF = ((q.data?.facilities ?? []) as Row[]).filter((f: Row) => building === "ALL" || String(f.buildings?.code ?? "") === building);
    const facRows: (string | number)[][] = facF.map((f: Row) => [f.code, f.name, f.buildings?.name ?? "-", FACILITY_STATUS[f.status ?? "READY"] ?? f.status ?? "-"]);
    const facReady = facF.filter((f: Row) => (f.status ?? "READY") === "READY").length;

    const ticketsAll = (q.data?.maintenance ?? []).filter((t: Row) => building === "ALL" || !t.building_code || t.building_code === building);
    const tickets = ticketsAll.filter((t: Row) => isoDateWIB(t.created_at) === D || ["PENDING", "IN_PROGRESS", "MENUNGGU_QC"].includes(String(t.status)));
    const maintRows: (string | number)[][] = tickets.map((t: Row) => [t.code, t.unit_code, SEVERITY[t.severity] ?? t.severity, t.description, MAINT_STATUS[t.status] ?? t.status, t.assignee || "-"]);

    const countRoom = (s: string) => roomsF.filter((rm: Row) => rm.status === s).length;
    const occupiedCount = roomsF.filter((rm: Row) => occupiedRoom(rm)).length;
    const readyFree = roomsF.filter((rm: Row) => rm.status === "READY" && !occupiedRoom(rm)).length;
    const resolvedToday = ticketsAll.filter((t: Row) => isoDateWIB(t.resolved_at) === D).length;
    const cleanDay = (q.data?.cleaning ?? []).filter((t: Row) => t.task_date === D && (building === "ALL" || t.building_code === building));
    const lolosQc = cleanDay.filter((t: Row) => t.status === "SELESAI").length;
    const dendaToday = (q.data?.clearances ?? []).filter((c: Row) => isoDateWIB(c.created_at) === D && (building === "ALL" || roomBuilding.get(String(c.unit_code)) === building)).reduce((s: number, c: Row) => s + Number(c.fine ?? 0), 0);
    const wilayah = building === "ALL" ? "Semua zona dalam kewenangan" : `Gedung ${buildingName}`;

    return {
      title: "Berita Acara Rekapitulasi Harian Operasional",
      filename,
      doc: officialDocNo("BA", D),
      subtitle: building === "ALL" ? `Seluruh wilayah yang menjadi kewenangan · ${fmtDateLong(D)}` : `${buildingName} · ${fmtDateLong(D)}`,
      meta: [
        { label: "Tanggal", value: fmtDateLong(D) },
        { label: "Wilayah", value: wilayah },
        { label: "Manager Zona", value: "-" },
        { label: "Dibuat oleh", value: me?.fullName ?? "-" },
        { label: "Waktu cetak", value: fmtDateTimeWIB(nowIso) },
        { label: "Jumlah gedung", value: num(occMap.size) },
      ],
      summary: [
        { label: "Kamar terisi", value: `${num(occupiedCount)} / ${num(roomsF.length)}` },
        { label: "Kamar kosong siap", value: num(readyFree) },
        { label: "Check-in", value: num(checkinCount) },
        { label: "Check-out", value: num(checkoutCount) },
        { label: "Pindah / Extend", value: num(moveCount) },
        { label: "Penerimaan kas", value: rupiah(payTotal) },
        { label: "Menunggu bersih", value: num(countRoom("DIRTY")) },
        { label: "Menunggu QC", value: num(countRoom("WAITING_QC")) },
        { label: "Perlu perbaikan", value: num(countRoom("MAINTENANCE")) },
        { label: "Lolos QC", value: num(lolosQc) },
        { label: "Perbaikan selesai", value: num(resolvedToday) },
        { label: "Fasilitas siap", value: `${num(facReady)} / ${num(facF.length)}` },
        { label: "Denda diterima", value: rupiah(dendaToday) },
      ],
      sections: [
        { title: "1. Okupansi per Gedung", headers: ["Gedung", "Total", "Terisi", "Kosong", "Siap", "Kotor/QC", "Perbaikan/Closed", "Okupansi"], rows: occRows },
        { title: "2. Pergerakan Tamu (Check-in, Check-out, Pindah Kamar, Extend)", headers: ["Waktu", "Jenis", "No. Transaksi", "Tamu / Pemesan", "Unit", "Keterangan", "Petugas"], rows: movementRows },
        { title: "3. Penerimaan Kas (Kwitansi)", headers: ["No. Kwitansi", "Transaksi", "Pemesan", "Sewa", "Denda", "Jumlah", "Status"], rows: payRows, total: ["TOTAL", "-", "-", payTotal, 0, payTotal, "-"] },
        { title: "4. Kebersihan & Quality Control", headers: ["Kode Unit", "Gedung", "Status", "Petugas", "QC", "No. QC"], rows: cleanRows },
        { title: "5. Pemeliharaan & Perbaikan", headers: ["Kode", "Unit", "Urgensi", "Uraian", "Status", "Teknisi"], rows: maintRows },
        { title: "6. Status Fasilitas", headers: ["Kode", "Nama", "Gedung", "Status"], rows: facRows },
      ],
      closing: "Demikian berita acara ini dibuat dengan sebenarnya berdasarkan data SI - MAS (Sistem Informasi Manajemen Asrama Haji Jakarta) yang tercatat dalam audit trail, untuk dipergunakan sebagaimana mestinya.",
      signatures: sign3(D),
    };
  };

  /** Laporan ringkas periode: hunian, pendapatan, dan jumlah jamaah. */
  const ringkasanSheet = (filename: string): Omit<ExportSheet, "kind"> => {
    const occupancyText = `${ringkasan.occupancy.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
    const info: (string | number)[][] = [
      ["Jumlah hari", ringkasan.days],
      ["Jumlah kamar", ringkasan.rooms],
      ["Kamar terisi (kamar-malam)", ringkasan.roomNights],
      ["Rata-rata hunian", occupancyText],
      ["Jumlah reservasi", ringkasan.reservations],
      ["Jumlah jamaah / peserta", ringkasan.pax],
      ["Total tagihan", ringkasan.total],
      ["Pendapatan diterima pada periode", ringkasan.received],
      ["Sudah dibayar (akumulatif)", ringkasan.paid],
      ["Piutang", ringkasan.due],
    ];
    const catRows = ringkasan.byCategory.map((x: Row) => [x.category, x.reservations, x.pax_count, x.nights, x.total, x.paid, x.due]);
    return {
      title: "Laporan Ringkas Periode",
      filename,
      doc: officialDocNo("LAP"),
      subtitle: periodLabel,
      lines: filterLabel ? [filterLabel] : [],
      summary: [
        { label: "Jumlah reservasi", value: num(ringkasan.reservations) },
        { label: "Jumlah jamaah / peserta", value: `${num(ringkasan.pax)} orang` },
        { label: "Kamar terisi", value: `${num(ringkasan.roomNights)} malam` },
        { label: "Rata-rata hunian", value: occupancyText },
        { label: "Pendapatan diterima", value: rupiah(ringkasan.received) },
        { label: "Piutang", value: rupiah(ringkasan.due) },
      ],
      sections: [
        { title: "Ringkasan Periode", headers: ["Uraian", "Nilai"], rows: info },
        {
          title: "Rincian per Kategori",
          headers: ["Kategori", "Jumlah Reservasi", "Jumlah Jamaah / Peserta", "Kamar Terisi (malam)", "Total Tagihan", "Dibayar", "Piutang"],
          rows: catRows,
          total: ["TOTAL", ringkasan.reservations, ringkasan.pax, ringkasan.roomNights, ringkasan.total, ringkasan.paid, ringkasan.due],
        },
      ],
      signatures: sign2(),
    };
  };

  const exportSheet = (): Omit<ExportSheet, "kind"> => {
    const filename = `${active.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${applied.from}-${applied.to}.xlsx`;
    if (active === "Laporan Ringkas Periode") return ringkasanSheet(filename);
    if (active === "Laporan Reservasi") return reservasiSheet(filename);
    if (active === "Berita Acara Harian") return beritaAcaraSheet(filename);
    if (active === "Kendali Akomodasi") {
      const vals: (string | number)[][] = result.rows.map(result.values);
      const isCount = (h: string) => h.startsWith("Kamar ") || ["Aula / Serbaguna", "Manasik", "Masjid", "Total Penggunaan"].includes(h);
      const isMoney = (h: string) => ["Total DP", "Sisa Pembayaran", "Pelunasan"].includes(h);
      const totalIdx = result.headers.map((h, i) => (isCount(h) || isMoney(h) ? i : -1)).filter((i) => i >= 0);
      const sum = (i: number) => vals.reduce((s, r) => s + Number(r[i] ?? 0), 0);
      const totalRow = result.headers.map((h, i) => (i === 0 ? "TOTAL" : totalIdx.includes(i) ? sum(i) : h === "Pelanggan" ? `${vals.length} reservasi` : "-"));
      const tDp = sum(result.headers.indexOf("Total DP"));
      const tLunas = sum(result.headers.indexOf("Pelunasan"));
      const tSisa = sum(result.headers.indexOf("Sisa Pembayaran"));
      return {
        title: "Kendali Akomodasi",
        filename,
        doc: officialDocNo("LAP"),
        subtitle: periodLabel,
        lines: filterLabel ? [filterLabel] : [],
        summary: [
          { label: "Jumlah reservasi", value: num(result.rows.length) },
          { label: "Total DP", value: rupiah(tDp) },
          { label: "Pelunasan", value: rupiah(tLunas) },
          { label: "Sisa pembayaran", value: rupiah(tSisa) },
        ],
        sections: [{ headers: result.headers, rows: vals, total: totalRow }],
        signatures: sign2(),
      };
    }
    const vals: (string | number)[][] = result.rows.map(result.values);
    const moneyHeaders = ["Total", "Tagihan", "Dibayar", "Potongan", "Piutang", "Jumlah", "Debit", "Kredit"];
    const moneyIdx = result.headers.map((h, i) => (moneyHeaders.includes(h) ? i : -1)).filter((i) => i >= 0);
    const showMoney = !["Ringkasan Zona", "Pembersihan Harian", "Riwayat Status Unit"].includes(active);
    const totalRow = showMoney && moneyIdx.length > 0
      ? result.headers.map((_, i) => (i === 0 ? "TOTAL" : moneyIdx.includes(i) ? vals.reduce((s, r) => s + Number(r[i] ?? 0), 0) : "-"))
      : null;
    const section: ExportSection = { headers: result.headers, rows: vals, ...(totalRow ? { total: totalRow } : {}) };
    return {
      title: active,
      filename,
      doc: officialDocNo("LAP"),
      subtitle: periodLabel,
      lines: filterLabel ? [filterLabel] : [],
      summary: showMoney
        ? [{ label: "Jumlah data", value: num(result.rows.length) }, { label: "Total nilai", value: rupiah(totalValue) }]
        : [{ label: "Jumlah data", value: num(result.rows.length) }],
      sections: [section],
      signatures: sign2(),
    };
  };

  return <>
    <PageHeader title="Laporan" description={active}>
      <Button variant="outline" onClick={() => openPdf(exportSheet())}><Printer /> Cetak PDF</Button>
      <Button disabled={q.isLoading || q.isError || !(me?.can("report.export") || me?.can("reservation.export")) || result.rows.length === 0} onClick={() => openExcel(exportSheet())}><Download /> Unduh Excel</Button>
    </PageHeader>
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
      <aside className="no-print rounded-xl border bg-card p-3">
        <div className="grid gap-x-4 sm:grid-cols-2 lg:block">
          {GROUPS.map((g) => ({ ...g, items: g.items.filter((x) => !x.perm || me?.can(x.perm)) })).filter((g) => g.items.length > 0).map((g) => <div key={g.title} className="mb-3 lg:mb-4"><h2 className="mb-1 px-2 text-xs font-bold text-muted-foreground">{g.title}</h2><div className="grid grid-cols-2 gap-x-2 gap-y-0.5 sm:grid-cols-1">{g.items.map((x) => <button key={x.name} onClick={() => setActive(x.name)} className={cn("block w-full cursor-pointer rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-accent sm:py-2 sm:text-sm", active === x.name && "bg-accent font-semibold text-primary")}>{x.name}</button>)}</div></div>)}
        </div>
      </aside>
      <main className="min-w-0 space-y-3">
        <Panel>
          <div className="no-print flex flex-wrap items-end gap-3">
            <Field label="Tanggal dari" className="w-full sm:w-auto"><Input aria-label="Tanggal dari" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="Tanggal sampai" className="w-full sm:w-auto"><Input aria-label="Tanggal sampai" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></Field>
            {cfg.building && <Field label="Gedung" className="w-full sm:w-52"><SelectBox label="Gedung" value={building} onChange={setBuilding} disabled={!!lockedBuilding} options={[{ value: "ALL", label: lockedZone ? "Semua gedung di zona" : "Semua gedung" }, ...buildings.map(([code, name]) => ({ value: String(code), label: String(name) })), ...(lockedBuilding && !buildings.some(([c]) => c === lockedBuilding) ? [{ value: lockedBuilding, label: lockedBuilding }] : [])]} /></Field>}
            {cfg.status && <Field label="Status" className="w-full sm:w-52"><SelectBox label="Status" value={status} onChange={setStatus} options={[{ value: "ALL", label: "Semua status" }, ...Object.entries(RES_STATUS).map(([value, label]) => ({ value, label }))]} /></Field>}
            <Button onClick={() => { if (!from || !to || from > to) { toast.error("Pilih rentang tanggal yang benar."); return; } setApplied({ from, to }); }}><RefreshCw /> Muat</Button>
          </div>
          <div className="no-print mt-3 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="mr-1 text-muted-foreground">Cepat:</span>
            <Button size="sm" variant="outline" onClick={() => setRange(todayWIB(), todayWIB())}>Hari ini</Button>
            <Button size="sm" variant="outline" onClick={() => setRange(addDays(todayWIB(), -6), todayWIB())}>7 hari</Button>
            <Button size="sm" variant="outline" onClick={() => setRange(`${month}-01`, todayWIB())}>Bulan ini</Button>
            {hasFilter && (building !== "ALL" || status !== "ALL") && <Button size="sm" variant="ghost" onClick={() => { setBuilding("ALL"); setStatus("ALL"); }}>Reset filter</Button>}
          </div>
          <PrintHeader
            title={active}
            doc={officialDocNo(active === "Berita Acara Harian" ? "BA" : "LAP")}
            lines={[
              periodLabel,
              filterLabel,
            ]}
          />
        </Panel>
        {active === "Laporan Ringkas Periode" ? (
          <div className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
            {[
              { label: "Jumlah Reservasi", value: num(ringkasan.reservations) },
              { label: "Jumlah Jamaah / Peserta", value: `${num(ringkasan.pax)} orang` },
              { label: "Kamar Terisi", value: `${num(ringkasan.roomNights)} malam` },
              { label: "Rata-rata Hunian", value: `${ringkasan.occupancy.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%` },
              { label: "Pendapatan Diterima", value: rupiah(ringkasan.received) },
              { label: "Piutang", value: rupiah(ringkasan.due) },
            ].map((c) => (
              <div key={c.label} className="rounded-xl border bg-card p-2.5 sm:p-3">
                <p className="text-xs text-muted-foreground">{c.label}</p>
                <p className="break-words text-lg font-bold sm:text-xl">{c.value}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
            <div className="rounded-xl border bg-card p-2.5 sm:p-3"><p className="text-xs text-muted-foreground">Jumlah Data</p><p className="text-lg font-bold sm:text-xl">{result.rows.length.toLocaleString("id-ID")}</p></div>
            <div className="rounded-xl border bg-card p-2.5 sm:p-3"><p className="text-xs text-muted-foreground">Total Nilai</p><p className="break-words text-lg font-bold sm:text-xl">{rupiah(totalValue)}</p></div>
          </div>
        )}
        {q.isError && <p role="alert" className="text-sm text-destructive">Laporan gagal dimuat. Coba Muat ulang.</p>}
        <DataTable cols={result.cols} rows={result.rows} loading={q.isLoading} error={q.isError} onReload={() => void q.refetch()} empty="Tidak ada data pada periode dan filter ini." />
      </main>
    </div>
  </>;
}
