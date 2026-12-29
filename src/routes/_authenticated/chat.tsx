import { createFileRoute } from "@tanstack/react-router";
import { ChatPage } from "@/components/sim/chat-page";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/chat")({ head: () => pageHead("Chat Operasional", "Pesan internal antar petugas."), component: ChatPage });
