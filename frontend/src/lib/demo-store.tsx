import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { toast } from 'sonner';
import { makeDemoData, uid, type DemoData } from './catalogue';

const API_URL = import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? 'http://localhost:4000' : '');
const TOKEN_KEY = 'saraswati-admin-token';

interface Store {
  data: DemoData;
  update: (change: (data: DemoData) => DemoData, message: string) => void;
  reset: () => void;
  loggedIn: boolean;
  login: (token?: string) => void;
  logout: () => void;
  apiUrl: string;
}

const Context = createContext<Store | null>(null);

async function syncDiffToBackend(oldData: DemoData, nextData: DemoData, token: string) {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  try {
    // Sync products
    for (const p of nextData.products) {
      const prev = oldData.products.find((x) => x.id === p.id);
      if (!prev || JSON.stringify(prev) !== JSON.stringify(p)) {
        const newHistory = nextData.history.filter(
          (h) => !oldData.history.some((oh) => oh.id === h.id)
        );
        await fetch(`${API_URL}/api/admin/products/${encodeURIComponent(p.id)}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ ...p, priceHistory: newHistory }),
        });
      }
    }
    for (const oldP of oldData.products) {
      if (!nextData.products.some((p) => p.id === oldP.id)) {
        await fetch(`${API_URL}/api/admin/products/${encodeURIComponent(oldP.id)}`, {
          method: 'DELETE',
          headers,
        });
      }
    }

    // Sync brands
    for (const b of nextData.brands) {
      const prev = oldData.brands.find((x) => x.id === b.id);
      if (!prev || JSON.stringify(prev) !== JSON.stringify(b)) {
        await fetch(`${API_URL}/api/admin/brands/${encodeURIComponent(b.id)}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(b),
        });
      }
    }
    for (const oldB of oldData.brands) {
      if (!nextData.brands.some((b) => b.id === oldB.id)) {
        await fetch(`${API_URL}/api/admin/brands/${encodeURIComponent(oldB.id)}`, {
          method: 'DELETE',
          headers,
        });
      }
    }

    // Sync categories
    for (const c of nextData.categories) {
      const prev = oldData.categories.find((x) => x.id === c.id);
      if (!prev || JSON.stringify(prev) !== JSON.stringify(c)) {
        await fetch(`${API_URL}/api/admin/categories/${encodeURIComponent(c.id)}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(c),
        });
      }
    }
    for (const oldC of oldData.categories) {
      if (!nextData.categories.some((c) => c.id === oldC.id)) {
        await fetch(`${API_URL}/api/admin/categories/${encodeURIComponent(oldC.id)}`, {
          method: 'DELETE',
          headers,
        });
      }
    }

    // Sync price types
    for (const pt of nextData.priceTypes) {
      const prev = oldData.priceTypes.find((x) => x.id === pt.id);
      if (!prev || JSON.stringify(prev) !== JSON.stringify(pt)) {
        await fetch(`${API_URL}/api/admin/price-types/${encodeURIComponent(pt.id)}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(pt),
        });
      }
    }
    for (const oldPt of oldData.priceTypes) {
      if (!nextData.priceTypes.some((pt) => pt.id === oldPt.id)) {
        await fetch(`${API_URL}/api/admin/price-types/${encodeURIComponent(oldPt.id)}`, {
          method: 'DELETE',
          headers,
        });
      }
    }

    // Sync settings
    if (JSON.stringify(oldData.settings) !== JSON.stringify(nextData.settings)) {
      await fetch(`${API_URL}/api/admin/settings`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(nextData.settings),
      });
    }
  } catch (err) {
    console.error('Backend sync failed:', err);
    toast.error('Saved locally, but failed to sync to backend.');
  }
}

export function DemoProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState(makeDemoData);
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    const token = sessionStorage.getItem(TOKEN_KEY);
    const hasSession = Boolean(token) || sessionStorage.getItem('saraswati-demo-session') === 'yes';
    setLoggedIn(hasSession);

    async function load() {
      try {
        if (token) {
          const res = await fetch(`${API_URL}/api/admin/bootstrap`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) {
            const json = await res.json();
            setData((prev) => ({
              ...prev,
              ...json,
              settings: json.settings || prev.settings,
            }));
            return;
          }
        }
        const pubRes = await fetch(`${API_URL}/api/public/catalogue`);
        if (pubRes.ok) {
          const json = await pubRes.json();
          setData((prev) => ({
            ...prev,
            ...json,
            settings: json.settings || prev.settings,
          }));
        }
      } catch {
        // Fallback to local demo data if backend is offline
      }
    }

    load();
  }, [loggedIn]);

  function update(change: (data: DemoData) => DemoData, message: string) {
    const token = sessionStorage.getItem(TOKEN_KEY);
    setData((old) => {
      const next = change(old);
      if (token) {
        void syncDiffToBackend(old, next, token);
      }
      return {
        ...next,
        activity: [{ id: uid(), message, date: new Date().toISOString() }, ...next.activity].slice(0, 30),
      };
    });
    toast.success(message);
  }

  return (
    <Context.Provider
      value={{
        data,
        update,
        loggedIn,
        apiUrl: API_URL,
        login: (token?: string) => {
          if (token) sessionStorage.setItem(TOKEN_KEY, token);
          sessionStorage.setItem('saraswati-demo-session', 'yes');
          setLoggedIn(true);
        },
        logout: () => {
          sessionStorage.removeItem(TOKEN_KEY);
          sessionStorage.removeItem('saraswati-demo-session');
          setLoggedIn(false);
        },
        reset: () => {
          setData(makeDemoData());
          toast.success('Demo data reset');
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function useDemo() {
  const store = useContext(Context);
  if (!store) throw new Error('DemoProvider is required');
  return store;
}

export function pageHead(
  title: string,
  description = 'Explore hardware, tools, adhesives and building materials at Saraswati Agency.'
) {
  return {
    meta: [
      { title: `${title} | Saraswati Agency` },
      { name: 'description', content: description },
      { property: 'og:title', content: `${title} | Saraswati Agency` },
      { property: 'og:description', content: description },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  };
}
