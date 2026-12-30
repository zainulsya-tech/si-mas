import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { audit, db, fetchAll, type Row } from "@/lib/db";
import { facilityRateSave, refGet } from "@/lib/extras.functions";
import { facilityRateOf, isMeetingKind, normalizeFacilityRates, type FacilityRateExtra, type FacilityRates } from "@/lib/facility-rates";
import { useMe } from "@/hooks/use-me";
import { Panel } from "./kit";

const kindLabel: Record<string, string> = {
  SERBAGUNA: "Gedung Serbaguna",
  AULA: "Aula",
  RUANG_RAPAT: "Ruang Rapat",
  MANASIK: "Lapangan Manasik",
  MASJID: "Masjid",
};

const numOrNull = (raw: string): number | null => {
  if (raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Tarif resmi 8/12 jam untuk ruang pertemuan dan tarif dewasa/anak untuk lapangan manasik. */
export function FacilityRatesPanel() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const getFn = useServerFn(refGet);
  const saveFn = useServerFn(facilityRateSave);
  const canEdit = me?.can("master.edit") ?? false;
  const q = useQuery({ queryKey: ["ref-lists"], queryFn: () => getFn(), staleTime: 0 });
  const facQ = useQuery({
    queryKey: ["facilities", "rates"],
    queryFn: () => fetchAll(() => db("facilities").select("id,code,name,kind,rate,buildings(name)").eq("active", true).order("code")),
  });
  const [rows, setRows] = useState<FacilityRates>({});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rev, setRev] = useState("0");
  useEffect(() => {
    if (!dirty && q.data) {
      setRows(normalizeFacilityRates(q.data.facility_rates));
      setRev(q.data.revs?.facility_rates ?? "0");
    }
  }, [q.data, dirty]);
  const setVal = (code: string, key: keyof FacilityRateExtra, raw: string) => {
    setDirty(true);
    setRows((p) => ({ ...p, [code]: { ...facilityRateOf(p, code), [key]: numOrNull(raw) } }));
  };
  const facilities = (facQ.data ?? []) as Row[];
  const save = async () => {
    const missing = facilities.some((f) => {
      const x = facilityRateOf(rows, String(f.code ?? ""));
      if (isMeetingKind(String(f.kind))) return x.rate_8 === null || x.rate_12 === null;
      if (f.kind === "MANASIK") return x.rate_adult === null || x.rate_child === null;
      return false;
    });
    if (missing) return toast.error("Lengkapi semua tarif sebelum menyimpan.");
    setBusy(true);
    const res = await saveFn({ data: { rates: rows, baseRev: rev } });
    setBusy(false);
    if (!res.ok) return toast.error(res.error ?? "Gagal menyimpan.");
    await audit("UBAH", "Master Data", `Tarif Aula, Ruang Rapat & Manasik · ${Object.keys(rows).length} fasilitas`);
    if (typeof res.rev === "string") setRev(res.rev);
    toast.success("Tarif fasilitas tersimpan.");
    setDirty(false);
    void qc.invalidateQueries({ queryKey: ["ref-lists"] });
    return;
  };
  return (
    <Panel title="Tarif Aula, Ruang Rapat & Manasik">
      <p className="mb-3 text-sm text-muted-foreground">
        Tarif resmi per fasilitas. Ruang pertemuan memakai tarif 8 jam dan 12 jam. Lapangan manasik memakai tarif dewasa/umum dan anak/pelajar per orang. Tarif dapat diubah oleh akun dengan hak akses data master.
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => void save()} disabled={!canEdit || busy}>
          <Save /> {busy ? "Menyimpan…" : "Simpan"}
        </Button>
        {dirty && <span className="self-center text-xs text-muted-foreground">Ada perubahan belum disimpan.</span>}
        {!canEdit && <span className="self-center text-xs text-muted-foreground">Akun Anda hanya dapat melihat tarif.</span>}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead className="bg-muted/60 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-2.5 py-2">Kode</th>
              <th className="px-2.5 py-2">Nama Fasilitas</th>
              <th className="px-2.5 py-2">Jenis</th>
              <th className="px-2.5 py-2">Tarif</th>
            </tr>
          </thead>
          <tbody>
            {facilities.map((f) => {
              const code = String(f.code ?? "");
              const x = facilityRateOf(rows, code);
              const input = (key: keyof FacilityRateExtra, label: string) => (
                <label key={key} className="flex items-center gap-1.5 text-xs">
                  <span className="w-28 shrink-0 text-muted-foreground">{label}</span>
                  <Input
                    aria-label={`${label} ${code}`}
                    type="number"
                    min={0}
                    required
                    className="h-8 w-36 text-xs"
                    value={x[key] === null || x[key] === undefined ? "" : String(x[key])}
                    disabled={!canEdit}
                    onChange={(e) => setVal(code, key, e.target.value)}
                  />
                </label>
              );
              return (
                <tr key={String(f.id)} className="border-t align-top">
                  <td className="px-2.5 py-2 font-semibold">{code}</td>
                  <td className="px-2.5 py-2">
                    {String(f.name ?? "")}
                    <span className="block text-xs text-muted-foreground">{String((f.buildings as Row | null)?.name ?? "-")}</span>
                  </td>
                  <td className="px-2.5 py-2">{kindLabel[String(f.kind)] ?? String(f.kind)}</td>
                  <td className="space-y-1.5 px-2.5 py-2">
                    {isMeetingKind(String(f.kind)) ? (
                      <>
                        {input("rate_8", "Tarif 8 jam")}
                        {input("rate_12", "Tarif 12 jam")}
                      </>
                    ) : f.kind === "MANASIK" ? (
                      <>
                        {input("rate_adult", "Dewasa/Umum")}
                        {input("rate_child", "Anak/Pelajar")}
                      </>
                    ) : (
                      <span className="text-xs text-muted-foreground">Tidak memakai tarif.</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {!facilities.length && (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-sm text-muted-foreground">
                  {facQ.isLoading ? "Memuat…" : "Belum ada fasilitas aktif."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
