import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { Download, FileSpreadsheet, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { downloadExcelSections } from "@/lib/export";
import { fmtDateTimeWIB, num } from "@/lib/sim";

export type ExportSummary = { label: string; value: string };
export type ExportSection = {
  title?: string;
  headers: string[];
  rows: (string | number)[][];
  /** Baris total tebal di bawah data. */
  total?: (string | number)[];
  empty?: string;
};
export type ExportSignatureBlock = { title: string; role?: string; name?: string };
export type ExportSignatures = { place: string; date: string; blocks: ExportSignatureBlock[] };
export type ExportTotal = { label: string; value: string; strong?: boolean };

export type ExportSheet = {
  kind: "excel" | "pdf";
  title: string;
  filename: string;
  doc?: string;
  subtitle?: string;
  lines?: string[];
  meta?: { label: string; value: string }[];
  summary?: ExportSummary[];
  sections: ExportSection[];
  totals?: ExportTotal[];
  note?: string;
  closing?: string;
  signatures?: ExportSignatures;
};

type SheetInput = Omit<ExportSheet, "kind">;
type Api = { openExcel: (s: SheetInput) => void; openPdf: (s: SheetInput) => void };

const Ctx = createContext<Api | null>(null);

/** Dipakai bila komponen berada di luar ExportPreviewProvider (mis. saat pengujian). */
const fallbackApi: Api = {
  openExcel: (s) => {
    if (!s.sections.length) return;
    void downloadExcelSections(s.filename, s.sections).catch(() =>
      toast.error("Excel gagal disiapkan. Silakan coba kembali."),
    );
  },
  openPdf: () => window.print(),
};

export function useExportPreview(): Api {
  return useContext(Ctx) ?? fallbackApi;
}

function cellText(v: string | number): string {
  if (typeof v === "number" && Number.isFinite(v)) {
    return v.toLocaleString("id-ID", { maximumFractionDigits: 2 });
  }
  return String(v ?? "");
}

function colLetter(i: number): string {
  let n = i;
  let out = "";
  while (n >= 0) {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  }
  return out;
}

function cssString(s: string): string {
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/** Cop resmi dokumen cetak. */
function Letterhead() {
  return (
    <div className="export-letterhead flex items-center gap-3 border-b-2 border-black pb-2">
      <img src="/logo.png" alt="" width={58} height={58} className="h-12 w-12 shrink-0 object-contain sm:h-14 sm:w-14" />
      <div className="min-w-0 leading-snug">
        <p className="text-[10px] font-semibold uppercase tracking-wide sm:text-[11px]">
          Kementerian Haji dan Umrah Republik Indonesia
        </p>
        <p className="text-[15px] font-bold uppercase tracking-wide sm:text-lg">UPT Asrama Haji Embarkasi Jakarta</p>
        <p className="text-[9px] sm:text-[10px]">
          Jl. Raya Pd. Gede, RT.1/RW.1, Pinang Ranti, Kec. Makasar, Kota Jakarta Timur, DKI Jakarta 13560
        </p>
        <p className="text-[9px] sm:text-[10px]">Telp 0816243154 · info@asramahajijakarta.id · asramahajijakarta.id</p>
      </div>
    </div>
  );
}

function PdfSheet({ sheet, footerText }: { sheet: ExportSheet; footerText: string }) {
  const sigs = sheet.signatures;
  const sigCols = Math.max(1, sigs?.blocks.length ?? 1);
  return (
    <div className="export-sheet mx-auto w-full max-w-[1040px] rounded-md bg-white p-4 text-black shadow-sm sm:p-6">
      <Letterhead />
      <div className="mt-3 text-center">
        <h2 className="text-sm font-bold uppercase tracking-wide sm:text-base">{sheet.title}</h2>
        {sheet.subtitle && <p className="text-[11px] sm:text-xs">{sheet.subtitle}</p>}
        {sheet.doc && <p className="text-[10px] sm:text-[11px]">Nomor dokumen: {sheet.doc}</p>}
        {(sheet.lines ?? [])
          .filter(Boolean)
          .map((line) => (
            <p key={line} className="text-[10px] sm:text-[11px]">
              {line}
            </p>
          ))}
      </div>
      {(sheet.meta?.length ?? 0) > 0 && (
        <dl className="mt-2 grid grid-cols-1 gap-x-8 gap-y-0.5 text-[10px] sm:grid-cols-2 sm:text-[11px]">
          {sheet.meta?.map((m) => (
            <div key={m.label} className="flex gap-1">
              <dt className="w-40 shrink-0 text-black/70">{m.label}</dt>
              <dd className="font-semibold">: {m.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {(sheet.summary?.length ?? 0) > 0 && (
        <div className="export-summary mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
          {sheet.summary?.map((s) => (
            <div key={s.label} className="rounded-sm border border-black/20 bg-black/[0.03] px-2 py-1.5">
              <p className="text-[9px] leading-tight text-black/65 sm:text-[10px]">{s.label}</p>
              <p className="text-[11px] font-bold leading-tight sm:text-xs">{s.value}</p>
            </div>
          ))}
        </div>
      )}
      {sheet.sections.map((sec, i) => (
        <div key={i} className="export-section mt-2">
          {sec.title && <h3 className="mb-1 text-[11px] font-bold sm:text-xs">{sec.title}</h3>}
          <table className="w-full border-collapse text-[9.5px] sm:text-[10.5px]">
            <thead>
              <tr>
                {sec.headers.map((h, j) => (
                  <th key={j} className="border border-black/40 bg-neutral-200/70 px-1.5 py-0.5 text-left align-bottom font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sec.rows.length === 0 ? (
                <tr>
                  <td colSpan={sec.headers.length} className="border border-black/30 px-1.5 py-1.5 text-center">
                    {sec.empty ?? "Tidak ada data."}
                  </td>
                </tr>
              ) : (
                sec.rows.map((r, ri) => (
                  <tr key={ri}>
                    {r.map((c, ci) => (
                      <td key={ci} className="border border-black/30 px-1.5 py-0.5 align-top">
                        {cellText(c)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
              {sec.total && (
                <tr className="bg-black/5 font-bold">
                  {sec.total.map((c, ci) => (
                    <td key={ci} className="border border-black/40 px-1.5 py-0.5 align-top">
                      {cellText(c)}
                    </td>
                  ))}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ))}
      {(sheet.totals?.length ?? 0) > 0 && (
        <div className="export-totals mt-2 ml-auto w-full max-w-[330px] text-[11px] sm:text-xs">
          {sheet.totals?.map((t) => (
            <div
              key={t.label}
              className={`flex justify-between gap-4 border-t border-black/30 px-1.5 py-0.5 ${
                t.strong ? "bg-black/5 text-[12px] font-bold sm:text-[13px]" : ""
              }`}
            >
              <span>{t.label}</span>
              <span>{t.value}</span>
            </div>
          ))}
        </div>
      )}
      {sheet.note && (
        <p className="mt-2 whitespace-pre-wrap text-[10px] leading-snug sm:text-[11px]">{sheet.note}</p>
      )}
      {sheet.closing && <p className="mt-2 text-[10px] leading-snug sm:text-[11px]">{sheet.closing}</p>}
      {sigs && (
        <div className="export-signatures mt-2 leading-tight">
          <p className="text-right text-[10px] sm:text-[11px]">
            {sigs.place}, {sigs.date}
          </p>
          <div
            className="mt-1 grid gap-4 text-[10px] sm:text-[11px]"
            style={{ gridTemplateColumns: `repeat(${sigCols}, minmax(0, 1fr))` }}
          >
            {sigs.blocks.map((b) => (
              <div key={b.title}>
                <p>{b.title}</p>
                {b.role && <p className="font-semibold">{b.role}</p>}
                <p className="mt-7 font-semibold">{b.name || "(.................................)"}</p>
                <p>NIP.</p>
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="export-preview-only mt-4 border-t border-black/20 pt-1 text-[9px] text-black/60">
        {footerText} · Halaman 1 dari 1
      </p>
    </div>
  );
}

function ExcelSheet({ sheet }: { sheet: ExportSheet }) {
  if (!sheet.sections.length) return null;
  return (
    <div className="export-sheet overflow-x-auto rounded-md border bg-white text-black shadow-sm">
      <div className="flex items-center gap-2 border-b bg-[#217346] px-3 py-1.5 text-xs font-semibold text-white">
        <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{sheet.filename}</span>
      </div>
      {sheet.sections.map((sec, si) => (
        <div key={si} className={si > 0 ? "border-t-2 border-black/20" : undefined}>
          {sec.title && <p className="border-b bg-neutral-50 px-3 py-1.5 text-xs font-bold">{sec.title}</p>}
          <table className="w-full border-collapse text-[11px] sm:text-xs">
            <thead>
              <tr className="export-col-letters">
                <th className="w-9 border border-black/20 bg-neutral-100 px-1 py-1 text-center font-normal text-black/40" />
                {sec.headers.map((_, i) => (
                  <th key={i} className="border border-black/20 bg-neutral-100 px-2 py-1 text-center font-normal text-black/50">
                    {colLetter(i)}
                  </th>
                ))}
              </tr>
              <tr>
                <th className="border border-black/20 bg-neutral-100 px-1 py-1 text-center font-normal text-black/40">1</th>
                {sec.headers.map((h, i) => (
                  <th key={i} className="whitespace-nowrap border border-black/20 bg-neutral-50 px-2 py-1.5 text-left font-bold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sec.rows.length === 0 ? (
                <tr>
                  <td colSpan={sec.headers.length + 1} className="border border-black/20 px-2 py-6 text-center text-black/50">
                    {sec.empty ?? "Tidak ada data."}
                  </td>
                </tr>
              ) : (
                sec.rows.map((r, ri) => (
                  <tr key={ri}>
                    <td className="border border-black/20 bg-neutral-100 px-1 py-1 text-center text-[10px] text-black/40">
                      {ri + 2}
                    </td>
                    {r.map((c, ci) => (
                      <td key={ci} className="whitespace-nowrap border border-black/20 px-2 py-1.5">
                        {cellText(c)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
              {sec.total && (
                <tr className="bg-black/5 font-bold">
                  <td className="border border-black/20 bg-neutral-100 px-1 py-1" />
                  {sec.total.map((c, ci) => (
                    <td key={ci} className="whitespace-nowrap border border-black/20 px-2 py-1.5">
                      {cellText(c)}
                    </td>
                  ))}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

/** Dialog pratinjau sebelum file PDF/Excel dibuat. Membungkus seluruh aplikasi. */
export function ExportPreviewProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ kind: "excel" | "pdf"; sheet: ExportSheet; printedAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const openExcel = useCallback(
    (s: SheetInput) => setState({ kind: "excel", sheet: { ...s, kind: "excel" }, printedAt: new Date().toISOString() }),
    [],
  );
  const openPdf = useCallback(
    (s: SheetInput) => setState({ kind: "pdf", sheet: { ...s, kind: "pdf" }, printedAt: new Date().toISOString() }),
    [],
  );
  const api = useMemo(() => ({ openExcel, openPdf }), [openExcel, openPdf]);
  const close = () => {
    document.body.classList.remove("export-printing");
    setState(null);
  };
  const sheet = state?.sheet ?? null;
  const totalRows = sheet ? sheet.sections.reduce((n, s) => n + s.rows.length, 0) : 0;
  const footerText = sheet
    ? [sheet.title, sheet.doc, `Dicetak ${fmtDateTimeWIB(state?.printedAt)}`, "SI - MAS (Sistem Informasi Manajemen Asrama Haji Jakarta)"].filter(Boolean).join(" · ")
    : "";
  const pageCss =
    state?.kind === "pdf" && sheet
      ? `@media print { @page { size: A4 landscape; margin: 8mm 12mm 12mm; @bottom-left { content: ${cssString(footerText)}; font-family: Arial, Helvetica, sans-serif; font-size: 7.5pt; color: #444; } @bottom-right { content: "Halaman " counter(page) " dari " counter(pages); font-family: Arial, Helvetica, sans-serif; font-size: 7.5pt; color: #444; } } }`
      : "";

  const handleExcel = async () => {
    if (!sheet) return;
    if (!sheet.sections.length) return;
    setBusy(true);
    try {
      await downloadExcelSections(sheet.filename, sheet.sections);
      toast.success("File Excel berhasil diunduh.");
      close();
    } catch {
      toast.error("Excel gagal disiapkan. Silakan coba kembali.");
    } finally {
      setBusy(false);
    }
  };

  const handlePrint = () => {
    document.body.classList.add("export-printing");
    const cleanup = () => {
      document.body.classList.remove("export-printing");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.setTimeout(() => window.print(), 80);
  };

  return (
    <Ctx.Provider value={api}>
      {children}
      {pageCss && <style>{pageCss}</style>}
      <Dialog
        open={!!state}
        onOpenChange={(o) => {
          if (!o) close();
        }}
      >
        <DialogContent className="export-dialog max-h-[92dvh] w-[calc(100vw-1.5rem)] gap-3 overflow-hidden sm:max-w-5xl">
          {state && sheet && (
            <>
              <DialogHeader className="export-chrome pr-6">
                <DialogTitle className="flex items-center gap-2 text-base">
                  {state.kind === "excel" ? (
                    <FileSpreadsheet className="h-4 w-4 shrink-0 text-success" />
                  ) : (
                    <Printer className="h-4 w-4 shrink-0 text-primary" />
                  )}
                  <span className="truncate">
                    Pratinjau {state.kind === "excel" ? "Excel" : "PDF"} · {sheet.title}
                  </span>
                </DialogTitle>
                <DialogDescription>
                  {num(totalRows)} baris data. Periksa tampilan, lalu{" "}
                  {state.kind === "excel" ? "unduh file Excel" : "cetak atau simpan sebagai PDF"}.
                </DialogDescription>
              </DialogHeader>
              <div className="export-sheet-scroll max-h-[62dvh] overflow-auto rounded-lg border bg-muted/40 p-2 sm:p-3">
                {state.kind === "pdf" ? (
                  <PdfSheet sheet={sheet} footerText={footerText} />
                ) : (
                  <ExcelSheet sheet={sheet} />
                )}
              </div>
              <DialogFooter className="export-chrome gap-2 sm:gap-2">
                <Button variant="outline" onClick={close}>
                  Tutup
                </Button>
                {state.kind === "excel" ? (
                  <Button onClick={() => void handleExcel()} disabled={busy || totalRows === 0}>
                    <Download /> {busy ? "Menyiapkan…" : "Unduh Excel"}
                  </Button>
                ) : (
                  <Button onClick={handlePrint}>
                    <Printer /> Cetak / Simpan PDF
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  );
}
