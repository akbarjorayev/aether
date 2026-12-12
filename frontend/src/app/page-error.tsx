import { ArrowClockwiseIcon as RotateCw } from "@phosphor-icons/react"
import { Link, useRouteError } from "react-router"

import { Button, buttonVariants } from "@/components/ui/button"
import { errorMessage } from "@/lib/errors"

/** Shown in place of a page that failed to load or crashed. The header and navigation keep working around it. */
export function PageError() {
  const error = useRouteError()
  return (
    <div role="alert" className="mx-auto max-w-md space-y-4 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">This page stopped working</h1>
      <p className="text-sm text-muted-foreground">
        The other pages still work. Reloading usually fixes this; if Aether was just updated, it loads the new version.
      </p>
      <p className="rounded-lg border bg-muted px-3 py-2 font-mono text-xs break-words text-muted-foreground">{errorMessage(error)}</p>
      <div className="flex gap-2">
        <Button onClick={() => window.location.reload()}><RotateCw />Reload</Button>
        <Link to="/" className={buttonVariants({ variant: "outline" })}>Go to overview</Link>
      </div>
    </div>
  )
}
