import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/sim/kit";
import { pageHead } from "@/lib/sim";

export const Route = createFileRoute("/_authenticated/profil")({
  head: () => pageHead("Profil & Keamanan", "Profil & Keamanan — SIM Asrama Haji Jakarta."),
  component: () => (
    <>
      <PageHeader title="Profil & Keamanan" />
      <Panel>
        <p className="py-10 text-center text-sm text-muted-foreground">Halaman ini belum selesai dibangun.</p>
      </Panel>
    </>
  ),
});
