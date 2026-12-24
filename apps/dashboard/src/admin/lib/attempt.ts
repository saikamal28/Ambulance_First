import { errorMessage } from '../../shared/errors';

type ShowToast = (toast: { type: 'error'; title: string; message: string }) => void;

/** Waits until the database holds a change. False, with the server's reason on screen, when it was refused. */
export async function saved(showToast: ShowToast, work: Promise<unknown>): Promise<boolean> {
  try {
    await work;
    return true;
  } catch (err) {
    showToast({ type: 'error', title: 'Not saved', message: errorMessage(err) });
    return false;
  }
}
