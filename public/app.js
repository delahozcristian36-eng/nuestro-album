// (así el mismo app.js sirve para el álbum, los mensajes y las cartas)
const VACIO = document.createElement('div');
const $ = s => document.querySelector(s) || VACIO;
document.querySelectorAll('.menu a').forEach(a =>
  a.classList.toggle('activo', a.pathname === location.pathname || (a.pathname === '/' && location.pathname === '/index.html')));
const INICIO = new Date(2025, 11, 24); // fecha en que empezaron (cámbiala si hace falta)
const JSON_H = { 'Content-Type': 'application/json' };

// ---- TEMA DEL CHAT (se guarda en este celular/navegador) ----
const TEMAS = { nude: '#A65A73', rosa: '#B4637A', lila: '#8E5F8A', menta: '#5E8A72', durazno: '#B8643A', noche: '#3B2A38' };
function ponerTema(t) {
  if (!TEMAS[t]) t = 'nude';
  document.documentElement.dataset.tema = t;
  const m = document.querySelector('meta[name="theme-color"]');
  if (m && document.body.classList.contains('chat')) m.content = TEMAS[t];
  try { localStorage.setItem('tema-chat', t); } catch (e) {}
  document.querySelectorAll('#temas [data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === t));
}
let temaGuardado = 'nude';
try { temaGuardado = localStorage.getItem('tema-chat') || 'nude'; } catch (e) {}
ponerTema(temaGuardado);
$('#btnTema').onclick = e => { e.stopPropagation(); $('#temas').hidden = !$('#temas').hidden; };
$('#temas').onclick = e => {
  e.stopPropagation();
  const b = e.target.closest('[data-t]');
  if (b) { ponerTema(b.dataset.t); $('#temas').hidden = true; }
};
document.addEventListener('click', () => { $('#temas').hidden = true; });

// Todas las llamadas al servidor pasan por aquí: llevan la cookie de sesión y la cabecera anti-CSRF
async function api(url, o = {}) {
  o.headers = Object.assign({ 'X-Requested-With': 'album' }, o.headers || {});
  o.credentials = 'same-origin';
  const r = await fetch(url, o);
  // Si la sesión venció a mitad de camino, recarga para volver a pedir la contraseña
  if (r.status === 401 && !/^\/api\/(yo|login|registro)/.test(url)) location.reload();
  return r;
}

// ---- pétalos y corazones que caen ----
const em = ['🩷', '🌸', '🤍', '🌷', '💗'];
setInterval(() => {
  const p = document.createElement('div');
  p.className = 'p';
  p.textContent = em[Math.random() * em.length | 0];
  p.style.left = Math.random() * 100 + 'vw';
  p.style.fontSize = 12 + Math.random() * 20 + 'px';
  p.style.animationDuration = 7 + Math.random() * 7 + 's';
  document.body.appendChild(p);
  setTimeout(() => p.remove(), 14500);
}, 700);

// ---- explosión de corazones ----
function burst() {
  for (let i = 0; i < 26; i++) {
    const p = document.createElement('div');
    p.className = 'r';
    p.textContent = ['🌹', '🩷', '💗', '🌸'][i % 4];
    p.style.left = 25 + Math.random() * 50 + 'vw';
    p.style.fontSize = 18 + Math.random() * 28 + 'px';
    p.style.setProperty('--x', (Math.random() * 260 - 130) + 'px');
    p.style.animationDelay = Math.random() * .4 + 's';
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 2700);
  }
}
$('#quiero').onclick = burst;

// ---- frases ----
const frases = ['Eres mi lugar favorito en el mundo.', 'Contigo todo es más bonito.', 'Cada día a tu lado es mi mejor recuerdo.', 'Gracias por existir en mi vida.', 'Mi corazón te eligió y lo volvería a hacer.', 'Tú y yo, para siempre. 🤍'];
let fi = 0;
(function frase() {
  const e = $('#frase'); e.style.opacity = 0;
  setTimeout(() => { e.textContent = frases[fi++ % frases.length]; e.style.opacity = 1; }, 500);
  setTimeout(frase, 6000);
})();

// ---- contador en vivo ----
function cuenta() {
  const d = Date.now() - INICIO;
  if (d < 0) { $('#cd').innerHTML = ''; return; }
  const v = [[Math.floor(d / 864e5), 'días'], [Math.floor(d / 36e5) % 24, 'horas'], [Math.floor(d / 6e4) % 60, 'min'], [Math.floor(d / 1e3) % 60, 'seg']];
  $('#cd').innerHTML = v.map(x => `<div><span>${x[0]}</span>${x[1]}</div>`).join('');
}
cuenta(); setInterval(cuenta, 1000);

// ---- ACCESO: entrar con nombre y contraseña, o crear la cuenta (solo 2 personas) ----
let YO = '';
let personas = [];

function pedirAcceso() {
  return new Promise(resolve => {
    const dlg = document.createElement('dialog');
    dlg.id = 'reg';
    dlg.innerHTML = `
      <div class="big-heart">🩷</div>
      <h3>Nuestro rinconcito</h3>
      <div class="tabs">
        <button type="button" class="suave on" id="tEntrar">Entrar</button>
        <button type="button" class="suave" id="tCrear">Crear cuenta</button>
      </div>
      <form id="regForm">
        <input id="rNombre" maxlength="20" placeholder="Tu nombre" autocomplete="username" required>
        <input id="rPass" type="password" minlength="8" maxlength="72" placeholder="Contraseña (mínimo 8 caracteres)" autocomplete="current-password" required>
        <input id="rCodigo" type="password" maxlength="100" placeholder="Código secreto de registro" autocomplete="off" hidden>
        <button id="rBtn">Entrar 🌹</button>
      </form>
      <p class="err" id="regErr"></p>`;
    dlg.addEventListener('cancel', e => e.preventDefault()); // no se puede cerrar con Esc
    document.body.appendChild(dlg);
    dlg.showModal();
    const q = s => dlg.querySelector(s);
    let crear = false;
    const modo = c => {
      crear = c;
      q('#tEntrar').classList.toggle('on', !c); q('#tCrear').classList.toggle('on', c);
      q('#rCodigo').hidden = !c; q('#rCodigo').required = c;
      q('#rPass').autocomplete = c ? 'new-password' : 'current-password';
      q('#rBtn').textContent = c ? 'Crear cuenta 🌹' : 'Entrar 🌹';
      q('#regErr').textContent = '';
    };
    q('#tEntrar').onclick = () => modo(false);
    q('#tCrear').onclick = () => modo(true);
    q('#regForm').onsubmit = async e => {
      e.preventDefault();
      const err = q('#regErr'); err.textContent = '';
      const cuerpo = { nombre: q('#rNombre').value, password: q('#rPass').value };
      if (crear) cuerpo.codigo = q('#rCodigo').value;
      try {
        const r = await api(crear ? '/api/registro' : '/api/login', { method: 'POST', headers: JSON_H, body: JSON.stringify(cuerpo) });
        const d = await r.json();
        if (!r.ok) { err.textContent = d.error || 'No se pudo entrar'; return; }
        dlg.close(); dlg.remove();
        resolve(d.nombre);
      } catch (x) { err.textContent = 'No hay conexión con el servidor'; }
    };
  });
}

async function identificar() {
  try {
    const r = await api('/api/yo');
    if (r.ok) { YO = (await r.json()).nombre; return; }
  } catch (e) {}
  YO = await pedirAcceso();
}
$('#salir').onclick = async () => { await quitarPush(); await api('/api/salir', { method: 'POST' }); location.reload(); };

const otro = a => personas.find(n => n.toLowerCase() !== String(a).toLowerCase()) || 'tu amor';
async function cargarPersonas() {
  try {
    const p = await (await api('/api/personas')).json();
    if (p.join('|') === personas.join('|')) return;
    personas = p;
    $('#nombres').textContent = '— ' + p.join(' & ');
    const otroNombre = p.length > 1 ? otro(YO) : 'Tu amor';
    $('#waNombre').textContent = otroNombre;
    $('#waAv').textContent = p.length > 1 ? otroNombre.charAt(0).toUpperCase() : '🩷';
    pintarCartas();
  } catch (e) {}
}

// ---- lightbox ----
const esVideo = f => /\.(mp4|webm|mov)$/i.test(f.archivo);
// Los videos del álbum se reproducen solos (sin sonido, como exigen los navegadores) y solo mientras se ven en pantalla
const obsGrid = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) e.target.play().catch(() => {}); else e.target.pause();
}), { threshold: 0.5 });
let actual = null;
function abrir(f) {
  actual = f;
  const v = esVideo(f), url = '/uploads/' + f.archivo;
  $('#lbImg').hidden = v; $('#lbVid').hidden = !v;
  if (v) { $('#lbImg').removeAttribute('src'); $('#lbVid').src = url; }
  else { $('#lbVid').removeAttribute('src'); $('#lbImg').src = url; }
  $('#lbTxt').textContent = (v ? 'Video subido por ' : 'Subida por ') + f.autor;
  $('#lbDesc').value = f.descripcion || '';
  $('#lbFile').value = '';
  document.querySelectorAll('#car video').forEach(x => x.pause());
  $('#lb').showModal();
  if (v) $('#lbVid').play().catch(() => {});
}
$('#lbX').onclick = () => $('#lb').close();
$('#lb').addEventListener('close', () => {
  const v = $('#lbVid'); v.pause(); v.removeAttribute('src'); v.load(); // al cerrar, el video se detiene
  const c = document.querySelector('#car .sl.on video'); // y el del carrusel sigue por donde iba
  if (c && carVisible) c.play().catch(() => {});
});
$('#lbSave').onclick = async () => {
  if (!actual) return;
  const fd = new FormData();
  fd.append('descripcion', $('#lbDesc').value);
  if ($('#lbFile').files[0]) fd.append('foto', $('#lbFile').files[0]);
  const r = await api('/api/fotos/' + actual.id, { method: 'PUT', body: fd });
  if (!r.ok) return alert('No se pudo guardar el cambio');
  $('#lb').close(); cargarFotos();
};
$('#lbDel').onclick = async () => {
  if (!actual || !confirm('¿Eliminar esta foto?')) return;
  await api('/api/fotos/' + actual.id, { method: 'DELETE' });
  $('#lb').close(); cargarFotos();
};

// ---- fotos + carrusel ----
let fotos = [], ci = 0, timer;
let firmaFotos = '', primeraVez = true;
async function cargarFotos() {
  const lista = await (await api('/api/fotos')).json();
  const firma = lista.map(f => f.id + ':' + f.archivo + ':' + f.descripcion).join('|');
  if (firma === firmaFotos) return;
  const ids = new Set(fotos.map(f => f.id));
  const nuevas = primeraVez ? [] : lista.filter(f => !ids.has(f.id) && f.autor !== YO);
  fotos = lista; firmaFotos = firma; primeraVez = false;
  pintarGrid(); pintarCarrusel(); stats();
  if (nuevas.length === 1) avisar(esVideo(nuevas[0]) ? '🎬' : '🌷', nuevas[0].autor + (esVideo(nuevas[0]) ? ' subió un video nuevo' : ' subió una foto nueva'), nuevas[0].descripcion || '');
  else if (nuevas.length > 1) avisar('🌷', nuevas[0].autor + ' subió ' + nuevas.length + ' archivos nuevos', nuevas[0].descripcion || '');
}
function pintarGrid() {
  obsGrid.disconnect();
  $('#grid').innerHTML = '';
  fotos.forEach(f => {
    const fig = document.createElement('figure');
    let img;
    if (esVideo(f)) {
      fig.className = 'video';
      img = document.createElement('video');
      img.src = '/uploads/' + f.archivo + '#t=0.1'; img.preload = 'metadata'; img.playsInline = true;
      img.muted = true; img.setAttribute('muted', ''); img.loop = true;
      obsGrid.observe(img);
    } else {
      img = document.createElement('img');
      img.src = '/uploads/' + f.archivo; img.alt = f.descripcion || 'Foto'; img.loading = 'lazy';
    }
    const cap = document.createElement('figcaption');
    cap.textContent = f.descripcion || '🩷';
    fig.append(img, cap);
    fig.onclick = () => abrir(f);
    $('#grid').appendChild(fig);
  });
}
function pintarCarrusel() {
  if (!document.getElementById('car')) return;
  const c = $('#car');
  c.querySelectorAll('.sl').forEach(e => e.remove());
  const hay = fotos.length > 0;
  $('#vacio').hidden = hay; $('#prev').hidden = $('#next').hidden = $('#cnt').hidden = !hay;
  clearInterval(timer);
  if (!hay) return;
  fotos.forEach(f => {
    const s = document.createElement('div'); s.className = 'sl';
    const cp = document.createElement('div'); cp.className = 'cap'; cp.textContent = f.descripcion || '';
    if (esVideo(f)) {
      const v = document.createElement('video');
      v.src = '/uploads/' + f.archivo + '#t=0.1'; v.controls = true; v.playsInline = true; v.preload = 'metadata';
      v.onerror = () => { if (fotos.length > 1) setTimeout(() => ir(ci + 1), 1500); }; // si el celular no lo puede reproducir, pasa a la siguiente
      v.onended = () => ir(ci + 1); // al terminar el video pasa a la siguiente
      s.append(v, cp);
    } else {
      const bg = document.createElement('div'); bg.className = 'bg';
      bg.style.backgroundImage = `url(/uploads/${f.archivo})`;
      const im = document.createElement('img'); im.src = '/uploads/' + f.archivo; im.alt = f.descripcion || 'Foto';
      s.append(bg, im, cp); s.onclick = () => abrir(f);
    }
    c.insertBefore(s, $('#prev'));
  });
  ir(0);
}
// Arranca el video del carrusel desde el principio, con sonido. Si el navegador no deja sonar solo,
// lo arranca sin sonido (y si ni así puede, pasa a la siguiente a los 6 segundos)
function reproducir(v) {
  v.currentTime = 0;
  v.muted = false;
  v.play().catch(() => {
    v.muted = true;
    v.play().catch(() => { timer = setTimeout(() => ir(ci + 1), 6000); });
  });
}
function ir(n) {
  ci = (n + fotos.length) % fotos.length;
  const slides = document.querySelectorAll('#car .sl');
  slides.forEach((s, i) => {
    s.classList.toggle('on', i === ci);
    if (i !== ci) { const v = s.querySelector('video'); if (v) v.pause(); }
  });
  // Si la diapositiva es un video, arranca solo desde el principio
  const act = slides[ci] && slides[ci].querySelector('video');
  if (act && carVisible) reproducir(act);
  $('#cnt').textContent = (ci + 1) + ' / ' + fotos.length;
  clearInterval(timer);
  // En un video no pasa solo a la siguiente: espera a que termine
  if (!slides[ci] || !slides[ci].querySelector('video')) timer = setInterval(() => ir(ci + 1), 4500);
}
$('#prev').onclick = () => ir(ci - 1);
$('#next').onclick = () => ir(ci + 1);
// El video del carrusel se pausa si el carrusel sale de la pantalla y sigue cuando vuelves
let carVisible = true;
if (document.getElementById('car')) {
  new IntersectionObserver(es => es.forEach(e => {
    carVisible = e.isIntersecting;
    const v = document.querySelector('#car .sl.on video');
    if (v) { if (carVisible) v.play().catch(() => {}); else v.pause(); }
  }), { threshold: 0.3 }).observe($('#car'));
}
let tx = 0;
$('#car').addEventListener('touchstart', e => tx = e.touches[0].clientX, { passive: true });
$('#car').addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - tx; if (Math.abs(d) > 50) ir(ci + (d < 0 ? 1 : -1)); });

// ---- Elegir fotos/videos: cada uno con su mensaje, y se pueden quitar antes de subir ----
const TIPOS_OK = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'video/quicktime'];
let seleccion = []; // { file, desc, url }
const mb = n => (n / 1048576).toFixed(1) + ' MB';
function textoBoton() { $('#subir').textContent = seleccion.length > 1 ? 'Subir ' + seleccion.length : 'Subir'; }
function pintarPrevia() {
  const box = $('#previa');
  box.innerHTML = '';
  box.hidden = !seleccion.length;
  seleccion.forEach((s, i) => {
    const vid = s.file.type.startsWith('video/');
    const fila = document.createElement('div'); fila.className = 'fila-previa';
    const m = document.createElement(vid ? 'video' : 'img');
    m.src = s.url + (vid ? '#t=0.1' : '');
    if (vid) { m.muted = true; m.preload = 'metadata'; m.playsInline = true; }
    const centro = document.createElement('div'); centro.className = 'centro-previa';
    const nom = document.createElement('small'); nom.textContent = (vid ? '🎬 ' : '🌷 ') + s.file.name + ' · ' + mb(s.file.size);
    const inp = document.createElement('input');
    inp.placeholder = 'Mensaje para ' + (vid ? 'este video' : 'esta foto') + ' (opcional)'; inp.maxLength = 200; inp.value = s.desc;
    inp.oninput = () => { s.desc = inp.value; };
    centro.append(nom, inp);
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'suave quitar'; x.textContent = '✕'; x.title = 'Quitar'; x.setAttribute('aria-label', 'Quitar');
    x.onclick = () => { URL.revokeObjectURL(s.url); seleccion.splice(i, 1); pintarPrevia(); };
    fila.append(m, centro, x);
    box.appendChild(fila);
  });
  textoBoton();
}
$('#foto').onchange = () => {
  const nuevos = [...$('#foto').files];
  $('#foto').value = ''; // así puedes volver a elegir el mismo archivo
  const rechazados = [];
  nuevos.forEach(f => {
    const vid = f.type.startsWith('video/');
    if (!TIPOS_OK.includes(f.type)) rechazados.push(f.name + ' (formato no compatible)');
    else if (f.size > (vid ? 100 : 10) * 1048576) rechazados.push(f.name + ' (pesa más de ' + (vid ? 100 : 10) + ' MB)');
    else if (seleccion.length >= 20) rechazados.push(f.name + ' (máximo 20 a la vez)');
    else seleccion.push({ file: f, desc: '', url: URL.createObjectURL(f) });
  });
  if (rechazados.length) alert('Estos archivos no se agregaron:\n' + rechazados.join('\n'));
  pintarPrevia();
};
$('#fForm').onsubmit = async e => {
  e.preventDefault();
  if (!seleccion.length) return alert('Primero elige las fotos o videos que quieres subir');
  const btn = $('#subir'), n = seleccion.length;
  btn.disabled = true;
  btn.textContent = n > 1 ? 'Subiendo ' + n + ' archivos…' : 'Subiendo…';
  try {
    const fd = new FormData();
    fd.append('descripcion', $('#desc').value); // mensaje general: lo usan los que no tengan el suyo
    fd.append('descripciones', JSON.stringify(seleccion.map(s => s.desc.trim())));
    seleccion.forEach(s => fd.append('foto', s.file));
    const r = await api('/api/fotos', { method: 'POST', body: fd });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return alert(d.error || 'No se pudo subir (fotos hasta 10 MB; videos MP4, WEBM o MOV hasta 100 MB)');
    seleccion.forEach(s => URL.revokeObjectURL(s.url));
    seleccion = []; $('#desc').value = ''; pintarPrevia(); burst();
    if (d.rechazadas) avisar('⚠️', 'Algunos no se subieron', d.rechazadas + ' archivo(s) eran muy pesados o no eran válidos.', true);
    cargarFotos();
  } catch (x) {
    alert('No se pudo subir. Revisa tu conexión e inténtalo otra vez.');
  } finally { btn.disabled = false; textoBoton(); }
};

// ---- mensajes (se actualizan solos cada 5 s) ----
const enChat = document.body.classList.contains('chat');
let ultimo = 0, nMsgs = 0, listoMsgs = false, firmaMsgs = '', bajarSiempre = true;
const hora = d => d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
function etiquetaDia(d) {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  const dif = Math.round((hoy - x) / 864e5);
  if (dif === 0) return 'Hoy';
  if (dif === 1) return 'Ayer';
  return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
}
async function cargarMsgs(forzar) {
  if (pendientes.length) enviarPendientes(); // si quedó algo sin enviar, se reintenta
  const ms = await (await api('/api/mensajes')).json();
  nMsgs = ms.length; stats();
  const id = ms.length ? ms[ms.length - 1].id : 0;
  const firma = id + ':' + ms.filter(m => m.leido).length + ':' + ms.filter(m => m.entregado).length;
  if (!forzar && firma === firmaMsgs) return;
  const viendo = enChat && document.visibilityState === 'visible';
  // Si ya estás dentro del chat no hace falta el aviso en pantalla
  if (listoMsgs && !viendo) ms.filter(m => m.id > ultimo && m.autor !== YO).forEach(m => avisar('💞', m.autor + ' te escribió', m.texto));
  listoMsgs = true; ultimo = id; firmaMsgs = firma;
  if (!enChat) return;
  pintarMsgs(ms);
  // Si estás mirando el chat, lo que te escribieron queda como "leído" (✓✓ azul para el otro)
  if (viendo && ms.some(m => m.autor !== YO && !m.leido))
    api('/api/mensajes/leidos', { method: 'PUT' }).then(() => cargarMsgs(true)).catch(() => {});
}
// ---- Mensajes pendientes: si no hay internet se quedan con ✓ gris y se envían solos cuando vuelva ----
let pendientes = [], ultimosMs = [], enviandoPend = false;
const clavePend = () => 'pend-' + YO;
function leerPend() { try { const a = JSON.parse(localStorage.getItem(clavePend()) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function guardarPend() { try { localStorage.setItem(clavePend(), JSON.stringify(pendientes)); } catch (e) {} }
async function enviarPendientes() {
  if (enviandoPend) return;
  enviandoPend = true;
  let salio = false;
  try {
    while (pendientes.length) {
      const p = pendientes[0];
      let r;
      try {
        const cuerpo = { texto: p.texto };
        if (p.responde_a) cuerpo.responde_a = p.responde_a;
        r = await api('/api/mensajes', { method: 'POST', headers: JSON_H, body: JSON.stringify(cuerpo) });
      } catch (e) { break; } // sin internet: sigue con ✓ gris y se reintenta solo
      if (!r.ok && (r.status >= 500 || r.status === 429)) break;
      pendientes.shift(); guardarPend(); salio = true;
      if (!r.ok) avisar('⚠️', 'No se envió', 'Un mensaje no se pudo enviar.', true);
    }
  } finally { enviandoPend = false; }
  if (salio) cargarMsgs(true).catch(() => {});
}
window.addEventListener('online', () => { if (pendientes.length) enviarPendientes(); });

let msgsPorId = new Map();
function pintarMsgs(real) {
  ultimosMs = real;
  const ms = real.concat(pendientes); // los pendientes salen al final, con ✓ gris
  msgsPorId = new Map(real.map(m => [m.id, m]));
  const box = $('#msgs');
  const cerca = bajarSiempre || box.scrollHeight - box.scrollTop - box.clientHeight < 90;
  const antes = box.scrollTop;
  box.innerHTML = '';
  if (!ms.length) {
    const v = document.createElement('div'); v.className = 'wa-dia'; v.textContent = 'Escribe su primer mensaje 💞';
    box.appendChild(v);
  }
  let dia = '', prev = null;
  ms.forEach(m => {
    const f = new Date(m.creado_en);
    const et = etiquetaDia(f);
    if (et !== dia) {
      dia = et; prev = null;
      const s = document.createElement('div'); s.className = 'wa-dia'; s.textContent = et;
      box.appendChild(s);
    }
    const d = document.createElement('div');
    d.className = 'wa-m' + (m.autor === YO ? ' yo' : '') + (prev !== m.autor ? ' cola' : '');
    d.dataset.id = m.id;
    prev = m.autor;
    // Si responde a otro mensaje, se muestra la "cita" arriba (como en WhatsApp)
    if (m.responde_a && m.r_texto != null) {
      const ci = document.createElement('div');
      ci.className = 'wa-cita' + (m.r_autor === YO ? ' mia' : '');
      ci.dataset.ir = m.responde_a;
      const a = document.createElement('b'); a.textContent = m.r_autor === YO ? 'Tú' : m.r_autor;
      const t = document.createElement('span'); t.textContent = m.r_texto;
      ci.append(a, t);
      d.appendChild(ci);
    }
    d.appendChild(document.createTextNode(m.texto));
    const rb = document.createElement('button');
    rb.type = 'button'; rb.className = 'wa-resp'; rb.textContent = '↩'; rb.title = 'Responder'; rb.setAttribute('aria-label', 'Responder');
    d.appendChild(rb);
    const meta = document.createElement('span'); meta.className = 'wa-meta';
    meta.appendChild(document.createTextNode(hora(f)));
    if (m.autor === YO) {
      const t = document.createElement('span');
      // ✓ gris = pendiente o aún no le llega · ✓✓ gris = le llegó · ✓✓ azul = lo vio
      const est = m.leido ? 'leido' : (m.entregado ? 'entregado' : 'enviado');
      t.className = 'tick ' + est;
      t.textContent = est === 'enviado' ? '✓' : '✓✓';
      t.title = est === 'leido' ? 'Visto' : est === 'entregado' ? 'Entregado' : (m.pendiente ? 'Sin enviar (se enviará cuando haya internet)' : 'Enviado');
      meta.appendChild(t);
    }
    d.appendChild(meta);
    box.appendChild(d);
  });
  box.scrollTop = cerca ? box.scrollHeight : antes;
  bajarSiempre = false;
  actualizarAbajo();
}
function actualizarAbajo() {
  const b = $('#msgs');
  $('#abajo').hidden = b.scrollHeight - b.scrollTop - b.clientHeight < 140;
}
$('#msgs').onscroll = actualizarAbajo;
$('#abajo').onclick = () => { const b = $('#msgs'); b.scrollTo({ top: b.scrollHeight, behavior: 'smooth' }); };

// ---- RESPONDER a un mensaje (como WhatsApp) ----
// Desliza el mensaje hacia la derecha, o tócalo y pulsa ↩ (en el computador sale al pasar el mouse)
let respondiendo = null;
function responder(m) {
  if (!m) return;
  respondiendo = { id: m.id, autor: m.autor, texto: m.texto };
  $('#respAutor').textContent = m.autor === YO ? 'Tú' : m.autor;
  $('#respTexto').textContent = m.texto;
  $('#respBarra').hidden = false;
  const wa = document.querySelector('.wa'); if (wa) wa.classList.add('con-resp');
  txt.focus(); // el teclado se abre solo
}
function cancelarResp() {
  respondiendo = null;
  $('#respBarra').hidden = true;
  const wa = document.querySelector('.wa'); if (wa) wa.classList.remove('con-resp');
}
$('#respX').onclick = () => { cancelarResp(); txt.focus(); };
function irAlOriginal(id) {
  const o = $('#msgs').querySelector('.wa-m[data-id="' + Number(id) + '"]');
  if (!o) return;
  o.scrollIntoView({ block: 'center', behavior: 'smooth' });
  o.classList.add('resalta'); setTimeout(() => o.classList.remove('resalta'), 1400);
}
// Toques sobre los mensajes: ↩ responde, la cita salta al original, el mensaje se selecciona
$('#msgs').addEventListener('click', e => {
  const bub = e.target.closest('.wa-m');
  if (e.target.closest('.wa-resp')) { e.stopPropagation(); responder(msgsPorId.get(Number(bub.dataset.id))); bub.classList.remove('sel'); return; }
  const cita = e.target.closest('.wa-cita');
  if (cita) { irAlOriginal(cita.dataset.ir); return; }
  if (!bub || String(getSelection()).length) return; // si estás seleccionando texto, no hace nada
  const estaba = bub.classList.contains('sel');
  document.querySelectorAll('.wa-m.sel').forEach(x => x.classList.remove('sel'));
  if (!estaba) bub.classList.add('sel');
});
// Deslizar a la derecha para responder
let sw = null;
const msgsEl = $('#msgs');
msgsEl.addEventListener('touchstart', e => {
  const b = e.target.closest('.wa-m');
  if (!b || e.touches.length !== 1) { sw = null; return; }
  sw = { b, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, on: false, vibro: false };
}, { passive: true });
msgsEl.addEventListener('touchmove', e => {
  if (!sw) return;
  const t = e.touches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y;
  if (!sw.on) {
    if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; } // era para subir/bajar
    if (dx > 14 && dx > Math.abs(dy)) sw.on = true; else return;
  }
  sw.dx = Math.max(0, Math.min(dx, 80));
  sw.b.style.transition = 'none';
  sw.b.style.transform = 'translateX(' + sw.dx + 'px)';
  if (sw.dx >= 55 && !sw.vibro) { sw.vibro = true; if (navigator.vibrate) navigator.vibrate(12); }
}, { passive: true });
function finSwipe() {
  if (!sw) return;
  const { b, dx, on } = sw; sw = null;
  b.style.transition = 'transform .2s'; b.style.transform = '';
  if (on && dx >= 55) responder(msgsPorId.get(Number(b.dataset.id)));
}
msgsEl.addEventListener('touchend', finSwipe);
msgsEl.addEventListener('touchcancel', finSwipe);

// ---- TECLADO: el chat se ajusta a lo que realmente se ve (sin espacios en blanco) ----
if (enChat) {
  const wa = document.querySelector('.wa');
  const vv = window.visualViewport;
  let base = vv ? vv.height : innerHeight, ancho = innerWidth;
  const ajustar = () => {
    const h = vv ? vv.height : innerHeight;
    if (innerWidth !== ancho) { ancho = innerWidth; base = h; }   // giraste el celular
    base = Math.max(base, h);                                      // alto normal (sin teclado)
    const box = $('#msgs');
    const pegado = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
    wa.style.height = h + 'px';
    wa.style.transform = vv && vv.offsetTop ? 'translateY(' + vv.offsetTop + 'px)' : '';
    document.body.classList.toggle('kb', h < base - 120);
    if (pegado) box.scrollTop = box.scrollHeight;
    actualizarAbajo();
  };
  if (vv) { vv.addEventListener('resize', ajustar); vv.addEventListener('scroll', ajustar); }
  addEventListener('resize', ajustar);
  ajustar();
  // Al tocar el campo de texto el teclado sale solo; el chat se queda pegado al último mensaje
  $('#txt').addEventListener('focus', () => setTimeout(() => { ajustar(); const b = $('#msgs'); b.scrollTop = b.scrollHeight; }, 250));
  // Tocar "enviar" no debe cerrar el teclado
  $('#mForm button').addEventListener('pointerdown', e => e.preventDefault());
}

const txt = $('#txt');
function ajustarAlto() { txt.style.height = 'auto'; txt.style.height = Math.min(txt.scrollHeight, 120) + 'px'; }
txt.oninput = () => {
  ajustarAlto();
  if (txt.value && Date.now() - escribiendoEnviado > 2500) { escribiendoEnviado = Date.now(); latido(true); }
};
// En el computador: Enter envía y Shift+Enter hace salto de línea. En el celular: Enter = salto de línea
txt.onkeydown = e => {
  if (e.key === 'Escape' && respondiendo) { cancelarResp(); return; }
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !matchMedia('(pointer: coarse)').matches) {
    e.preventDefault(); $('#mForm').requestSubmit();
  }
};
$('#mForm').onsubmit = async e => {
  e.preventDefault();
  const t = txt.value.trim();
  if (!t) return;
  txt.value = ''; ajustarAlto(); txt.focus();
  // Sale enseguida en el chat con ✓ gris; cuando el servidor lo confirma pasa a ✓✓ (o se queda pendiente si no hay internet)
  const p = { id: 'p' + Date.now() + Math.random().toString(36).slice(2, 6), pendiente: true, autor: YO, texto: t, creado_en: new Date().toISOString(), leido: 0, entregado: 0 };
  if (respondiendo) { p.responde_a = respondiendo.id; p.r_autor = respondiendo.autor; p.r_texto = respondiendo.texto.slice(0, 150); }
  pendientes.push(p); guardarPend();
  cancelarResp();
  bajarSiempre = true; // al enviar, siempre baja hasta tu mensaje
  pintarMsgs(ultimosMs);
  enviarPendientes();
  latido(false, true); // ya no estás escribiendo
};
// ---- BOTONES RÁPIDOS: mandan un mensajito de cariño con un toque ----
$('#rapidos').onclick = async e => {
  const b = e.target.closest('button[data-m]');
  if (!b || b.disabled) return;
  b.disabled = true; // evita mandarlo doble sin querer
  try {
    const r = await api('/api/mensajes', { method: 'POST', headers: JSON_H, body: JSON.stringify({ texto: b.dataset.m }) });
    if (!r.ok) throw new Error('no ok');
    burst();
    avisar('💌', 'Enviado', b.dataset.m, true);
  } catch (x) {
    avisar('⚠️', 'No se envió', 'Revisa tu conexión e inténtalo otra vez.', true);
  }
  setTimeout(() => { b.disabled = false; }, 2500);
};
function stats() { $('#stats').textContent = `🌷 ${fotos.length} fotos · 💞 ${nMsgs} mensajitos · 💌 ${nCartas} cartas`; }

// ---- AVISOS (notificación en pantalla + sonido + aviso del navegador) ----
function sonido() {
  try {
    const a = new (window.AudioContext || window.webkitAudioContext)();
    const o = a.createOscillator(), g = a.createGain();
    o.connect(g); g.connect(a.destination); o.frequency.value = 880;
    g.gain.setValueAtTime(.15, a.currentTime);
    g.gain.exponentialRampToValueAtTime(.001, a.currentTime + .4);
    o.start(); o.stop(a.currentTime + .4);
  } catch (e) {}
}
// Avisos push: llegan aunque la página esté cerrada (necesita HTTPS; en iPhone, la app instalada)
const PUSH_OK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
let pushActivo = false;
function claveABytes(b64) {
  const r = atob((b64 + '='.repeat((4 - b64.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(r, c => c.charCodeAt(0));
}
const igualBytes = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
async function suscribirPush() {
  if (!PUSH_OK) return false;
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const { clave } = await (await api('/api/push/clave')).json();
  if (!clave) return false;
  const bytes = claveABytes(clave);
  let sub = await reg.pushManager.getSubscription();
  // Si el servidor cambió de clave, hay que suscribirse de nuevo
  if (sub && !(sub.options.applicationServerKey && igualBytes(new Uint8Array(sub.options.applicationServerKey), bytes))) {
    await sub.unsubscribe(); sub = null;
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  const r = await api('/api/push/suscribir', { method: 'POST', headers: JSON_H, body: JSON.stringify(sub.toJSON()) });
  pushActivo = r.ok;
  return r.ok;
}
function avisar(icono, titulo, texto, forzar) {
  if (!forzar && avisosOff()) return; // las apagaste: ni aviso en pantalla ni sonido
  const t = document.createElement('div'); t.className = 'toast';
  const b = document.createElement('b'); b.textContent = icono + ' ' + titulo;
  const p = document.createElement('span'); p.textContent = texto.slice(0, 90);
  t.append(b, p); t.onclick = () => t.remove();
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 7000);
  sonido();
  // Si el aviso push ya está activo, el navegador lo muestra solo (así no sale doble)
  if (!pushActivo && document.hidden && 'Notification' in window && Notification.permission === 'granted')
    new Notification(icono + ' ' + titulo, { body: texto });
}
// ---- Preferencia de avisos: se recuerda en este dispositivo aunque cierres la sesión ----
const claveOff = () => 'avisos-off-' + YO;
function avisosOff() { try { return localStorage.getItem(claveOff()) === '1'; } catch (e) { return false; } }
function ponerOff(v) { try { v ? localStorage.setItem(claveOff(), '1') : localStorage.removeItem(claveOff()); } catch (e) {} }

// Este dispositivo deja de recibir avisos (en el navegador y en el servidor)
async function quitarPush() {
  pushActivo = false;
  if (!PUSH_OK) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && await reg.pushManager.getSubscription();
    if (sub) {
      await api('/api/push/baja', { method: 'POST', headers: JSON_H, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
      await sub.unsubscribe();
    }
  } catch (e) { console.warn(e); }
}
function estadoAvisos() {
  const b = $('#avisos');
  let largo, icono;
  if (!PUSH_OK) { largo = '📲 Avisos en el celular'; icono = '📲'; }
  else if (Notification.permission === 'denied') { largo = 'Avisos bloqueados'; icono = '🔕'; }
  else if (avisosOff()) { largo = '🔕 Avisos desactivados'; icono = '🔕'; }
  else if (pushActivo) { largo = '🔔 Avisos activados'; icono = '🔔'; }
  else { largo = '🕊️ Activar avisos'; icono = '🔔 Activar'; }
  b.textContent = enChat ? icono : largo;
  b.title = pushActivo && !avisosOff() ? 'Toca para desactivar los avisos' : largo;
}
$('#avisos').onclick = async () => {
  if (!PUSH_OK) return avisar('📲', 'Avisos en iPhone', 'Toca Compartir → Añadir a pantalla de inicio y ábrelo desde ese ícono.', true);
  if (Notification.permission === 'denied') return avisar('🕊️', 'Avisos bloqueados', 'Actívalos en los permisos del sitio (el candadito junto al enlace).', true);
  if (pushActivo && !avisosOff()) {            // están activos: los apagamos
    ponerOff(true);
    await quitarPush();
    estadoAvisos();
    return avisar('🔕', 'Avisos desactivados', 'No te llegarán avisos en este dispositivo hasta que los actives otra vez.', true);
  }
  const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (p === 'granted') {
    ponerOff(false);
    let ok = false;
    try { ok = await suscribirPush(); } catch (e) { console.warn(e); }
    avisar('🕊️', ok ? 'Avisos activados' : 'No se pudo activar', ok ? 'Te llegarán mientras tengas la sesión abierta.' : 'Inténtalo de nuevo en un momento.', true);
  }
  estadoAvisos();
};
estadoAvisos();

// ---- CARTAS (en sobre) ----
let cartas = [], firmaCartas = '', primeraCartas = true, nCartas = 0;
const fechaC = c => new Date(c.creado_en).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });

async function cargarCartas() {
  const lista = await (await api('/api/cartas')).json();
  const firma = lista.map(c => c.id + ':' + c.leida).join('|');
  if (firma === firmaCartas) return;
  const ids = new Set(cartas.map(c => c.id));
  const nuevas = primeraCartas ? [] : lista.filter(c => !ids.has(c.id) && c.autor !== YO);
  cartas = lista; firmaCartas = firma; primeraCartas = false; nCartas = lista.length;
  pintarCartas(); stats();
  nuevas.forEach(c => avisar('💌', c.autor + ' te envió una carta', c.asunto));
}
function sobre(c, recibida) {
  const nueva = recibida && !c.leida;
  const d = document.createElement('div');
  d.className = 'sobre' + (nueva ? ' nueva' : '');
  const t = document.createElement('b'); t.textContent = (nueva ? '🌹 ' : '') + c.asunto;
  const s = document.createElement('small');
  s.textContent = (recibida ? 'De ' + c.autor : 'Para ' + otro(c.autor)) + ' · ' + fechaC(c) + (recibida ? '' : (c.leida ? ' · ya la leyó' : ' · sin abrir'));
  d.append(t, s); d.onclick = () => abrirCarta(c);
  return d;
}
function pintarCartas() {
  if (!document.getElementById('recibidas')) return;
  const r = cartas.filter(c => c.autor !== YO), e = cartas.filter(c => c.autor === YO);
  const rec = $('#recibidas'), env = $('#enviadas');
  rec.innerHTML = ''; env.innerHTML = '';
  r.forEach(c => rec.appendChild(sobre(c, true)));
  e.forEach(c => env.appendChild(sobre(c, false)));
  if (!r.length) rec.textContent = 'Aún no tienes cartas. Pronto llegará una 🩷';
  if (!e.length) env.textContent = 'Aún no has enviado cartas.';
}
function abrirCarta(c) {
  $('#cDe').textContent = 'De ' + c.autor + ' · ' + fechaC(c);
  $('#cAsunto').textContent = c.asunto;
  $('#cTexto').textContent = c.texto;
  const env = $('#envAnim'), papel = $('#papel');
  env.hidden = false; papel.hidden = true; env.classList.remove('abierto');
  $('#cdlg').showModal();
  setTimeout(() => env.classList.add('abierto'), 500);
  setTimeout(() => { env.hidden = true; papel.hidden = false; }, 1500);
  if (c.autor !== YO && !c.leida) api('/api/cartas/' + c.id + '/leida', { method: 'PUT' }).then(cargarCartas);
}
$('#cX').onclick = () => $('#cdlg').close();
$('#cForm').onsubmit = async e => {
  e.preventDefault();
  const r = await api('/api/cartas', {
    method: 'POST', headers: JSON_H,
    body: JSON.stringify({ asunto: $('#asunto').value, texto: $('#cuerpo').value })
  });
  if (!r.ok) return alert('No se pudo enviar la carta');
  e.target.reset(); burst(); avisar('🕊️', 'Carta enviada', 'Tu carta va en camino 🩷', true); cargarCartas();
};

// ---- ARRANQUE: primero saber quién eres, luego cargar todo ----
// ---- PRESENCIA: ver si la otra persona está en la página (y si está escribiendo) ----
const lugar = document.body.classList.contains('chat') ? 'chat' : (location.pathname.indexOf('cartas') > -1 ? 'cartas' : 'album');
const NOMBRE_LUGAR = { chat: 'el chat', cartas: 'las cartas', album: 'el álbum' };
let escribiendoEnviado = 0;
function textoUltimaVez(iso) {
  const d = new Date(iso);
  if (!iso || isNaN(d)) return '';
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  const dif = Math.round((hoy - x) / 864e5);
  const h = d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
  if (dif === 0) return 'hoy a las ' + h;
  if (dif === 1) return 'ayer a las ' + h;
  return 'el ' + d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long' });
}
function pintarEstado(s) {
  if (!s || !s.nombre) return;
  const donde = s.enLinea && s.donde && s.donde !== 'chat' ? ' · en ' + NOMBRE_LUGAR[s.donde] : '';
  // Encabezado del chat
  const chat = s.escribiendo ? 'escribiendo…' : s.enLinea ? 'en línea' + donde : (s.ultimaVez ? 'últ. vez ' + textoUltimaVez(s.ultimaVez) : 'Nuestro chat 💞');
  $('#waEstado').textContent = chat;
  $('#waAv').classList.toggle('on', !!s.enLinea);
  // Álbum y cartas
  const otra = s.enLinea
    ? '💚 ' + s.nombre + (s.escribiendo ? ' está escribiendo…' : ' está en línea' + (s.donde ? ' · en ' + NOMBRE_LUGAR[s.donde] : ''))
    : '⚪ ' + s.nombre + ' no está en línea' + (s.ultimaVez ? ' · últ. vez ' + textoUltimaVez(s.ultimaVez) : '');
  $('#estadoOtro').textContent = otra;
}
// Manda "estoy aquí" (solo si la página está a la vista) y recibe cómo está la otra persona
async function latido(escribiendo, fin) {
  if (document.visibilityState !== 'visible') return;
  try {
    const r = await api('/api/presencia', { method: 'POST', headers: JSON_H, body: JSON.stringify({ donde: lugar, escribiendo: !!escribiendo, fin: !!fin }) });
    if (r.ok) pintarEstado(await r.json());
  } catch (e) {}
}

// ---- DESLIZAR ENTRE PÁGINAS: Álbum ⇄ Mensajes ⇄ Cartas (al instante y sin animaciones) ----
const PAGINAS = ['/', '/mensajes.html', '/cartas.html'];
const posicion = { album: 0, chat: 1, cartas: 2 }[lugar];
let toque = null;
// Las otras páginas se van precargando para que el cambio sea más rápido
PAGINAS.forEach((p, i) => { if (i !== posicion) { const l = document.createElement('link'); l.rel = 'prefetch'; l.href = p; document.head.appendChild(l); } });
function irPagina(n) { if (n >= 0 && n < PAGINAS.length) location.href = PAGINAS[n]; }
document.addEventListener('touchstart', e => {
  toque = null;
  if (e.touches.length !== 1 || document.querySelector('dialog[open]')) return;
  const el = e.target;
  // No estorba al carrusel, a los campos de texto, a los videos ni a lo que se desplaza hacia los lados
  if (el.closest('#car, input, textarea, select, video, audio, [contenteditable]')) return;
  for (let p = el; p && p !== document.body; p = p.parentElement) {
    if (p.scrollWidth > p.clientWidth + 4 && /(auto|scroll)/.test(getComputedStyle(p).overflowX)) return;
  }
  toque = { x: e.touches[0].clientX, y: e.touches[0].clientY, enBurbuja: !!el.closest('.wa-m') };
}, { passive: true });
// Cambia en cuanto el deslizón es suficiente, sin esperar a soltar el dedo
document.addEventListener('touchmove', e => {
  if (!toque) return;
  const t = e.touches[0], dx = t.clientX - toque.x, dy = t.clientY - toque.y;
  if (Math.abs(dx) < 80 || Math.abs(dx) < Math.abs(dy) * 1.8) return; // tiene que ser un deslizón bien horizontal
  if (dx > 0 && toque.enBurbuja) return; // deslizar a la derecha sobre un mensaje = responder, no cambiar de página
  if (window.getSelection && String(getSelection()).length) return; // está seleccionando texto
  toque = null;
  irPagina(posicion + (dx < 0 ? 1 : -1)); // a la izquierda = siguiente página, a la derecha = anterior
}, { passive: true });

(async function arrancar() {
  await identificar();
  pendientes = leerPend();
  $('#saludo').textContent = 'Hola, ' + YO + ' 🌹';
  await cargarPersonas();
  if (PUSH_OK && Notification.permission === 'granted') {
    if (avisosOff()) quitarPush(); else suscribirPush().then(estadoAvisos).catch(() => {});
  }
  estadoAvisos();
  cargarFotos(); cargarMsgs(true); cargarCartas();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) cargarMsgs(true); });
  setInterval(cargarMsgs, 3000);
  setInterval(cargarFotos, 5000);
  setInterval(cargarCartas, 5000);
  setInterval(cargarPersonas, 15000);
  latido(); // presencia: en el chat se revisa cada 3 s (para ver "escribiendo…") y en las otras páginas cada 8 s
  setInterval(() => latido(false), lugar === 'chat' ? 3000 : 8000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) latido(); });
})();