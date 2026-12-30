import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "@/components/sim/login-page";
import { DEFAULT_IDENTITY } from "@/lib/app-identity";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: DEFAULT_IDENTITY.title },
      {
        name: "description",
        content: DEFAULT_IDENTITY.subtitle,
      },
      { property: "og:title", content: DEFAULT_IDENTITY.title },
      {
        property: "og:description",
        content: DEFAULT_IDENTITY.subtitle,
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LoginPage,
});
