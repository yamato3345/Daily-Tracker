import React, { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api } from './api';
import Auth, { Brand } from './Auth';
import Dashboard from './Dashboard';
import './styles.css';

function App() {
  const [session, setSession] = useState(null);
  const [error, setError] = useState('');
  const refresh = useCallback(async (signal) => {
    const current = await api('/account/session', { signal });
    setSession(current);
    setError('');
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal).catch(err => {
      if (!controller.signal.aborted) setError(err.message);
    });
    return () => controller.abort();
  }, [refresh]);

  if (!session) {
    return <main className="startup"><Brand />{error
      ? <><p className="error" role="alert">{error}</p><button className="secondary" onClick={() => {
        setError('');
        refresh().catch(err => setError(err.message));
      }}>Try again</button></>
      : <p role="status">Loading…</p>}</main>;
  }

  return session.email ? <Dashboard session={session} refresh={refresh} /> : <Auth session={session} refresh={refresh} />;
}

createRoot(document.getElementById('root')).render(<App />);
