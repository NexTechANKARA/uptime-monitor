import { useState } from 'react';
import api, { errorMessage } from '../api/client';

const EMPTY = { name: '', url: '', intervalMinutes: 1 };

export default function MonitorForm({ onCreated }) {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const onChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setError('');
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const { data } = await api.post('/monitors', { ...form, intervalMinutes: Number(form.intervalMinutes) });
      onCreated(data);
      setForm(EMPTY);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="card row">
      <input name="name" placeholder="Name (e.g. My API)" required value={form.name} onChange={onChange} />
      <input name="url" type="url" placeholder="https://example.com" required value={form.url} onChange={onChange} />
      <select name="intervalMinutes" value={form.intervalMinutes} onChange={onChange}>
        {[1, 5, 10, 30, 60].map((n) => <option key={n} value={n}>every {n} min</option>)}
      </select>
      <button disabled={saving}>{saving ? 'Adding…' : 'Add monitor'}</button>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
