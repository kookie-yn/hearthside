'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const ROOT = __dirname;
const DATA_ROOT = process.env.DATA_ROOT || ROOT;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(DATA_ROOT, 'data');
const UPLOAD_DIR = path.join(DATA_ROOT, 'uploads');
const OG_DIR = path.join(DATA_DIR, 'og');
const DATA_FILE = path.join(DATA_DIR, 'hearths.json');
const PORT = Number(process.env.PORT) || 3000;

const BROWSER = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
].find((candidate) => fs.existsSync(candidate));

const MAX_BODY = 14 * 1024 * 1024;
const MAX_PHOTO = 6 * 1024 * 1024;
const MAX_AUDIO = 12 * 1024 * 1024;
const TEXT_LIMIT = 500;
const NAME_LIMIT = 24;

const STOCKING_STYLES = new Set(['red', 'plaid', 'knit', 'snow', 'gold', 'holly', 'dots', 'stars']);
const TRIMS = new Set(['fur', 'velvet', 'knit', 'brass']);

const MIME_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3'
};
const PHOTO_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const AUDIO_MIMES = new Set(['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg']);
const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.webm': 'audio/webm',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg'
};

for (const dir of [PUBLIC_DIR, DATA_DIR, UPLOAD_DIR, OG_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

let db;
try {
  db = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  if (!db || typeof db !== 'object' || !db.hearths) db = { hearths: {} };
} catch {
  db = { hearths: {} };
}

function save() {
  const tmp = path.join(DATA_DIR, `hearths.${crypto.randomBytes(4).toString('hex')}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}

function newId(bytes = 6) {
  return crypto.randomBytes(bytes).toString('hex');
}

function clean(value, limit) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, limit);
}

function christmasUnlock() {
  const now = new Date();
  let date = new Date(now.getFullYear(), 11, 25, 8, 0, 0, 0);
  if (date <= now) date = new Date(now.getFullYear() + 1, 11, 25, 8, 0, 0, 0);
  return date.toISOString();
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function fail(res, status, message) {
  sendJson(res, status, { error: message });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('That gift is too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(new Error('Invalid request.'));
      }
    });
    req.on('error', reject);
  });
}

function parseDataUrl(value, allowed, maxBytes) {
  if (!value) return null;
  if (typeof value !== 'string') throw new Error('Invalid attachment.');
  const match = /^data:([^;,]+)(;[^,]*)?;base64,([A-Za-z0-9+/=\s]+)$/.exec(value);
  if (!match) throw new Error('Invalid attachment format.');
  const mime = match[1].toLowerCase();
  if (!allowed.has(mime)) throw new Error('That file type is not supported.');
  const buffer = Buffer.from(match[3].replace(/\s/g, ''), 'base64');
  if (!buffer.length) throw new Error('That file is empty.');
  if (buffer.length > maxBytes) throw new Error('That file is too large.');
  return { mime, buffer, ext: MIME_EXT[mime] };
}

function isUnlocked(hearth) {
  return Boolean(hearth.forceUnlock) || Date.now() >= Date.parse(hearth.unlockAt);
}

function isOwner(hearth, key) {
  return Boolean(key) && key === hearth.ownerKey;
}

function publicView(hearth, key) {
  const unlocked = isUnlocked(hearth);
  const owner = isOwner(hearth, key);
  return {
    id: hearth.id,
    title: hearth.title,
    ownerName: hearth.ownerName,
    createdAt: hearth.createdAt,
    unlockAt: hearth.unlockAt,
    unlocked,
    owner,
    stockings: Object.values(hearth.stockings).map((stocking) => ({
      id: stocking.id,
      name: stocking.name,
      style: stocking.style,
      trim: stocking.trim,
      pompom: stocking.pompom,
      createdAt: stocking.createdAt,
      giftCount: stocking.gifts.length,
      hasGifts: stocking.gifts.length > 0
    }))
  };
}

function serveStatic(res, filename) {
  const file = path.join(PUBLIC_DIR, filename);
  if (!fs.existsSync(file)) return fail(res, 404, 'Not found.');
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, {
    'Content-Type': CONTENT_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache'
  });
  fs.createReadStream(file).pipe(res);
}

function escapeXml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
  }[char]));
}

function ogDetails(hearth) {
  if (hearth) {
    const title = hearth.title.length > 26 ? `${hearth.title.slice(0, 25)}…` : hearth.title;
    const count = Object.keys(hearth.stockings || {}).length;
    return {
      title,
      subtitle: `A fireplace by ${hearth.ownerName}`,
      countText: `${count} stocking${count === 1 ? '' : 's'} hanging · gifts stay sealed until Christmas`
    };
  }
  return {
    title: 'Hearthside',
    subtitle: 'Leave a gift by the fire',
    countText: 'Hang a stocking · write, snap, or record a gift'
  };
}

function ogCacheKey(hearth) {
  const parts = hearth
    ? [hearth.id, hearth.title, hearth.ownerName, Object.keys(hearth.stockings || {}).length]
    : ['home'];
  return crypto.createHash('sha1').update(JSON.stringify(parts)).digest('hex');
}

function ensureOgImage(hearth) {
  const name = hearth ? hearth.id : 'home';
  const png = path.join(OG_DIR, `${name}.png`);
  const keyFile = path.join(OG_DIR, `${name}.key`);
  const wanted = ogCacheKey(hearth);
  if (fs.existsSync(png) && fs.existsSync(keyFile) && fs.readFileSync(keyFile, 'utf8') === wanted) return png;
  if (!BROWSER) return path.join(PUBLIC_DIR, 'og-card.png');

  const details = ogDetails(hearth);
  const badgeWidth = Math.max(190, 46 + details.countText.length * 10);
  const template = fs.readFileSync(path.join(PUBLIC_DIR, 'og-card.svg'), 'utf8');
  const svg = template
    .replace('{{TITLE}}', escapeXml(details.title))
    .replace('{{SUBTITLE}}', escapeXml(details.subtitle))
    .replace('{{COUNT}}', escapeXml(details.countText))
    .replace('{{BADGE_W}}', String(badgeWidth));
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;width:1200px;height:630px;overflow:hidden;background:#0e182b}svg{display:block}</style></head><body>${svg}</body></html>`;
  const htmlFile = path.join(OG_DIR, `${name}.html`);
  fs.writeFileSync(htmlFile, html);
  const fileUrl = `file:///${htmlFile.replace(/\\/g, '/')}`;
  const result = spawnSync(BROWSER, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    `--user-data-dir=${path.join(OG_DIR, `chrome-${name}`)}`,
    '--force-device-scale-factor=1', '--window-size=1200,630', '--virtual-time-budget=1800',
    `--screenshot=${png}`, fileUrl
  ], { timeout: 25000, encoding: 'utf8', windowsHide: true });

  if ((result.error || result.status !== 0) || !fs.existsSync(png)) {
    console.error('OG render failed:', result.error || result.stderr);
    return path.join(PUBLIC_DIR, 'og-card.png');
  }
  fs.writeFileSync(keyFile, wanted);
  return png;
}

function serveOgImage(res, hearth) {
  const file = ensureOgImage(hearth);
  if (!fs.existsSync(file)) return fail(res, 404, 'Preview not ready.');
  res.writeHead(200, {
    'Content-Type': 'image/png',
    'Cache-Control': 'public, max-age=300',
    'Content-Length': fs.statSync(file).size
  });
  fs.createReadStream(file).pipe(res);
}

function servePage(res, req, hearth) {
  const htmlFile = path.join(PUBLIC_DIR, 'index.html');
  if (!fs.existsSync(htmlFile)) return fail(res, 404, 'Not found.');
  const host = req.headers.host || 'localhost:3000';
  const secure = req.headers['x-forwarded-proto'] === 'https' || /trycloudflare\.com/.test(host);
  const origin = `${secure ? 'https' : 'http'}://${host}`;
  const title = hearth ? `${hearth.title} — Hearthside` : 'Hearthside — leave a gift by the fire';
  const description = hearth
    ? `A fireplace by ${hearth.ownerName}. Hang a stocking and leave a gift.`
    : 'Everyone hangs their own stocking and leaves a message, photo, or voice note.';
  const image = hearth ? `${origin}/og/${hearth.id}.png` : `${origin}/og-card.png`;
  const url = hearth ? `${origin}/h/${hearth.id}` : origin;
  const tags = [
    `<meta property="og:title" content="${escapeXml(title)}">`,
    `<meta property="og:description" content="${escapeXml(description)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Hearthside">`,
    `<meta property="og:url" content="${escapeXml(url)}">`,
    `<meta property="og:image" content="${escapeXml(image)}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:image" content="${escapeXml(image)}">`
  ].join('\n    ');
  const html = fs.readFileSync(htmlFile, 'utf8').replace('</head>', `    ${tags}\n  </head>`);
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-cache',
    'Content-Length': Buffer.byteLength(html)
  });
  res.end(html);
}

function serveMedia(res, hearthId, filename, key) {
  const match = /^([a-f0-9]{12})-(photo|audio)-([a-f0-9]{8})\.(jpg|png|webp|webm|m4a|ogg|mp3)$/.exec(filename);
  const hearth = db.hearths[hearthId];
  if (!match || !hearth) return fail(res, 404, 'Not found.');
  if (!isUnlocked(hearth) && !isOwner(hearth, key)) return fail(res, 403, 'This gift is still sealed.');
  const file = path.join(UPLOAD_DIR, hearthId, filename);
  if (!fs.existsSync(file)) return fail(res, 404, 'Not found.');
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, {
    'Content-Type': CONTENT_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  fs.createReadStream(file).pipe(res);
}

function deleteMedia(hearthId, gift) {
  const dir = path.join(UPLOAD_DIR, hearthId);
  for (const name of [gift.photo, gift.audio && gift.audio.file]) {
    if (!name || !/^[a-f0-9-]+\.(jpg|png|webp|webm|m4a|ogg|mp3)$/.test(name)) continue;
    try { fs.unlinkSync(path.join(dir, name)); } catch { /* already gone */ }
  }
}

async function handleApi(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // api, hearths, :id, ...
  const method = req.method;

  // Create a hearth
  if (parts.length === 2 && parts[1] === 'hearths' && method === 'POST') {
    const body = await readBody(req);
    const ownerName = clean(body.ownerName, NAME_LIMIT) || 'Someone';
    const title = clean(body.title, 50) || `${ownerName}'s fireplace`;
    const unlockAt = christmasUnlock();
    const id = newId();
    const ownerKey = newId(16);
    db.hearths[id] = {
      id,
      ownerName,
      title,
      ownerKey,
      createdAt: new Date().toISOString(),
      unlockAt,
      forceUnlock: false,
      stockings: {}
    };
    save();
    return sendJson(res, 201, {
      id,
      ownerKey,
      url: `/h/${id}`,
      ownerUrl: `/h/${id}?key=${ownerKey}`
    });
  }

  const hearthId = parts[2];
  const hearth = hearthId && db.hearths[hearthId];
  if (!hearth) return fail(res, 404, 'This fireplace does not exist.');

  // Hearth overview / owner settings
  if (parts.length === 3 && method === 'GET') {
    return sendJson(res, 200, publicView(hearth, url.searchParams.get('key')));
  }

  if (parts.length === 3 && method === 'PATCH') {
    const body = await readBody(req);
    if (!isOwner(hearth, body.key)) return fail(res, 403, 'Owner key required.');
    hearth.unlockAt = christmasUnlock();
    if (body.forceUnlock !== undefined) hearth.forceUnlock = Boolean(body.forceUnlock);
    if (body.title !== undefined) hearth.title = clean(body.title, 50) || hearth.title;
    save();
    return sendJson(res, 200, publicView(hearth, body.key));
  }

  // Visitor creates a stocking
  if (parts.length === 4 && parts[3] === 'stockings' && method === 'POST') {
    const body = await readBody(req);
    const name = clean(body.name, NAME_LIMIT);
    if (!name) return fail(res, 400, 'Write a name for the stocking.');
    const style = STOCKING_STYLES.has(body.style) ? body.style : 'red';
    const trim = TRIMS.has(body.trim) ? body.trim : 'fur';
    const id = newId();
    const editKey = newId(16);
    hearth.stockings[id] = {
      id,
      name,
      style,
      trim,
      pompom: Boolean(body.pompom),
      editKey,
      createdAt: new Date().toISOString(),
      gifts: []
    };
    save();
    return sendJson(res, 201, { id, editKey, name, style, trim, pompom: Boolean(body.pompom) });
  }

  const stockingId = parts[3] === 'stockings' ? parts[4] : parts[3];
  const stocking = hearth.stockings[stockingId];

  // Customize / remove a stocking
  if (parts.length === 4 && method === 'PATCH') {
    if (!stocking) return fail(res, 404, 'Stocking not found.');
    const body = await readBody(req);
    if (body.editKey !== stocking.editKey && !isOwner(hearth, body.key)) {
      return fail(res, 403, 'This is not your stocking.');
    }
    if (body.name !== undefined) {
      const name = clean(body.name, NAME_LIMIT);
      if (name) stocking.name = name;
    }
    if (body.style !== undefined && STOCKING_STYLES.has(body.style)) stocking.style = body.style;
    if (body.trim !== undefined && TRIMS.has(body.trim)) stocking.trim = body.trim;
    if (body.pompom !== undefined) stocking.pompom = Boolean(body.pompom);
    save();
    return sendJson(res, 200, publicView(hearth, url.searchParams.get('key')));
  }

  if (parts.length === 4 && method === 'DELETE') {
    if (!stocking) return fail(res, 404, 'Stocking not found.');
    const body = await readBody(req);
    if (body.editKey !== stocking.editKey && !isOwner(hearth, body.key)) {
      return fail(res, 403, 'This is not your stocking.');
    }
    stocking.gifts.forEach((gift) => deleteMedia(hearthId, gift));
    delete hearth.stockings[stockingId];
    save();
    return sendJson(res, 200, { ok: true });
  }

  if (!stocking) return fail(res, 404, 'Stocking not found.');

  // Add a gift
  if (parts.length === 6 && parts[3] === 'stockings' && parts[5] === 'gifts' && method === 'POST') {
    const body = await readBody(req);
    if (body.editKey !== stocking.editKey) return fail(res, 403, 'This is not your stocking.');
    let photo = null;
    let audio = null;
    try {
      photo = parseDataUrl(body.photo, PHOTO_MIMES, MAX_PHOTO);
      audio = parseDataUrl(body.audio && body.audio.dataUrl, AUDIO_MIMES, MAX_AUDIO);
    } catch (error) {
      return fail(res, 400, error.message);
    }
    const text = clean(body.text, TEXT_LIMIT);
    if (!text && !photo && !audio) return fail(res, 400, 'Add a message, photo, or voice note.');
    if (stocking.gifts.length >= 20) return fail(res, 400, 'This stocking is full.');

    const giftId = newId();
    const dir = path.join(UPLOAD_DIR, hearthId);
    fs.mkdirSync(dir, { recursive: true });
    let photoFile = null;
    let audioFile = null;
    if (photo) {
      photoFile = `${giftId}-photo-${newId(4)}.${photo.ext}`;
      fs.writeFileSync(path.join(dir, photoFile), photo.buffer);
    }
    if (audio) {
      audioFile = `${giftId}-audio-${newId(4)}.${audio.ext}`;
      fs.writeFileSync(path.join(dir, audioFile), audio.buffer);
    }
    const gift = {
      id: giftId,
      text,
      photo: photoFile,
      audio: audioFile ? {
        file: audioFile,
        mime: audio.mime,
        duration: Math.max(0, Math.min(600, Number(body.audio.duration) || 0))
      } : null,
      createdAt: new Date().toISOString()
    };
    stocking.gifts.push(gift);
    save();
    return sendJson(res, 201, { id: giftId, createdAt: gift.createdAt });
  }

  // Reveal a stocking's gifts
  if (parts.length === 6 && parts[3] === 'stockings' && parts[5] === 'gifts' && method === 'GET') {
    const key = url.searchParams.get('key');
    if (!isUnlocked(hearth) && !isOwner(hearth, key)) {
      return fail(res, 403, 'These gifts are still sealed.');
    }
    const ownerPreview = isOwner(hearth, key);
    const suffix = ownerPreview ? `?key=${encodeURIComponent(key)}` : '';
    return sendJson(res, 200, {
      name: stocking.name,
      gifts: stocking.gifts.map((gift) => ({
        id: gift.id,
        text: gift.text,
        createdAt: gift.createdAt,
        photo: gift.photo ? `/media/${hearthId}/${gift.photo}${suffix}` : null,
        audio: gift.audio ? {
          url: `/media/${hearthId}/${gift.audio.file}${suffix}`,
          mime: gift.audio.mime,
          duration: gift.audio.duration
        } : null
      }))
    });
  }

  // Owner deletes a single gift
  if (parts.length === 7 && parts[5] === 'gifts' && method === 'DELETE') {
    const body = await readBody(req);
    if (!isOwner(hearth, body.key)) return fail(res, 403, 'Owner key required.');
    const index = stocking.gifts.findIndex((gift) => gift.id === parts[6]);
    if (index === -1) return fail(res, 404, 'Gift not found.');
    deleteMedia(hearthId, stocking.gifts[index]);
    stocking.gifts.splice(index, 1);
    save();
    return sendJson(res, 200, { ok: true });
  }

  return fail(res, 404, 'Not found.');
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    if (pathname.startsWith('/api/')) return await handleApi(req, res, url);

    if (pathname.startsWith('/media/')) {
      const parts = pathname.split('/').filter(Boolean);
      return serveMedia(res, parts[1], parts[2], url.searchParams.get('key'));
    }

    if (pathname === '/') return servePage(res, req, null);
    const hearthPage = /^\/h\/([a-z0-9]+)$/i.exec(pathname);
    if (hearthPage) {
      const hearth = db.hearths[hearthPage[1]];
      if (!hearth) return fail(res, 404, 'This fireplace does not exist.');
      return servePage(res, req, hearth);
    }
    const ogImage = /^\/og\/([a-z0-9]+)\.png$/i.exec(pathname);
    if (ogImage) {
      const hearth = db.hearths[ogImage[1]];
      if (!hearth) return fail(res, 404, 'This fireplace does not exist.');
      return serveOgImage(res, hearth);
    }
    const asset = /^\/(app\.js|styles\.css|icon\.svg|og-card\.svg|og-card\.png|scene\.svg)$/.exec(pathname);
    if (asset) return serveStatic(res, asset[1]);

    return fail(res, 404, 'Not found.');
  } catch (error) {
    console.error(error);
    if (!res.headersSent) fail(res, 500, error.message || 'Something went wrong.');
  }
});

server.listen(PORT, () => {
  console.log(`Hearthside is burning at http://localhost:${PORT}`);
});
