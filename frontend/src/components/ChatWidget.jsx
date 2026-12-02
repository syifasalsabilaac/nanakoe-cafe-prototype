import { useEffect, useRef, useState } from 'react';
import { Send, Sparkles, X } from 'lucide-react';
import { api } from '../api/client';
import { Spinner } from './ui';

const SID_KEY = 'nanakoe.chat.session';
const SUGGEST = ['Rekomendasi menu pedas', 'Minuman segar non-kopi', 'Makanan di bawah 30 ribu', 'Bisa delivery?'];

/** Percakapan chatbot. Riwayat disimpan di database (via backend), sesi diingat di browser. */
export function ChatPanel({ compact = false }) {
  const [msgs, setMsgs] = useState([{ role: 'assistant', content: 'Halo! Aku Asisten NANAKOE. Mau cari rekomendasi menu atau info cafe?' }]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [sid, setSid] = useState(() => { try { return localStorage.getItem(SID_KEY) || ''; } catch { return ''; } });
  const log = useRef(null);

  useEffect(() => {
    if (!sid) return;
    api.get(`/chat/${sid}`).then((h) => { if (h.length) setMsgs((m) => [m[0], ...h]); }).catch(() => { setSid(''); try { localStorage.removeItem(SID_KEY); } catch { /* */ } });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [msgs, busy]);

  async function send(q) {
    const message = (q ?? text).trim();
    if (!message || busy) return;
    setText('');
    setMsgs((m) => [...m, { role: 'user', content: message }]);
    setBusy(true);
    try {
      const r = await api.post('/chat', { message, session_id: sid || null });
      if (r.session_id !== sid) { setSid(r.session_id); try { localStorage.setItem(SID_KEY, r.session_id); } catch { /* */ } }
      setMsgs((m) => [...m, { role: 'assistant', content: r.answer }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: 'assistant', content: e.message, error: true }]);
    } finally { setBusy(false); }
  }

  return (
    <div className={`flex flex-col ${compact ? 'h-[min(560px,75vh)]' : 'h-[calc(100dvh-210px)] min-h-[460px]'}`}>
      <div ref={log} className="flex flex-1 flex-col gap-2.5 overflow-y-auto bg-bg p-4" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[13.5px] ${m.role === 'user' ? 'self-end rounded-br-sm bg-pri text-white' : `self-start rounded-bl-sm border bg-white ${m.error ? 'border-blush-200 text-rose' : 'border-line'}`}`}>{m.content}</div>
        ))}
        {busy && <div className="flex items-center gap-2 self-start rounded-2xl border border-line bg-white px-3.5 py-2.5 text-[13px] text-muted"><Spinner className="size-4" />Asisten sedang mengetik…</div>}
      </div>
      <div className="scrollbar-none flex gap-2 overflow-x-auto px-4 pt-3">
        {SUGGEST.map((s) => <button key={s} type="button" className="chip shrink-0" onClick={() => send(s)} disabled={busy}>{s}</button>)}
      </div>
      <form className="flex gap-2 p-4" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Tulis pertanyaanmu…" aria-label="Pertanyaan" className="input min-h-11 flex-1 rounded-full" />
        <button className="btn-primary size-11 rounded-full p-0" disabled={busy || !text.trim()} aria-label="Kirim"><Send className="size-4" /></button>
      </form>
      <p className="px-4 pb-3 text-center text-[11px] text-muted">Asisten hanya memberi informasi. Pemesanan dilakukan lewat tombol Tambah di menu.</p>
    </div>
  );
}

export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="fixed bottom-6 right-6 z-30 hidden items-center gap-2.5 rounded-full bg-pri-700 px-5 py-3.5 font-semibold text-white shadow-[var(--shadow-soft)] hover:bg-ink lg:flex" aria-label="Buka Asisten NANAKOE">
        <Sparkles className="size-5" />Tanya Asisten
      </button>
      {open && (
        <div className="slideup fixed bottom-6 right-6 z-50 hidden w-[380px] overflow-hidden rounded-3xl border border-line bg-white shadow-[var(--shadow-soft)] lg:block" role="dialog" aria-label="Asisten NANAKOE">
          <div className="flex items-center gap-3 border-b border-line px-4 py-3">
            <span className="grid size-9 place-items-center rounded-full bg-pri-50 text-pri"><Sparkles className="size-4" /></span>
            <div className="flex-1"><strong className="text-sm">Asisten NANAKOE</strong><div className="text-[11px] text-muted">Tanya menu, harga, rekomendasi</div></div>
            <button onClick={() => setOpen(false)} aria-label="Tutup asisten" className="rounded-full p-1.5 hover:bg-sand"><X className="size-5" /></button>
          </div>
          <ChatPanel compact />
        </div>
      )}
    </>
  );
}
