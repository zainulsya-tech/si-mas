import { createFileRoute } from "@tanstack/react-router";
import { InventoryPage } from "@/components/sim/operations";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/inventaris")({ head: () => pageHead("Inventaris", "Stok dan kondisi inventaris Asrama Haji Jakarta."), component: InventoryPage });
