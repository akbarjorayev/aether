import { useState } from "react"

/**
 * Returns `value`, or the last non-null value once it turns null.
 * Dialogs and sheets close by fading out; their content must stay what it was until it's gone,
 * instead of blanking or jumping to a default as soon as the selection is cleared.
 */
export function useRetained<T>(value: T | null): T | null {
  const [kept, setKept] = useState(value)
  // Adjusting state while rendering is React's documented way to follow a prop without an extra effect pass.
  if (value !== null && value !== kept) setKept(value)
  return value ?? kept
}
