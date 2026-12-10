import { useEffect, useRef, type FormEvent } from 'react';
import type { TicketEvent } from './api';

export type AdminAction = { kind: 'create' } | { kind: 'edit' | 'delete' | 'seats'; event: TicketEvent };

export function AdminDialog({ action, busy, error, onClose, onSubmit }: {
  action: AdminAction; busy: boolean; error: string; onClose: () => void;
  onSubmit: (action: AdminAction, data: object) => Promise<boolean>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const event = 'event' in action ? action.event : undefined;
  const title = { create: 'Create event', edit: 'Edit event', delete: 'Delete event', seats: 'Add seats' }[action.kind];

  async function submit(form: FormEvent<HTMLFormElement>) {
    form.preventDefault();
    const values = new FormData(form.currentTarget);
    const read = (name: string) => String(values.get(name) ?? '').trim();
    let data = {};
    if (action.kind === 'seats') data = { seats: Number(read('seats')) };
    if (action.kind === 'edit' || action.kind === 'create') {
      data = {
        code: read('code'), name: read('name'), venue: read('venue'), category: read('category'),
        price: read('price'), startsAt: new Date(read('startsAt') + 'Z').toISOString(),
        ...(action.kind === 'create' && { availableSeats: Number(read('availableSeats')) }),
      };
    }
    if (await onSubmit(action, data)) onClose();
  }

  return <dialog ref={dialog} aria-labelledby="admin-title" onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}>
    <h2 id="admin-title">{title}</h2>
    {error && <p className="notice error" role="alert">{error}</p>}
    <form className="form-stack" onSubmit={submit}>
      {(action.kind === 'create' || action.kind === 'edit') && <div className="admin-grid">
        <label>Event code<input name="code" defaultValue={event?.code} maxLength={40} required /></label>
        <label>Event name<input name="name" defaultValue={event?.name} maxLength={120} required /></label>
        <label>Venue<input name="venue" defaultValue={event?.venue} maxLength={120} required /></label>
        <label>Category<input name="category" defaultValue={event?.category} maxLength={120} required /></label>
        <label>Start date and time (UTC)<input name="startsAt" type="datetime-local" step="0.001"
          defaultValue={event?.startsAt.slice(0, 23)} required /></label>
        <label>Ticket price<input name="price" type="number" min="0" max="9999999999.99" step="0.01"
          defaultValue={event?.price} required /></label>
        {action.kind === 'create' && <label>Initial seats<input name="availableSeats" type="number" min="0" max="2147483647" required /></label>}
      </div>}
      {action.kind === 'seats' && <label>Seats to add<input name="seats" type="number" min="1" max="2147483647" required /></label>}
      {action.kind === 'delete' && <p>Delete {event?.name}? The event will disappear from discovery. Existing bookings will stay in their owners’ history.</p>}
      <div className="actions">
        <button className={action.kind === 'delete' ? 'delete-button' : 'primary'} disabled={busy}>
          {action.kind === 'edit' ? 'Save changes' : action.kind === 'delete' ? 'Confirm deletion' : title}
        </button>
        <button className="text-button" type="button" disabled={busy} onClick={onClose}>Close</button>
      </div>
    </form>
  </dialog>;
}
