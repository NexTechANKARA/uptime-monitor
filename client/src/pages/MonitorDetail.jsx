import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import api, { errorMessage } from '../api/client';
import StatusBadge from '../components/StatusBadge';

export default function MonitorDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [stats, setStats] = useState(null);
  const [range, setRange] = useState('24h');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false; // ignore responses that arrive after leaving the page
    const load = async () => {
      try {
        const [detail, s] = await Promise.all([
          api.get(`/monitors/${id}`),
          api.get(`/monitors/${id}/stats`, { params: { range } }),
        ]);
        if (!cancelled) { setData(detail.data); setStats(s.data); setError(''); }
      } catch (err) {
        if (!cancelled) setError(errorMessage(err));
      }
    };
    load();
    const timer = setInterval(load, 30000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [id, range]);

  if (error && !data) return <main><p className="error">{error}</p><Link to="/">Back</Link></main>;
  if (!data) return <main><p>Loading…</p></main>;

  const { monitor, checks, incidents } = data;
  const chartData = [...checks].reverse().map((c) => ({
    time: new Date(c.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    ms: c.isUp ? c.responseTimeMs : null, // gaps in the line = down
  }));

  return (
    <main>
      <Link to="/">← All monitors</Link>
      <h1>{monitor.name} <StatusBadge status={monitor.status} isActive={monitor.isActive} /></h1>
      <p className="muted">{monitor.url} · every {monitor.intervalMinutes} min</p>
      {error && <p className="error">{error}</p>}

      <div className="row">
        <select value={range} onChange={(e) => setRange(e.target.value)}>
          <option value="24h">Last 24 hours</option>
          <option value="7d">Last 7 days</option>
        </select>
        <div className="card">Uptime <strong>{stats.uptimePercent ?? '–'}%</strong></div>
        <div className="card">Avg response <strong>{stats.avgResponseMs ?? '–'} ms</strong></div>
        <div className="card">Checks <strong>{stats.totalChecks}</strong></div>
      </div>

      <h2>Response time (last 50 checks)</h2>
      <ResponsiveContainer width="100%" height={250}>
        <LineChart data={chartData}>
          <XAxis dataKey="time" />
          <YAxis unit=" ms" />
          <Tooltip />
          <Line type="monotone" dataKey="ms" dot={false} />
        </LineChart>
      </ResponsiveContainer>

      <h2>Incidents</h2>
      {incidents.length === 0 ? <p>No incidents.</p> : (
        <table>
          <thead><tr><th>Started</th><th>Resolved</th><th>Reason</th></tr></thead>
          <tbody>
            {incidents.map((i) => (
              <tr key={i._id}>
                <td>{new Date(i.startedAt).toLocaleString()}</td>
                <td>{i.resolvedAt ? new Date(i.resolvedAt).toLocaleString() : <strong>Ongoing</strong>}</td>
                <td>{i.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
