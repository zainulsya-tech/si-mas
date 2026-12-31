import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, FileText, RefreshCw, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useMe } from "@/hooks/use-me";
import { audit, db, fetchAll, type Row } from "@/lib/db";
import { PAY_METHOD, RES_STATUS, fmtDate, num, rupiah } from "@/lib/sim";
import { DataTable, Field, PageHeader, Panel, SelectBox, StatusBadge, type Col } from "./kit";
import { PaymentDialog } from "./reservations";

const text = (r: Row, ...keys: string[]) => keys.map((k) => String(r[k] ?? "")).join(" ").toLowerCase();

/** Halaman kerja petugas keuangan: tagihan belum lunas dan daftar kwitansi. */
export function FinancePage() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"TAGIHAN" | "KWITANSI">("TAGIHAN");
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState("BELUM");
  const [payTarget, setPayTarget] = useState<Row | null>(null);
  const [voiding, setVoiding] = useState<Row | null>(null);

  const billsQ = useQuery({
    queryKey: ["finance", "bills"],
    queryFn: () => fetchAll(() => db("reservations").select("*, payments(*)").neq("status", "BATAL").order("reserved_at", { ascending: false })),
  });
  const paysQ = useQuery({
    queryKey: ["finance", "payments"],
    queryFn: () => fetchAll(() => db("payments").select("*, reservations(code,guest_name)").order("paid_at", { ascending: false })),
  });

  const bills = useMemo(
    () => (billsQ.data ?? []).map((r) => ({ ...r, due: Math.max(0, Number(r.total ?? 0) - Number(r.paid ?? 0)) })),
    [billsQ.data],
  );
  const kw = useMemo(
    () => (paysQ.data ?? []).map((p) => ({ ...p, code: p.reservations?.code ?? "-", guest_name: p.reservations?.guest_name ?? "-" })),
    [paysQ.data],
  );

  const q = search.trim().toLowerCase();
  const billRows = bills.filter((r) => (scope === "SEMUA" || Number(r.due) > 0) && (!q || text(r, "code", "guest_name", "phone").includes(q)));
  const payRows = kw.filter((p) => !q || text(p, "receipt_no", "code", "guest_name", "method").includes(q));

  const belum = bills.filter((r) => Number(r.due) > 0);
  const totalSisa = belum.reduce((s, r) => s + Number(r.due ?? 0), 0);
  const totalTerima = kw.reduce((s, p) => s + Number(p.amount ?? 0), 0);

  const billCols: Col[] = [
    { key: "code", header: "No. Reservasi" },
    { key: "reserved_at", header: "Tanggal", render: (r) => fmtDate(r.reserved_at) },
    { key: "guest_name", header: "Pelanggan" },
    { key: "pax_count", header: "Jumlah Orang", render: (r) => `${num(Number(r.pax_count ?? 1))} org` },
    { key: "total", header: "Total", render: (r) => rupiah(Number(r.total ?? 0)) },
    { key: "paid", header: "Dibayar", render: (r) => rupiah(Number(r.paid ?? 0)) },
    { key: "due", header: "Sisa Tagihan", render: (r) => <b className={Number(r.due) > 0 ? "text-warning" : "text-success"}>{rupiah(Number(r.due ?? 0))}</b> },
    { key: "status", header: "Status", render: (r) => <StatusBadge value={String(r.status ?? "")} labels={RES_STATUS} /> },
    ...(me?.can("payment.create")
      ? [{
          key: "aksi",
          header: "Aksi",
          className: "text-right",
          render: (r: Row) => (Number(r.due) > 0 ? <Button size="sm" onClick={() => setPayTarget(r)}><Banknote /> Catat Bayar</Button> : null),
        }]
      : []),
  ];

  const payCols: Col[] = [
    { key: "receipt_no", header: "No. Kwitansi" },
    { key: "paid_at", header: "Tanggal", render: (r) => fmtDate(r.paid_at) },
    { key: "code", header: "No. Reservasi" },
    { key: "guest_name", header: "Pelanggan" },
    { key: "method", header: "Metode", render: (r) => PAY_METHOD[String(r.method ?? "")] ?? r.method },
    { key: "amount", header: "Jumlah", render: (r) => rupiah(Number(r.amount ?? 0)) },
    { key: "note", header: "Keterangan", render: (r) => r.note || "-" },
    ...(me?.can("payment.void")
      ? [{
          key: "aksi",
          header: "Aksi",
          className: "text-right",
          render: (r: Row) => <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setVoiding(r)}><Undo2 /> Void</Button>,
        }]
      : []),
  ];

  const doVoid = async () => {
    if (!voiding) return;
    const target = voiding;
    const res = await db("payments").delete().eq("id", target.id).select("id");
    if (res.error || (res.data ?? []).length === 0) {
      toast.error("Kwitansi gagal di-void. Periksa hak akses Anda.");
    } else {
      await audit("VOID", "Kwitansi", `${target.receipt_no} · ${rupiah(Number(target.amount ?? 0))}`);
      toast.success(`Kwitansi ${target.receipt_no} di-void. Sisa tagihan reservasi diperbarui.`);
      void qc.invalidateQueries();
    }
    setVoiding(null);
  };

  return (
    <>
      <PageHeader title="Keuangan" description="Tagihan belum lunas, pembayaran, dan daftar kwitansi">
        <Link to="/laporan" search={{ report: "Laporan Keuangan" }}><Button variant="outline" size="sm"><FileText /> Laporan Keuangan</Button></Link>
        <Link to="/laporan" search={{ report: "Buku Besar" }}><Button variant="outline" size="sm"><FileText /> Buku Besar</Button></Link>
      </PageHeader>
      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
        <div className="rounded-xl border bg-card p-2.5 sm:p-3"><p className="text-xs text-muted-foreground">Tagihan belum lunas</p><p className="text-lg font-bold sm:text-xl">{num(belum.length)}</p></div>
        <div className="rounded-xl border bg-card p-2.5 sm:p-3"><p className="text-xs text-muted-foreground">Total sisa tagihan</p><p className="break-words text-lg font-bold sm:text-xl">{rupiah(totalSisa)}</p></div>
        <div className="rounded-xl border bg-card p-2.5 sm:p-3"><p className="text-xs text-muted-foreground">Total diterima</p><p className="break-words text-lg font-bold sm:text-xl">{rupiah(totalTerima)}</p></div>
      </div>
      <Panel>
        <Tabs value={tab} onValueChange={(v) => setTab(v as "TAGIHAN" | "KWITANSI")}>
          <TabsList className="mb-4 h-auto flex-wrap">
            <TabsTrigger value="TAGIHAN">Tagihan</TabsTrigger>
            <TabsTrigger value="KWITANSI">Kwitansi</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <Field label="Cari" className="w-full sm:w-64"><Input aria-label="Cari" placeholder={tab === "TAGIHAN" ? "Kode, pelanggan, telepon" : "No. kwitansi, kode, pelanggan"} value={search} onChange={(e) => setSearch(e.target.value)} /></Field>
          {tab === "TAGIHAN" && <Field label="Tampilkan" className="w-full sm:w-48"><SelectBox label="Tampilkan" value={scope} onChange={setScope} options={[{ value: "BELUM", label: "Belum lunas" }, { value: "SEMUA", label: "Semua tagihan" }]} /></Field>}
          <Button variant="outline" onClick={() => { if (tab === "TAGIHAN") void billsQ.refetch(); else void paysQ.refetch(); }}><RefreshCw /> Muat ulang</Button>
        </div>
        {tab === "TAGIHAN"
          ? <DataTable cols={billCols} rows={billRows} loading={billsQ.isLoading} error={billsQ.isError} onReload={() => void billsQ.refetch()} empty="Tidak ada tagihan yang cocok." />
          : <DataTable cols={payCols} rows={payRows} loading={paysQ.isLoading} error={paysQ.isError} onReload={() => void paysQ.refetch()} empty="Belum ada pembayaran tercatat." />}
      </Panel>
      <PaymentDialog
        reservation={payTarget}
        onClose={() => setPayTarget(null)}
        onSaved={() => { setPayTarget(null); void qc.invalidateQueries({ queryKey: ["finance"] }); void qc.invalidateQueries({ queryKey: ["reservations"] }); }}
      />
      <AlertDialog open={!!voiding} onOpenChange={(o) => !o && setVoiding(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Void kwitansi {voiding?.receipt_no}?</AlertDialogTitle>
            <AlertDialogDescription>
              Pembayaran {rupiah(Number(voiding?.amount ?? 0))} untuk reservasi {voiding?.code} akan dihapus dan sisa tagihan reservasi bertambah kembali. Tindakan ini tercatat di jejak audit.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={() => void doVoid()}>Void kwitansi</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
