import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import MonitorForm from '../components/MonitorForm';
import StatusBadge from '../components/StatusBadge';

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [monitors, setMonitors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/monitors');
      setMonitors(data);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 30000); // refresh statuses every 30 s
    return () => clearInterval(timer);      // stop when leaving the page
  }, [load]);

  const togglePause = async (m) => {
    try {
      const { data } = await api.patch(`/monitors/${m._id}`, { isActive: !m.isActive });
      setMonitors((list) => list.map((x) => (x._id === m._id ? data : x)));
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const remove = async (m) => {
    if (!window.confirm(`Delete "${m.name}" and its history?`)) return;
    try {
      await api.delete(`/monitors/${m._id}`);
      setMonitors((list) => list.filter((x) => x._id !== m._id));
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <main>
      <header className="row">
        <h1>Uptime Monitor</h1>
        <span>{user.name} <button onClick={logout}>Log out</button></span>
      </header>

      <MonitorForm onCreated={(m) => setMonitors((list) => [m, ...list])} />
      {error && <p className="error">{error}</p>}

      {loading ? <p>Loading…</p> : monitors.length === 0 ? (
        <p>No monitors yet. Add your first URL above.</p>
      ) : (
        <table>
          <thead><tr><th>Status</th><th>Name</th><th>URL</th><th>Response</th><th>Last check</th><th></th></tr></thead>
          <tbody>
            {monitors.map((m) => (
              <tr key={m._id}>
                <td><StatusBadge status={m.status} isActive={m.isActive} /></td>
                <td><Link to={`/monitors/${m._id}`}>{m.name}</Link></td>
                <td className="muted">{m.url}</td>
                <td>{m.lastResponseTimeMs != null ? `${m.lastResponseTimeMs} ms` : '–'}</td>
                <td>{m.lastCheckedAt ? new Date(m.lastCheckedAt).toLocaleTimeString() : 'Pending'}</td>
                <td>
                  <button onClick={() => togglePause(m)}>{m.isActive ? 'Pause' : 'Resume'}</button>
                  <button className="danger" onClick={() => remove(m)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
