import { createFileRoute } from "@tanstack/react-router";
import { ReportsPage } from "@/components/sim/reports";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/laporan")({ head: () => pageHead("Laporan", "Laporan reservasi, keuangan, dan operasional Asrama Haji Jakarta."), component: ReportsPage });
