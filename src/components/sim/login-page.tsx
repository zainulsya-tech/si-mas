import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff, IdCard, KeyRound, Loader2, Lock, LogIn, ShieldCheck, UserPlus } from "lucide-react";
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
import logo from "@/assets/logo.png.asset.json";
import { APP_VERSION, DEPT, usernameToEmail } from "@/lib/sim";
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
    const identity = await supabase.rpc("login_identity", { _identifier: username });
    const { data, error: err } = await supabase.auth.signInWithPassword({
      email: identity.data ?? usernameToEmail(username),
      password,
    });
    if (err || !data.user) {
      setBusy(false);
      setError("Username atau kata sandi salah, atau akun belum diaktifkan Administrator.");
      return;
    }
    localStorage.setItem("sim.loginAt", String(Date.now()));
    localStorage.setItem("sim.remember", remember ? "1" : "0");
    sessionStorage.setItem("sim.tab", "1");
    const s = await db("user_sessions")
      .insert({ user_id: data.user.id, username: username.trim().toLowerCase(), device: navigator.userAgent.slice(0, 200) })
      .select("id")
      .maybeSingle();
    if (s.data?.id) localStorage.setItem("sim.sessionId", s.data.id);
    void audit("LOGIN", "Sesi", "Masuk ke sistem");
    void navigate({ to: "/dasbor", replace: true });
  };

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-brand-950 p-2 sm:p-6">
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
      <main className="relative z-10 flex max-h-[calc(100dvh-1rem)] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-gold/40 bg-paper text-ink shadow-xl">
        <div className="overflow-y-auto overscroll-contain">
          <header className="border-b-2 border-gold bg-linear-to-b from-brand-900 to-brand-600 px-6 pb-5 pt-6 text-center">
            <img
              src={logo.url}
              alt="Logo ASRAMA HAJI JAKARTA"
              width={64}
              height={64}
              fetchPriority="high"
              className="mx-auto h-16 w-16 object-contain"
            />
            <h1 className="mt-3 text-lg font-extrabold uppercase tracking-wide text-paper">ASRAMA HAJI JAKARTA</h1>
            <p className="text-xs font-medium text-gold-soft">SIM - Sistem Informasi Manajemen</p>
            <span className="mt-3 inline-block rounded-full border border-paper/25 bg-paper/10 px-3 py-1 text-[9.5px] font-bold uppercase leading-tight tracking-wide text-gold-soft">
              KEMENTERIAN HAJI DAN UMRAH REPUBLIK INDONESIA
            </span>
          </header>
          <div className="px-6 pb-5 pt-5">
            <h2 className="text-base font-bold">Masuk ke akun petugas</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Gunakan username / NIP dan kata sandi yang diberikan Administrator.
            </p>
            <form className="mt-4 space-y-3.5" noValidate onSubmit={(e) => void submit(e)}>
              <div>
                <label htmlFor="username" className="mb-1.5 block text-xs font-semibold">
                  Username / NIP Petugas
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
                  <span className="block text-ink-muted">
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
                className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-linear-to-r from-brand-900 via-brand-700 to-brand-600 text-sm font-bold text-paper shadow-md transition hover:brightness-110 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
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
            <div className="my-4 flex items-center gap-3 text-[11px] text-ink-muted">
              <span className="h-px flex-1 bg-ink-line/70" />
              Layanan akun
              <span className="h-px flex-1 bg-ink-line/70" />
            </div>
            <div className="grid grid-cols-2 gap-2">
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
                <KeyRound className="h-4 w-4" /> Lupa Password?
              </button>
            </div>
            <p className="mt-3 flex gap-2 rounded-lg bg-ink-wash p-2.5 text-[11px] leading-snug text-ink-muted">
              <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-brand-500" />
              Pendaftaran akun dan permohonan lupa password akan diverifikasi oleh Administrator.
            </p>
            <Link to="/verifikasi" className="mt-3 block text-center text-xs font-medium text-brand-500 hover:underline">
              Verifikasi keaslian Invoice / Kwitansi
            </Link>
          </div>
          <footer className="border-t border-ink-line/50 px-6 py-3 text-center text-[11px] leading-relaxed text-ink-muted">
            Hak Cipta © 2026 Kementerian Haji dan Umrah Republik Indonesia
            <span className="block opacity-80">
              Helpdesk 0816243154 · Senin–Jumat, 08.00–16.00 WIB · {APP_VERSION}
            </span>
          </footer>
        </div>
      </main>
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
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isReg ? "Daftar Akun Petugas" : "Permohonan Lupa Password"}</DialogTitle>
          <DialogDescription>
            {isReg
              ? "Isi data Anda. Akun dan kata sandi akan dibuatkan Administrator setelah diverifikasi."
              : "Administrator akan memverifikasi lalu memberikan kata sandi baru kepada Anda."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {isReg && (
            <Field label="Nama Lengkap" required>
              <Input aria-label="Nama Lengkap" value={f.full_name} maxLength={120} onChange={(e) => set("full_name", e.target.value)} />
            </Field>
          )}
          <Field label={isReg ? "Username yang diinginkan" : "Username / NIP"} required>
            <Input aria-label="Username" value={f.username} maxLength={40} autoCapitalize="none" onChange={(e) => set("username", e.target.value)} />
          </Field>
          {isReg && (
            <Field label="NIP">
              <Input aria-label="NIP" value={f.nip} maxLength={40} onChange={(e) => set("nip", e.target.value)} />
            </Field>
          )}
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
          <Field label="Keterangan">
            <Textarea aria-label="Keterangan" value={f.note} maxLength={500} onChange={(e) => set("note", e.target.value)} />
          </Field>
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
