import { createFileRoute } from "@tanstack/react-router";
import { QualityControlPage } from "@/components/sim/operations";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/operasional/qc")({ head: () => pageHead("Kendali Mutu (QC)", "Periksa hasil kebersihan dan perbaikan."), component: QualityControlPage });
