// Verification documents live in private storage on the API server (local disk or a private S3 bucket).
// They are never reachable by a public URL: a file is read through /api/v1/documents/{id}/file with the
// reviewer's sign-in, and shown from an in-memory blob URL that is released when the viewer closes.

import { openDocumentFile } from '../../shared/fieldOps';

/** True when the version was uploaded to the server (older records have no stored file). */
export const isStoredFile = (fileUrl: string | null | undefined) =>
  Boolean(fileUrl && /\/api\/v1\/documents\/[0-9a-f-]{36}\/file$/i.test(fileUrl));

/** Fetches the file with the signed-in reviewer's token. Call URL.revokeObjectURL when done. */
export async function loadDocument(fileUrl: string): Promise<string> {
  if (!isStoredFile(fileUrl)) throw new Error('No file was uploaded for this version.');
  return openDocumentFile(fileUrl);
}
