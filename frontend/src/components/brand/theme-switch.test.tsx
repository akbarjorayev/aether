import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { ThemeProvider } from "next-themes"
import { beforeEach, describe, expect, it } from "vitest"

import { ThemeSwitch } from "@/components/brand/theme-switch"

beforeEach(() => localStorage.clear())

describe("ThemeSwitch", () => {
  it("follows the system by default and remembers an explicit choice", async () => {
    render(
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <ThemeSwitch />
      </ThemeProvider>,
    )
    expect(screen.getByRole("radio", { name: "Match system" })).toBeChecked()

    await userEvent.click(screen.getByRole("radio", { name: "Dark" }))
    expect(localStorage.getItem("theme")).toBe("dark")
    expect(document.documentElement).toHaveClass("dark")

    await userEvent.click(screen.getByRole("radio", { name: "Match system" }))
    expect(localStorage.getItem("theme")).toBe("system")
  })
})
