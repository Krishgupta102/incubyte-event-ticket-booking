import { useId, useState, type FormEvent } from 'react';
import { formatDate, formatPrice, type TicketEvent } from './api';

const fields = [
  ['name', 'Event name', 'search'], ['venue', 'Venue', 'search'], ['category', 'Category', 'search'],
  ['from', 'From date (UTC)', 'date'], ['to', 'To date (UTC)', 'date'],
  ['minPrice', 'Min price', 'number'], ['maxPrice', 'Max price', 'number'],
];

export function Filters({ onApply }: { onApply: (query: string) => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      const text = String(value).trim();
      if (!text) continue;
      const suffix = key === 'from' ? 'T00:00:00.000Z' : key === 'to' ? 'T23:59:59.999Z' : '';
      params.set(key, text + suffix);
    }
    onApply(params.toString());
  }

  return <form className="filters panel" onSubmit={submit} onReset={() => onApply('')}>
    <h2>Filter events</h2>
    <div className="filter-grid">
      {fields.map(([name, label, type]) => <label key={name}>{label}
        <input name={name} type={type} min={type === 'number' ? 0 : undefined}
          step={type === 'number' ? '0.01' : undefined} />
      </label>)}
    </div>
    <div className="actions">
      <button className="primary">Apply filters</button>
      <button type="reset" className="text-button">Clear filters</button>
    </div>
  </form>;
}

const tones: Record<string, string> = { music: 'pink', conference: 'lime', theatre: 'blue', sports: 'amber' };

export function EventCard({ event, now, busy, onBook, onEdit, onDelete, onSeats }: {
  event: TicketEvent; now: number; busy: boolean;
  onBook: (quantity: number) => Promise<boolean>;
  onEdit?: () => void; onDelete?: () => void; onSeats?: () => void;
}) {
  const id = useId();
  const [choosing, setChoosing] = useState(false);
  const [count, setCount] = useState('1');
  const [custom, setCustom] = useState(11);
  const started = new Date(event.startsAt).getTime() <= now;
  const blocked = started || event.availableSeats === 0;
  const quantity = count === 'more' ? custom : Number(count);
  const valid = Number.isInteger(quantity) && quantity >= 1 && quantity <= event.availableSeats;

  async function book(form: FormEvent<HTMLFormElement>) {
    form.preventDefault();
    if (valid && !blocked && await onBook(quantity)) {
      setChoosing(false);
      setCount('1');
    }
  }

  return <article className="event-card" aria-labelledby={id}>
    <div className={'event-art ' + (tones[event.category.toLowerCase()] ?? 'amber')}>
      <span className="category">{event.category}</span>
      <span className="card-mark" aria-hidden="true" />
    </div>
    <div className="event-content">
      <time dateTime={event.startsAt}>{formatDate(event.startsAt)}</time>
      <h3 id={id}>{event.name}</h3>
      <p className="venue">{event.venue}</p>
      <div className="event-meta">
        <strong>{formatPrice(event.price)}</strong>
        <span>{event.availableSeats} {event.availableSeats === 1 ? 'seat' : 'seats'} available</span>
      </div>
      {choosing && !blocked ? <form className="ticket-form" onSubmit={book}>
        <label>Tickets<select autoFocus value={count} onChange={e => setCount(e.target.value)}>
          {Array.from({ length: Math.min(10, event.availableSeats) }, (_, index) => (
            <option key={index + 1}>{index + 1}</option>
          ))}
          {event.availableSeats > 10 && <option value="more">More than 10</option>}
        </select></label>
        {count === 'more' && <label>Ticket quantity<input type="number" min={11} max={event.availableSeats}
          value={custom || ''} onChange={e => setCustom(e.target.valueAsNumber)} required /></label>}
        <div className="actions">
          <button className="primary" disabled={busy || !valid}>Confirm booking</button>
          <button type="button" className="text-button" disabled={busy} onClick={() => setChoosing(false)}>Back</button>
        </div>
      </form> : <button className="primary book" disabled={busy || blocked} onClick={() => { setCount('1'); setChoosing(true); }}>
        {started ? 'Event started' : blocked ? 'Sold out' : 'Book'}
      </button>}
      {onEdit && <div className="admin-actions actions">
        <button className="text-button" disabled={busy} onClick={onEdit}>Edit</button>
        <button className="text-button" disabled={busy} onClick={onSeats}>Add seats</button>
        <button className="text-button danger" disabled={busy} onClick={onDelete}>Delete</button>
      </div>}
    </div>
  </article>;
}
