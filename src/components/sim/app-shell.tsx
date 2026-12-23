import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, ChevronDown, LogOut, Menu, MessageSquare, Moon, Send, Sun, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import logo from "@/assets/logo.png.asset.json";
import { useMe, type Me } from "@/hooks/use-me";
import { audit, db, type Row } from "@/lib/db";
import { fmtDateTime, todayWIB } from "@/lib/sim";
import { cn } from "@/lib/utils";
import { CRUMBS, NAV, type NavItem, type NavLeaf, type To } from "./nav";

const SESSION_MAX_MS = 12 * 60 * 60 * 1000;

function allowed(me: Me, n: { perm?: string; anyPerm?: string[] }) {
  return (!n.perm || me.can(n.perm)) && (!n.anyPerm || n.anyPerm.some(me.can));
}
function visibleNav(me: Me): NavItem[] {
  const out: NavItem[] = [];
  for (const n of NAV) {
    if (!allowed(me, n)) continue;
    if (!n.items) out.push(n);
    else {
      const items = n.items.filter((i) => allowed(me, i));
      if (items.length) out.push({ ...n, items });
    }
  }
  return out;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const path = useLocation({ select: (l) => l.pathname });
  const [dark, setDark] = useState(false);
  const [chat, setChat] = useState(false);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    const d = localStorage.getItem("sim.theme") === "dark";
    setDark(d);
    document.documentElement.classList.toggle("dark", d);
    return () => document.documentElement.classList.remove("dark");
  }, []);
  const toggleDark = () => {
    const d = !dark;
    setDark(d);
    localStorage.setItem("sim.theme", d ? "dark" : "light");
    document.documentElement.classList.toggle("dark", d);
  };

  const signOut = async (reason?: string) => {
    const sid = localStorage.getItem("sim.sessionId");
    if (sid) await db("user_sessions").delete().eq("id", sid);
    await audit("LOGOUT", "Sesi", reason ?? "Keluar dari sistem");
    ["sim.sessionId", "sim.loginAt", "sim.remember"].forEach((k) => localStorage.removeItem(k));
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    if (reason) toast.info(reason);
    void navigate({ to: "/auth", replace: true });
  };
  const signOutRef = useRef(signOut);
  signOutRef.current = signOut;

  // Sessions end after 12 hours, or when the browser was closed without "Ingat sesi saya".
  useEffect(() => {
    const check = () => {
      const at = Number(localStorage.getItem("sim.loginAt") ?? 0);
      const fresh = sessionStorage.getItem("sim.tab") === "1";
      if (at && Date.now() - at > SESSION_MAX_MS) void signOutRef.current("Sesi berakhir setelah 12 jam. Silakan masuk kembali.");
      else if (at && !fresh && localStorage.getItem("sim.remember") === "0")
        void signOutRef.current("Sesi sebelumnya sudah ditutup. Silakan masuk kembali.");
      else {
        sessionStorage.setItem("sim.tab", "1");
        const sid = localStorage.getItem("sim.sessionId");
        if (sid) void db("user_sessions").update({ last_seen: new Date().toISOString() }).eq("id", sid).select("id").then(({ data, error }: { data: { id: string }[] | null; error: unknown }) => {
          if (!error && !data?.length) void signOutRef.current("Sesi perangkat telah diakhiri Administrator. Silakan masuk kembali.");
        });
      }
    };
    check();
    const t = setInterval(check, 5 * 60 * 1000);
    window.addEventListener("focus", check);
    return () => { clearInterval(t); window.removeEventListener("focus", check); };
  }, []);

  const nav = useMemo(() => (me ? visibleNav(me) : []), [me]);
  const crumb = CRUMBS.find(([p]) => path === p || path.startsWith(p + "/"))?.[1] ?? "";
  const active = (n: NavItem) => (n.to ? path === n.to || path.startsWith(n.to + "/") : (n.items ?? []).some((i) => path.startsWith(i.to)));
  const itemCls =
    "flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-3 text-sm font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-accent-foreground";
  const activeCls = "bg-accent text-accent-foreground shadow-[inset_0_-2px_0_var(--sidebar-primary)]";

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="no-print flex h-14 shrink-0 items-center gap-3 bg-sidebar px-3 text-sidebar-foreground sm:px-4">
        <Button variant="ghost" size="icon" className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground lg:hidden" aria-label="Buka menu" onClick={() => setMobile(true)}>
          <Menu />
        </Button>
        <div className="flex min-w-0 items-center gap-2.5">
          <img src={logo.url} alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-md bg-paper/90 object-contain p-0.5" />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-bold sm:text-base">Sistem Informasi Akomodasi</p>
            <p className="truncate text-[11px] opacity-75">ASRAMA HAJI JAKARTA</p>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <p className="mr-2 hidden text-xs xl:block">
            Selamat datang, <span className="font-semibold uppercase">{me?.fullName ?? "…"}</span>.{" "}
            <span className="text-sidebar-primary">({me?.roleLabel ?? ""})</span>
          </p>
          <Notifications me={me ?? null} />
          <HeaderBtn label="Chat operasional" onClick={() => setChat(true)}>
            <MessageSquare />
          </HeaderBtn>
          <HeaderBtn label="Mode gelap" onClick={toggleDark}>
            {dark ? <Sun /> : <Moon />}
          </HeaderBtn>
          <Link to="/profil" className="ml-1 hidden h-9 items-center gap-1.5 rounded-md px-2 text-sm font-medium hover:bg-sidebar-accent sm:flex">
            <UserRound className="h-4 w-4" /> Profil
          </Link>
          <span className="hidden opacity-40 sm:inline">|</span>
          <button type="button" onClick={() => void signOut()} className="flex h-9 cursor-pointer items-center gap-1.5 rounded-md px-2 text-sm font-medium hover:bg-sidebar-accent">
            <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </header>

      <nav className="no-print hidden h-12 shrink-0 items-center gap-0.5 overflow-x-auto border-b bg-card px-3 lg:flex" aria-label="Menu utama">
        {nav.map((n) =>
          n.to ? (
            <Link key={n.label} to={n.to} className={cn(itemCls, active(n) && activeCls)}>
              <n.icon className="h-4 w-4" />
              {n.label}
            </Link>
          ) : (
            <DropdownMenu key={n.label}>
              <DropdownMenuTrigger asChild>
                <button type="button" className={cn(itemCls, active(n) && activeCls)}>
                  <n.icon className="h-4 w-4" />
                  {n.label}
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-72">
                {(n.items ?? []).map((i) => (
                  <DropdownMenuItem key={i.to} asChild>
                    <Link to={i.to} className="flex cursor-pointer items-start gap-2.5 py-2">
                      <i.icon className="mt-0.5 h-4 w-4 text-primary" />
                      <span>
                        <span className="block text-sm font-medium">{i.label}</span>
                        <span className="block text-xs text-muted-foreground">{i.hint}</span>
                      </span>
                    </Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ),
        )}
      </nav>

      <div className="no-print flex h-9 shrink-0 items-center justify-between gap-3 border-b bg-muted/40 px-4 text-xs">
        <span className="truncate font-medium text-foreground/80">{crumb}</span>
        <span className="hidden text-muted-foreground sm:inline">{me?.buildingCode ? `Gedung ${me.buildingCode}` : "Semua gedung"} · WIB</span>
      </div>

      <main className="flex-1">
        <div className="mx-auto w-full max-w-[1680px] px-3 py-4 sm:px-4">{children}</div>
      </main>

      <Sheet open={mobile} onOpenChange={setMobile}>
        <SheetContent side="left" className="w-72 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground">
          <SheetHeader className="p-4">
            <SheetTitle className="text-sidebar-foreground">Menu utama</SheetTitle>
            <SheetDescription className="text-sidebar-foreground/70">ASRAMA HAJI JAKARTA</SheetDescription>
          </SheetHeader>
          <div className="space-y-3 overflow-y-auto px-3 pb-6">
            {nav.map((n) => (
              <div key={n.label}>
                {n.to ? (
                  <MobileLink to={n.to} leaf={{ to: n.to, label: n.label, icon: n.icon }} path={path} close={() => setMobile(false)} />
                ) : (
                  <>
                    <p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/55">{n.label}</p>
                    {(n.items ?? []).map((i) => (
                      <MobileLink key={i.to} to={i.to} leaf={i} path={path} close={() => setMobile(false)} />
                    ))}
                  </>
                )}
              </div>
            ))}
          </div>
        </SheetContent>
      </Sheet>

      <ChatSheet open={chat} onOpenChange={setChat} me={me ?? null} />
    </div>
  );
}

function MobileLink(p: { to: To; leaf: NavLeaf; path: string; close: () => void }) {
  return (
    <Link
      to={p.to}
      onClick={p.close}
      className={cn(
        "flex min-h-11 items-center gap-2.5 rounded-md px-2 text-sm font-medium text-sidebar-foreground/85 hover:bg-sidebar-accent",
        p.path === p.to && "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_3px_0_0_var(--sidebar-primary)]",
      )}
    >
      <p.leaf.icon className="h-4 w-4 shrink-0" />
      {p.leaf.label}
    </Link>
  );
}

function HeaderBtn(p: { label: string; onClick?: () => void; children: ReactNode }) {
  return (
    <Button variant="ghost" size="icon" aria-label={p.label} title={p.label} onClick={p.onClick} className="relative text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground">
      {p.children}
    </Button>
  );
}

function Notifications({ me }: { me: Me | null }) {
  const q = useQuery({
    queryKey: ["notifications", me?.isAdmin ?? false],
    enabled: !!me,
    refetchInterval: 60_000,
    queryFn: async () => {
      const today = todayWIB();
      const head = { count: "exact", head: true } as const;
      const [dirty, qc, maint, clr, arrive, req] = await Promise.all([
        db("rooms").select("*", head).eq("status", "DIRTY"),
        db("rooms").select("*", head).eq("status", "WAITING_QC"),
        db("maintenance_tickets").select("*", head).in("status", ["PENDING", "IN_PROGRESS"]),
        db("clearances").select("*", head).eq("status", "MENUNGGU_CEK"),
        db("reservation_items").select("reservation_id, reservations!inner(status)").eq("start_date", today).eq("reservations.status", "BOOKING"),
        me?.isAdmin ? db("account_requests").select("*", head).eq("status", "PENDING") : Promise.resolve({ count: 0 }),
      ]);
      const arrivals = new Set(((arrive.data ?? []) as Row[]).map((r) => r["reservation_id"])).size;
      const list: { text: string; to: To }[] = [];
      if (arrivals) list.push({ text: `${arrivals} reservasi dijadwalkan tiba hari ini`, to: "/reservasi/daftar" });
      if (dirty.count) list.push({ text: `${dirty.count} kamar menunggu dibersihkan`, to: "/pemeliharaan/kebersihan" });
      if (qc.count) list.push({ text: `${qc.count} kamar menunggu pemeriksaan QC`, to: "/pemeliharaan/qc" });
      if (maint.count) list.push({ text: `${maint.count} laporan pemeliharaan belum selesai`, to: "/pemeliharaan/daftar" });
      if (clr.count) list.push({ text: `${clr.count} unit menunggu clearance check-out`, to: "/pemeliharaan/clearance" });
      if (req.count) list.push({ text: `${req.count} permohonan akun menunggu verifikasi`, to: "/admin/pengguna" });
      return list;
    },
  });
  const list = q.data ?? [];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Pemberitahuan" title="Pemberitahuan" className="relative text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground">
          <Bell />
          {list.length > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
              {list.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <p className="border-b px-3 py-2 text-sm font-semibold">Pemberitahuan</p>
        {list.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">Tidak ada pemberitahuan.</p>
        ) : (
          <ul className="divide-y">
            {list.map((n) => (
              <li key={n.text}>
                <Link to={n.to} className="block px-3 py-2.5 text-sm hover:bg-accent">
                  {n.text}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

function ChatSheet({ open, onOpenChange, me }: { open: boolean; onOpenChange: (o: boolean) => void; me: Me | null }) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const q = useQuery({
    queryKey: ["chat"],
    enabled: open,
    refetchInterval: open ? 8000 : false,
    queryFn: async () => {
      const { data } = await db("chat_messages").select("*").order("created_at", { ascending: false }).limit(100);
      return ((data ?? []) as Row[]).reverse();
    },
  });
  const send = async () => {
    const body = text.trim();
    if (!body || !me) return;
    setText("");
    const { error } = await db("chat_messages").insert({ user_id: me.id, sender_name: me.fullName, body: body.slice(0, 1000) });
    if (error) toast.error("Pesan gagal dikirim.");
    void qc.invalidateQueries({ queryKey: ["chat"] });
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-md">
        <SheetHeader className="border-b p-4">
          <SheetTitle>Chat Operasional</SheetTitle>
          <SheetDescription>Pesan internal antar petugas.</SheetDescription>
        </SheetHeader>
        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {(q.data ?? []).length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">Belum ada pesan.</p>}
          {(q.data ?? []).map((m) => {
            const mine = m["user_id"] === me?.id;
            return (
              <div key={m["id"]} className={cn("max-w-[85%] rounded-lg px-3 py-2 text-sm", mine ? "ml-auto bg-primary text-primary-foreground" : "bg-muted")}>
                {!mine && <p className="text-[11px] font-semibold opacity-80">{m["sender_name"]}</p>}
                <p className="whitespace-pre-wrap break-words">{m["body"]}</p>
                <p className="mt-0.5 text-[10px] opacity-70">{fmtDateTime(m["created_at"])}</p>
              </div>
            );
          })}
        </div>
        <form
          className="flex gap-2 border-t p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <Input aria-label="Tulis pesan" placeholder="Tulis pesan…" value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" size="icon" aria-label="Kirim">
            <Send />
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
