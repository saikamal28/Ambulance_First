import React, { useEffect } from 'react';
import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { reportClientError } from '../shared/clientErrors';
import { NotFoundPage } from '../features/customer-care/pages/NotFoundPage';

/** Shown instead of a broken screen. The technical detail goes to the server log, never to the user. */
export const AppErrorPage: React.FC = () => {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  useEffect(() => {
    if (!notFound) reportClientError(error, 'screen');
  }, [error, notFound]);
  if (notFound) return <NotFoundPage />;
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl">
        <img src="/favicon.svg" alt="" width={40} height={40} className="mx-auto" />
        <h1 className="mt-4 text-xl font-bold text-slate-900">Something went wrong on this screen</h1>
        <p className="mt-2 text-sm text-slate-600">
          Our team has been told about it. Your data is safe. Please reload the page, or go back to the start.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <button type="button" onClick={() => window.location.reload()}
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">Reload</button>
          <a href="/" className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50">Go to start</a>
        </div>
      </div>
    </main>
  );
};
