import { createFileRoute } from "@tanstack/react-router";
import { HousekeepingPage } from "@/components/sim/operations";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/pemeliharaan/kebersihan")({ head: () => pageHead("Kebersihan Kamar", "Checklist dan foto bukti kebersihan kamar."), component: HousekeepingPage });
