import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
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
import { activeRoleKey, useMe, type Me } from "@/hooks/use-me";
import { setActiveRole } from "@/lib/role.functions";
import { useTaskCounts } from "@/hooks/use-task-counts";
import { audit, db, type Row } from "@/lib/db";
import { fmtDateTime, roleLabel } from "@/lib/sim";
import { useRefLists } from "@/hooks/use-refs";
import { useAppIdentity } from "@/hooks/use-app-identity";
import { cn } from "@/lib/utils";
import { CRUMBS, NAV, isNavActive, isPathActive, type NavItem, type NavLeaf, type To } from "./nav";
import { ExportPreviewProvider } from "./export-preview";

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
  const identity = useAppIdentity();
  const { data: me } = useMe();
  const { roles: roleList } = useRefLists();
  const labelOf = (r: string | null | undefined) => roleLabel(r, roleList);
  const qc = useQueryClient();
  const saveActiveRole = useServerFn(setActiveRole);
  const navigate = useNavigate();
  const path = useLocation({ select: (l) => l.pathname });
  const [dark, setDark] = useState(false);
  const [chat, setChat] = useState(false);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    document.title = identity.title;
  }, [identity.title]);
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
  const sessionHours = identity.sessionHours;
  useEffect(() => {
    const maxMs = sessionHours * 60 * 60 * 1000;
    const check = () => {
      const at = Number(localStorage.getItem("sim.loginAt") ?? 0);
      const fresh = sessionStorage.getItem("sim.tab") === "1";
      if (at && Date.now() - at > maxMs) void signOutRef.current(`Sesi berakhir setelah ${sessionHours} jam. Silakan masuk kembali.`);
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
  }, [sessionHours]);

  const chatReadKey = me ? `sim.chatRead.${me.id}` : "";
  useEffect(() => {
    if (me && chatReadKey && !localStorage.getItem(chatReadKey)) localStorage.setItem(chatReadKey, new Date().toISOString());
  }, [me, chatReadKey]);
  const markChatRead = () => {
    if (chatReadKey) localStorage.setItem(chatReadKey, new Date().toISOString());
    void qc.invalidateQueries({ queryKey: ["chat", "unread"] });
  };
  const openChat = () => { setChat(true); markChatRead(); };
  const unreadQ = useQuery({
    queryKey: ["chat", "unread", me?.id],
    enabled: !!me?.can("chat.use") && !chat,
    refetchInterval: 15000,
    queryFn: async () => {
      const since = chatReadKey ? localStorage.getItem(chatReadKey) : null;
      const { count, error } = await db("chat_messages")
        .select("id", { count: "exact", head: true })
        .gt("created_at", since ?? new Date().toISOString())
        .neq("user_id", me?.id ?? "");
      return error ? 0 : (count ?? 0);
    },
  });
  const unread = unreadQ.data ?? 0;
  const nav = useMemo(() => (me ? visibleNav(me) : []), [me]);
  const crumb = CRUMBS.find(([p]) => path === p || path.startsWith(p + "/"))?.[1] ?? "";
  // Officers with a forced password change must set a new password first.
  useEffect(() => {
    if (me?.mustChangePassword && path !== "/profil") void navigate({ to: "/profil", replace: true });
  }, [me, path, navigate]);
  const switchRole = async (r: string) => {
    if (!me || r === me.role) return;
    let saved: { ok: boolean; error?: string };
    try {
      saved = await saveActiveRole({ data: { role: r } });
    } catch {
      saved = { ok: false, error: "Peran aktif gagal disimpan. Coba lagi." };
    }
    if (!saved.ok) {
      toast.error(saved.error ?? "Peran aktif gagal disimpan.");
      return;
    }
    localStorage.setItem(activeRoleKey(me.id), r);
    setMobile(false);
    await qc.invalidateQueries();
    toast.success(`Peran aktif: ${labelOf(r)}`);
    await navigate({ to: "/dasbor" });
  };
  const active = (n: NavItem) => isNavActive(n, path);
  const itemCls =
    "flex h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-accent-foreground";
  const activeCls = "bg-accent text-accent-foreground shadow-[inset_0_-2px_0_var(--sidebar-primary)]";

  return (
    <ExportPreviewProvider>
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="no-print flex h-14 shrink-0 items-center gap-1.5 bg-sidebar px-2 text-sidebar-foreground sm:gap-3 sm:px-4">
        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground sm:h-9 sm:w-9 lg:hidden" aria-label="Buka menu" onClick={() => setMobile(true)}>
          <Menu />
        </Button>
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
          <img src={"/logo.png"} alt="" width={36} height={36} className="h-8 w-8 shrink-0 rounded-md bg-paper/90 object-contain p-0.5 sm:h-9 sm:w-9" />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-bold sm:text-base">{identity.name}</p>
            <p className="truncate text-[11px] opacity-75">{identity.subtitle}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5 sm:ml-auto sm:gap-1">
          <p className="mr-2 hidden text-xs xl:block">
            Selamat datang, <span className="font-semibold uppercase">{me?.fullName ?? "…"}</span>.{" "}
            <span className="text-sidebar-primary">({labelOf(me?.role)})</span>
          </p>
          {me && me.roles.length > 1 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="hidden h-8 cursor-pointer items-center rounded-md px-2 text-xs font-medium hover:bg-sidebar-accent sm:flex" title="Ganti peran aktif">
                  Peran: {labelOf(me.role)}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {me.roles.map((r) => (
                  <DropdownMenuItem key={r} onSelect={() => void switchRole(r)}>
                    {labelOf(r)}{r === me.role ? " (aktif)" : ""}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <Notifications />
          {me?.can("chat.use") && (
            <HeaderBtn label={unread > 0 ? `Chat operasional (${unread} belum dibaca)` : "Chat operasional"} onClick={openChat}>
              <MessageSquare />
            </HeaderBtn>
          )}
          <HeaderBtn label="Mode gelap" onClick={toggleDark}>
            {dark ? <Sun /> : <Moon />}
          </HeaderBtn>
          <Link to="/profil" className="ml-1 hidden h-9 items-center gap-1.5 rounded-md px-2 text-sm font-medium hover:bg-sidebar-accent md:flex">
            <UserRound className="h-4 w-4" /> Profil
          </Link>
          <span className="hidden opacity-40 sm:inline">|</span>
          <button type="button" onClick={() => void signOut()} className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-1.5 text-sm font-medium hover:bg-sidebar-accent sm:h-9 sm:px-2">
            <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </header>

      <nav className="no-print hidden min-h-12 shrink-0 flex-wrap items-center gap-0.5 border-b bg-card px-3 py-1 lg:flex" aria-label="Menu utama">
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

      <div className="no-print flex h-9 shrink-0 items-center justify-between gap-3 border-b bg-muted/40 px-3 text-xs sm:px-4">
        <span className="truncate font-medium text-foreground/80">{crumb}</span>
        <span className="hidden text-muted-foreground sm:inline">{me?.buildingCode ? `Gedung ${me.buildingCode}` : me?.zoneCode ? `Zona ${me.zoneCode}` : "Semua gedung"} · WIB</span>
      </div>

      <main className="flex-1">
        <div className="mx-auto w-full max-w-[1680px] px-2.5 py-3 sm:px-4 sm:py-4">{children}</div>
      </main>

      <Sheet open={mobile} onOpenChange={setMobile}>
        <SheetContent side="left" className="flex w-72 max-w-[85vw] flex-col border-sidebar-border bg-sidebar p-0 text-sidebar-foreground">
          <SheetHeader className="shrink-0 p-4">
            <SheetTitle className="text-sidebar-foreground">Menu utama</SheetTitle>
            <SheetDescription className="text-sidebar-foreground/70">{identity.subtitle}</SheetDescription>
            {me && me.roles.length > 1 && (
              <div className="mt-2">
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/55">Peran aktif</p>
                <div className="grid gap-1">
                  {me.roles.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => void switchRole(r)}
                      className={cn(
                        "flex min-h-10 cursor-pointer items-center justify-between rounded-md px-2 text-sm font-medium text-sidebar-foreground/85 hover:bg-sidebar-accent",
                        r === me.role && "bg-sidebar-accent text-sidebar-accent-foreground",
                      )}
                    >
                      {labelOf(r)}
                      {r === me.role && <span className="text-[11px] font-normal opacity-75">aktif</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </SheetHeader>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 pb-6">
            {nav.map((n) => (
              <div key={n.label}>
                {n.to ? (
                  <MobileLink to={n.to} leaf={{ to: n.to, label: n.label, icon: n.icon }} active={isNavActive(n, path)} close={() => setMobile(false)} />
                ) : (
                  <>
                    <p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/55">{n.label}</p>
                    {(n.items ?? []).map((i) => (
                      <MobileLink key={i.to} to={i.to} leaf={i} active={isPathActive(i.to, path)} close={() => setMobile(false)} />
                    ))}
                  </>
                )}
              </div>
            ))}
          </div>
        </SheetContent>
      </Sheet>

      {me?.can("chat.use") && !chat && (
        <button
          type="button"
          onClick={openChat}
          aria-label={unread > 0 ? `Buka chat operasional, ${unread} pesan belum dibaca` : "Buka chat operasional"}
          title="Chat operasional"
          className="no-print fixed bottom-5 right-5 z-40 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-2 ring-background transition-transform hover:scale-105"
        >
          <MessageSquare className="h-5 w-5" />
          {unread > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[11px] font-bold text-destructive-foreground">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </button>
      )}
      <ChatSheet open={chat} onOpenChange={(o) => { setChat(o); if (!o) markChatRead(); }} me={me ?? null} />
    </div>
    </ExportPreviewProvider>
  );
}

function MobileLink(p: { to: To; leaf: NavLeaf; active: boolean; close: () => void }) {
  return (
    <Link
      to={p.to}
      onClick={p.close}
      aria-current={p.active ? "page" : undefined}
      className={cn(
        "flex min-h-11 items-center gap-2.5 rounded-md px-2 text-sm font-medium text-sidebar-foreground/85 hover:bg-sidebar-accent",
        p.active && "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_3px_0_0_var(--sidebar-primary)]",
      )}
    >
      <p.leaf.icon className="h-4 w-4 shrink-0" />
      {p.leaf.label}
    </Link>
  );
}

function HeaderBtn(p: { label: string; onClick?: () => void; children: ReactNode }) {
  return (
    <Button variant="ghost" size="icon" aria-label={p.label} title={p.label} onClick={p.onClick} className="relative h-8 w-8 shrink-0 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground sm:h-9 sm:w-9">
      {p.children}
    </Button>
  );
}

function Notifications() {
  const { data: me } = useMe();
  const q = useTaskCounts();
  const c = q.data;
  const list: { text: string; to: To }[] = [];
  if (c && me) {
    const maint = c.maint + c.maintQc;
    if (c.arrivals && me.can("reservation.view")) list.push({ text: `${c.arrivals} reservasi dijadwalkan tiba hari ini`, to: "/reservasi" });
    if (c.dirty && me.can("hk.view")) list.push({ text: `${c.dirty} kamar menunggu dibersihkan`, to: "/operasional/kebersihan" });
    if (c.waitQc && me.can("qc.inspect")) list.push({ text: `${c.waitQc} kamar menunggu pemeriksaan QC`, to: "/operasional/qc" });
    if (maint && me.can("maint.view")) list.push({ text: `${maint} laporan pemeliharaan belum selesai`, to: "/operasional/pemeliharaan" });
    if (c.clr && (me.can("clearance.inspect") || me.can("clearance.fine"))) list.push({ text: `${c.clr} unit menunggu pemeriksaan check-out`, to: "/operasional/clearance" });
    if (c.req && me.can("users.view")) list.push({ text: `${c.req} permohonan akun menunggu verifikasi`, to: "/admin/pengguna" });
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Pemberitahuan" title="Pemberitahuan" className="relative h-8 w-8 shrink-0 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground sm:h-9 sm:w-9">
          <Bell />
          {list.length > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
              {list.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-1.5rem)] p-0">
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
  const canChat = !!me?.can("chat.use");
  const q = useQuery({
    queryKey: ["chat"],
    enabled: open && canChat,
    refetchInterval: open ? 8000 : false,
    queryFn: async () => {
      const { data } = await db("chat_messages").select("*").order("created_at", { ascending: false }).limit(100);
      return ((data ?? []) as Row[]).reverse();
    },
  });
  const send = async () => {
    const body = text.trim();
    if (!body || !me || !me.can("chat.use")) return;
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
          {!canChat && <p className="py-10 text-center text-sm text-muted-foreground">Anda tidak memiliki izin untuk menggunakan chat operasional.</p>}
          {canChat && (q.data ?? []).length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">Belum ada pesan.</p>}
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
        {canChat && (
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
        )}
      </SheetContent>
    </Sheet>
  );
}
