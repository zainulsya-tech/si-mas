import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgeCheck, CircleX, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { fmtDate, RES_STATUS, rupiah } from "@/lib/sim";

type Doc = {
  doc_kind: string;
  doc_code: string;
  guest_name: string;
  amount: number;
  doc_status: string;
  doc_date: string;
};

export const Route = createFileRoute("/verifikasi")({
  head: () => ({
    meta: [
      { title: "SI - MAS (Sistem Informasi Manajemen Asrama Haji Jakarta)" },
      {
        name: "description",
        content: "Periksa keaslian nomor invoice atau kwitansi yang diterbitkan Asrama Haji Jakarta.",
      },
      { property: "og:title", content: "SI - MAS (Sistem Informasi Manajemen Asrama Haji Jakarta)" },
      {
        property: "og:description",
        content: "Periksa keaslian nomor invoice atau kwitansi yang diterbitkan Asrama Haji Jakarta.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VerifyPage,
});

function VerifyPage() {
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Doc[] | null>(null);

  const check = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !token.trim()) return;
    setBusy(true);
    // Rincian dokumen hanya dikembalikan bila nomor dan kode verifikasi pada dokumen cocok.
    const { data } = await supabase.rpc("verify_document_with_code", { _number: code.trim(), _code: token.trim() });
    setBusy(false);
    setResult((data ?? []) as Doc[]);
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-brand-950 p-2 sm:p-3">
      <main className="w-full max-w-md overflow-hidden rounded-2xl border border-gold/40 bg-paper text-ink shadow-xl">
        <header className="flex items-center gap-3 border-b-2 border-gold bg-linear-to-b from-brand-900 to-brand-600 px-4 py-3 sm:px-5 sm:py-4">
          <img src={"/logo.png"} alt="" width={44} height={44} className="h-10 w-10 shrink-0 object-contain sm:h-11 sm:w-11" />
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold text-paper sm:text-base">Verifikasi Invoice / Kwitansi</h1>
            <p className="text-xs text-gold-soft">ASRAMA HAJI JAKARTA</p>
          </div>
        </header>
        <div className="space-y-4 p-4 sm:p-5">
          <form className="space-y-2" onSubmit={(e) => void check(e)}>
            <Input
              aria-label="Nomor invoice atau kwitansi"
              className="min-w-0 border-ink-line bg-ink-wash text-ink"
              placeholder="mis. RSV-2612-0001 atau KWT-2612-0001"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <Input
              aria-label="Kode verifikasi"
              className="min-w-0 border-ink-line bg-ink-wash font-mono text-ink"
              placeholder="Kode verifikasi, mis. A1B2-C3D4-E5F6"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
            <p className="text-xs text-ink-muted">Kode verifikasi tercetak pada invoice, di bawah rincian pembayaran.</p>
            <Button type="submit" className="w-full" disabled={busy}>
              <Search /> Periksa
            </Button>
          </form>
          {result && result.length === 0 && (
            <div className="flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
              <CircleX className="mt-0.5 h-4 w-4 shrink-0" />
              Nomor dokumen dan kode verifikasi tidak cocok dengan catatan kami. Periksa kembali keduanya.
            </div>
          )}
          {result?.map((d) => (
            <div key={d.doc_code} className="rounded-lg border border-success/40 bg-success/10 p-3 text-sm">
              <p className="flex items-center gap-2 font-semibold text-success">
                <BadgeCheck className="h-4 w-4" /> Dokumen asli — tercatat di sistem
              </p>
              <dl className="mt-2 grid grid-cols-[88px_1fr] gap-y-1 text-xs sm:grid-cols-[110px_1fr]">
                <dt className="text-ink-muted">Jenis</dt>
                <dd className="font-medium">{d.doc_kind === "INVOICE" ? "Invoice Reservasi" : "Kwitansi Pembayaran"}</dd>
                <dt className="text-ink-muted">Nomor</dt>
                <dd className="font-mono">{d.doc_code}</dd>
                <dt className="text-ink-muted">Atas nama</dt>
                <dd>{d.guest_name}</dd>
                <dt className="text-ink-muted">Tanggal</dt>
                <dd>{fmtDate(d.doc_date)}</dd>
                <dt className="text-ink-muted">Nilai</dt>
                <dd className="font-semibold">{rupiah(d.amount)}</dd>
                <dt className="text-ink-muted">Status</dt>
                <dd>{RES_STATUS[d.doc_status] ?? "Pembayaran diterima"}</dd>
              </dl>
            </div>
          ))}
          <Link to="/auth" className="block text-center text-xs font-medium text-brand-500 hover:underline">
            ← Kembali ke halaman masuk
          </Link>
        </div>
      </main>
    </div>
  );
}
