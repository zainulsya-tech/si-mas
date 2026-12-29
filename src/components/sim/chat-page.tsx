import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMe } from "@/hooks/use-me";
import { db, type Row } from "@/lib/db";
import { fmtDateTime } from "@/lib/sim";
import { cn } from "@/lib/utils";
import { PageHeader, Panel } from "./kit";

export function ChatPage() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const canChat = !!me?.can("chat.use");
  const q = useQuery({
    queryKey: ["chat"],
    enabled: canChat,
    refetchInterval: 8000,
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
  if (me && !canChat) {
    return (
      <>
        <PageHeader title="Chat Operasional" description="Pesan internal antar petugas." />
        <Panel>
          <p role="alert" className="text-sm text-muted-foreground">
            Anda tidak memiliki izin untuk menggunakan chat operasional. Hubungi Administrator bila memerlukan akses.
          </p>
        </Panel>
      </>
    );
  }
  return (
    <>
      <PageHeader title="Chat Operasional" description="Pesan internal antar petugas." />
      <Panel className="mx-auto flex max-w-2xl flex-col">
        <div className="min-h-[40dvh] flex-1 space-y-2 overflow-y-auto">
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
        <form className="mt-3 flex gap-2 border-t pt-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <Input aria-label="Tulis pesan" placeholder="Tulis pesan…" value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" size="icon" aria-label="Kirim"><Send /></Button>
        </form>
      </Panel>
    </>
  );
}
