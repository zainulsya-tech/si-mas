import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ArrowRight,
  BedDouble,
  Building2,
  CalendarDays,
  CalendarCheck,
  ClipboardCheck,
  DoorOpen,
  LogOut,
  Plus,
  Presentation,
  RefreshCw,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useBoard } from "@/hooks/use-board";
import { useMe } from "@/hooks/use-me";
import { db, fetchAll, type Row } from "@/lib/db";
import { FACILITY_STATUS, addDays, diffDays, fmtDate, num, occupiesOn, pageHead, ROOM_STATUS, rupiah } from "@/lib/sim";
import { cn } from "@/lib/utils";
import { DataTable, Panel, StatusBadge } from "@/components/sim/kit";
import type { To } from "@/components/sim/nav";
import { useTaskCounts } from "@/hooks/use-task-counts";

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
  const countsQ = useTaskCounts();
  const billsQ = useQuery({
    queryKey: ["dashboard_bills", b.today],
    queryFn: () => fetchAll(() => db("reservations").select("id,code,guest_name,phone,total,paid,status,reservation_items(start_date,end_date)").neq("status", "BATAL").order("reserved_at", { ascending: false })),
  });
  const unpaid = useMemo(
    () => (billsQ.data ?? []).map((r) => {
      const items = (r.reservation_items ?? []) as Row[];
      const ends = items.map((x) => String(x.end_date ?? "")).filter(Boolean).sort();
      return { ...r, due: Math.max(0, Number(r.total ?? 0) - Number(r.paid ?? 0)), end: ends.at(-1) ?? "" };
    }).filter((r) => r.due > 0),
    [billsQ.data],
  );
  const reminders = useMemo(() => {
    const rank = (r: Row) => (r.end && r.end < b.today && r.status !== "CHECKOUT" ? 0 : r.end && r.end <= addDays(b.today, 3) && r.status !== "CHECKOUT" ? 1 : 2);
    return [...unpaid].sort((a, c) => rank(a) - rank(c) || String(a.end || "9999").localeCompare(String(c.end || "9999")) || Number(c.due) - Number(a.due));
  }, [unpaid, b.today]);
  const unpaidTotal = unpaid.reduce((s, r) => s + Number(r.due ?? 0), 0);
  const canFinance = !!me && (me.can("payment.create") || me.can("payment.export") || me.can("ledger.view"));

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

  const facList = (kinds: string[]) => (
    <DataTable
      rows={b.facilities.filter((f) => kinds.includes(f["kind"]))}
      cols={[
        { key: "code", header: "Kode", render: (f) => <span className="font-mono font-semibold">{f["code"]}</span> },
        { key: "name", header: "Nama" },
        { key: "status", header: "Status", render: (f) => <StatusBadge value={String(f["status"] ?? "READY")} labels={FACILITY_STATUS} /> },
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
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <Tabs defaultValue="papan">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <TabsList>
              <TabsTrigger value="papan">Papan</TabsTrigger>
              <TabsTrigger value="tabel">Tabel</TabsTrigger>
              <TabsTrigger value="ops">Operasional</TabsTrigger>
            </TabsList>
            <div className="flex flex-wrap gap-2">
              {me?.can("reservation.create") && (
                <Button asChild>
                  <Link to="/reservasi/baru">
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
                        <div key={k} className={cn("relative overflow-hidden rounded-xl bg-linear-to-br p-3 text-paper shadow-sm sm:p-4", CARD_CLS[k])}>
                          <c.icon className="absolute -right-2 -top-2 h-16 w-16 opacity-15 sm:h-20 sm:w-20" />
                          <p className="text-xs font-medium opacity-90 sm:text-sm">{c.label}</p>
                          {k === "MANASIK" ? (
                            <>
                              <p className="tabular mt-1 text-2xl font-bold sm:text-3xl">{num(cards.MANASIK.pax)}</p>
                              <p className="text-xs opacity-85">
                                peserta hari ini · {c.used}/{c.total} lapangan
                              </p>
                            </>
                          ) : (
                            <>
                              <p className="tabular mt-1 text-2xl font-bold sm:text-3xl">{c.pct.toLocaleString("id-ID")}%</p>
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
                <QuickTasks />
                <RingkasanHariIni
                  roomUsed={cards.ROOM.used}
                  roomTotal={cards.ROOM.total}
                  counts={countsQ.data}
                  unpaidCount={unpaid.length}
                  unpaidTotal={unpaidTotal}
                  loading={countsQ.isLoading || billsQ.isLoading}
                />
                <PengingatTagihan
                  rows={reminders}
                  today={b.today}
                  loading={billsQ.isLoading}
                  error={billsQ.isError}
                  reload={() => void billsQ.refetch()}
                  canFinance={canFinance}
                />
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
              <TabsContent value="kamar"><RoomCalendar rooms={b.rooms} items={b.items} today={b.today} /></TabsContent>
              <TabsContent value="serbaguna">{facList(["SERBAGUNA"])}</TabsContent>
              <TabsContent value="rapat">{facList(["AULA", "RUANG_RAPAT"])}</TabsContent>
              <TabsContent value="manasik">{facList(["MANASIK"])}</TabsContent>
            </Tabs>
          </TabsContent>

          <TabsContent value="tabel"><FacilityMatrix facilities={b.facilities} items={b.items} today={b.today} /></TabsContent>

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
          <TabsTrigger value="news" className="flex-1">Pengumuman</TabsTrigger>
          <TabsTrigger value="private" className="flex-1">Catatan Pribadi</TabsTrigger>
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

type QuickTask = { key: string; label: string; hint: string; count: number; to: To; icon: LucideIcon; perm: string; tone: string };

/** Kartu akses cepat ke pekerjaan yang menunggu hari ini, sesuai hak akses pengguna. */
function QuickTasks() {
  const { data: me } = useMe();
  const q = useTaskCounts();
  if (!me) return null;
  const c = q.data;
  const n = (v: number | undefined) => (q.isLoading ? "…" : num(v ?? 0));
  const allTasks: QuickTask[] = [
    { key: "arrive", label: "Tamu tiba hari ini", hint: "Reservasi booking yang mulai hari ini", count: c?.arrivals ?? 0, to: "/reservasi", icon: CalendarCheck, perm: "reservation.checkin", tone: "bg-info/15 text-info" },
    { key: "depart", label: "Tamu check-out hari ini", hint: "Reservasi check-in yang berakhir hari ini", count: c?.departures ?? 0, to: "/reservasi", icon: LogOut, perm: "reservation.checkout", tone: "bg-warning/20 text-accent-foreground" },
    { key: "dirty", label: "Kamar perlu dibersihkan", hint: "Belum dibersihkan", count: c?.dirty ?? 0, to: "/operasional/kebersihan", icon: Sparkles, perm: "hk.view", tone: "bg-warning/20 text-accent-foreground" },
    { key: "qcroom", label: "Kamar menunggu QC", hint: "Sudah dibersihkan, belum lolos QC", count: c?.waitQc ?? 0, to: "/operasional/qc", icon: ClipboardCheck, perm: "qc.inspect", tone: "bg-info/15 text-info" },
    { key: "maint", label: "Perbaikan terbuka", hint: "Menunggu atau sedang dikerjakan", count: c?.maint ?? 0, to: "/operasional/pemeliharaan", icon: Wrench, perm: "maint.view", tone: "bg-destructive/10 text-destructive" },
    { key: "maintqc", label: "Perbaikan menunggu QC", hint: "Sudah diperbaiki, belum lolos QC", count: c?.maintQc ?? 0, to: "/operasional/qc", icon: ClipboardCheck, perm: "qc.inspect", tone: "bg-info/15 text-info" },
    { key: "clr", label: "Pemeriksaan check-out", hint: "Unit menunggu pemeriksaan", count: c?.clr ?? 0, to: "/operasional/clearance", icon: DoorOpen, perm: "clearance.inspect", tone: "bg-warning/20 text-accent-foreground" },
    { key: "req", label: "Permohonan akun", hint: "Menunggu verifikasi admin", count: c?.req ?? 0, to: "/admin/pengguna", icon: UserPlus, perm: "users.view", tone: "bg-info/15 text-info" },
  ];
  const tasks = allTasks.filter((t) => me.can(t.perm));
  if (tasks.length === 0) return null;
  const total = tasks.reduce((a, t) => a + t.count, 0);
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold">
        Tugas Hari Ini{" "}
        <span className="font-normal text-muted-foreground">
          · {total > 0 ? `${num(total)} item menunggu` : "semua beres"}
        </span>
      </h3>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {tasks.map((t) => (
          <Link
            key={t.key}
            to={t.to}
            className={cn(
              "group flex items-center gap-3 rounded-xl border bg-card p-3 transition-colors hover:border-primary/50 hover:bg-accent/40",
              t.count === 0 && "opacity-60",
            )}
          >
            <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg", t.tone)}>
              <t.icon className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="tabular block text-xl font-bold leading-tight">{n(t.count)}</span>
              <span className="block truncate text-xs font-medium">{t.label}</span>
              <span className="hidden truncate text-[11px] text-muted-foreground sm:block">{t.hint}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
          </Link>
        ))}
      </div>
    </div>
  );
}

/** Ringkasan cepat hari ini: kamar terisi, tamu masuk/keluar, dan tagihan belum lunas. */
function RingkasanHariIni({
  roomUsed, roomTotal, counts, unpaidCount, unpaidTotal, loading,
}: {
  roomUsed: number; roomTotal: number; counts: { arrivals?: number; departures?: number } | undefined; unpaidCount: number; unpaidTotal: number; loading: boolean;
}) {
  const pct = roomTotal ? Math.round((roomUsed / roomTotal) * 1000) / 10 : 0;
  const cards = [
    { key: "room", icon: BedDouble, label: "Kamar terisi", value: `${num(roomUsed)} / ${num(roomTotal)}`, hint: `${pct.toLocaleString("id-ID")}% hunian`, tone: "bg-info/15 text-info" },
    { key: "in", icon: CalendarCheck, label: "Tamu masuk hari ini", value: num(counts?.arrivals ?? 0), hint: "Check-in dijadwalkan", tone: "bg-success/15 text-success" },
    { key: "out", icon: LogOut, label: "Tamu keluar hari ini", value: num(counts?.departures ?? 0), hint: "Check-out dijadwalkan", tone: "bg-warning/20 text-accent-foreground" },
    { key: "bill", icon: Wallet, label: "Tagihan belum lunas", value: num(unpaidCount), hint: rupiah(unpaidTotal), tone: "bg-destructive/10 text-destructive" },
  ];
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold">Ringkasan Hari Ini</h3>
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.key} className="flex items-center gap-3 rounded-xl border bg-card p-3">
            <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg", c.tone)}>
              <c.icon className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="tabular block text-xl font-bold leading-tight">{loading ? "…" : c.value}</span>
              <span className="block truncate text-xs font-medium">{c.label}</span>
              <span className="block truncate text-[11px] text-muted-foreground">{c.hint}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Daftar tagihan belum lunas, diurutkan dari yang lewat atau dekat jatuh tempo check-out. */
function PengingatTagihan({
  rows, today, loading, error, reload, canFinance,
}: { rows: Row[]; today: string; loading: boolean; error: boolean; reload: () => void; canFinance: boolean }) {
  const shown = rows.slice(0, 5);
  const dueLabel = (r: Row) => {
    if (!r.end || r.status === "CHECKOUT") return "Belum lunas";
    if (r.end < today) return `Lewat ${num(diffDays(r.end, today))} hari`;
    if (r.end === today) return "Jatuh tempo hari ini";
    const d = diffDays(today, r.end);
    return d <= 3 ? `Jatuh tempo ${num(d)} hari lagi` : "Belum lunas";
  };
  const urgent = (r: Row) => !!r.end && r.end <= addDays(today, 3) && r.status !== "CHECKOUT";
  return (
    <Panel title="Pengingat Tagihan">
      {error ? (
        <p role="alert" className="py-3 text-sm text-destructive">Tagihan gagal dimuat. Coba Muat ulang.</p>
      ) : loading ? (
        <p className="py-4 text-center text-sm text-muted-foreground">Memuat tagihan…</p>
      ) : rows.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">Tidak ada tagihan tertunggak.</p>
      ) : (
        <ul className="divide-y">
          {shown.map((r) => (
            <li key={String(r.id)} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  <span className="font-mono text-xs text-primary">{r.code}</span> · {r.guest_name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {r.end ? `Check-out ${fmtDate(r.end)}` : "Belum ada jadwal"} · {dueLabel(r)}
                </p>
              </div>
              <span className={cn("rounded-full border px-2 py-0.5 text-xs font-semibold", urgent(r) ? "border-destructive/30 bg-destructive/10 text-destructive" : "border-warning/40 bg-warning/15 text-accent-foreground")}>
                {rupiah(Number(r.due ?? 0))}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{rows.length > shown.length ? `Menampilkan ${shown.length} dari ${num(rows.length)} reservasi belum lunas` : `${num(rows.length)} reservasi belum lunas`}</span>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={reload}><RefreshCw /> Muat ulang</Button>
          {canFinance && <Link to="/keuangan"><Button variant="outline" size="sm">Buka Keuangan <ArrowRight /></Button></Link>}
        </div>
      </div>
    </Panel>
  );
}

const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

/** Papan kalender kamar: baris kamar, kolom 10 hari mulai hari ini. */
function RoomCalendar({ rooms, items, today }: { rooms: Row[]; items: Row[]; today: string }) {
  const days = Array.from({ length: 10 }, (_, i) => addDays(today, i));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-success/60" /> Siap Huni</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-info/60" /> Terisi</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-warning/60" /> Menunggu Bersih / QC</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-destructive/50" /> Perbaikan / Ditutup</span>
      </div>
      <div className="overflow-auto rounded-xl border bg-card">
        <table className="w-full min-w-[780px] border-collapse text-xs">
          <thead className="bg-muted/60 text-muted-foreground">
            <tr>
              <th className="sticky left-0 z-10 bg-muted/95 px-3 py-2 text-left font-semibold">Kamar</th>
              {days.map((d) => <th key={d} className="whitespace-nowrap px-2 py-2 text-center font-semibold">{fmtDate(d, { weekday: "short", day: "numeric" })}</th>)}
            </tr>
          </thead>
          <tbody>
            {rooms.map((r) => (
              <tr key={String(r["id"])} className="border-t">
                <th className="sticky left-0 z-10 whitespace-nowrap bg-card px-3 py-2 text-left font-medium">
                  <span className="font-mono font-semibold">{String(r["code"])}</span>
                  <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">{String((r["buildings"] as Row | null)?.["name"] ?? "")} · Lt {String(r["floor"] ?? "-")}</span>
                </th>
                {days.map((d) => {
                  const occ = items.find((i) => i["tab"] === "KAMAR" && i["room_id"] === r["id"] && occupiesOn("KAMAR", d, i["start_date"], i["end_date"]));
                  const st = String(r["status"] ?? "");
                  const cls = occ ? "bg-info/20 text-info" : st === "READY" ? "bg-success/15 text-success" : st === "MAINTENANCE" || st === "CLOSED" ? "bg-destructive/15 text-destructive" : "bg-warning/25 text-accent-foreground";
                  const label = occ ? String(occ["reservations"]["guest_name"]) : (ROOM_STATUS[st] ?? st);
                  return <td key={d} className="p-1"><div className={cn("truncate rounded px-1.5 py-1 text-center text-[10px] font-medium", cls)} title={occ ? `${occ["reservations"]["guest_name"]} · ${occ["reservations"]["code"]}` : label}>{label}</div></td>;
                })}
              </tr>
            ))}
            {rooms.length === 0 && <tr><td colSpan={days.length + 1} className="px-3 py-8 text-center text-muted-foreground">Belum ada kamar.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Tabel operasional fasilitas: baris fasilitas, kolom 10 hari, status Tersedia / Terisi. */
function FacilityMatrix({ facilities, items, today }: { facilities: Row[]; items: Row[]; today: string }) {
  const days = Array.from({ length: 10 }, (_, i) => addDays(today, i));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-success/50" /> Tersedia</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-warning/60" /> Terisi</span>
        <span>Menampilkan 10 hari mulai {fmtDate(today, { day: "numeric", month: "long", year: "numeric" })}</span>
      </div>
      <div className="overflow-auto rounded-xl border bg-card">
        <table className="w-full min-w-[780px] border-collapse text-xs">
          <thead className="bg-muted/60 text-muted-foreground">
            <tr>
              <th className="sticky left-0 z-10 bg-muted/95 px-3 py-2 text-left font-semibold">Fasilitas</th>
              {days.map((d) => <th key={d} className="whitespace-nowrap px-2 py-2 text-center font-semibold">{fmtDate(d, { day: "numeric", month: "short" })}</th>)}
            </tr>
          </thead>
          <tbody>
            {facilities.map((f) => (
              <tr key={String(f["id"])} className="border-t">
                <th className="sticky left-0 z-10 bg-card px-3 py-2 text-left font-medium">
                  <span className="block">{String(f["name"])}</span>
                  <span className="block text-[11px] font-normal text-muted-foreground">{String(f["code"])} · {String((f["buildings"] as Row | null)?.["name"] ?? "-")} · {num(Number(f["capacity"] ?? 0))} org</span>
                  <span className="mt-1 block"><StatusBadge value={String(f["status"] ?? "READY")} labels={FACILITY_STATUS} /></span>
                </th>
                {days.map((d) => {
                  const occ = items.find((i) => i["facility_id"] === f["id"] && occupiesOn(String(i["tab"]), d, i["start_date"], i["end_date"]));
                  return <td key={d} className="p-1"><div className={cn("rounded px-1.5 py-1 text-center text-[10px] font-medium", occ ? "bg-warning/30 text-accent-foreground" : "bg-success/15 text-success")} title={occ ? `${occ["reservations"]["guest_name"]} · ${occ["reservations"]["code"]}` : "Tersedia"}>{occ ? "Terisi" : "Tersedia"}</div></td>;
                })}
              </tr>
            ))}
            {facilities.length === 0 && <tr><td colSpan={days.length + 1} className="px-3 py-8 text-center text-muted-foreground">Belum ada fasilitas.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
