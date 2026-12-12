/** The text to show for anything a promise rejected with. */
export const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error))
