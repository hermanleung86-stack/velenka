import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/login")({
  beforeLoad: ({ location }) => {
    const href = location.href ?? "";
    const query = href.includes("?") ? href.slice(href.indexOf("?")) : "";
    throw redirect({ href: `/lobby${query}` });
  },
});
