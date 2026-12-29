import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/pemeliharaan/clearance")({ beforeLoad: () => { throw redirect({ to: "/operasional/clearance" }); } });
