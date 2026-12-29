import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/c/$id")({
  beforeLoad: ({ params }) => {
    throw redirect({ href: `/card.html?v=66&id=${encodeURIComponent(params.id)}` });
  },
});
