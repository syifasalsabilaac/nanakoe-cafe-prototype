import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { Button, Field, Notice } from '../components/ui';
import { ChatPanel } from '../components/ChatWidget';

const safeNext = (n, fb = '/') => (n && /^\/(?!\/)/.test(n) ? n : fb);

export function Login({ admin = false }) {
  const { setUser, user, toast } = useApp();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (user && user.role === 'admin') return <Navigate to="/pengelola" replace />;
  if (user && !admin) return <Navigate to={safeNext(params.get('next'))} replace />;

  async function submit(e) {
    e.preventDefault(); setErr('');
    if (!f.email || !f.password) { setErr('Email dan password wajib diisi.'); return; }
    setBusy(true);
    try {
      const u = await api.post('/auth/login', f);
      if (admin && u.role !== 'admin') { await api.post('/auth/logout'); setErr('Akun ini bukan akun pengelola.'); return; }
      setUser(u);
      toast(`Halo, ${u.name}!`);
      nav(u.role === 'admin' ? '/pengelola' : safeNext(params.get('next')), { replace: true });
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  }

  return (
    <div className={admin ? 'grid min-h-screen place-items-center bg-blush-100 p-4' : 'mx-auto max-w-md py-6'}>
      <form onSubmit={submit} noValidate className="card flex w-full max-w-md flex-col gap-4 p-6">
        {admin && <span className="mx-auto grid size-16 place-items-center rounded-full border-2 border-pri bg-blush-100 font-display text-3xl text-pink">N</span>}
        <div className={admin ? 'text-center' : ''}><h1 className="h2">{admin ? 'Dashboard Pengelola' : 'Masuk'}</h1><p className="text-sm text-muted">{admin ? 'Khusus staf NANAKOE Cafe & Pastry' : 'Masuk untuk memesan dan melihat riwayat pesanan.'}</p></div>
        {err && <Notice tone="error">{err}</Notice>}
        <Field label="Email"><input className="input" type="email" autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} maxLength={120} /></Field>
        <Field label="Password"><input className="input" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} maxLength={72} /></Field>
        <Button className="btn-primary min-h-12" loading={busy}>{busy ? 'Memeriksa…' : 'Masuk'}</Button>
        {admin ? <Link to="/" className="text-center text-sm text-pri">← Ke website pelanggan</Link>
          : <p className="text-center text-sm">Belum punya akun? <Link className="font-semibold text-pri" to={`/daftar?next=${encodeURIComponent(safeNext(params.get('next')))}`}>Daftar</Link></p>}
      </form>
    </div>
  );
}

export function Register() {
  const { setUser, user, toast } = useApp();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', password2: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={safeNext(params.get('next'))} replace />;
  const set = (k) => (e) => { const v = e.target.value; setF((x) => ({ ...x, [k]: v })); setErrors((x) => (x[k] ? { ...x, [k]: undefined } : x)); };

  async function submit(e) {
    e.preventDefault();
    const er = {};
    if (f.name.trim().length < 2) er.name = 'Nama minimal 2 karakter.';
    if (!/^\S+@\S+\.\S+$/.test(f.email)) er.email = 'Format email tidak valid.';
    if (!/^[0-9+\s-]{9,20}$/.test(f.phone)) er.phone = 'Nomor WhatsApp tidak valid.';
    if (f.password.length < 8) er.password = 'Password minimal 8 karakter.';
    if (f.password !== f.password2) er.password2 = 'Konfirmasi password tidak sama.';
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const { password2, ...body } = f; // eslint-disable-line no-unused-vars
      const u = await api.post('/auth/register', body);
      setUser(u); toast('Registrasi berhasil. Selamat datang di NANAKOE!');
      nav(safeNext(params.get('next')), { replace: true });
    } catch (ex) { setErrors({ ...ex.details, _: ex.message }); } finally { setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-md py-6">
      <form onSubmit={submit} noValidate className="card flex flex-col gap-4 p-6">
        <div><h1 className="h2">Daftar Akun</h1><p className="text-sm text-muted">Data ini dipakai untuk mengisi form pesanan otomatis.</p></div>
        {errors._ && <Notice tone="error">{errors._}</Notice>}
        <Field label="Nama lengkap" error={errors.name}><input className="input" value={f.name} onChange={set('name')} autoComplete="name" maxLength={60} /></Field>
        <Field label="Email" error={errors.email}><input className="input" type="email" value={f.email} onChange={set('email')} autoComplete="email" maxLength={120} /></Field>
        <Field label="Nomor WhatsApp" error={errors.phone}><input className="input" value={f.phone} onChange={set('phone')} inputMode="tel" placeholder="0812 3456 7890" maxLength={20} /></Field>
        <Field label="Password (minimal 8 karakter)" error={errors.password}><input className="input" type="password" value={f.password} onChange={set('password')} autoComplete="new-password" maxLength={72} /></Field>
        <Field label="Ulangi password" error={errors.password2}><input className="input" type="password" value={f.password2} onChange={set('password2')} autoComplete="new-password" maxLength={72} /></Field>
        <Button className="btn-primary min-h-12" loading={busy}>Daftar</Button>
        <p className="text-center text-sm">Sudah punya akun? <Link className="font-semibold text-pri" to={`/masuk?next=${encodeURIComponent(safeNext(params.get('next')))}`}>Masuk</Link></p>
      </form>
    </div>
  );
}

export function Assistant() {
  return (
    <div className="mx-auto max-w-3xl">
      <div className="card overflow-hidden">
        <header className="flex items-center gap-3 border-b border-line px-4 py-3.5">
          <span className="grid size-10 place-items-center rounded-full bg-pri-50 text-pri"><Sparkles className="size-5" /></span>
          <div><strong>Asisten NANAKOE</strong><div className="text-xs text-muted">Tanya menu, harga, rekomendasi, jam buka, atau delivery</div></div>
        </header>
        <ChatPanel />
      </div>
    </div>
  );
}

export function NotFound() {
  return <div className="card mx-auto my-10 flex max-w-md flex-col items-center gap-3 p-8 text-center"><h1 className="h2">Halaman tidak ditemukan</h1><p className="text-muted">Halaman yang kamu cari tidak ada.</p><Link className="btn-primary" to="/">Kembali ke menu</Link></div>;
}
