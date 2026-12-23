import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "@/components/sim/administration";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/admin/pengaturan")({ head: () => pageHead("Pengaturan Sistem", "Pengaturan Sistem — SIM Asrama Haji Jakarta."), component: SettingsPage });
