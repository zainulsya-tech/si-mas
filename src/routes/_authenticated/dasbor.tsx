import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BedDouble, Building2, CalendarDays, Plus, Presentation, RefreshCw, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useBoard } from "@/hooks/use-board";
import { useMe } from "@/hooks/use-me";
import { db, type Row } from "@/lib/db";
import { fmtDate, num, occupiesOn, pageHead, RES_STATUS, ROOM_STATUS, rupiah } from "@/lib/sim";
import { cn } from "@/lib/utils";
import { DataTable, Panel, StatusBadge } from "@/components/sim/kit";

export const Route = createFileRoute("/_authenticated/dasbor")({
  head: () => pageHead("Dasbor", "Ringkasan hunian kamar, aula, ruang rapat, dan manasik hari ini."),
  component: Dashboard,
});

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const CHARTS: [string, string, string][] = [
  ["ROOM", "Jumlah Reservasi Kamar (kamar-malam)", "var(--chart-1)"],
  ["SERBAGUNA", "Jumlah Reservasi Aula Serbaguna (hari)", "var(--chart-3)"],
  ["AULA", "Jumlah Reservasi Ruang Rapat (hari)", "var(--chart-2)"],
  ["MANASIK", "Jumlah Peserta Manasik (orang)", "var(--chart-5)"],
];
const CARD_CLS: Record<string, string> = {
  ROOM: "from-brand-700 to-brand-500",
  SERBAGUNA: "from-success to-chart-3",
  AULA: "from-chart-2 to-warning",
  MANASIK: "from-chart-5 to-destructive",
};

function Dashboard() {
  const { data: me } = useMe();
  const b = useBoard();
  const [agenda, setAgenda] = useState(true);
  const year = Number(b.today.slice(0, 4));
  const monthly = useQuery({
    queryKey: ["dashboard_monthly", year],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("dashboard_monthly", { _year: year });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const todayItems = useMemo(
    () => b.items.filter((i) => occupiesOn(i["tab"], b.today, i["start_date"], i["end_date"])),
    [b.items, b.today],
  );
  const cards = useMemo(() => {
    const usedRooms = new Set(todayItems.filter((i) => i["tab"] === "KAMAR").map((i) => i["room_id"])).size;
    const fac = (kinds: string[]) => {
      const all = b.facilities.filter((f) => kinds.includes(f["kind"]));
      const ids = new Set(all.map((f) => f["id"]));
      const used = new Set(todayItems.filter((i) => ids.has(i["facility_id"])).map((i) => i["facility_id"])).size;
      return { used, total: all.length };
    };
    const pct = (u: number, t: number) => (t ? Math.round((u / t) * 1000) / 10 : 0);
    const sg = fac(["SERBAGUNA"]);
    const rr = fac(["AULA", "RUANG_RAPAT"]);
    const mn = fac(["MANASIK"]);
    const manasikRes = new Map<string, number>();
    todayItems.filter((i) => i["tab"] === "MANASIK").forEach((i) => manasikRes.set(i["reservation_id"], i["reservations"]["pax_count"]));
    return {
      ROOM: { label: "Kamar", icon: BedDouble, used: usedRooms, total: b.rooms.length, pct: pct(usedRooms, b.rooms.length) },
      SERBAGUNA: { label: "Aula Serbaguna", icon: Building2, ...sg, pct: pct(sg.used, sg.total) },
      AULA: { label: "Ruang Rapat", icon: Presentation, ...rr, pct: pct(rr.used, rr.total) },
      MANASIK: { label: "Manasik", icon: Users, ...mn, pct: 0, pax: [...manasikRes.values()].reduce((a, c) => a + c, 0) },
    };
  }, [todayItems, b.rooms, b.facilities]);

  const series = (key: string) =>
    MONTHS.map((label, i) => ({
      label,
      value: Number((monthly.data ?? []).find((m) => m.month === i + 1 && m.series === key)?.value ?? 0),
    }));

  const roomGrid = (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 xl:grid-cols-8">
      {b.rooms.map((r) => {
        const occ = todayItems.find((i) => i["room_id"] === r["id"]);
        return (
          <div key={r["id"]} className={cn("rounded-lg border p-2 text-xs", occ ? "border-info/40 bg-info/10" : r["status"] === "READY" ? "bg-success/10" : "bg-warning/15")}>
            <p className="font-mono font-semibold">{r["code"]}</p>
            <p className="truncate text-muted-foreground">{occ ? occ["reservations"]["guest_name"] : ROOM_STATUS[r["status"]]}</p>
          </div>
        );
      })}
    </div>
  );
  const facList = (kinds: string[]) => (
    <DataTable
      rows={b.facilities.filter((f) => kinds.includes(f["kind"]))}
      cols={[
        { key: "code", header: "Kode", render: (f) => <span className="font-mono font-semibold">{f["code"]}</span> },
        { key: "name", header: "Nama" },
        { key: "g", header: "Gedung", render: (f) => f["buildings"]?.["name"] ?? "-" },
        { key: "capacity", header: "Kap.", render: (f) => num(f["capacity"]) },
        {
          key: "today",
          header: "Hari ini",
          render: (f) => {
            const occ = todayItems.find((i) => i["facility_id"] === f["id"]);
            return occ ? <span className="font-medium text-info">{occ["reservations"]["guest_name"]}</span> : <span className="text-success">Tersedia</span>;
          },
        },
      ]}
    />
  );

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <Tabs defaultValue="papan">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <TabsList>
              <TabsTrigger value="papan">Papan</TabsTrigger>
              <TabsTrigger value="tabel">Tabel</TabsTrigger>
              <TabsTrigger value="ops">Operasional</TabsTrigger>
            </TabsList>
            <div className="flex gap-2">
              {me?.can("reservation.create") && (
                <Button asChild>
                  <Link to="/reservasi/buat">
                    <Plus /> Reservasi baru
                  </Link>
                </Button>
              )}
              <Button variant="outline" onClick={() => setAgenda((a) => !a)} aria-pressed={agenda}>
                <CalendarDays /> Agenda
              </Button>
            </div>
          </div>

          <TabsContent value="papan">
            <Tabs defaultValue="ringkasan">
              <TabsList className="mb-3 h-auto flex-wrap">
                <TabsTrigger value="ringkasan">Ringkasan</TabsTrigger>
                <TabsTrigger value="kamar">Kamar</TabsTrigger>
                <TabsTrigger value="serbaguna">Aula Serbaguna</TabsTrigger>
                <TabsTrigger value="rapat">Ruang Rapat</TabsTrigger>
                <TabsTrigger value="manasik">Manasik</TabsTrigger>
              </TabsList>
              <TabsContent value="ringkasan" className="space-y-4">
                <div>
                  <h3 className="mb-2 text-sm font-semibold">
                    Sorotan Hari Ini{" "}
                    <span className="font-normal text-muted-foreground">
                      · {fmtDate(b.today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                    </span>
                  </h3>
                  <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                    {(Object.keys(cards) as (keyof typeof cards)[]).map((k) => {
                      const c = cards[k];
                      return (
                        <div key={k} className={cn("relative overflow-hidden rounded-xl bg-linear-to-br p-4 text-paper shadow-sm", CARD_CLS[k])}>
                          <c.icon className="absolute -right-2 -top-2 h-20 w-20 opacity-15" />
                          <p className="text-sm font-medium opacity-90">{c.label}</p>
                          {k === "MANASIK" ? (
                            <>
                              <p className="tabular mt-1 text-3xl font-bold">{num(cards.MANASIK.pax)}</p>
                              <p className="text-xs opacity-85">
                                peserta hari ini · {c.used}/{c.total} lapangan
                              </p>
                            </>
                          ) : (
                            <>
                              <p className="tabular mt-1 text-3xl font-bold">{c.pct.toLocaleString("id-ID")}%</p>
                              <p className="text-xs opacity-85">
                                {num(c.used)} dari {num(c.total)} terpakai
                              </p>
                              <div className="mt-2 h-1.5 rounded-full bg-paper/25">
                                <div className="h-full rounded-full bg-paper" style={{ width: `${Math.min(100, c.pct)}%` }} />
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="grid gap-3 lg:grid-cols-2">
                  {CHARTS.map(([key, title, color]) => (
                    <div key={key} className="rounded-xl border bg-card p-3">
                      <p className="mb-2 text-sm font-semibold">
                        {title} <span className="font-normal text-muted-foreground">{year}</span>
                      </p>
                      <div className="h-48">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={series(key)} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
                            <Tooltip
                              cursor={{ fill: "var(--accent)" }}
                              contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--popover-foreground)" }}
                              formatter={(v) => [num(Number(v)), "Jumlah"]}
                            />
                            <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  ))}
                </div>
              </TabsContent>
              <TabsContent value="kamar">{roomGrid}</TabsContent>
              <TabsContent value="serbaguna">{facList(["SERBAGUNA"])}</TabsContent>
              <TabsContent value="rapat">{facList(["AULA", "RUANG_RAPAT"])}</TabsContent>
              <TabsContent value="manasik">{facList(["MANASIK"])}</TabsContent>
            </Tabs>
          </TabsContent>

          <TabsContent value="tabel">
            <DataTable
              rows={b.items}
              loading={b.loading}
              onReload={b.reload}
              empty="Tidak ada pemakaian aktif atau mendatang."
              cols={[
                { key: "start_date", header: "Mulai", render: (i) => fmtDate(i["start_date"]) },
                { key: "end_date", header: "Selesai", render: (i) => fmtDate(i["end_date"]) },
                { key: "unit_code", header: "Unit", render: (i) => <span className="font-mono font-semibold">{i["unit_code"]}</span> },
                { key: "g", header: "Pelanggan", render: (i) => i["reservations"]["guest_name"] },
                { key: "c", header: "No. Reservasi", render: (i) => <span className="font-mono text-xs">{i["reservations"]["code"]}</span> },
                { key: "total", header: "Total", className: "text-right", render: (i) => rupiah(i["total"]) },
                { key: "s", header: "Status", render: (i) => <StatusBadge value={i["reservations"]["status"]} labels={RES_STATUS} /> },
              ]}
            />
          </TabsContent>

          <TabsContent value="ops">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(ROOM_STATUS).map(([k, label]) => (
                <Panel key={k}>
                  <p className="text-xs text-muted-foreground">Kamar · {label}</p>
                  <p className="tabular mt-1 text-2xl font-bold">{b.rooms.filter((r) => r["status"] === k).length}</p>
                </Panel>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      </div>
      {agenda && <AgendaPanel items={b.items} today={b.today} reload={b.reload} />}
    </div>
  );
}

function AgendaPanel({ items, today, reload }: { items: Row[]; today: string; reload: () => void }) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const notes = useQuery({
    queryKey: ["notes"],
    queryFn: async () => {
      const { data } = await db("notes").select("*").order("created_at", { ascending: false }).limit(100);
      return (data ?? []) as Row[];
    },
  });
  const days = useMemo(() => {
    const groups = new Map<string, Map<string, { name: string; tab: string; units: string[]; buildings: Set<string> }>>();
    for (const i of items) {
      const day = i["start_date"] < today ? today : i["start_date"];
      const g = groups.get(day) ?? new Map();
      const key = `${i["reservation_id"]}:${i["tab"]}`;
      const e = g.get(key) ?? { name: i["reservations"]["guest_name"], tab: i["tab"], units: [], buildings: new Set<string>() };
      e.units.push(i["unit_code"]);
      if (i["building_code"]) e.buildings.add(i["building_code"]);
      g.set(key, e);
      groups.set(day, g);
    }
    return [...groups.entries()].sort(([a], [c]) => a.localeCompare(c)).slice(0, 14);
  }, [items, today]);

  const add = async (kind: "PRIVATE" | "NEWS") => {
    const title = text.trim();
    if (!title || !me) return;
    const { error } = await db("notes").insert({ kind, title: title.slice(0, 300), user_id: me.id, author_name: me.fullName });
    if (error) toast.error("Gagal menyimpan catatan.");
    setText("");
    void qc.invalidateQueries({ queryKey: ["notes"] });
  };
  const del = async (id: string) => {
    await db("notes").delete().eq("id", id);
    void qc.invalidateQueries({ queryKey: ["notes"] });
  };
  const noteList = (kind: "PRIVATE" | "NEWS", canAdd: boolean, placeholder: string) => {
    const list = (notes.data ?? []).filter((n) => n["kind"] === kind);
    return (
      <div className="space-y-2">
        {canAdd && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void add(kind);
            }}
          >
            <Input aria-label={placeholder} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
            <Button type="submit" size="icon" aria-label="Tambah catatan">
              <Plus />
            </Button>
          </form>
        )}
        {list.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Belum ada catatan.</p>}
        {list.map((n) => (
          <div key={n["id"]} className="flex items-start gap-2 rounded-lg border p-2.5 text-sm">
            <div className="min-w-0 flex-1">
              <p className="break-words">{n["title"]}</p>
              <p className="text-[11px] text-muted-foreground">
                {n["author_name"]} · {fmtDate(n["created_at"])}
              </p>
            </div>
            {(n["user_id"] === me?.id || me?.isAdmin) && (
              <Button variant="ghost" size="icon-sm" aria-label="Hapus catatan" onClick={() => void del(n["id"])}>
                <Trash2 />
              </Button>
            )}
          </div>
        ))}
      </div>
    );
  };

  return (
    <aside className="rounded-xl border bg-card p-3 xl:w-[340px]">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="truncate text-sm font-semibold">Agenda {titleCase(me?.fullName ?? "")}</h2>
        <Button variant="ghost" size="sm" onClick={() => { reload(); void notes.refetch(); }}>
          <RefreshCw /> Muat ulang
        </Button>
      </div>
      <Tabs defaultValue="agenda" onValueChange={() => setText("")}>
        <TabsList className="mb-2 w-full">
          <TabsTrigger value="agenda" className="flex-1">Agenda</TabsTrigger>
          <TabsTrigger value="news" className="flex-1">What&apos;s New</TabsTrigger>
          <TabsTrigger value="private" className="flex-1">Private Note</TabsTrigger>
        </TabsList>
        <TabsContent value="agenda" className="space-y-3">
          {days.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Tidak ada agenda mendatang.</p>}
          {days.map(([day, g]) => (
            <div key={day}>
              <p className="mb-1 text-xs font-semibold text-muted-foreground">
                {fmtDate(day, { weekday: "long", day: "numeric", month: "long" })}
              </p>
              <ul className="space-y-1">
                {[...g.values()].map((e, i) => (
                  <li key={i} className="rounded-md border-l-4 border-sidebar-primary bg-muted/50 px-2.5 py-1.5 text-xs font-medium uppercase">
                    {e.tab === "KAMAR"
                      ? `${[...e.buildings].join(", ")} | ${e.units.length} KAMAR | ${e.name}`
                      : `${e.units.join(", ")} | ${e.units.length} RUANG | ${e.name}`}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </TabsContent>
        <TabsContent value="news">{noteList("NEWS", !!me?.can("news.manage"), "Tulis pengumuman…")}</TabsContent>
        <TabsContent value="private">{noteList("PRIVATE", true, "Catatan pribadi…")}</TabsContent>
      </Tabs>
    </aside>
  );
}

const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
