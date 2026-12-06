import React, { useState } from 'react';
import { ArrowRight, Check, Sprout } from 'lucide-react';
import { api } from './api';

export function Brand() {
  return <span className="brand"><span className="brand-icon"><Sprout size={20} /></span>Rhythm<span className="brand-dot">.</span></span>;
}

export default function Auth({ session, refresh }) {
  const [registering, setRegistering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api(registering ? '/account/register' : '/account/login', {
        method: 'POST', csrfToken: session.csrfToken, body: Object.fromEntries(form),
      });
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-intro">
        <Brand />
        <div className="intro-content">
          <span className="eyebrow">DAILY TRACKER</span>
          <h1>Find your<br /><em>rhythm.</em></h1>
          <p>Plan tasks and habits, check them off, and track your progress day by day.</p>
          <div className="sample" aria-hidden="true">
            {[true, true, false, true, true, false, false].map((done, index) => (
              <span key={index} className={done ? 'sample-done' : ''}>{done && <Check size={17} />}</span>
            ))}
          </div>
        </div>
      </section>
      <section className="auth-form-area" aria-labelledby="auth-title">
        <div className="auth-form">
          <h2 id="auth-title">{registering ? 'Create an account' : 'Welcome back!'}</h2>
          <p>{registering ? 'Start with your first habit or task.' : 'Sign in to view your daily plan.'}</p>
          <form onSubmit={submit} key={registering}>
            <label>Email <input name="email" type="email" autoComplete="username" required maxLength={254} placeholder="name@example.com" /></label>
            <label>Password <input name="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'} required minLength={registering ? 8 : undefined} maxLength={128} placeholder={registering ? 'At least 8 characters' : 'Your password'} /></label>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="primary auth-submit" disabled={busy}>{busy ? 'Please wait…' : registering ? 'Sign up' : 'Sign in'}<ArrowRight size={18} /></button>
          </form>
          <div className="auth-switch">
            {registering ? 'Already have an account?' : 'New to Rhythm?'}
            <button type="button" className="text-button" disabled={busy} onClick={() => { setRegistering(!registering); setError(''); }}>
              {registering ? 'Sign in' : 'Sign up'}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
