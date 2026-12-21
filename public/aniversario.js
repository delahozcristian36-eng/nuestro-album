// ============================================================
//  SORPRESA DE ANIVERSARIO 💍  (se abre sola el 24 y 25 de diciembre)
//  Para probarla antes: abre  tu-sitio/?aniversario=1
// ============================================================
(function () {
  // ----------- EDITA AQUÍ LO QUE QUIERES QUE LEA -----------
  const ANIV = {
    desde: '2026-12-24',   // día en que empieza a salir sola
    hasta: '2026-12-25',   // último día en que sale sola (después queda el botón 🎁)
    inicio: '2025-12-24',  // fecha en que empezaron (para contar los días)
    titulo: '¡Feliz primer aniversario!',
    carta: [
      'Hace un año empezó la historia más bonita de mi vida, y hoy quiero darte las gracias por cada día a tu lado.',
      'Gracias por tu cariño, por tu paciencia y por hacerme tan feliz. Contigo todo es más bonito.',
      'Preparé esto con todo mi amor para celebrar nuestro primer año. Es solo el comienzo de todo lo que quiero vivir contigo.'
    ],
    // ✏️ CAMBIA ESTAS por lo que de verdad le vas a hacer / regalar (pon las que quieras)
    sorpresas: [
      { e: '🌹', t: 'Un detalle hecho con mucho cariño', d: 'Algo pensado solo para ti.' },
      { e: '💞', t: 'Tiempo solo para nosotros', d: 'Un momento para los dos, sin prisa.' },
      { e: '📸', t: 'Un recuerdo para guardar', d: 'Para que este día no se nos olvide nunca.' },
      { e: '✨', t: 'Y una sorpresa más', d: 'Todavía no te la cuento.' }
    ],
    final: 'Te amo hoy, mañana y siempre. 💜'
  };
  // ---------------------------------------------------------

  const CLAVE = 'aniversario-2026-visto';
  let dlg, pasos = [], paso = 0, fotos = [], timer = null, lluvia = null;
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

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
    const dias = Math.max(0, Math.floor((Date.now() - new Date(ANIV.inicio + 'T00:00:00')) / 864e5));
    pasos = [
      { boton: 'Abrir 💜', render: c => c.append(el('div', 'av-regalo', '🎁'), el('h2', '', 'Tengo algo para ti, mi amor')) },
      { boton: 'Siguiente ›', render: c => {
          const d = el('div', 'av-dias'); d.append(el('b', '', String(dias)), document.createTextNode(' días a tu lado'));
          c.append(el('div', 'av-anillo', '💍'), el('h2', 'av-grande', '¡1 año juntos!'), el('p', '', ANIV.titulo), d);
        } },
      { boton: 'Siguiente ›', render: c => { c.append(el('h2', '', 'Para ti 💌')); ANIV.carta.forEach(t => c.append(el('p', 'av-carta', t))); } },
      { boton: 'Siguiente ›', render: c => {
          c.append(el('h2', '', 'Lo que preparé para ti 🎀'));
          ANIV.sorpresas.forEach((s, k) => {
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
    pasos.push({ boton: 'Entrar a nuestro álbum 💜', render: c => c.append(el('div', 'av-anillo', '💜'), el('h2', 'av-grande', ANIV.final)) });
  }

  function mostrar(n) {
    paso = n; clearInterval(timer);
    const caja = dlg.querySelector('.av-caja'); caja.innerHTML = '';
    pasos[n].render(caja);
    dlg.querySelector('.av-sig').textContent = pasos[n].boton;
    dlg.querySelector('.av-puntos').textContent = pasos.map((_, k) => k === n ? '●' : '○').join(' ');
  }

  async function abrir() {
    try { // las fotos del álbum (sin videos) para pasar los recuerdos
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

  function botonFlotante() {
    const b = el('button', 'av-flotante', '🎁'); b.title = 'Nuestro aniversario'; b.onclick = abrir;
    document.body.append(b);
  }

  fetch('/api/yo').then(r => { if (!r.ok) throw 0; return r.json(); }).then(() => {
    const hoy = new Date();
    const desde = new Date(ANIV.desde + 'T00:00:00'), hasta = new Date(ANIV.hasta + 'T23:59:59');
    const forzar = /[?&]aniversario/.test(location.search);
    let visto = false; try { visto = localStorage.getItem(CLAVE) === '1'; } catch (e) {}
    if (hoy >= desde || forzar) botonFlotante();
    if (forzar || (hoy >= desde && hoy <= hasta && !visto)) abrir();
  }).catch(() => {});
})();