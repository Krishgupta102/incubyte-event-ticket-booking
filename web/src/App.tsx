import { useCallback, useEffect, useState } from 'react';
import { AdminDialog, type AdminAction } from './Admin';
import { Auth } from './Auth';
import { EventCard, Filters } from './Discovery';
import { ApiError, api, errorMessage, formatDate, formatPrice, type Booking, type Session, type TicketEvent } from './api';

const storageKey = 'outpost-session';

function readSession(): Session | null {
  try {
    const session = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
    return typeof session?.token === 'string' && typeof session?.user?.email === 'string'
      && ['USER', 'ADMIN'].includes(session.user.role) ? session : null;
  } catch { return null; }
}

export default function App() {
  const [session, setSession] = useState(readSession);
  const [expired, setExpired] = useState(false);
  const endSession = useCallback((expired = false) => {
    sessionStorage.removeItem(storageKey);
    setSession(null);
    setExpired(expired);
  }, []);

  return <>
    <a href="#main" className="skip">Skip to main content</a>
    {!session ? <>
      {expired && <p role="status" className="container notice">Your session expired. Sign in to continue.</p>}
      <div id="main" tabIndex={-1}><Auth onLogin={value => {
        sessionStorage.setItem(storageKey, JSON.stringify(value));
        setSession(value);
        setExpired(false);
      }} /></div>
    </> : <Workspace key={session.token} session={session} endSession={endSession} />}
  </>;
}

function Workspace({ session, endSession }: { session: Session; endSession: (expired?: boolean) => void }) {
  const [view, setView] = useState<'events' | 'bookings'>('events');
  const [query, setQuery] = useState('');
  const [events, setEvents] = useState<TicketEvent[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [action, setAction] = useState<AdminAction>();
  const [now, setNow] = useState(Date.now);
  const isAdmin = session.user.role === 'ADMIN';

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const options = { token: session.token, signal: controller.signal };
    setLoading(true);
    setLoadError('');
    const request = view === 'events'
      ? api<TicketEvent[]>(query ? '/events/search?' + query : '/events', options).then(result => {
        if (!controller.signal.aborted) setEvents(result);
      })
      : api<Booking[]>('/bookings/me', options).then(result => {
        if (!controller.signal.aborted) setBookings(result);
      });
    request.catch(error => {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) endSession(true);
      else setLoadError(errorMessage(error));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, view, revision, session.token, endSession]);

  async function mutate(path: string, method: string, data: object | undefined, message: string) {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api(path, { token: session.token, method, data });
      setSuccess(message);
      setRevision(value => value + 1);
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) endSession(true);
      else setError(errorMessage(error));
      if (!action) setRevision(value => value + 1);
      return false;
    } finally {
      setBusy(false);
    }
  }

  function submitAdmin(action: AdminAction, data: object) {
    if (action.kind === 'create') return mutate('/events', 'POST', data, 'Event created.');
    const path = '/events/' + action.event.id;
    if (action.kind === 'edit') return mutate(path, 'PUT', data, 'Event updated.');
    if (action.kind === 'delete') return mutate(path, 'DELETE', undefined, 'Event deleted.');
    return mutate(path + '/add-seats', 'POST', data, 'Seats added.');
  }

  function switchView(next: typeof view) {
    setError('');
    setSuccess('');
    if (next !== view) {
      setLoading(true);
      setView(next);
    }
  }

  function open(dialog: AdminAction) {
    setError('');
    setSuccess('');
    setAction(dialog);
  }

  return <>
    <header className="site-header">
      <div className="container header-inner">
        <div className="brand"><span className="brand-icon" aria-hidden="true">✦</span> Outpost Tickets</div>
        <nav aria-label="Main navigation" className="navigation">
          <button aria-current={view === 'events' ? 'page' : undefined} onClick={() => switchView('events')}>Explore</button>
          <button aria-current={view === 'bookings' ? 'page' : undefined} onClick={() => switchView('bookings')}>My bookings</button>
        </nav>
        <button className="sign-out" onClick={() => endSession()} disabled={busy}>Sign out</button>
      </div>
    </header>
    <main id="main" tabIndex={-1} className="container workspace">
      {view === 'events' ? <>
        <section className="hero">
          <div className="hero-art" aria-hidden="true" />
          <div className="hero-copy">
            <p className="eyebrow">Explore events</p>
            <h1>Make a night of it.</h1>
            <p>Find your next live event and save a seat.</p>
          </div>
        </section>
        <Filters onApply={value => { setQuery(value); setRevision(revision => revision + 1); }} />
      </> : <div className="bookings-heading">
        <p className="eyebrow">Your tickets</p><h1>My bookings</h1>
      </div>}
      <div className="section-heading">
        {view === 'events' && <h2>Upcoming events</h2>}
        {view === 'events' && isAdmin && <button className="primary" onClick={() => open({ kind: 'create' })}>Create event</button>}
      </div>
      {success && <p className="notice success" role="status">{success}</p>}
      {!action && error && <p className="notice error" role="alert">{error}</p>}
      {loadError && <div className="notice error"><p role="alert">{loadError}</p>
        <button className="text-button" onClick={() => setRevision(value => value + 1)}>Retry</button></div>}
      {loading && <p className="notice" role="status">{view === 'events' ? 'Loading events…' : 'Loading bookings…'}</p>}
      {!loadError && (view === 'events' ? <>
        {!loading && !events.length && <p className="notice">No upcoming events match these filters.</p>}
        <div className="event-grid">{events.map(event => <EventCard key={event.id} event={event} now={now} busy={busy}
          onBook={tickets => mutate('/events/' + event.id + '/book', 'POST', { tickets }, 'Booking confirmed.')}
          onEdit={isAdmin ? () => open({ kind: 'edit', event }) : undefined}
          onDelete={isAdmin ? () => open({ kind: 'delete', event }) : undefined}
          onSeats={isAdmin ? () => open({ kind: 'seats', event }) : undefined} />)}</div>
      </> : <>
        {!loading && !bookings.length && <p className="notice">You haven’t booked any tickets yet.</p>}
        <div className="booking-list">{bookings.map(booking => {
          const { event } = booking;
          const confirmed = booking.status === 'CONFIRMED';
          const eligible = confirmed && new Date(event.startsAt).getTime() > now;
          return <article className="panel booking" key={booking.id}>
            <div>
              <p className="booking-date"><time dateTime={event.startsAt}>{formatDate(event.startsAt)}</time></p>
              <h2>{event.name}</h2>
              <p>{event.venue} · {event.category}{event.deletedAt && ' · Removed from discovery'}</p>
            </div>
            <div>
              <span className={'status ' + (confirmed ? 'confirmed' : '')}>{confirmed ? 'Confirmed' : 'Cancelled'}</span>
              <p>{booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'} · <strong>{formatPrice(booking.total)}</strong></p>
            </div>
            {eligible && <button className="secondary" disabled={busy}
              onClick={() => void mutate('/bookings/' + booking.id + '/cancel', 'POST', undefined, 'Booking cancelled.')}>
              Cancel booking
            </button>}
          </article>;
        })}</div>
      </>)}
    </main>
    {action && <AdminDialog action={action} busy={busy} error={error} onSubmit={submitAdmin}
      onClose={() => { setAction(undefined); setError(''); }} />}
  </>;
}
