// ============================================================
//  SORPRESA DE ANIVERSARIO 💍
//  Siempre se ve el botón 🎁, pero solo se puede abrir cuando el administrador (tú) la abre.
//  El texto de la sorpresa NO está aquí: está en sorpresa.json, en el servidor.
// ============================================================
(function () {
  const CLAVE = 'aniversario-2026-visto';
  const H = { 'Content-Type': 'application/json', 'X-Requested-With': 'album' };
  let C = null, estado = { abierta: false, admin: false };
  let btn, ctrl, aviso, avT, dlg, pasos = [], paso = 0, fotos = [], timer = null, lluvia = null;

  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const visto = () => { try { return localStorage.getItem(CLAVE) === '1'; } catch (e) { return false; } };

  function lluviaCorazones() {
    clearInterval(lluvia);
    lluvia = setInterval(() => {
      const h = el('span', 'av-cae', ['💜', '💖', '💕', '🌹', '✨'][Math.random() * 5 | 0]);
      h.style.left = Math.random() * 100 + '%';
      h.style.fontSize = (14 + Math.random() * 20) + 'px';
      h.style.animationDuration = (5 + Math.random() * 4) + 's';
      dlg.append(h);
      setTimeout(() => h.remove(), 9500);
    }, 450);
  }

  function construirPasos() {
    const dias = Math.max(0, Math.floor((Date.now() - new Date((C.inicio || '2025-12-24') + 'T00:00:00')) / 864e5));
    pasos = [
      { boton: 'Abrir 💜', render: c => c.append(el('div', 'av-regalo', '🎁'), el('h2', '', 'Tengo algo para ti, mi amor')) },
      { boton: 'Siguiente ›', render: c => {
          const d = el('div', 'av-dias'); d.append(el('b', '', String(dias)), document.createTextNode(' días a tu lado'));
          c.append(el('div', 'av-anillo', '💍'), el('h2', 'av-grande', '¡1 año juntos!'), el('p', '', C.titulo || ''), d);
        } },
      { boton: 'Siguiente ›', render: c => { c.append(el('h2', '', 'Para ti 💌')); (C.carta || []).forEach(t => c.append(el('p', 'av-carta', t))); } },
      { boton: 'Siguiente ›', render: c => {
          c.append(el('h2', '', 'Lo que preparé para ti 🎀'));
          (C.sorpresas || []).forEach((s, k) => {
            const it = el('div', 'av-item'); it.style.animationDelay = (k * 0.7) + 's';
            const txt = el('div'); txt.append(el('b', '', s.t), el('small', '', s.d));
            it.append(el('span', 'av-e', s.e), txt); c.append(it);
          });
        } }
    ];
    if (fotos.length) pasos.push({ boton: 'Siguiente ›', render: c => {
      c.append(el('h2', '', 'Nuestros recuerdos 🌷'));
      const marco = el('div', 'av-marco'), img = el('img'), cap = el('p', 'av-cap');
      marco.append(img); c.append(marco, cap);
      let k = 0;
      const poner = () => { const f = fotos[k++ % fotos.length]; img.src = '/uploads/' + f.archivo; cap.textContent = f.descripcion || ''; };
      poner(); timer = setInterval(poner, 2800);
    } });
    pasos.push({ boton: 'Entrar a nuestro álbum 💜', render: c => c.append(el('div', 'av-anillo', '💜'), el('h2', 'av-grande', C.final || ''))});
  }

  function mostrar(n) {
    paso = n; clearInterval(timer);
    const caja = dlg.querySelector('.av-caja'); caja.innerHTML = '';
    pasos[n].render(caja);
    dlg.querySelector('.av-sig').textContent = pasos[n].boton;
    dlg.querySelector('.av-puntos').textContent = pasos.map((_, k) => k === n ? '●' : '○').join(' ');
  }

  async function abrir() {
    if (!C) return;
    try { // fotos del álbum (sin videos) para pasar los recuerdos
      const r = await fetch('/api/fotos');
      if (r.ok) fotos = (await r.json()).filter(f => /\.(jpg|png|webp|gif)$/i.test(f.archivo)).sort(() => Math.random() - 0.5).slice(0, 8);
    } catch (e) {}
    construirPasos();
    if (!dlg) {
      dlg = el('dialog', 'aniv');
      const x = el('button', 'av-x', '✕'); x.title = 'Cerrar'; x.onclick = () => dlg.close();
      const pie = el('div', 'av-pie'), sig = el('button', 'av-sig');
      pie.append(el('span', 'av-puntos'), sig);
      sig.onclick = () => { if (paso < pasos.length - 1) mostrar(paso + 1); else dlg.close(); };
      dlg.append(x, el('div', 'av-caja'), pie);
      dlg.addEventListener('close', () => {
        clearInterval(timer); clearInterval(lluvia);
        dlg.querySelectorAll('.av-cae').forEach(h => h.remove());
        try { localStorage.setItem(CLAVE, '1'); } catch (e) {}
      });
      document.body.append(dlg);
    }
    mostrar(0); lluviaCorazones(); dlg.showModal();
  }

  const leer = () => fetch('/api/sorpresa').then(r => { if (!r.ok) throw new Error('sin sesión'); return r.json(); });

  function decir(t) {
    aviso.textContent = t; aviso.hidden = false;
    clearTimeout(avT); avT = setTimeout(() => { aviso.hidden = true; }, 4000);
  }

  function aplicar(s) {
    estado = { abierta: !!s.abierta, admin: !!s.admin };
    C = s.contenido || null;
    btn.classList.toggle('cerrado', !estado.abierta && !estado.admin);
    ctrl.hidden = !estado.admin; // el interruptor solo lo ve (y puede usar) el administrador
    ctrl.textContent = estado.abierta ? '🔓 Sorpresa abierta · toca para cerrarla' : '🔒 Sorpresa cerrada · toca para abrirla';
    // En cuanto el administrador la abre, a la otra persona se le abre sola (una vez)
    if (!estado.admin && estado.abierta && C && !visto() && !(dlg && dlg.open)) abrir();
  }

  function sondear() { if (document.visibilityState === 'visible') leer().then(aplicar).catch(() => {}); }

  leer().then(s => {
    btn = el('button', 'av-flotante', '🎁'); btn.title = 'Nuestro aniversario';
    ctrl = el('button', 'av-control'); ctrl.hidden = true;
    aviso = el('div', 'av-aviso'); aviso.hidden = true;
    btn.onclick = () => {
      if (estado.abierta || estado.admin) { if (C) abrir(); else decir('Falta el archivo sorpresa.json en el servidor.'); }
      else decir('Todavía no es momento, mi amor 💜 Pronto podrás abrirla.');
    };
    ctrl.onclick = async () => {
      ctrl.disabled = true;
      try {
        const r = await fetch('/api/sorpresa', { method: 'PUT', headers: H, body: JSON.stringify({ abierta: !estado.abierta }) });
        if (r.ok) aplicar(await leer());
      } catch (e) {}
      ctrl.disabled = false;
    };
    document.body.append(btn, ctrl, aviso);
    aplicar(s);
    setInterval(sondear, 8000);
    document.addEventListener('visibilitychange', sondear);
  }).catch(() => {});
})();