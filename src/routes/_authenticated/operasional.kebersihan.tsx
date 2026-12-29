import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { KebersihanPage } from "@/components/sim/kebersihan";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/operasional/kebersihan")({
  validateSearch: z.object({ date: z.string().optional() }),
  head: () => pageHead("Kebersihan", "Pembersihan harian, prioritas check-out, dan pasca perbaikan teknisi per gedung, lantai, dan kamar."),
  component: KebersihanPage,
});
