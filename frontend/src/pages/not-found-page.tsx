import { Link } from "react-router"

import { buttonVariants } from "@/components/ui/button"

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-md space-y-4 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-sm text-muted-foreground">Aether has four pages: Overview, Devices, Router and Wi-Fi. This address isn't one of them.</p>
      <Link to="/" className={buttonVariants({ variant: "outline" })}>Go to overview</Link>
    </div>
  )
}
