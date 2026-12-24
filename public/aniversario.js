// ============================================================
//  SORPRESAS DE ANIVERSARIO 💍  (una por cada aniversario, editables)
//  Cada quien prepara las suyas; solo quien la prepara la edita, la abre o la cierra.
//  Se maneja todo desde el botón 🎁 de la esquina.
// ============================================================
(function () {
  const H = { 'Content-Type': 'application/json', 'X-Requested-With': 'album' };
  const api = (m, u, b) => fetch(u, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined });
  let D = { yo: '', otro: '', mias: [], paraMi: [] };
  let btn, menu, ed, dlg, editando = null, abriendo = false;
  let pasos = [], paso = 0, fotos = [], timer = null, lluvia = null, idActual = null;
  let selFotos = new Set();

  // Mensajes cortos de base (se pueden cambiar en el editor)
  const MENSAJES_BASE = [
    'Eres la mejor parte de mis días.',
    'Contigo aprendí que el amor sí es bonito.',
    'Gracias por quedarte, por cuidarme y por quererme como lo haces.',
    'Si tuviera que elegir de nuevo, te elegiría a ti, siempre.',
    'Tu risa es mi sonido favorito.',
    'No importa el día que sea, a tu lado todo es mejor.',
    'Me haces querer ser mejor cada día.',
    'Eres mi paz, mi alegría y mi lugar favorito.',
    'Cada momento contigo es un recuerdo que quiero guardar.',
    'Te amo más de lo que las palabras alcanzan a decir.',
    'Gracias por ser mi todo.',
    'Feliz aniversario, mi amor. Aquí estoy para ti, hoy y siempre.'
  ];

  // ---- Música de fondo: empieza al tocar "Abrir" (los navegadores no dejan que suene sola) ----
  const musica = new Audio('/api/musica'); musica.loop = true; musica.preload = 'none';
  let musicaOff = false; try { musicaOff = localStorage.getItem('aniv-musica') === '0'; } catch (e) {}
  let btnMusica = null, fade = null;
  musica.onerror = () => { if (btnMusica) btnMusica.hidden = true; };
  function sonar() {
    if (musicaOff) return;
    clearInterval(fade);
    if (musica.paused) { try { musica.currentTime = 0; } catch (e) {} }
    musica.volume = 0.55; musica.play().catch(() => {});
  }
  function callar() { // baja el volumen poco a poco y pausa
    clearInterval(fade);
    fade = setInterval(() => { if (musica.volume > 0.08) musica.volume = Math.max(0, musica.volume - 0.08); else { clearInterval(fade); musica.pause(); } }, 90);
  }
  function pintarMusica() { if (btnMusica) btnMusica.textContent = musicaOff ? '🔇' : '🔊'; }

  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const btnA = (txt, fn, title, cls) => { const b = el('button', cls || 'av-mini', txt); b.type = 'button'; if (title) b.title = title; b.onclick = fn; return b; };
  const visto = id => { try { return localStorage.getItem('aniv-visto-' + id) === '1'; } catch (e) { return false; } };
  const marcar = id => { try { localStorage.setItem('aniv-visto-' + id, '1'); } catch (e) {} };
  const fechaBonita = f => /^\d{4}-\d{2}-\d{2}$/.test(f) ? new Date(f + 'T00:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }) : f;

  // ---------------- La experiencia (lo que ve quien la recibe) ----------------
  function tiempo(inicio) {
    const a = new Date(inicio + 'T00:00:00'), h = new Date();
    let anios = h.getFullYear() - a.getFullYear(), meses = h.getMonth() - a.getMonth(), dias = h.getDate() - a.getDate();
    if (dias < 0) { meses--; dias += new Date(h.getFullYear(), h.getMonth(), 0).getDate(); }
    if (meses < 0) { anios--; meses += 12; }
    return { anios: Math.max(0, anios), meses, dias, total: Math.max(0, Math.floor((h - a) / 864e5)) };
  }
  function lluviaCorazones() {
    clearInterval(lluvia);
    lluvia = setInterval(() => {
      const h = el('span', 'av-cae', ['💜', '💖', '💕', '🌹', '✨'][Math.random() * 5 | 0]);
      h.style.left = Math.random() * 100 + '%';
      h.style.fontSize = (14 + Math.random() * 20) + 'px';
      h.style.animationDuration = (5 + Math.random() * 4) + 's';
      dlg.append(h); setTimeout(() => h.remove(), 9500);
    }, 450);
  }
  function explosion() {
    for (let i = 0; i < 32; i++) {
      const h = el('span', 'av-vuela', ['💜', '💖', '💕', '✨', '🌹'][i % 5]);
      h.style.left = (20 + Math.random() * 60) + '%';
      h.style.fontSize = (18 + Math.random() * 28) + 'px';
      h.style.setProperty('--x', (Math.random() * 300 - 150) + 'px');
      h.style.animationDelay = (Math.random() * 0.5) + 's';
      dlg.append(h); setTimeout(() => h.remove(), 3200);
    }
  }
  function construirPasos(C, N) {
    const t = tiempo(C.inicio || '2025-12-24'), P = [];
    const lista = (titulo, items, icono) => ({ boton: 'Siguiente ›', render: c => {
      c.append(el('h2', '', titulo));
      items.forEach((x, k) => { const it = el('div', 'av-razon', icono + ' ' + x); it.style.animationDelay = (0.3 + k * 0.45) + 's'; c.append(it); });
    } });
    P.push({ boton: 'Abrir 💜', render: c => c.append(el('div', 'av-regalo', '🎁'), el('h2', '', 'Tengo algo para ti, mi amor')) });
    P.push({ boton: 'Siguiente ›', render: c => {
      const d = el('div', 'av-dias'); d.append(el('b', '', String(t.total)), document.createTextNode(' días a tu lado'));
      const sub = el('small', '', [t.anios && t.anios + (t.anios === 1 ? ' año' : ' años'), t.meses && t.meses + (t.meses === 1 ? ' mes' : ' meses'), t.dias + (t.dias === 1 ? ' día' : ' días')].filter(Boolean).join(' · '));
      c.append(el('div', 'av-anillo', '💍'), el('h2', 'av-grande', '¡' + N + (N === 1 ? ' año' : ' años') + ' juntos!'), el('p', '', C.titulo || ''), d, sub);
    } });
    if ((C.carta || []).length) P.push({ boton: 'Siguiente ›', render: c => { c.append(el('h2', '', 'Para ti 💌')); C.carta.forEach(p => c.append(el('p', 'av-carta', p))); } });
    if ((C.razones || []).length) P.push(lista('Lo que más amo de ti 💞', C.razones, '💗'));
    const msgs = (C.mensajes && C.mensajes.length) ? C.mensajes : MENSAJES_BASE;
    P.push({ boton: 'Siguiente ›', render: c => {
      c.append(el('h2', '', 'Mensajes para ti 💬'));
      const cj = el('div', 'av-chat');
      msgs.forEach((m, k) => { const b = el('div', 'av-burbuja', m); b.style.animationDelay = (0.4 + k * 0.9) + 's'; cj.append(b); });
      c.append(cj);
    } });
    if ((C.momentos || []).length) P.push({ boton: 'Siguiente ›', render: c => {
      c.append(el('h2', '', 'Nuestra historia 📖'));
      const tl = el('div', 'av-linea');
      C.momentos.forEach((m, k) => {
        const h = el('div', 'av-hito'); h.style.animationDelay = (0.3 + k * 0.55) + 's';
        const tx = el('div'); tx.append(el('small', '', fechaBonita(m.f || '')), el('b', '', m.t), el('span', '', m.d || ''));
        h.append(el('i', '', '💜'), tx); tl.append(h);
      });
      c.append(tl);
    } });
    if ((C.sorpresas || []).length) P.push({ boton: 'Siguiente ›', render: c => {
      c.append(el('h2', '', 'Lo que preparé para ti 🎀'));
      C.sorpresas.forEach((s, k) => {
        const it = el('div', 'av-item'); it.style.animationDelay = (0.3 + k * 0.7) + 's';
        const tx = el('div'); tx.append(el('b', '', s.t), el('small', '', s.d));
        it.append(el('span', 'av-e', s.e), tx); c.append(it);
      });
    } });
    if (fotos.length) P.push({ boton: 'Siguiente ›', render: c => {
      c.append(el('h2', '', 'Nuestros recuerdos 🌷'));
      const marco = el('div', 'av-marco'), img = el('img'), cap = el('p', 'av-cap');
      marco.append(img); c.append(marco, cap);
      let k = 0;
      const poner = () => { const f = fotos[k++ % fotos.length]; img.src = '/uploads/' + f.archivo; cap.textContent = f.descripcion || ''; };
      poner(); timer = setInterval(poner, 3000);
    } });
    if ((C.promesas || []).length) P.push(lista('Mis promesas para ti 🤍', C.promesas, '🤍'));
    P.push({ boton: 'Entrar a nuestro álbum 💜', render: c => { c.append(el('div', 'av-anillo', '💜'), el('h2', 'av-grande', C.final || 'Te amo 💜')); explosion(); } });
    return P;
  }
  function mostrar(n) {
    paso = n; clearInterval(timer);
    const caja = dlg.querySelector('.av-caja'); caja.innerHTML = '';
    pasos[n].render(caja);
    dlg.querySelector('.av-sig').textContent = pasos[n].boton;
    dlg.querySelector('.av-atras').style.visibility = n ? 'visible' : 'hidden';
    dlg.querySelector('.av-puntos').textContent = pasos.map((_, k) => k === n ? '●' : '○').join(' ');
  }
  async function abrir(C, N, id) {
    abriendo = true; idActual = id;
    document.querySelectorAll('video').forEach(v => v.pause()); // que nada suene encima de la música
    fotos = [];
    if ((C.fotos || []).length) { // solo las fotos que elegiste (donde salen juntos), en ese orden
      try {
        const r = await fetch('/api/fotos');
        if (r.ok) { const todas = await r.json(); fotos = C.fotos.map(a => todas.find(f => f.archivo === a)).filter(Boolean); }
      } catch (e) {}
    }
    pasos = construirPasos(C, N);
    if (!dlg) {
      dlg = el('dialog', 'aniv');
      const pie = el('div', 'av-pie'), sig = el('button', 'av-sig'), atras = el('button', 'av-atras', '‹ Atrás');
      atras.type = 'button'; atras.onclick = () => { if (paso > 0) mostrar(paso - 1); };
      sig.onclick = () => { if (paso === 0) sonar(); if (paso < pasos.length - 1) mostrar(paso + 1); else dlg.close(); };
      pie.append(atras, el('span', 'av-puntos'), sig);
      btnMusica = btnA('', () => {
        musicaOff = !musicaOff;
        try { localStorage.setItem('aniv-musica', musicaOff ? '0' : '1'); } catch (e) {}
        if (musicaOff) callar(); else sonar();
        pintarMusica();
      }, 'Música: Sueños · Ella es mi todo', 'av-musica');
      pintarMusica();
      dlg.append(btnA('✕', () => dlg.close(), 'Cerrar', 'av-x'), btnMusica, el('div', 'av-caja'), pie);
      dlg.addEventListener('close', () => {
        clearInterval(timer); clearInterval(lluvia); callar();
        dlg.querySelectorAll('.av-cae,.av-vuela').forEach(h => h.remove());
        if (idActual) marcar(idActual);
        idActual = null; revisar();
      });
      document.body.append(dlg);
    }
    mostrar(0); lluviaCorazones(); dlg.showModal(); abriendo = false;
  }

  // ---------------- Editor ----------------
  const plantilla = N => ({
    inicio: '2025-12-24',
    titulo: '¡Feliz aniversario número ' + N + '!',
    carta: ['Hoy cumplimos ' + (N === 1 ? 'un año' : N + ' años') + ' juntos, y quiero darte las gracias por cada día a tu lado.',
      'Gracias por tu cariño, por tu paciencia y por hacerme tan feliz. Contigo todo es más bonito.',
      'Esto lo preparé con todo mi amor para celebrar este día. Es solo una parte de todo lo que quiero vivir contigo.'],
    razones: ['Tu sonrisa', 'Tu forma de cuidarme', 'Cómo me haces reír', 'Tu cariño de cada día'],
    mensajes: MENSAJES_BASE.slice(),
    fotos: [],
    momentos: [{ f: '2025-12-24', t: 'Empezó nuestra historia', d: 'El día en que todo comenzó.' }],
    sorpresas: [{ e: '🌹', t: 'Un detalle hecho con mucho cariño', d: 'Algo pensado solo para ti.' }, { e: '💞', t: 'Tiempo solo para nosotros', d: 'Un momento para los dos, sin prisa.' }],
    promesas: ['Cuidarte y quererte cada día', 'Seguir haciéndote reír', 'Construir juntos todo lo que soñamos'],
    final: 'Te amo hoy, mañana y siempre. 💜'
  });
  const lineas = t => t.split('\n').map(l => l.trim()).filter(Boolean);
  const partes = l => l.split('|').map(x => x.trim());
  const q = id => ed.querySelector('#' + id);
  function leerForm() {
    return {
      inicio: q('edInicio').value || '2025-12-24',
      titulo: q('edTitulo').value.trim(),
      carta: q('edCarta').value.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean),
      razones: lineas(q('edRazones').value),
      mensajes: lineas(q('edMensajes').value),
      fotos: [...selFotos],
      momentos: lineas(q('edMomentos').value).map(l => { const p = partes(l); return p.length === 1 ? { f: '', t: p[0], d: '' } : { f: p[0], t: p[1], d: p.slice(2).join(' | ') }; }),
      sorpresas: lineas(q('edSorpresas').value).map(l => { const p = partes(l); return p.length === 1 ? { e: '🎁', t: p[0], d: '' } : { e: p[0], t: p[1], d: p.slice(2).join(' | ') }; }),
      promesas: lineas(q('edPromesas').value),
      final: q('edFinal').value.trim()
    };
  }
  function llenarForm(C, anio, nuevo) {
    q('edAnio').value = anio; q('edAnio').disabled = !nuevo;
    q('edInicio').value = C.inicio || '2025-12-24'; q('edTitulo').value = C.titulo || '';
    q('edCarta').value = (C.carta || []).join('\n\n');
    q('edRazones').value = (C.razones || []).join('\n');
    q('edMensajes').value = ((C.mensajes && C.mensajes.length) ? C.mensajes : MENSAJES_BASE).join('\n');
    selFotos = new Set(C.fotos || []);
    q('edMomentos').value = (C.momentos || []).map(m => [m.f, m.t, m.d].join(' | ')).join('\n');
    q('edSorpresas').value = (C.sorpresas || []).map(s => [s.e, s.t, s.d].join(' | ')).join('\n');
    q('edPromesas').value = (C.promesas || []).join('\n');
    q('edFinal').value = C.final || '';
  }
  async function cargarPicker() {
    const box = q('edFotos'); box.textContent = 'Cargando fotos…';
    try {
      const r = await fetch('/api/fotos');
      const imgs = (await r.json()).filter(f => /\.(jpg|png|webp|gif)$/i.test(f.archivo));
      box.innerHTML = '';
      if (!imgs.length) box.textContent = 'Todavía no hay fotos en el álbum.';
      imgs.forEach(f => {
        const lb = el('label', 'av-pick' + (selFotos.has(f.archivo) ? ' on' : ''));
        const ck = el('input'); ck.type = 'checkbox'; ck.checked = selFotos.has(f.archivo);
        ck.onchange = () => { if (ck.checked) selFotos.add(f.archivo); else selFotos.delete(f.archivo); lb.classList.toggle('on', ck.checked); };
        const im = el('img'); im.src = '/uploads/' + f.archivo; im.loading = 'lazy'; im.alt = f.descripcion || 'Foto';
        lb.append(ck, im); box.append(lb);
      });
    } catch (e) { box.textContent = 'No se pudieron cargar las fotos.'; }
  }
  function crearEditor() {
    ed = el('dialog', 'avd');
    ed.innerHTML = `<h2>✏️ Preparar sorpresa</h2>
<p class="av-ayuda">Escríbela con tus palabras. Solo tú la ves hasta que decidas abrirla.</p>
<label>Número de aniversario <input type="number" id="edAnio" min="1" max="99"></label>
<label>Desde cuándo están juntos <input type="date" id="edInicio"></label>
<label>Título <input id="edTitulo" maxlength="120"></label>
<label>Carta (separa los párrafos con una línea en blanco) <textarea id="edCarta" rows="7"></textarea></label>
<label>Lo que amo de ti (una cosa por línea) <textarea id="edRazones" rows="5"></textarea></label>
<label>Mensajes cortos para ti (uno por línea) <textarea id="edMensajes" rows="5"></textarea></label>
<label>Nuestra historia (una por línea: AAAA-MM-DD | Título | Descripción) <textarea id="edMomentos" rows="4"></textarea></label>
<label>Lo que preparé para ti (una por línea: 🌹 | Título | Descripción) <textarea id="edSorpresas" rows="4"></textarea></label>
<label>Mis promesas (una por línea) <textarea id="edPromesas" rows="4"></textarea></label>
<label>Fotos de los recuerdos (toca solo las fotos donde salimos juntos)</label><div id="edFotos" class="av-picker"></div>
<label>Mensaje final <input id="edFinal" maxlength="200"></label>
<div class="av-acc av-acc-fin"><button type="button" id="edPrev" class="av-mini">👁 Vista previa</button><button type="button" id="edGuardar" class="av-mini av-ok">💾 Guardar</button><button type="button" id="edX" class="av-mini">Cancelar</button></div>`;
    document.body.append(ed);
    q('edPrev').onclick = () => abrir(leerForm(), parseInt(q('edAnio').value, 10) || 1, null);
    q('edX').onclick = () => { ed.close(); abrirMenu(); };
    q('edGuardar').onclick = async () => {
      const cont = leerForm();
      if (!cont.titulo && !cont.carta.length) return alert('Escribe al menos el título o la carta');
      const anio = parseInt(q('edAnio').value, 10);
      const r = editando ? await api('PUT', '/api/sorpresas/' + editando.id, { contenido: cont }) : await api('POST', '/api/sorpresas', { anio, contenido: cont });
      if (!r.ok) { const d = await r.json().catch(() => ({})); return alert(d.error || 'No se pudo guardar'); }
      ed.close(); abrirMenu();
    };
  }
  function editar(s) {
    if (!ed) crearEditor();
    editando = s;
    const N = s ? s.anio : (D.mias.length ? Math.max(...D.mias.map(m => m.anio)) + 1 : 1);
    llenarForm(s ? s.contenido : plantilla(N), N, !s);
    cargarPicker();
    menu.close(); ed.showModal();
  }

  // ---------------- Menú del botón 🎁 ----------------
  const para = () => D.otro || 'la otra persona';
  async function alternar(s) {
    if (!s.abierta && !confirm('¿Abrir esta sorpresa para ' + para() + ' ahora? Le llegará un aviso.')) return;
    await api('PUT', '/api/sorpresas/' + s.id, { abierta: !s.abierta });
    await recargar(); pintarMenu();
  }
  async function borrar(s) {
    if (!confirm('¿Borrar la sorpresa del aniversario ' + s.anio + '? No se puede deshacer.')) return;
    await api('DELETE', '/api/sorpresas/' + s.id);
    await recargar(); pintarMenu();
  }
  function pintarMenu() {
    const box = menu.querySelector('.av-lista'); box.innerHTML = '';
    box.append(el('h3', '', 'Para ti 💌'));
    if (!D.paraMi.length) box.append(el('p', 'av-vacio', 'Todavía no hay sorpresas para ti.'));
    D.paraMi.forEach(s => {
      const f = el('div', 'av-fila'); f.append(el('span', '', '💍 Aniversario ' + s.anio + ' · de ' + s.autor));
      f.append(s.abierta && s.contenido ? btnA('Abrir', () => { menu.close(); abrir(s.contenido, s.anio, s.id); }) : el('span', 'av-cand', '🔒 aún no'));
      box.append(f);
    });
    box.append(el('h3', '', 'Las que preparo yo ✏️'));
    if (!D.mias.length) box.append(el('p', 'av-vacio', 'Todavía no has preparado ninguna.'));
    D.mias.forEach(s => {
      const f = el('div', 'av-fila'); f.append(el('span', '', 'Aniversario ' + s.anio + (s.abierta ? ' · 🔓 abierta' : ' · 🔒 cerrada')));
      const acc = el('div', 'av-acc');
      acc.append(btnA('👁', () => { menu.close(); abrir(s.contenido, s.anio, null); }, 'Ver cómo queda'),
        btnA('✏️', () => editar(s), 'Editar'),
        btnA(s.abierta ? '🔒' : '🔓', () => alternar(s), s.abierta ? 'Cerrar' : 'Abrir para ' + para()),
        btnA('🗑️', () => borrar(s), 'Borrar'));
      f.append(acc); box.append(f);
    });
    box.append(btnA('➕ Preparar un aniversario nuevo', () => editar(null), '', 'av-mini av-nuevo'));
  }
  async function abrirMenu() {
    try { await recargar(); } catch (e) {}
    pintarMenu(); if (!menu.open) menu.showModal();
  }

  // ---------------- Botón 🎁 y avisos ----------------
  async function recargar() {
    const r = await fetch('/api/sorpresas');
    if (!r.ok) throw new Error('sin sesión');
    D = await r.json();
  }
  function revisar() {
    if (!btn) return;
    const abiertas = D.paraMi.filter(s => s.abierta && s.contenido);
    const nueva = abiertas.find(s => !visto(s.id));
    btn.classList.toggle('nueva', !!nueva);
    btn.classList.toggle('cerrado', D.paraMi.length > 0 && !D.paraMi.some(s => s.abierta));
    const ocupado = abriendo || (dlg && dlg.open) || (menu && menu.open) || (ed && ed.open);
    if (nueva && !ocupado) abrir(nueva.contenido, nueva.anio, nueva.id); // en cuanto la abren para ti, se te abre sola (una vez)
  }
  recargar().then(() => {
    menu = el('dialog', 'avd');
    menu.append(btnA('✕', () => menu.close(), 'Cerrar', 'av-x2'), el('h2', '', '🎁 Nuestros aniversarios'), el('div', 'av-lista'));
    document.body.append(menu);
    btn = el('button', 'av-flotante', '🎁'); btn.title = 'Nuestros aniversarios'; btn.onclick = abrirMenu;
    document.body.append(btn);
    revisar();
    const sondear = () => { if (document.visibilityState === 'visible') recargar().then(revisar).catch(() => {}); };
    setInterval(sondear, 8000);
    document.addEventListener('visibilitychange', sondear);
  }).catch(() => {});
})();