import { createFileRoute } from "@tanstack/react-router";
import { HelpPage } from "@/components/sim/profile-help";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/bantuan")({ head: () => pageHead("Bantuan", "Panduan dan helpdesk SIM Asrama Haji Jakarta."), component: HelpPage });
