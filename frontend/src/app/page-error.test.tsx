import { render, screen } from "@testing-library/react"
import { createMemoryRouter, Outlet, RouterProvider } from "react-router"
import { describe, expect, it, vi } from "vitest"

import { PageError } from "@/app/page-error"

function Broken(): never {
  throw new Error("Cannot read properties of undefined")
}

describe("PageError", () => {
  it("replaces only the broken page and keeps the shell around it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined) // React reports the caught error; expected here
    const router = createMemoryRouter([
      {
        element: <><nav>shell nav</nav><Outlet /></>,
        children: [{ ErrorBoundary: PageError, children: [{ index: true, Component: Broken }] }],
      },
    ])
    render(<RouterProvider router={router} />)
    expect(await screen.findByRole("heading", { name: "This page stopped working" })).toBeInTheDocument()
    expect(screen.getByText("shell nav")).toBeInTheDocument()
    expect(screen.getByText("Cannot read properties of undefined")).toBeInTheDocument()
  })
})
