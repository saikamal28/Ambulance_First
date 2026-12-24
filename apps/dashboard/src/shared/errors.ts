export const errorMessage = (err: unknown) =>
  err instanceof Error && err.message ? err.message : 'The server could not save this. Please try again.';
