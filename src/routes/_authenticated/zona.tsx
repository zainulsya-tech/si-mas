import { createFileRoute } from "@tanstack/react-router";
import { ReportsPage } from "@/components/sim/reports";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/zona")({ head: () => pageHead("Ringkasan Zona", "Jumlah kamar, kapasitas, dan kamar siap huni per zona."), component: () => <ReportsPage defaultReport="Ringkasan Zona" /> });
