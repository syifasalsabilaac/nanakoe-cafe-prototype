import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/client';

const AppCtx = createContext(null);
const CART_KEY = 'nanakoe.cart.v1';

function readCart() {
  try { const v = JSON.parse(localStorage.getItem(CART_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
/** Kunci baris keranjang: produk + varian + suhu + add-on (pilihan berbeda = baris berbeda). */
export const lineKey = (l) => [l.product_id, l.variant_id || 0, l.temperature || '', [...(l.addon_ids || [])].sort().join('.')].join('|');

export function AppProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = sedang dicek
  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState(null);
  const [cart, setCart] = useState(readCart);
  const [toasts, setToasts] = useState([]);
  const tid = useRef(0);

  const toast = useCallback((message, type = 'success', opts = {}) => {
    const id = ++tid.current;
    setToasts((t) => [...t, { id, message, type, ...opts }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), opts.duration || 4500);
  }, []);
  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const refreshUser = useCallback(() => api.get('/auth/me').then(setUser).catch(() => setUser(null)), []);
  const loadCatalog = useCallback(() => api.get('/catalog').then((d) => { setCatalog(d); setCatalogError(null); return d; }).catch((e) => { setCatalogError(e.message); }), []);
  useEffect(() => { refreshUser(); loadCatalog(); }, [refreshUser, loadCatalog]);
  useEffect(() => { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch { /* mode privat */ } }, [cart]);

  const addToCart = useCallback((line) => setCart((c) => {
    const k = lineKey(line);
    const i = c.findIndex((x) => lineKey(x) === k);
    if (i >= 0) { const n = [...c]; n[i] = { ...n[i], qty: Math.min(50, n[i].qty + line.qty) }; return n; }
    return [...c, line];
  }), []);
  const setQty = useCallback((key, qty) => setCart((c) => (qty <= 0 ? c.filter((x) => lineKey(x) !== key) : c.map((x) => (lineKey(x) === key ? { ...x, qty: Math.min(50, qty) } : x)))), []);
  const clearCart = useCallback(() => setCart([]), []);

  /** Gabungkan keranjang dengan data katalog terbaru (harga dihitung ulang di server saat checkout). */
  const cartView = useMemo(() => {
    if (!catalog) return { lines: [], total: 0, count: 0 };
    const lines = cart.map((l) => {
      const p = catalog.products.find((x) => x.id === l.product_id);
      if (!p) return { ...l, key: lineKey(l), missing: true, name: 'Menu tidak tersedia', unit: 0 };
      const addons = (l.addon_ids || []).map((id) => catalog.addons.find((a) => a.id === id)).filter(Boolean);
      const variant = p.variants.find((v) => v.id === l.variant_id);
      const unit = p.price + addons.reduce((s, a) => s + a.price, 0);
      return { ...l, key: lineKey(l), product: p, addons, variant, unit, subtotal: unit * l.qty, unavailable: !p.is_available || addons.some((a) => !a.is_available) };
    });
    return { lines, total: lines.reduce((s, l) => s + (l.subtotal || 0), 0), count: lines.reduce((s, l) => s + l.qty, 0) };
  }, [cart, catalog]);

  const logout = useCallback(async () => { await api.post('/auth/logout').catch(() => {}); setUser(null); }, []);

  const value = { user, setUser, refreshUser, logout, catalog, catalogError, loadCatalog, cart, cartView, addToCart, setQty, clearCart, toast, toasts, dismiss };
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export const useApp = () => useContext(AppCtx);
