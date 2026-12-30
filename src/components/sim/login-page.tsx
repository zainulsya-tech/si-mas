import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { BedDouble, ClipboardCheck, Eye, EyeOff, IdCard, KeyRound, Loader2, Lock, LogIn, ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_ROLE_LIST, DEPT, roleLabel, usernameToEmail, type RoleOption } from "@/lib/sim";
import { refGet } from "@/lib/extras.functions";
import { activeRoleKey } from "@/hooks/use-me";
import { setActiveRole } from "@/lib/role.functions";
import { signInWithNip } from "@/lib/login.functions";
import { audit, db } from "@/lib/db";
import { Field, SelectBox } from "./kit";

const inputCls =
  "h-11 border-ink-line bg-ink-wash pl-10 text-ink placeholder:text-ink-muted/70 focus-visible:border-brand-500 focus-visible:ring-2 focus-visible:ring-brand-500/40 sm:h-10";

export function LoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<"REGISTER" | "RESET" | null>(null);
  const [rolePick, setRolePick] = useState<{ userId: string; roles: string[] } | null>(null);
  const [roleList, setRoleList] = useState<RoleOption[]>(DEFAULT_ROLE_LIST);
  const getRefs = useServerFn(refGet);
  const cardRef = useRef<HTMLElement>(null);
  const saveActiveRole = useServerFn(setActiveRole);
  const nipSignIn = useServerFn(signInWithNip);
  const contentRef = useRef<HTMLDivElement>(null);

  // Fit the card on every screen height: shrink it slightly when the content is taller than the viewport.
  useEffect(() => {
    const fit = () => {
      const card = cardRef.current;
      const parent = card?.parentElement;
      if (!card || !parent) return;
      const style = card.style as CSSStyleDeclaration & { zoom: string };
      if (window.matchMedia("(min-width: 1024px)").matches) {
        style.zoom = "1";
        card.style.maxHeight = "";
        return;
      }
      style.zoom = "1";
      const prevMax = card.style.maxHeight;
      card.style.maxHeight = "none";
      const cs = getComputedStyle(parent);
      const avail = parent.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 1;
      const natural = card.offsetHeight;
      card.style.maxHeight = prevMax;
      if (avail > 0 && natural > avail) style.zoom = String(Math.max(0.4, avail / natural));
    };
    fit();
    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", fit);
    const ro = new ResizeObserver(fit);
    ro.observe(document.documentElement);
    if (contentRef.current) ro.observe(contentRef.current);
    return () => {
      window.removeEventListener("resize", fit);
      window.removeEventListener("orientationchange", fit);
      ro.disconnect();
    };
  }, []);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/dasbor", replace: true });
    });
  }, [navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!username.trim() || !password) {
      setError("Isi username dan kata sandi.");
      return;
    }
    setBusy(true);
    // Username sign-in goes straight to the auth service; a NIP is resolved on the server without revealing the username.
    let { data, error: err } = await supabase.auth.signInWithPassword({ email: usernameToEmail(username), password });
    if (err || !data.user) {
      try {
        const alt = await nipSignIn({ data: { identifier: username.trim(), password } });
        if (alt.ok) {
          const set = await supabase.auth.setSession({ access_token: alt.accessToken, refresh_token: alt.refreshToken });
          data = { user: set.data.user, session: set.data.session } as typeof data;
          err = set.error;
        }
      } catch {
        // Keep the original sign-in error.
      }
    }
    if (err || !data.user) {
      setBusy(false);
      setError("Nama pengguna atau kata sandi salah, atau akun belum diaktifkan Administrator.");
      return;
    }
    localStorage.setItem("sim.loginAt", String(Date.now()));
    localStorage.setItem("sim.remember", remember ? "1" : "0");
    sessionStorage.setItem("sim.tab", "1");
    localStorage.removeItem(activeRoleKey(data.user.id));
    const [roleResult, refResult] = await Promise.all([
      db("user_roles").select("role").eq("user_id", data.user.id),
      Promise.resolve(getRefs()).catch(() => null),
    ]);
    const list = refResult?.roles?.length ? refResult.roles : DEFAULT_ROLE_LIST;
    setRoleList(list);
    const owned = ((roleResult.data ?? []) as { role: string }[]).map((x) => String(x.role));
    const ordered = list.map((x) => x.value).filter((v) => owned.includes(v));
    const roles = [...ordered, ...owned.filter((v) => !ordered.includes(v))];
    if (roles.length > 1) {
      setBusy(false);
      setRolePick({ userId: data.user.id, roles });
      return;
    }
    await finishLogin(data.user.id, username.trim().toLowerCase());
  };
  const finishLogin = async (userId: string, uname: string) => {
    const s = await db("user_sessions")
      .insert({ user_id: userId, username: uname, device: navigator.userAgent.slice(0, 200) })
      .select("id")
      .maybeSingle();
    if (s.data?.id) localStorage.setItem("sim.sessionId", s.data.id);
    void audit("LOGIN", "Sesi", `${uname} masuk ke sistem`);
    void navigate({ to: "/dasbor", replace: true });
  };
  const pickRole = async (role: string) => {
    if (!rolePick) return;
    const userId = rolePick.userId;
    setBusy(true);
    let saved: { ok: boolean; error?: string };
    try {
      saved = await saveActiveRole({ data: { role } });
    } catch {
      saved = { ok: false, error: "Peran aktif gagal disimpan. Coba lagi." };
    }
    if (!saved.ok) {
      setBusy(false);
      toast.error(saved.error ?? "Peran aktif gagal disimpan.");
      await cancelRolePick();
      return;
    }
    localStorage.setItem(activeRoleKey(userId), role);
    setRolePick(null);
    await finishLogin(userId, username.trim().toLowerCase());
    setBusy(false);
  };
  const cancelRolePick = async () => {
    setRolePick(null);
    ["sim.sessionId", "sim.loginAt", "sim.remember"].forEach((k) => localStorage.removeItem(k));
    await supabase.auth.signOut();
    toast.info("Pilih peran untuk melanjutkan. Sesi masuk dibatalkan.");
  };

  return (
    <div className="relative flex h-dvh w-full items-center justify-center overflow-hidden bg-brand-950 p-2 sm:p-4 lg:p-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-15"
        style={{
          backgroundImage: "radial-gradient(circle, var(--gold) 1px, transparent 1.4px)",
          backgroundSize: "28px 28px",
        }}
      />
      <div aria-hidden="true" className="pointer-events-none absolute -left-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-brand-500/40 blur-[120px]" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-44 -right-40 h-[30rem] w-[30rem] rounded-full bg-gold/25 blur-[130px]" />
      <main ref={cardRef} className="relative z-10 grid max-h-full w-full max-w-[21.5rem] overflow-hidden rounded-2xl border border-gold/40 bg-paper text-ink shadow-xl sm:max-w-sm lg:max-h-[min(92dvh,760px)] lg:max-w-5xl lg:grid-cols-[1.05fr_1fr] lg:rounded-3xl lg:border-gold/30 lg:shadow-2xl">
        <aside className="relative hidden min-h-0 flex-col justify-between overflow-hidden bg-linear-to-br from-brand-900 via-brand-700 to-brand-600 p-9 text-paper lg:flex">
          <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-gold/20 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -left-24 h-72 w-72 rounded-full bg-brand-500/35 blur-3xl" />
          <div className="relative z-10 flex items-center gap-3.5">
            <img src={"/logo.png"} alt="Logo ASRAMA HAJI JAKARTA" width={56} height={56} className="h-14 w-14 shrink-0 rounded-xl bg-paper/95 object-contain p-1.5 shadow-md" />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-soft">Kementerian Haji dan Umrah RI</p>
              <p className="mt-0.5 text-lg font-extrabold uppercase tracking-wide">SI - MAS</p>
              <p className="text-xs text-paper/75">Sistem Informasi Manajemen Asrama Haji Jakarta</p>
            </div>
          </div>
          <div className="relative z-10 py-6">
            <span className="inline-block rounded-full border border-gold-soft/40 bg-paper/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-gold-soft">Layanan Terpadu</span>
            <h2 className="mt-4 text-[28px] font-extrabold leading-[1.2] tracking-tight">Satu sistem untuk layanan asrama haji yang cepat, rapi, dan terpercaya.</h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-paper/75">Kelola reservasi kamar dan aula, pembayaran, kebersihan, pemeliharaan, serta laporan operasional dalam satu tempat.</p>
            <div className="mt-6 grid gap-3">
              {[
                { icon: BedDouble, title: "Reservasi & Hunian", text: "Kamar, aula, ruang rapat, dan lapangan manasik." },
                { icon: ClipboardCheck, title: "Operasional Harian", text: "Kebersihan, QC, pemeliharaan, dan inventaris." },
                { icon: ShieldCheck, title: "Keuangan & Hak Akses", text: "Kwitansi, laporan, dan izin tiap peran." },
              ].map((f) => (
                <div key={f.title} className="flex items-start gap-3 rounded-xl border border-paper/10 bg-paper/[0.07] px-3.5 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gold/20 text-gold-soft"><f.icon className="h-4 w-4" /></span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{f.title}</span>
                    <span className="block text-xs leading-snug text-paper/70">{f.text}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
          <p className="relative z-10 text-[11px] leading-relaxed text-paper/60">Sistem internal resmi Asrama Haji Jakarta.</p>
        </aside>
        <section className="flex min-h-0 min-w-0 flex-col">
        <div ref={contentRef} className="no-scrollbar flex-1 overflow-y-auto overscroll-contain">
          <header className="login-head border-b-2 border-gold bg-linear-to-b from-brand-900 to-brand-600 px-5 pb-3 pt-4 text-center sm:px-6 sm:pb-5 sm:pt-6 lg:hidden">
            <img
              src={"/logo.png"}
              alt="Logo ASRAMA HAJI JAKARTA"
              width={64}
              height={64}
              fetchPriority="high"
              className="mx-auto h-12 w-12 object-contain sm:h-16 sm:w-16"
            />
            <h1 className="mt-2 text-base font-extrabold uppercase tracking-wide text-paper sm:mt-3 sm:text-lg">SI - MAS</h1>
            <p className="text-[11px] font-medium text-gold-soft sm:text-xs">Sistem Informasi Manajemen Asrama Haji Jakarta</p>
            <span className="login-badge mt-2 inline-block rounded-full border border-paper/25 bg-paper/10 px-3 py-1 text-[9.5px] font-bold uppercase leading-tight tracking-wide text-gold-soft sm:mt-3">
              KEMENTERIAN HAJI DAN UMRAH REPUBLIK INDONESIA
            </span>
          </header>
          <div className="login-body px-5 pb-3 pt-3 sm:px-6 sm:pb-5 sm:pt-5 lg:px-10 lg:pb-7 lg:pt-10">
            <h2 className="text-[15px] font-bold sm:text-base lg:text-2xl lg:tracking-tight">Masuk ke akun petugas</h2>
            <p className="mt-0.5 text-xs text-ink-muted lg:mt-1.5 lg:text-sm">
              Gunakan nama pengguna / NIP dan kata sandi yang diberikan Administrator.
            </p>
            <form className="mt-3 space-y-2.5 sm:mt-4 sm:space-y-3.5" noValidate onSubmit={(e) => void submit(e)}>
              <div>
                <label htmlFor="username" className="mb-1.5 block text-xs font-semibold">
                  Nama Pengguna / NIP Petugas
                </label>
                <div className="relative">
                  <IdCard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-500" />
                  <Input
                    id="username"
                    className={inputCls}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="mis. resepsionis"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="password" className="mb-1.5 block text-xs font-semibold">
                  Kata Sandi
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-500" />
                  <Input
                    id="password"
                    type={show ? "text" : "password"}
                    className={`${inputCls} pr-11`}
                    autoComplete="current-password"
                    placeholder="••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted hover:bg-ink-line/50 hover:text-ink"
                    aria-label={show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    onClick={() => setShow((s) => !s)}
                  >
                    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-ink-line/70 bg-ink-wash p-2.5">
                                  <Checkbox
                    checked={remember}
                    onCheckedChange={(v) => setRemember(v === true)}
                    aria-label="Ingat sesi saya"
                    className="mt-0.5 h-5 w-5 border-brand-700 data-[state=checked]:bg-brand-700 data-[state=checked]:text-paper"
                  />
                  <span className="text-xs leading-snug">
                    <span className="block font-semibold">Ingat sesi saya</span>
                    <span className="login-remember-hint block text-ink-muted">
                      Sesi dibatasi maksimal 12 jam — aman untuk komputer bersama/kantor.
                    </span>
                  </span>
              </label>
              {error && (
                <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                aria-busy={busy}
                className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-linear-to-r from-brand-900 via-brand-700 to-brand-600 text-sm font-bold text-paper shadow-md transition hover:brightness-110 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70 sm:h-12"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-gold-soft" /> Menyinkronkan Data
                  </>
                ) : (
                  <>
                    Masuk <LogIn className="h-4 w-4 text-gold-soft" />
                  </>
                )}
              </button>
            </form>
            <div className="my-3 flex items-center gap-3 text-[11px] text-ink-muted sm:my-4">
              <span className="h-px flex-1 bg-ink-line/70" />
              Layanan akun
              <span className="h-px flex-1 bg-ink-line/70" />
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setDialog("REGISTER")}
                className="flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-brand-200 bg-brand-100 px-2 text-xs font-semibold text-brand-700 transition hover:bg-brand-200"
              >
                <UserPlus className="h-4 w-4" /> Daftar Akun
              </button>
              <button
                type="button"
                onClick={() => setDialog("RESET")}
                className="flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-gold/50 bg-gold-soft/25 px-2 text-xs font-semibold text-brand-700 transition hover:bg-gold-soft/50"
              >
                <KeyRound className="h-4 w-4" /> Lupa kata sandi?
              </button>
            </div>
            <p className="login-sec-note mt-2 flex gap-2 rounded-lg bg-ink-wash p-2 text-[11px] leading-snug text-ink-muted sm:mt-3 sm:p-2.5">
              <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-brand-500" />
              Pendaftaran akun dan permohonan lupa kata sandi akan diverifikasi oleh Administrator.
            </p>
            <Link to="/verifikasi" className="mt-2 block text-center text-xs font-medium text-brand-500 hover:underline sm:mt-3">
              Verifikasi keaslian Invoice / Kwitansi
            </Link>
          </div>
          <footer className="border-t border-ink-line/50 px-5 py-2 text-center text-[10.5px] leading-snug text-ink-muted sm:px-6 sm:py-3 sm:text-[11px] sm:leading-relaxed lg:px-10">
            Hak Cipta © 2026 Kementerian Haji dan Umrah Republik Indonesia
          </footer>
        </div>
        </section>
      </main>
      <Dialog open={!!rolePick} onOpenChange={(o) => !o && void cancelRolePick()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Pilih peran</DialogTitle>
            <DialogDescription>Akun Anda memiliki beberapa peran. Pilih peran yang dipakai sekarang. Peran dapat diganti dari header.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {rolePick?.roles.map((r) => (
              <Button key={r} variant="outline" className="justify-start" onClick={() => void pickRole(r)}>{roleLabel(r, roleList)}</Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      <RequestDialog kind={dialog} onClose={() => setDialog(null)} />
    </div>
  );
}

function RequestDialog({ kind, onClose }: { kind: "REGISTER" | "RESET" | null; onClose: () => void }) {
  const [f, setF] = useState({ full_name: "", nip: "", username: "", phone: "", division: "", note: "" });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));
  const isReg = kind === "REGISTER";

  const send = async () => {
    const username = f.username.trim().toLowerCase();
    if (username.length < 3 || (isReg && !f.full_name.trim()) || !f.phone.trim()) {
      toast.error("Lengkapi isian yang wajib.");
      return;
    }
    setBusy(true);
    const { error } = await db("account_requests").insert({
      kind,
      username,
      full_name: f.full_name.trim() || null,
      nip: f.nip.trim() || null,
      phone: f.phone.trim(),
      division: f.division || null,
      note: f.note.trim() || null,
    });
    setBusy(false);
    if (error) {
      toast.error("Permohonan gagal dikirim. Coba lagi.");
      return;
    }
    toast.success("Permohonan terkirim. Administrator akan memverifikasi dan menghubungi Anda.");
    setF({ full_name: "", nip: "", username: "", phone: "", division: "", note: "" });
    onClose();
  };

  return (
    <Dialog open={kind !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="sm:text-xl">{isReg ? "Daftar Akun Petugas" : "Permohonan lupa kata sandi"}</DialogTitle>
          <DialogDescription className="sm:text-sm">
            {isReg
              ? "Isi data Anda. Akun dan kata sandi akan dibuatkan Administrator setelah diverifikasi."
              : "Administrator akan memverifikasi lalu memberikan kata sandi baru kepada Anda."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
          {isReg && (
            <Field label="Nama Lengkap" required>
              <Input aria-label="Nama Lengkap" value={f.full_name} maxLength={120} onChange={(e) => set("full_name", e.target.value)} />
            </Field>
          )}
          {isReg && (
            <Field label="NIP">
              <Input aria-label="NIP" value={f.nip} maxLength={40} onChange={(e) => set("nip", e.target.value)} />
            </Field>
          )}
          <Field label={isReg ? "Nama pengguna yang diinginkan" : "Nama Pengguna / NIP"} required>
            <Input aria-label="Nama pengguna" value={f.username} maxLength={40} autoCapitalize="none" onChange={(e) => set("username", e.target.value)} />
          </Field>
          <Field label="No. Telepon / WhatsApp" required>
            <Input aria-label="No. Telepon" value={f.phone} maxLength={30} placeholder="08xxxxxxxxxx" onChange={(e) => set("phone", e.target.value)} />
          </Field>
          {isReg && (
            <Field label="Divisi">
              <SelectBox
                label="Divisi"
                value={f.division}
                onChange={(v) => set("division", v)}
                options={Object.values(DEPT).map((d) => ({ value: d, label: d }))}
              />
            </Field>
          )}
          <div className={isReg ? "" : "sm:col-span-2"}>
            <Field label="Keterangan">
              <Textarea aria-label="Keterangan" value={f.note} maxLength={500} onChange={(e) => set("note", e.target.value)} />
            </Field>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button onClick={() => void send()} disabled={busy}>
            {busy ? "Mengirim…" : "Kirim Permohonan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
