require('dotenv').config({ quiet: true });
const express = require('express');
const mysql = require('mysql2/promise');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const crypto = require('crypto');
const webpush = require('web-push');
const path = require('path');
const fs = require('fs');

const EN_RAILWAY = !!process.env.RAILWAY_ENVIRONMENT;
const PROD = process.env.NODE_ENV === 'production' || EN_RAILWAY;
const CODIGO = process.env.CODIGO_REGISTRO || '';
const DIAS_SESION = 30;

const app = express();
app.disable('x-powered-by');
// Si lo publicas detrás de Railway/Render/etc. pon TRUST_PROXY=1 en las variables
if (process.env.TRUST_PROXY || EN_RAILWAY) app.set('trust proxy', 1);

// ---------- Cabeceras de seguridad (helmet + CSP) ----------
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", 'https://fonts.googleapis.com'],
      fontSrc: ['https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      mediaSrc: ["'self'", 'blob:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"]
    }
  },
  hsts: PROD ? { maxAge: 15552000, includeSubDomains: true } : false,
  referrerPolicy: { policy: 'no-referrer' }
}));
app.use(express.json({ limit: '20kb' }));

const db = mysql.createPool({
  host: process.env.DB_HOST || process.env.MYSQLHOST || 'localhost',
  port: Number(process.env.DB_PORT || process.env.MYSQLPORT || 3306),
  user: process.env.DB_USER || process.env.MYSQLUSER || 'root',
  password: process.env.DB_PASS || process.env.MYSQLPASSWORD || '1234',
  database: process.env.DB_NAME || process.env.MYSQLDATABASE || 'album_nosotros',
  waitForConnections: true,
  connectionLimit: 10
});

// ---------- Carpeta de fotos (FUERA de public: solo se ven con sesión) ----------
// En Railway las fotos deben ir en un Volume (si no, se borran en cada despliegue)
const dir = process.env.UPLOADS_DIR
  || (process.env.RAILWAY_VOLUME_MOUNT_PATH && path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH, 'uploads'))
  || path.join(__dirname, 'uploads');
fs.mkdirSync(dir, { recursive: true });
// Si venías de la versión anterior, mueve las fotos viejas a la carpeta protegida
const viejo = path.join(__dirname, 'public', 'uploads');
if (fs.existsSync(viejo)) {
  for (const f of fs.readdirSync(viejo)) {
    try { fs.renameSync(path.join(viejo, f), path.join(dir, f)); } catch (e) {}
  }
}

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const VID = { 'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov' };
const upload = multer({
  storage: multer.diskStorage({
    destination: dir,
    filename: (req, f, cb) => cb(null, crypto.randomBytes(16).toString('hex') + (EXT[f.mimetype] || VID[f.mimetype]))
  }),
  limits: { fileSize: 100 * 1024 * 1024, files: 20, fields: 5 }, // fotos: 10 MB (se revisa abajo) · videos: 100 MB
  fileFilter: (req, f, cb) => cb(null, !!(EXT[f.mimetype] || VID[f.mimetype]))
});

// Comprueba que el archivo de verdad sea una imagen (no basta con lo que diga el navegador)
function esImagen(ruta) {
  try {
    const fd = fs.openSync(ruta, 'r'); const b = Buffer.alloc(12);
    fs.readSync(fd, b, 0, 12, 0); fs.closeSync(fd);
    return (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF)                       // jpg
      || (b.slice(0, 4).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47])))             // png
      || b.slice(0, 4).toString() === 'GIF8'                                        // gif
      || (b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP'); // webp
  } catch (e) { return false; }
}
const borrar = ruta => fs.unlink(ruta, () => {});

// Comprueba que un video de verdad sea un video (mp4/mov tienen "ftyp"; webm empieza con 1A 45 DF A3)
function esVideo(ruta) {
  try {
    const fd = fs.openSync(ruta, 'r'); const b = Buffer.alloc(12);
    fs.readSync(fd, b, 0, 12, 0); fs.closeSync(fd);
    return b.slice(4, 8).toString() === 'ftyp' || (b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3);
  } catch (e) { return false; }
}
const MAX_FOTO = 10 * 1024 * 1024;
// Foto (hasta 10 MB) o video (hasta 100 MB), y que el contenido coincida con el tipo
const archivoValido = f => /\.(mp4|webm|mov)$/.test(f.filename) ? esVideo(f.path) : (f.size <= MAX_FOTO && esImagen(f.path));

// ---------- Protección contra ataques de fuerza bruta ----------
const msgLimite = { error: 'Demasiados intentos. Espera un rato e inténtalo de nuevo.' };
const limAcceso = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: msgLimite });
const limRegistro = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: msgLimite });
const limApi = rateLimit({ windowMs: 60 * 1000, limit: 240, standardHeaders: true, legacyHeaders: false, message: msgLimite });
// Bloqueo por nombre: 5 fallos seguidos = 15 min de espera (aunque cambien de IP)
const fallos = new Map();
const bloqueado = n => { const f = fallos.get(n); return f && f.hasta > Date.now(); };
const falló = n => {
  const f = fallos.get(n) || { n: 0, hasta: 0 };
  f.n++; if (f.n >= 5) { f.hasta = Date.now() + 15 * 60 * 1000; f.n = 0; }
  fallos.set(n, f);
};

// ---------- Todo lo de /api ----------
app.use('/api', limApi, (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    // Anti-CSRF: un sitio de otra persona no puede mandar esta cabecera ni este origen
    if (req.get('x-requested-with') !== 'album') return res.status(403).json({ error: 'Solicitud no permitida' });
    const o = req.get('origin');
    if (o) { try { if (new URL(o).host !== req.get('host')) return res.status(403).json({ error: 'Solicitud no permitida' }); } catch (e) { return res.status(403).json({ error: 'Solicitud no permitida' }); } }
  }
  next();
});

// ---------- Sesiones (cookie httpOnly; en la BD solo se guarda el hash) ----------
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
async function abrirSesion(res, personaId) {
  const token = crypto.randomBytes(32).toString('hex');
  await db.query('INSERT INTO sesiones (token_hash, persona_id, expira) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? DAY))',
    [sha(token), personaId, DIAS_SESION]);
  res.cookie('sid', token, { httpOnly: true, sameSite: 'strict', secure: PROD, maxAge: DIAS_SESION * 864e5, path: '/' });
}
function tokenDe(req) {
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)sid=([a-f0-9]{64})(?:;|$)/);
  return m ? m[1] : null;
}
async function auth(req, res, next) {
  const t = tokenDe(req);
  if (!t) return res.status(401).json({ error: 'Inicia sesión' });
  const [r] = await db.query(
    'SELECT p.id, p.nombre FROM sesiones s JOIN personas p ON p.id = s.persona_id WHERE s.token_hash = ? AND s.expira > NOW()', [sha(t)]);
  if (!r.length) { res.clearCookie('sid', { path: '/' }); return res.status(401).json({ error: 'Inicia sesión' }); }
  req.user = r[0];
  next();
}

const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const igualSeguro = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());
const HASH_FALSO = bcrypt.hashSync('relleno-para-igualar-tiempos', 12);

// ---------- AVISOS PUSH (llegan aunque la página esté cerrada) ----------
// Las claves VAPID se crean solas la primera vez y se guardan en la base de datos
// (o puedes ponerlas tú en VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY).
let VAPID_PUB = process.env.VAPID_PUBLIC_KEY || '';
let VAPID_PRIV = process.env.VAPID_PRIVATE_KEY || '';
let PUSH = false;
// Solo se aceptan los servidores de avisos de los navegadores conocidos
const PUSH_HOSTS = /^https:\/\/(fcm\.googleapis\.com|android\.googleapis\.com|[\w.-]+\.push\.services\.mozilla\.com|[\w.-]+\.notify\.windows\.com|[\w.-]+\.push\.apple\.com)\//;

async function prepararPush() {
  try {
    if (!VAPID_PUB || !VAPID_PRIV) {
      const [r] = await db.query("SELECT clave, valor FROM ajustes WHERE clave IN ('vapid_pub', 'vapid_priv')");
      const g = k => (r.find(x => x.clave === k) || {}).valor;
      if (g('vapid_pub') && g('vapid_priv')) { VAPID_PUB = g('vapid_pub'); VAPID_PRIV = g('vapid_priv'); }
      else {
        const k = webpush.generateVAPIDKeys();
        await db.query("INSERT IGNORE INTO ajustes (clave, valor) VALUES ('vapid_pub', ?), ('vapid_priv', ?)", [k.publicKey, k.privateKey]);
        VAPID_PUB = k.publicKey; VAPID_PRIV = k.privateKey;
      }
    }
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:album@example.com', VAPID_PUB, VAPID_PRIV);
    PUSH = true;
  } catch (e) { console.warn('Avisos push desactivados:', e.message); }
}

// Manda el aviso a todos los dispositivos de la OTRA persona
async function enviarPush(de, payload) {
  if (!PUSH) return;
  try {
    const [subs] = await db.query('SELECT p.endpoint_hash, p.endpoint, p.p256dh, p.auth FROM push_subs p JOIN sesiones s ON s.token_hash = p.sesion_hash WHERE p.persona_id <> ? AND s.expira > NOW()', [de.id]);
    const cuerpo = JSON.stringify(payload);
    await Promise.all(subs.map(async s => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, cuerpo, { TTL: 86400, urgency: 'high', timeout: 10000 });
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) await db.query('DELETE FROM push_subs WHERE endpoint_hash = ?', [s.endpoint_hash]);
        else console.warn('Aviso push no enviado:', e.statusCode || e.message);
      }
    }));
  } catch (e) { console.warn('Aviso push falló:', e.message); }
}


// ---------- Crear cuenta (solo 2 personas y con el código secreto) ----------
app.post('/api/registro', limRegistro, async (req, res) => {
  const b = req.body || {};
  if (!CODIGO) return res.status(503).json({ error: 'El registro está desactivado (falta CODIGO_REGISTRO en .env)' });
  const nombre = texto(b.nombre, 20).replace(/\s+/g, ' ');
  const pass = typeof b.password === 'string' ? b.password : '';
  const codigo = typeof b.codigo === 'string' ? b.codigo : '';
  if (!igualSeguro(codigo, CODIGO)) return res.status(403).json({ error: 'Código incorrecto' });
  if (nombre.length < 2) return res.status(400).json({ error: 'Escribe tu nombre' });
  if (pass.length < 8 || Buffer.byteLength(pass) > 72) return res.status(400).json({ error: 'La contraseña debe tener entre 8 y 72 caracteres' });
  const [n] = await db.query('SELECT COUNT(*) AS n FROM personas');
  if (n[0].n >= 2) return res.status(409).json({ error: 'Este álbum es solo para dos corazones' });
  const [ya] = await db.query('SELECT 1 FROM personas WHERE nombre = ?', [nombre]);
  if (ya.length) return res.status(409).json({ error: 'Ese nombre ya está en uso' });
  const hash = await bcrypt.hash(pass, 12);
  const [ins] = await db.query('INSERT INTO personas (nombre, password_hash) VALUES (?, ?)', [nombre, hash]);
  await abrirSesion(res, ins.insertId);
  res.json({ nombre });
});

// ---------- Entrar ----------
app.post('/api/login', limAcceso, async (req, res) => {
  const b = req.body || {};
  const nombre = texto(b.nombre, 20).replace(/\s+/g, ' ');
  const pass = typeof b.password === 'string' ? b.password.slice(0, 200) : '';
  const clave = nombre.toLowerCase();
  if (bloqueado(clave)) return res.status(429).json({ error: 'Demasiados intentos. Espera 15 minutos.' });
  const [r] = await db.query('SELECT id, nombre, password_hash FROM personas WHERE nombre = ?', [nombre]);
  // Siempre se hace la comparación (aunque el nombre no exista) para no revelar qué nombres existen
  const ok = await bcrypt.compare(pass, r.length ? r[0].password_hash : HASH_FALSO);
  if (!r.length || !ok) { falló(clave); return res.status(401).json({ error: 'Nombre o contraseña incorrectos' }); }
  fallos.delete(clave);
  await abrirSesion(res, r[0].id);
  res.json({ nombre: r[0].nombre });
});

app.post('/api/salir', async (req, res) => {
  const t = tokenDe(req);
  if (t) await db.query('DELETE FROM sesiones WHERE token_hash = ?', [sha(t)]);
  res.clearCookie('sid', { path: '/' });
  res.json({ ok: true });
});

app.get('/api/yo', auth, (req, res) => res.json({ nombre: req.user.nombre }));

// A partir de aquí TODO requiere sesión
// ---------- PRESENCIA: quién está en la página ahora mismo ----------
// Cada página manda un "latido" cada pocos segundos mientras está a la vista; si pasan 25 s sin latido, la persona sale de línea
const presencia = new Map(); // id de persona -> { t: último latido, donde, esc: última vez que escribió, bd: último guardado en la base }
const LUGARES = ['album', 'chat', 'cartas'];
app.post('/api/presencia', auth, async (req, res) => {
  const b = req.body || {};
  const ahora = Date.now();
  const antes = presencia.get(req.user.id) || { esc: 0, bd: 0 };
  const yo = { t: ahora, donde: LUGARES.includes(b.donde) ? b.donde : 'album', esc: b.fin ? 0 : (b.escribiendo ? ahora : antes.esc), bd: antes.bd };
  if (ahora - antes.bd > 60000) { // guarda "última vez" en la base como máximo una vez por minuto
    yo.bd = ahora;
    db.query('UPDATE personas SET ultima_vez = NOW() WHERE id = ?', [req.user.id]).catch(() => {});
  }
  presencia.set(req.user.id, yo);
  // Y de paso devuelve cómo está la OTRA persona
  const [o] = await db.query('SELECT id, nombre, ultima_vez FROM personas WHERE id <> ? ORDER BY id LIMIT 1', [req.user.id]);
  if (!o.length) return res.json({ nombre: null });
  const p = presencia.get(o[0].id);
  const enLinea = !!p && ahora - p.t < 25000;
  res.json({
    nombre: o[0].nombre,
    enLinea,
    donde: enLinea ? p.donde : null,
    escribiendo: enLinea && p.donde === 'chat' && ahora - p.esc < 6000,
    ultimaVez: enLinea ? null : (p ? new Date(p.t) : o[0].ultima_vez)
  });
});

// ---------- SORPRESAS DE ANIVERSARIO ----------
// Cada quien prepara las suyas (una por aniversario) y SOLO quien la prepara puede editarla, abrirla o cerrarla.
// La otra persona ve el 🎁 pero el servidor no le entrega el contenido hasta que su autor la abre.
function leerSorpresaArchivo() { // solo se usa una vez, para pasar la primera sorpresa (sorpresa.json) a la base de datos
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'sorpresa.json'), 'utf8')); } catch (e) { return null; }
}
function limpiarContenido(c) {
  c = c && typeof c === 'object' ? c : {};
  const txt = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
  const lista = (v, max, f) => (Array.isArray(v) ? v : []).slice(0, max).map(f).filter(Boolean);
  return {
    inicio: typeof c.inicio === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.inicio) ? c.inicio : '2025-12-24',
    titulo: txt(c.titulo, 120),
    carta: lista(c.carta, 12, p => txt(p, 1500)),
    razones: lista(c.razones, 40, p => txt(p, 200)),
    mensajes: lista(c.mensajes, 40, p => txt(p, 200)),
    fotos: lista(c.fotos, 40, p => typeof p === 'string' && /^[\w-]+\.(jpg|png|webp|gif)$/.test(p) ? p : null),
    momentos: lista(c.momentos, 30, m => m && txt(m.t, 120) ? { f: txt(m.f, 20), t: txt(m.t, 120), d: txt(m.d, 400) } : null),
    sorpresas: lista(c.sorpresas, 20, x => x && txt(x.t, 120) ? { e: txt(x.e, 8) || '🎁', t: txt(x.t, 120), d: txt(x.d, 400) } : null),
    promesas: lista(c.promesas, 30, p => txt(p, 300)),
    final: txt(c.final, 200)
  };
}
// Música de fondo de la sorpresa: vive en /media (fuera de /public) y solo la escucha quien inició sesión
app.get('/api/musica', auth, (req, res) => {
  res.set('Cache-Control', 'private, max-age=86400');
  res.sendFile(path.join(__dirname, 'media', 'fondo.mp3'), err => { if (err && !res.headersSent) res.status(404).end(); });
});
app.get('/api/sorpresas', auth, async (req, res) => {
  const [rows] = await db.query(`SELECT s.id, s.persona_id, s.anio, s.contenido, s.abierta, p.nombre AS autor
    FROM sorpresas s JOIN personas p ON p.id = s.persona_id ORDER BY s.anio DESC, s.id DESC`);
  const [o] = await db.query('SELECT nombre FROM personas WHERE id <> ? ORDER BY id LIMIT 1', [req.user.id]);
  const mias = [], paraMi = [];
  rows.forEach(r => {
    const base = { id: r.id, anio: r.anio, abierta: !!r.abierta, autor: r.autor };
    if (r.persona_id === req.user.id) mias.push({ ...base, contenido: JSON.parse(r.contenido) });
    else paraMi.push({ ...base, contenido: r.abierta ? JSON.parse(r.contenido) : null }); // cerrada = no se entrega el texto
  });
  res.json({ yo: req.user.nombre, otro: o.length ? o[0].nombre : null, mias, paraMi });
});
app.post('/api/sorpresas', auth, async (req, res) => {
  const anio = parseInt(req.body && req.body.anio, 10);
  if (!(anio >= 1 && anio <= 99)) return res.status(400).json({ error: 'Número de aniversario inválido' });
  try {
    const [r] = await db.query('INSERT INTO sorpresas (persona_id, anio, contenido) VALUES (?, ?, ?)',
      [req.user.id, anio, JSON.stringify(limpiarContenido(req.body.contenido))]);
    res.json({ id: r.insertId });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Ya tienes una sorpresa para ese aniversario' });
    throw e;
  }
});
app.put('/api/sorpresas/:id', auth, async (req, res) => {
  const [r] = await db.query('SELECT persona_id, abierta FROM sorpresas WHERE id = ?', [req.params.id]);
  if (!r.length) return res.status(404).json({ error: 'No existe' });
  if (r[0].persona_id !== req.user.id) return res.status(403).json({ error: 'Solo quien la preparó puede cambiarla o abrirla' });
  if (req.body.contenido) await db.query('UPDATE sorpresas SET contenido = ? WHERE id = ?', [JSON.stringify(limpiarContenido(req.body.contenido)), req.params.id]);
  if (typeof req.body.abierta === 'boolean') {
    await db.query('UPDATE sorpresas SET abierta = ? WHERE id = ?', [req.body.abierta ? 1 : 0, req.params.id]);
    if (req.body.abierta && !r[0].abierta)
      enviarPush(req.user, { titulo: '🎁 ' + req.user.nombre + ' te abrió una sorpresa', texto: 'Toca para verla', url: '/', tag: 'sorpresa' });
  }
  res.json({ ok: true });
});
app.delete('/api/sorpresas/:id', auth, async (req, res) => {
  const [r] = await db.query('DELETE FROM sorpresas WHERE id = ? AND persona_id = ?', [req.params.id, req.user.id]);
  if (!r.affectedRows) return res.status(403).json({ error: 'No se pudo borrar' });
  res.json({ ok: true });
});

app.get('/api/personas', auth, async (req, res) => {
  const [rows] = await db.query('SELECT nombre FROM personas ORDER BY id');
  res.json(rows.map(r => r.nombre));
});

// ---------- AVISOS PUSH: suscribir / quitar este dispositivo ----------
app.get('/api/push/clave', auth, (req, res) => res.json({ clave: PUSH ? VAPID_PUB : null }));

app.post('/api/push/suscribir', auth, async (req, res) => {
  if (!PUSH) return res.status(503).json({ error: 'Los avisos no están disponibles' });
  const b = req.body || {}, k = b.keys || {};
  const endpoint = typeof b.endpoint === 'string' ? b.endpoint : '';
  if (endpoint.length > 1000 || !PUSH_HOSTS.test(endpoint) ||
      typeof k.p256dh !== 'string' || typeof k.auth !== 'string' || k.p256dh.length > 200 || k.auth.length > 100)
    return res.status(400).json({ error: 'Suscripción inválida' });
  await db.query('REPLACE INTO push_subs (endpoint_hash, persona_id, endpoint, p256dh, auth, sesion_hash) VALUES (?, ?, ?, ?, ?, ?)',
    [sha(endpoint), req.user.id, endpoint, k.p256dh, k.auth, sha(tokenDe(req))]);
  res.json({ ok: true });
});

app.post('/api/push/baja', auth, async (req, res) => {
  const e = typeof (req.body || {}).endpoint === 'string' ? req.body.endpoint : '';
  await db.query('DELETE FROM push_subs WHERE endpoint_hash = ? AND persona_id = ?', [sha(e), req.user.id]);
  res.json({ ok: true });
});

// ---------- FOTOS ----------
app.get('/api/fotos', auth, async (req, res) => {
  const [rows] = await db.query('SELECT * FROM fotos ORDER BY creado_en DESC, id DESC');
  res.json(rows);
});

app.post('/api/fotos', auth, upload.array('foto', 20), async (req, res) => {
  const archivos = req.files || [];
  // Cada archivo trae su propio mensaje (en el mismo orden); si falta, se usa el mensaje general
  const general = texto(req.body.descripcion, 200);
  let propios = [];
  try { propios = JSON.parse(req.body.descripciones); } catch (e) {}
  if (!Array.isArray(propios)) propios = [];
  const validos = [];
  archivos.forEach((f, i) => {
    if (archivoValido(f)) validos.push({ f, d: texto(propios[i], 200) || general });
    else borrar(f.path);
  });
  if (!validos.length) return res.status(400).json({ error: 'No se pudo subir: las fotos pueden pesar hasta 10 MB y los videos (MP4, WEBM o MOV) hasta 100 MB' });
  // Se guardan de atrás hacia adelante para que en el álbum salgan en el mismo orden en que las elegiste
  for (const v of [...validos].reverse())
    await db.query('INSERT INTO fotos (autor, descripcion, archivo) VALUES (?, ?, ?)', [req.user.nombre, v.d, v.f.filename]);
  const solo = validos.length === 1 ? validos[0].f : null;
  const titulo = !solo ? '🌷 ' + req.user.nombre + ' subió ' + validos.length + ' archivos nuevos'
    : /\.(mp4|webm|mov)$/.test(solo.filename) ? '🎬 ' + req.user.nombre + ' subió un video nuevo'
    : '🌷 ' + req.user.nombre + ' subió una foto nueva';
  enviarPush(req.user, { titulo, texto: validos[0].d.slice(0, 100), url: '/', tag: 'foto' });
  res.json({ ok: true, subidas: validos.length, rechazadas: archivos.length - validos.length });
});

app.put('/api/fotos/:id', auth, upload.single('foto'), async (req, res) => {
  const quitarNueva = () => { if (req.file) borrar(req.file.path); };
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) { quitarNueva(); return res.status(400).json({ error: 'Datos inválidos' }); }
  const [rows] = await db.query('SELECT archivo FROM fotos WHERE id = ?', [id]);
  if (!rows.length) { quitarNueva(); return res.status(404).json({ error: 'No existe' }); }
  const desc = texto(req.body.descripcion, 200);
  if (req.file) {
    if (!archivoValido(req.file)) { quitarNueva(); return res.status(400).json({ error: 'Archivo no válido (foto hasta 10 MB; video MP4, WEBM o MOV hasta 100 MB)' }); }
    await db.query('UPDATE fotos SET descripcion = ?, archivo = ? WHERE id = ?', [desc, req.file.filename, id]);
    borrar(path.join(dir, path.basename(rows[0].archivo)));
  } else {
    await db.query('UPDATE fotos SET descripcion = ? WHERE id = ?', [desc, id]);
  }
  res.json({ ok: true });
});

app.delete('/api/fotos/:id', auth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Datos inválidos' });
  const [rows] = await db.query('SELECT archivo FROM fotos WHERE id = ?', [id]);
  if (!rows.length) return res.status(404).json({ error: 'No existe' });
  await db.query('DELETE FROM fotos WHERE id = ?', [id]);
  borrar(path.join(dir, path.basename(rows[0].archivo)));
  res.json({ ok: true });
});

// Las imágenes solo se entregan con sesión iniciada
app.get('/uploads/:f', auth, (req, res) => {
  if (!/^[\w-]+\.(jpg|png|webp|gif|mp4|webm|mov)$/.test(req.params.f)) return res.status(404).end();
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=86400' });
  res.sendFile(req.params.f, { root: dir, dotfiles: 'deny' }, err => { if (err && !res.headersSent) res.status(404).end(); });
});

// ---------- MENSAJES ----------
app.get('/api/mensajes', auth, async (req, res) => {
  // Quien pide los mensajes ya los recibió: los del OTRO quedan como "entregados" (✓✓ gris para él)
  await db.query('UPDATE mensajes SET entregado = 1 WHERE autor <> ? AND entregado = 0', [req.user.nombre]);
  // r_autor / r_texto = el mensaje al que se está respondiendo (para mostrar la "cita" como en WhatsApp)
  const [rows] = await db.query(`SELECT m.*, r.autor AS r_autor, LEFT(r.texto, 150) AS r_texto
    FROM (SELECT * FROM mensajes ORDER BY id DESC LIMIT 200) m
    LEFT JOIN mensajes r ON r.id = m.responde_a
    ORDER BY m.id ASC`);
  res.json(rows);
});

// Quien abre el chat marca como leídos los mensajes del OTRO (así el otro ve ✓✓ azul)
app.put('/api/mensajes/leidos', auth, async (req, res) => {
  await db.query('UPDATE mensajes SET leido = 1, entregado = 1 WHERE autor <> ? AND leido = 0', [req.user.nombre]);
  res.json({ ok: true });
});

// El celular avisa que ya recibió el mensaje, aunque la página esté cerrada (lo manda el service worker): ✓✓ gris
app.put('/api/mensajes/entregados', auth, async (req, res) => {
  await db.query('UPDATE mensajes SET entregado = 1 WHERE autor <> ? AND entregado = 0', [req.user.nombre]);
  res.json({ ok: true });
});

app.post('/api/mensajes', auth, async (req, res) => {
  const b = req.body || {};
  const t = texto(b.texto, 500);
  if (!t) return res.status(400).json({ error: 'Datos inválidos' });
  // Si es una respuesta, el mensaje original tiene que existir
  let resp = null;
  if (b.responde_a !== undefined && b.responde_a !== null) {
    const id = Number(b.responde_a);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Datos inválidos' });
    const [ex] = await db.query('SELECT id FROM mensajes WHERE id = ?', [id]);
    if (ex.length) resp = id;
  }
  await db.query('INSERT INTO mensajes (autor, texto, responde_a) VALUES (?, ?, ?)', [req.user.nombre, t, resp]);
  enviarPush(req.user, { titulo: '💞 ' + req.user.nombre + ' te escribió', texto: t.slice(0, 120), url: '/mensajes.html', tag: 'mensaje' });
  res.json({ ok: true });
});

// ---------- CARTAS ----------
app.get('/api/cartas', auth, async (req, res) => {
  const [rows] = await db.query('SELECT * FROM cartas ORDER BY id DESC');
  res.json(rows);
});

app.post('/api/cartas', auth, async (req, res) => {
  const b = req.body || {};
  const asunto = texto(b.asunto, 100), t = texto(b.texto, 2000);
  if (!asunto || !t) return res.status(400).json({ error: 'Datos inválidos' });
  await db.query('INSERT INTO cartas (autor, asunto, texto) VALUES (?, ?, ?)', [req.user.nombre, asunto, t]);
  enviarPush(req.user, { titulo: '💌 ' + req.user.nombre + ' te envió una carta', texto: asunto, url: '/cartas.html', tag: 'carta' });
  res.json({ ok: true });
});

app.put('/api/cartas/:id/leida', auth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Datos inválidos' });
  // Solo quien RECIBE la carta puede marcarla como leída
  await db.query('UPDATE cartas SET leida = 1 WHERE id = ? AND autor <> ?', [id, req.user.nombre]);
  res.json({ ok: true });
});

app.use('/api', (req, res) => res.status(404).json({ error: 'No existe' }));

app.get('/health', (req, res) => res.type('text').send('ok'));

// ---------- Páginas (HTML/CSS/JS públicos: no contienen datos privados) ----------
app.use(express.static(path.join(__dirname, 'public'), { dotfiles: 'ignore' }));

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) return res.status(400).json({ error: 'Archivo demasiado pesado o no válido (videos hasta 100 MB; máximo 20 archivos a la vez)' });
  if (err.type === 'entity.too.large' || err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Datos inválidos' });
  console.error(err);
  res.status(500).json({ error: 'Error del servidor' });
});

// ---------- Arranque: crea/actualiza las tablas solo ----------
async function iniciar() {
  await db.query(`CREATE TABLE IF NOT EXISTS fotos (
    id INT AUTO_INCREMENT PRIMARY KEY, autor VARCHAR(20) NOT NULL, descripcion VARCHAR(200) DEFAULT '',
    archivo VARCHAR(120) NOT NULL, creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await db.query(`CREATE TABLE IF NOT EXISTS mensajes (
    id INT AUTO_INCREMENT PRIMARY KEY, autor VARCHAR(20) NOT NULL, texto VARCHAR(500) NOT NULL,
    creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  const [cl] = await db.query(`SELECT COUNT(*) AS n FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'mensajes' AND column_name = 'leido'`);
  if (!cl[0].n) await db.query('ALTER TABLE mensajes ADD COLUMN leido TINYINT(1) NOT NULL DEFAULT 0');
  const [cr] = await db.query(`SELECT COUNT(*) AS n FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'mensajes' AND column_name = 'responde_a'`);
  if (!cr[0].n) await db.query('ALTER TABLE mensajes ADD COLUMN responde_a INT NULL');
  const [ce] = await db.query(`SELECT COUNT(*) AS n FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'mensajes' AND column_name = 'entregado'`);
  if (!ce[0].n) {
    await db.query('ALTER TABLE mensajes ADD COLUMN entregado TINYINT(1) NOT NULL DEFAULT 0');
    await db.query('UPDATE mensajes SET entregado = 1'); // los mensajes de antes ya se entregaron
  }
  await db.query(`CREATE TABLE IF NOT EXISTS cartas (
    id INT AUTO_INCREMENT PRIMARY KEY, autor VARCHAR(20) NOT NULL, asunto VARCHAR(100) NOT NULL, texto TEXT NOT NULL,
    leida TINYINT(1) NOT NULL DEFAULT 0, creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await db.query(`CREATE TABLE IF NOT EXISTS personas (
    id INT AUTO_INCREMENT PRIMARY KEY, nombre VARCHAR(20) NOT NULL UNIQUE,
    creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  const [c] = await db.query(`SELECT COUNT(*) AS n FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'personas' AND column_name = 'password_hash'`);
  if (!c[0].n) await db.query('ALTER TABLE personas ADD COLUMN password_hash VARCHAR(100) NULL');
  const [cu] = await db.query(`SELECT COUNT(*) AS n FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'personas' AND column_name = 'ultima_vez'`);
  if (!cu[0].n) await db.query('ALTER TABLE personas ADD COLUMN ultima_vez TIMESTAMP NULL DEFAULT NULL');
  // Cuentas de la versión anterior (sin contraseña) se descartan: se vuelven a crear con contraseña
  await db.query('DELETE FROM personas WHERE password_hash IS NULL');
  await db.query(`CREATE TABLE IF NOT EXISTS sesiones (
    token_hash CHAR(64) PRIMARY KEY, persona_id INT NOT NULL,
    creada TIMESTAMP DEFAULT CURRENT_TIMESTAMP, expira DATETIME NOT NULL,
    FOREIGN KEY (persona_id) REFERENCES personas(id) ON DELETE CASCADE
  ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await db.query(`CREATE TABLE IF NOT EXISTS ajustes (
    clave VARCHAR(50) PRIMARY KEY, valor TEXT NOT NULL
  ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await db.query(`CREATE TABLE IF NOT EXISTS push_subs (
    endpoint_hash CHAR(64) PRIMARY KEY, persona_id INT NOT NULL, endpoint TEXT NOT NULL,
    p256dh VARCHAR(200) NOT NULL, auth VARCHAR(100) NOT NULL, creada TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (persona_id) REFERENCES personas(id) ON DELETE CASCADE
  ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  const [ps] = await db.query(`SELECT COUNT(*) AS n FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'push_subs' AND column_name = 'sesion_hash'`);
  if (!ps[0].n) {
    // Los avisos viejos no estaban ligados a ninguna sesión: se descartan y cada dispositivo se vuelve a suscribir al entrar
    await db.query('DELETE FROM push_subs');
    await db.query('ALTER TABLE push_subs ADD COLUMN sesion_hash CHAR(64) NOT NULL');
    await db.query('ALTER TABLE push_subs ADD CONSTRAINT fk_push_sesion FOREIGN KEY (sesion_hash) REFERENCES sesiones(token_hash) ON DELETE CASCADE');
  }
  await db.query(`CREATE TABLE IF NOT EXISTS sorpresas (
    id INT AUTO_INCREMENT PRIMARY KEY, persona_id INT NOT NULL, anio INT NOT NULL,
    contenido MEDIUMTEXT NOT NULL, abierta TINYINT(1) NOT NULL DEFAULT 0,
    actualizada TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_sorpresa (persona_id, anio),
    FOREIGN KEY (persona_id) REFERENCES personas(id) ON DELETE CASCADE
  ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  // La primera vez, la sorpresa de sorpresa.json pasa a la base de datos (aniversario 1), a nombre de quien la preparó
  const [hay] = await db.query('SELECT COUNT(*) AS n FROM sorpresas');
  const viejo = leerSorpresaArchivo();
  if (!hay[0].n && viejo) {
    const [ps] = await db.query('SELECT id, nombre FROM personas ORDER BY id');
    const ADMIN = (process.env.ADMIN_NOMBRE || '').trim().toLowerCase();
    const dueno = ps.find(p => ADMIN && p.nombre.toLowerCase() === ADMIN) || ps[0];
    if (dueno) {
      const [ab] = await db.query("SELECT valor FROM ajustes WHERE clave = 'sorpresa_abierta'");
      await db.query('INSERT INTO sorpresas (persona_id, anio, contenido, abierta) VALUES (?, 1, ?, ?)',
        [dueno.id, JSON.stringify(limpiarContenido(viejo)), ab.length && ab[0].valor === '1' ? 1 : 0]);
    }
  }
  await prepararPush();
  const limpiar = () => db.query('DELETE FROM sesiones WHERE expira < NOW()').catch(() => {});
  limpiar(); setInterval(limpiar, 6 * 3600 * 1000);
}

const port = process.env.PORT || 3000;
async function conReintentos(n = 10) {
  for (let i = 1; ; i++) {
    try { return await iniciar(); }
    catch (e) {
      if (i >= n) throw e;
      console.warn(`MySQL aún no responde (${e.code || e.message}). Reintento ${i}/${n - 1} en 3 s...`);
      await new Promise(r => setTimeout(r, 3000));
    }
  }
}
conReintentos()
  .then(() => app.listen(port, () => {
    console.log('Álbum listo en el puerto ' + port + ' · fotos en ' + dir);
    if (!CODIGO) console.warn('AVISO: pon CODIGO_REGISTRO en las variables para poder crear las cuentas.');
    if (!PROD) console.warn('AVISO: modo desarrollo. Al publicarlo usa NODE_ENV=production y HTTPS.');
  }))
  .catch(e => { console.error('No pude preparar MySQL:', e.message); process.exit(1); });