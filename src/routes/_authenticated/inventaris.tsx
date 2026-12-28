import { createFileRoute } from "@tanstack/react-router";
import { InventoryPage } from "@/components/sim/inventory";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/inventaris")({ head: () => pageHead("Inventaris", "Stok per gedung, pemasukan, dan pengambilan barang."), component: InventoryPage });
