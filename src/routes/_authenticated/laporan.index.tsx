import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { ReportsPage } from "@/components/sim/reports";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/laporan/")({ validateSearch: z.object({ report: z.string().optional() }), head: () => pageHead("Laporan", "Laporan reservasi, keuangan, dan operasional Asrama Haji Jakarta."), component: () => <ReportsPage /> });
