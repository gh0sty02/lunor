import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  RouterProvider,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import { Toaster } from "./components/Toaster.js";
import { Cleanup } from "./screens/Cleanup.js";
import { Landing } from "./screens/Landing.js";
import "./index.css";

const qc = new QueryClient();
const rootRoute = createRootRoute({
  component: () => (
    <>
      <Outlet />
      <Toaster />
    </>
  ),
});
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: App,
  validateSearch: (search: Record<string, unknown>) => ({
    q: (search.q as string) ?? "",
    filter: (search.filter as string) ?? "all",
    sort: (search.sort as string) ?? "recently-modified",
    sortDir: (search.sortDir as string) ?? "",
    folder: (search.folder as string) ?? "",
    repo: (search.repo as string) ?? "",
  }),
});
const cleanupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/cleanup",
  component: Cleanup,
  validateSearch: (search: Record<string, unknown>) => ({
    repo: (search.repo as string) ?? "",
  }),
});
const landingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/landing",
  component: Landing,
});
const routeTree = rootRoute.addChildren([
  indexRoute,
  cleanupRoute,
  landingRoute,
]);
const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Root element not found");
createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
