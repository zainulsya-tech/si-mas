import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { DailyCleaningPage } from "@/components/sim/daily-cleaning";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/operasional/harian")({
  validateSearch: z.object({ date: z.string().optional(), building: z.string().optional(), kind: z.string().optional(), status: z.string().optional(), q: z.string().optional(), view: z.string().optional() }),
  head: () => pageHead("Pembersihan Harian", "Papan tugas pembersihan kamar, aula, dan area umum setiap gedung."),
  component: DailyCleaningPage,
});
