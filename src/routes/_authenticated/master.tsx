import { createFileRoute } from "@tanstack/react-router";
import { MasterDataPage } from "@/components/sim/master-data";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/master")({ head: () => pageHead("Master Data", "Master kamar, fasilitas, gedung, zona, dan tarif."), component: MasterDataPage });
