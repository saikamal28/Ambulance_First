import { useEffect, useState } from 'react';
import { AF_BUS_ERROR_EVENT } from '../shared/afBus';

/** Shows a change the server refused (a quote, a status) so it is never lost silently. */
export function BusErrorBanner() {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onError = (e: Event) => {
      setMessage(String((e as CustomEvent).detail ?? 'The server refused a change.'));
      clearTimeout(timer);
      timer = setTimeout(() => setMessage(null), 12000);
    };
    window.addEventListener(AF_BUS_ERROR_EVENT, onError);
    return () => {
      window.removeEventListener(AF_BUS_ERROR_EVENT, onError);
      clearTimeout(timer);
    };
  }, []);
  if (!message) return null;
  return (
    <div role="alert" style={{ position: 'fixed', bottom: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 9999,
      maxWidth: 640, background: '#b91c1c', color: '#fff', padding: '10px 16px', borderRadius: 10,
      boxShadow: '0 6px 24px rgba(0,0,0,.25)', fontSize: 14, display: 'flex', gap: 12, alignItems: 'center' }}>
      <span>Not saved on the server: {message}</span>
      <button onClick={() => setMessage(null)} style={{ background: 'transparent', color: '#fff', border: 0, cursor: 'pointer', fontSize: 16 }}
        aria-label="Dismiss">×</button>
    </div>
  );
}
