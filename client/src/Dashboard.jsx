import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Leaf, LogOut, Plus, Trash2, X } from 'lucide-react';
import { api } from './api';
import { Brand } from './Auth';
import { addDays, dateFromKey, dateKey, firstTrackerDate, fullDate, lastTrackerDate, weekLabel, weekStart } from './dates';

const daysOfWeek = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function Dashboard({ session, refresh }) {
  const today = new Date();
  const todayKey = dateKey(today);
  const [selected, setSelected] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const start = weekStart(selected);
  const dates = daysOfWeek.map((_, index) => addDays(start, index));
  const selectedKey = dateKey(selected);

  function selectDate(key) {
    if (key >= firstTrackerDate && key <= lastTrackerDate) {
      setSelected(dateFromKey(key));
    }
  }

  function moveWeek(amount) {
    const target = dateKey(addDays(selected, amount));
    selectDate(target < firstTrackerDate ? firstTrackerDate : target > lastTrackerDate ? lastTrackerDate : target);
  }

  async function logout() {
    await mutate('/account/logout', { method: 'POST' }, refresh);
  }

  async function mutate(path, options, onSuccess) {
    setBusy(true);
    setError('');
    try {
      const result = await api(path, { ...options, csrfToken: session.csrfToken });
      await onSuccess(result);
      return true;
    } catch (err) {
      if (err.status === 401) {
        try {
          await refresh();
        } catch (refreshError) {
          setError(refreshError.message);
        }
      } else {
        setError(err.message);
      }
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="container topbar-inner">
          <Brand />
          <div className="account">
            <span title={session.email}>{session.email}</span>
            <button className="secondary" onClick={logout} disabled={busy} aria-label="Sign out"><LogOut size={16} /><span>Sign out</span></button>
          </div>
        </div>
      </header>
      <main className="container dashboard">
        <div className="page-heading">
          <div><div className="eyebrow heading-date"><CalendarDays size={15} />{fullDate.format(selected)}</div><h1>My plan<span className="brand-dot">.</span></h1></div>
        </div>
        <div className="week-nav" aria-label="Week navigation">
          <button className="icon-button" aria-label="Previous week" disabled={busy || dateKey(start) <= firstTrackerDate} onClick={() => moveWeek(-7)}><ChevronLeft size={19} /></button>
          <span aria-live="polite">{weekLabel(start)}</span>
          <button className="icon-button" aria-label="Next week" disabled={busy || dateKey(dates[6]) >= lastTrackerDate} onClick={() => moveWeek(7)}><ChevronRight size={19} /></button>
          <button className="secondary today-button" disabled={busy || selectedKey === todayKey} onClick={() => setSelected(today)}>Today</button>
          <label className="date-picker">
            <span>Jump to date</span>
            <input type="date" value={selectedKey} min={firstTrackerDate} max={lastTrackerDate} disabled={busy}
              onChange={event => selectDate(event.currentTarget.value)} />
          </label>
        </div>
        <Week key={dateKey(start)} {...{ dates, selected, setSelected, busy, error, setError, mutate, refresh }} />
      </main>
    </>
  );
}

function Week({ dates, selected, setSelected, busy, error, setError, mutate, refresh }) {
  const startKey = dateKey(dates[0]);
  const selectedKey = dateKey(selected);
  const [habits, setHabits] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [deleting, setDeleting] = useState(null);
  const addDialog = useRef(null);
  const deleteDialog = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        setLoadError('');
        setHabits(await api(`/habits?from=${startKey}`, { signal: controller.signal }));
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err.status === 401) {
          try {
            await refresh();
          } catch (refreshError) {
            if (!controller.signal.aborted) setLoadError(refreshError.message);
          }
        } else {
          setLoadError(err.message);
        }
      }
    }
    load();
    return () => controller.abort();
  }, [startKey, retry, refresh]);

  const activeHabits = habits?.filter(habit => habit.startDate === selectedKey) ?? [];
  const done = activeHabits.filter(habit => habit.completedDates.includes(selectedKey)).length;
  const percent = activeHabits.length ? Math.round(100 * done / activeHabits.length) : 0;

  async function addItem(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get('title')).trim();
    const isTask = data.get('type') === 'task';
    if (!title) {
      setError('Enter a title.');
      return;
    }
    if (await mutate('/habits', { method: 'POST', body: { title, startDate: selectedKey, isTask } },
      habit => setHabits(current => [...current, habit].sort((a, b) => a.startDate.localeCompare(b.startDate) || a.title.localeCompare(b.title, 'en-GB'))))) {
      form.reset();
      addDialog.current?.close();
    }
  }

  async function removeHabit() {
    if (await mutate(`/habits/${deleting.id}`, { method: 'DELETE' },
      () => setHabits(current => current.filter(habit => habit.id !== deleting.id)))) {
      deleteDialog.current?.close();
    }
  }

  function toggle(habit, day, completed) {
    return mutate(`/habits/${habit.id}/completions/${day}`, { method: 'PUT', body: { completed } },
      () => setHabits(current => current.map(item => item.id !== habit.id ? item : {
        ...item, completedDates: completed ? [...item.completedDates, day] : item.completedDates.filter(date => date !== day),
      })));
  }

  function openDialog(ref) {
    setError('');
    ref.current.showModal();
  }

  function closeDialog(ref) {
    ref.current.close();
    setError('');
  }

  return (
    <>
      <div className="week-days" role="group" aria-label="Days of the week">
        {dates.map((date, index) => {
          const key = dateKey(date);
          return <button key={key} className={`day ${key === selectedKey ? 'selected-day' : ''}`}
            onClick={() => setSelected(date)} disabled={busy || key < firstTrackerDate || key > lastTrackerDate}
            aria-pressed={key === selectedKey} aria-label={fullDate.format(date)}>
            <span>{daysOfWeek[index]}</span><b>{date.getDate()}</b>
          </button>;
        })}
      </div>
      <section className="week-card" aria-labelledby="day-title">
        <div className="card-heading">
          <div>
            <h2 id="day-title">{fullDate.format(selected)}</h2>
            {habits && <p className="day-count" aria-live="polite">{done} of {activeHabits.length} completed · {percent}%</p>}
          </div>
          <button className="primary" disabled={busy || !habits} onClick={() => openDialog(addDialog)}><Plus size={19} />Add</button>
        </div>
        {error && <p className="error card-error" role="alert">{error}</p>}
        {loadError && <div className="empty-state"><p className="error" role="alert">{loadError}</p><button className="secondary" onClick={() => setRetry(retry + 1)}>Try again</button></div>}
        {!habits && !loadError && <p className="empty-state" role="status">Loading your plan…</p>}
        {activeHabits.length > 0 && (
          <ul className="day-list">
            {activeHabits.map(habit => {
              const completed = habit.completedDates.includes(selectedKey);
              return <li key={habit.id}>
                <button className={`item-toggle ${completed ? 'item-complete' : ''}`} aria-pressed={completed}
                  aria-label={`Completed: ${habit.title}`} disabled={busy}
                  onClick={() => toggle(habit, selectedKey, !completed)}>
                  <span className={`check-cell ${completed ? 'checked' : ''}`} aria-hidden="true">{completed && <Check size={17} />}</span>
                  <span><strong>{habit.title}</strong><small>{habit.isTask ? 'Task' : 'Habit'}</small></span>
                </button>
                <button className="icon-button delete-button" aria-label={`Delete “${habit.title}”`} disabled={busy}
                  onClick={() => { setDeleting(habit); openDialog(deleteDialog); }}><Trash2 size={16} /></button>
              </li>;
            })}
          </ul>
        )}
        {habits && activeHabits.length === 0 && <div className="empty-state"><span className="empty-icon"><Leaf size={22} /></span><strong>Nothing planned for this day yet</strong></div>}
      </section>

      <dialog ref={addDialog} aria-labelledby="add-title" onCancel={event => { if (busy) event.preventDefault(); }} onClose={() => setError('')}>
        <form onSubmit={addItem}>
          <div className="dialog-head"><h2 id="add-title">Add to plan</h2><button type="button" className="icon-button" aria-label="Close" disabled={busy} onClick={() => closeDialog(addDialog)}><X size={18} /></button></div>
          <p>{fullDate.format(selected)}</p>
          <label>Title <input name="title" required maxLength={80} placeholder="Example: Read 10 pages" autoFocus /></label>
          <label className="type-label">Entry type
            <select name="type" defaultValue="task">
              <option value="task">Task</option>
              <option value="habit">Habit</option>
            </select>
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="dialog-actions"><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Add'}</button></div>
        </form>
      </dialog>
      <dialog ref={deleteDialog} aria-labelledby="delete-title" onCancel={event => { if (busy) event.preventDefault(); }} onClose={() => { setDeleting(null); setError(''); }}>
        <div className="dialog-head"><h2 id="delete-title">Delete this entry?</h2></div>
        <p>“{deleting?.title}” and its completion history will be deleted.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions"><button className="secondary" autoFocus disabled={busy} onClick={() => closeDialog(deleteDialog)}>Cancel</button><button className="danger" disabled={busy} onClick={removeHabit}>{busy ? 'Deleting…' : 'Delete'}</button></div>
      </dialog>
    </>
  );
}
