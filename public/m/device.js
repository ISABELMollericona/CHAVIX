'use strict';
/* Identidad del dispositivo (equivalente a la MAC / huella de hardware que usa CHAVIX en el servidor).
   Un navegador o app web NO puede leer la dirección MAC real del teléfono; en su lugar la app genera una vez un
   identificador aleatorio único, lo guarda en dos lugares (localStorage + IndexedDB) y el servidor lo convierte en
   una huella (hash). Si el usuario borra los datos del sitio, el dispositivo debe activarse de nuevo. */
const DEV = (() => {
  const KEY = 'device_id', NOMBRE = 'device_name';
  let id = null;
  const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } } };
  const nuevoId = () => { const b = new Uint8Array(26); crypto.getRandomValues(b); return Array.from(b, x => (x % 36).toString(36)).join(''); };

  const idb = () => new Promise(res => {
    try {
      const rq = indexedDB.open('chavix-dispositivo', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
    } catch { res(null); }
  });
  const idbGet = async () => { const db = await idb(); if (!db) return null; return new Promise(r => { try { const g = db.transaction('kv').objectStore('kv').get(KEY); g.onsuccess = () => r(g.result || null); g.onerror = () => r(null); } catch { r(null); } }); };
  const idbPut = async v => { const db = await idb(); if (!db) return; try { db.transaction('kv', 'readwrite').objectStore('kv').put(v, KEY); } catch { /* ignorar */ } };

  const ready = (async () => {
    id = ls.get(KEY);
    if (!id) id = await idbGet();          // recuperar si solo se limpió localStorage
    if (!id) id = nuevoId();
    ls.set(KEY, id); idbPut(id);
    return id;
  })();

  function plataforma() {
    const ua = navigator.userAgent || '';
    const so = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : (navigator.platform || 'Desconocido');
    const nav = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
    const instalada = (matchMedia('(display-mode: standalone)').matches || navigator.standalone) ? 'app instalada' : 'navegador';
    return `${so} · ${nav} · ${instalada}`;
  }

  return {
    ready,
    id: () => id,
    nombre: () => ls.get(NOMBRE) || plataforma().split(' · ').slice(0, 2).join(' '),
    ponerNombre: n => ls.set(NOMBRE, String(n || '').trim().slice(0, 60)),
    info: () => ({ nombre: ls.get(NOMBRE) || plataforma().split(' · ').slice(0, 2).join(' '), plataforma: plataforma() }),
  };
})();
