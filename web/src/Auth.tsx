import { useState, type FormEvent } from 'react';
import { api, errorMessage, type Session } from './api';

export function Auth({ onLogin }: { onLogin: (session: Session) => void }) {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      if (register) await api('/auth/register', { method: 'POST', data });
      onLogin(await api<Session>('/auth/login', { method: 'POST', data }));
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <main className="auth-layout container">
    <section className="hero auth-hero">
      <div className="hero-art" aria-hidden="true" />
      <div className="hero-copy">
        <p className="eyebrow">Outpost Tickets</p>
        <h1>Make a night<br /> of it.</h1>
        <p>Discover upcoming events, book your seats, and keep every ticket in one place.</p>
      </div>
    </section>
    <section className="panel auth-panel">
      <h2>{register ? 'Create your account' : 'Sign in'}</h2>
      {error && <p role="alert" className="notice error">{error}</p>}
      <form className="form-stack" onSubmit={submit}>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'}
          minLength={12} maxLength={128} required aria-describedby={register ? 'password-hint' : undefined} /></label>
        {register && <small id="password-hint">Use at least 12 characters.</small>}
        <button className="primary" disabled={busy}>{busy ? 'Please wait…' : register ? 'Register' : 'Sign in'}</button>
      </form>
      <button className="text-button switch" disabled={busy} onClick={() => { setRegister(!register); setError(''); }}>
        {register ? 'Back to sign in' : 'Create account'}
      </button>
    </section>
  </main>;
}
