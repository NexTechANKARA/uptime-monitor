import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../api/client';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register(form.name, form.email, form.password);
      navigate('/');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="card auth">
      <h1>Create account</h1>
      {error && <p className="error">{error}</p>}
      <input name="name" placeholder="Name" required value={form.name} onChange={onChange} />
      <input name="email" type="email" placeholder="Email" required value={form.email} onChange={onChange} />
      <input name="password" type="password" placeholder="Password" required minLength={6} value={form.password} onChange={onChange} />
      <button disabled={loading}>{loading ? 'Creating account…' : 'Create account'}</button>
      <p>Have an account? <Link to="/login">Log in</Link></p>
    </form>
  );
}
