import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { createBrowserRouter, RouterProvider } from "react-router"

import { AppProviders } from "@/app/app-providers"
import { appRoutes } from "@/app/routes"
import "@/index.css"

const root = document.getElementById("root")
if (!root) throw new Error("index.html is missing <div id=\"root\">")

createRoot(root).render(
  <StrictMode>
    <AppProviders>
      <RouterProvider router={createBrowserRouter(appRoutes)} />
    </AppProviders>
  </StrictMode>,
)
