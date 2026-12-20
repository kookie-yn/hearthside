'use strict';

const app = document.getElementById('app');
const modalRoot = document.getElementById('modal-root');
const toastEl = document.getElementById('toast');

const route = location.pathname.match(/^\/h\/([a-z0-9]+)$/i);
const hearthId = route ? route[1] : null;
const urlKey = new URLSearchParams(location.search).get('key') || '';

const STYLES = [
  { id: 'red', label: 'Classic red' },
  { id: 'plaid', label: 'Green plaid' },
  { id: 'knit', label: 'Cream knit' },
  { id: 'snow', label: 'Snowflakes' },
  { id: 'gold', label: 'Gold velvet' },
  { id: 'holly', label: 'Holly' },
  { id: 'dots', label: 'Mint dots' },
  { id: 'stars', label: 'Night stars' }
];
const TRIMS = [
  { id: 'fur', label: 'White fur' },
  { id: 'velvet', label: 'Red velvet' },
  { id: 'knit', label: 'Knit cuff' },
  { id: 'brass', label: 'Brass trim' }
];
const TRIM_COLORS = { fur: '#fbf6ee', velvet: '#8e3340', knit: '#efe3ce', brass: '#d9b45e' };
const STYLE_SWATCH = {
  red: '#bc3540', plaid: '#245c43', knit: '#efe3ce', snow: '#bad6ea',
  gold: '#c99a3c', holly: '#7e2433', dots: '#a8d6bf', stars: '#39414f'
};

let state = { data: null, mine: null, key: urlKey, svgUid: 0, countdownTimer: null, modalResolver: null };

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}

function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toastEl.classList.remove('show'), 3400);
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    method: options.method || 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: options.body
  });
  let payload = {};
  try { payload = await response.json(); } catch { /* empty response */ }
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
  return payload;
}

function two(n) { return String(n).padStart(2, '0'); }

function christmasLabel(iso) {
  const date = new Date(iso);
  const isMorning = date.getHours() < 12;
  return `Christmas morning, Dec 25 ${date.getFullYear()}${isMorning ? '' : `, ${two(date.getHours())}:${two(date.getMinutes())}`}`;
}

function countdownText(iso) {
  const diff = Date.parse(iso) - Date.now();
  if (diff <= 0) return 'Opening soon…';
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);
  if (days) return `${days}d ${hours}h ${two(minutes)}m to Christmas`;
  return `${hours}h ${two(minutes)}m ${two(seconds)}s to Christmas`;
}

function fillDef(pid, styleId) {
  switch (styleId) {
    case 'plaid':
      return `<pattern id="${pid}" width="34" height="34" patternUnits="userSpaceOnUse"><rect width="34" height="34" fill="#245c43"/><path d="M0 0 H34 M0 17 H34 M0 0 V34 M17 0 V34" stroke="#d6e7c8" stroke-width="6" opacity=".55"/><path d="M0 0 H34 M0 0 V34" stroke="#b33b3a" stroke-width="3" opacity=".7"/></pattern>`;
    case 'knit':
      return `<pattern id="${pid}" width="22" height="22" patternUnits="userSpaceOnUse"><rect width="22" height="22" fill="#efe3ce"/><path d="M4 0 Q11 11 4 22 M18 0 Q11 11 18 22" stroke="#cbb895" stroke-width="4" fill="none"/></pattern>`;
    case 'snow':
      return `<pattern id="${pid}" width="50" height="50" patternUnits="userSpaceOnUse"><rect width="50" height="50" fill="#bad6ea"/><g stroke="#fff" stroke-width="2.5"><path d="M25 10 V40 M10 25 H40 M14 14 L36 36 M36 14 L14 36"/></g></pattern>`;
    case 'dots':
      return `<pattern id="${pid}" width="34" height="34" patternUnits="userSpaceOnUse"><rect width="34" height="34" fill="#a8d6bf"/><circle cx="10" cy="10" r="6" fill="#fff6e6"/><circle cx="27" cy="27" r="6" fill="#fff6e6"/></pattern>`;
    case 'stars':
      return `<pattern id="${pid}" width="46" height="46" patternUnits="userSpaceOnUse"><rect width="46" height="46" fill="#39414f"/><path d="M23 8 L26 19 L37 19 L28 26 L31 37 L23 30 L15 37 L18 26 L9 19 L20 19 Z" fill="#f0cf7c" opacity=".85"/></pattern>`;
    case 'gold':
      return `<linearGradient id="${pid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7d884"/><stop offset=".5" stop-color="#c99a3c"/><stop offset="1" stop-color="#8b6427"/></linearGradient>`;
    case 'holly':
      return `<linearGradient id="${pid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9c3040"/><stop offset="1" stop-color="#601c2b"/></linearGradient>`;
    default:
      return `<linearGradient id="${pid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d24b52"/><stop offset="1" stop-color="#8d2532"/></linearGradient>`;
  }
}

function stockingSvg(stocking) {
  const pid = `fill-${++state.svgUid}`;
  const cuff = TRIM_COLORS[stocking.trim] || TRIM_COLORS.fur;
  const name = escapeHtml(stocking.name || '');
  let extras = '';
  if (stocking.style === 'holly') {
    extras = '<g fill="#2f7047" opacity=".95"><path d="M24 112 Q44 92 64 112 Q44 132 24 112Z"/><path d="M50 140 Q70 120 90 140 Q70 160 50 140Z"/></g><g fill="#c93642"><circle cx="46" cy="119" r="6"/><circle cx="72" cy="147" r="6"/></g>';
  }
  if (stocking.style === 'gold') {
    extras = '<path d="M8 52 H88 V140" stroke="#f4dd9c" stroke-width="4" opacity=".5" fill="none"/>';
  }
  return `<svg viewBox="-14 -32 244 260" aria-hidden="true">
    <defs>${fillDef(pid, stocking.style)}</defs>
    <path d="M36 0 Q36 -24 52 -24 Q68 -24 68 0" stroke="#d8c5a4" stroke-width="10" fill="none"/>
    <path d="M0 26 H96 V138 Q96 160 118 166 L176 166 Q202 166 202 192 Q202 218 176 218 H36 Q0 218 0 180 Z" fill="url(#${pid})" stroke="rgba(0,0,0,.25)" stroke-width="3"/>
    ${extras}
    <path d="M-6 0 H102 V34 Q102 44 92 44 H4 Q-6 44 -6 34 Z" fill="${cuff}" stroke="rgba(0,0,0,.18)" stroke-width="2"/>
    ${stocking.pompom ? `<circle cx="184" cy="190" r="13" fill="${cuff}"/>` : ''}
    ${name ? `<text x="48" y="28" text-anchor="middle" font-size="17" font-family="Georgia, serif" font-weight="bold" fill="#5b3a2a" textLength="86" lengthAdjust="spacingAndGlyphs">${name}</text>` : ''}
  </svg>`;
}

/* ---------------- Home ---------------- */

function renderHome() {
  app.innerHTML = `<main class="home">
    <div class="home-wrap">
      <header class="home-nav">
        <a class="brand" href="/"><span class="brand-mark">🔥</span> Hearthside</a>
        <span class="nav-note">A Christmas fireplace for your people</span>
      </header>
      <section class="hero">
        <div class="hero-copy">
          <p class="eyebrow">Christmas, together</p>
          <h1>Leave a gift<br><em>by the fire.</em></h1>
          <p class="lede">Make a fireplace, share one link, and let everyone hang their own stocking. They can leave a message, a photo, or a voice note — all sealed until the moment you choose.</p>
          <div class="hero-actions">
            <a class="btn" href="#create">Light the fire →</a>
            <span class="hero-hint">No accounts. No app. Just a link.</span>
          </div>
        </div>
        <div class="hero-art">
          <img src="/scene.svg" alt="A warm fireplace with an empty mantel">
          <div class="art-stocking">${stockingSvg({ name: 'You', style: 'red', trim: 'fur', pompom: true })}</div>
          <span class="art-caption">The mantel starts empty.</span>
        </div>
      </section>
      <section class="steps">
        <article class="step"><span class="step-num">1</span><h3>Light your hearth</h3><p>Give it a name and pick the moment gifts should open.</p></article>
        <article class="step"><span class="step-num">2</span><h3>Share one link</h3><p>Everyone decorates their own stocking before they leave a gift.</p></article>
        <article class="step"><span class="step-num">3</span><h3>Open together</h3><p>Messages, photos and voice notes stay hidden until Christmas.</p></article>
      </section>
      <section class="create-card" id="create">
        <h2>Start your fireplace</h2>
        <p>Give it a name. Gifts stay sealed until Christmas morning, then everyone opens them together.</p>
        <form id="create-form">
          <div class="form-grid">
            <label class="field"><span>Your name</span><input id="owner-name" type="text" maxlength="24" placeholder="e.g. YV1NNE" required></label>
            <label class="field"><span>What to call it</span><input id="title" type="text" maxlength="50" placeholder="The YV1NNE hearth"></label>
          </div>
          <div class="field"><span>Gifts open on</span><div class="fixed-date">🎄 Christmas morning</div></div>
          <button class="btn btn-block" type="submit">Create my fireplace →</button>
        </form>
      </section>
      <footer class="home-footer">Made for the people who can't all be in the same room. 🔥</footer>
    </div>
  </main>`;

  document.getElementById('create-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = event.target.querySelector('button');
    button.disabled = true;
    try {
      const result = await request('/api/hearths', {
        method: 'POST',
        body: JSON.stringify({
          ownerName: document.getElementById('owner-name').value,
          title: document.getElementById('title').value
        })
      });
      localStorage.setItem(`hearthside:owner:${result.id}`, result.ownerKey);
      location.href = result.ownerUrl;
    } catch (error) {
      toast(error.message);
      button.disabled = false;
    }
  });
}

/* ---------------- Hearth ---------------- */

function fireSvg() {
  return `<svg class="fire-svg" viewBox="0 0 300 200" aria-hidden="true">
    <ellipse cx="150" cy="170" rx="120" ry="30" fill="#ff8a2e" opacity=".28"/>
    <path class="flame f1" d="M150 182 C100 140 125 100 140 62 C145 100 178 96 180 48 C218 102 220 145 190 178 Z" fill="url(#flame-gradient)"/>
    <path class="flame f2" d="M105 184 C70 150 85 118 100 92 C104 124 128 124 130 100 C158 140 150 170 132 184 Z" fill="#ff8b2f" opacity=".9"/>
    <path class="flame f3" d="M200 184 C232 150 218 118 202 92 C198 124 176 124 174 100 C148 140 156 170 174 184 Z" fill="#ff8b2f" opacity=".9"/>
    <path class="flame f1" d="M150 176 C128 150 140 120 150 100 C158 126 175 138 170 160 C167 172 158 178 150 176 Z" fill="#fff0a8"/>
    <defs><linearGradient id="flame-gradient" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff5a18"/><stop offset=".6" stop-color="#ffab35"/><stop offset="1" stop-color="#ffe89b" stop-opacity=".55"/></linearGradient></defs>
  </svg>`;
}

function treeLights() {
  return [[30, 90], [75, 130], [120, 78], [55, 180], [140, 190], [90, 235], [150, 120], [45, 250]]
    .map(([left, top], i) => `<span class="light" style="left:${left}px;top:${top}px;animation-delay:-${i * 0.27}s"></span>`).join('');
}

function embers() {
  return Array.from({ length: 9 }, (_, i) => `<span class="ember" style="left:${20 + ((i * 37) % 62)}%;bottom:${18 + (i % 3) * 12}px;animation-delay:-${(i * 0.41).toFixed(2)}s;animation-duration:${(3 + (i % 4) * 0.5).toFixed(1)}s"></span>`).join('');
}

function renderHearth(data) {
  state.data = data;
  if (!state.key) state.key = localStorage.getItem(`hearthside:owner:${hearthId}`) || '';

  const mine = state.mine && data.stockings.some((item) => item.id === state.mine.stockingId) ? state.mine : null;
  state.mine = mine;
  const totalGifts = data.stockings.reduce((sum, item) => sum + item.giftCount, 0);
  const shareUrl = `${location.origin}/h/${hearthId}`;
  const statusText = data.unlocked ? 'The hearth is open' : countdownText(data.unlockAt);

  const stockingsHtml = data.stockings.map((stocking) => `
    <div class="stocking-wrap ${mine && mine.stockingId === stocking.id ? 'mine' : ''}" data-sid="${stocking.id}" title="${escapeHtml(stocking.name)} · ${stocking.giftCount} gift(s)">
      ${mine && mine.stockingId === stocking.id ? '<span class="mine-tag">YOU</span>' : ''}
      ${data.owner ? `<button class="btn btn-danger btn-small del-stocking" data-sid="${stocking.id}" title="Remove stocking">×</button>` : ''}
      ${stockingSvg(stocking)}
      <span class="gift-badge">${stocking.giftCount}</span>
    </div>`).join('');

  const ownerBox = data.owner ? `<div class="owner-box">
    <h3>Owner corner</h3>
    <label class="field"><span>Share this link</span><div class="copy-row"><input id="share-link" type="text" readonly value="${escapeHtml(shareUrl)}"><button class="btn btn-small" id="copy-link">Copy</button></div></label>
    <label class="check-row"><input type="checkbox" id="force-open" ${data.forceUnlock ? 'checked' : ''}> Open everything now (test mode)</label>
    <button class="btn btn-block btn-small" id="save-settings">Save settings</button>
    <div class="mini-list">${data.stockings.map((s) => `<div class="mini-item"><span class="swatch" style="background:${STYLE_SWATCH[s.style] || '#bc3540'}"></span><span class="name">${escapeHtml(s.name)}</span><span class="count">${s.giftCount} 🎁</span></div>`).join('') || '<div class="mini-item"><span class="name">No stockings yet.</span></div>'}</div>
  </div>` : '';

  app.innerHTML = `<header class="topbar">
      <a class="brand" href="/"><span class="brand-mark">🔥</span> Hearthside</a>
      <div class="topbar-right">
        <span class="status-chip ${data.unlocked ? 'open' : ''}"><span class="dot"></span><span id="countdown">${escapeHtml(statusText)}</span></span>
        <button class="icon-btn" id="top-share">🔗 <span class="nav-share-label">Copy invite link</span></button>
      </div>
    </header>
    <main class="layout">
      <section class="stage">
        <div class="window"><div class="snow"></div><div class="moon"></div><div class="frost"></div></div>
        <div class="tree"><span class="star">✦</span><div class="tier"></div><div class="tier"></div><div class="tier"></div>${treeLights()}</div>
        <div class="fireplace">
          <div class="mantel">
            <div class="garland"><div class="bulbs">${[8, 25, 42, 60, 76, 90].map((left, i) => `<i style="left:${left}%;top:${i % 2 ? 2 : 12}px;animation-delay:-${i * 0.3}s"></i>`).join('')}</div></div>
            <div class="stocking-row" id="stocking-row">${stockingsHtml}</div>
          </div>
          <div class="firebox"><div class="fire-glow"></div>${fireSvg()}<div class="logs"></div>${embers()}</div>
          <div class="hearth"></div>
        </div>
        ${data.stockings.length === 0 ? '<div class="empty-note">The mantel is bare. Be the first to hang a stocking.</div>' : ''}
        <span class="stage-caption">${data.unlocked ? 'Tap a stocking to open it' : 'Gifts are sealed until the big reveal'}</span>
      </section>
      <aside class="panel">
        <p class="panel-eyebrow">Your fireplace</p>
        <h2>${escapeHtml(data.title || `${data.ownerName}'s fireplace`)}</h2>
        <p class="owner-line">Lit by ${escapeHtml(data.ownerName)} on ${escapeHtml(new Date(data.createdAt).toLocaleDateString())}</p>
        <div class="stat-row">
          <div class="stat"><b>${data.stockings.length}</b><span>stockings hanging</span></div>
          <div class="stat"><b>${totalGifts}</b><span>gifts tucked inside</span></div>
        </div>
        <p class="owner-line">${data.unlocked ? 'It\'s Christmas — click any stocking to read its gifts.' : `Everything opens on ${escapeHtml(christmasLabel(data.unlockAt))}.`}</p>
        <div class="panel-actions">
          <button class="btn btn-block" id="primary-btn">${mine ? 'Add another gift 🎁' : 'Hang your stocking'}</button>
          ${mine ? '<button class="btn btn-ghost btn-block" id="edit-stocking">Decorate my stocking</button>' : ''}
        </div>
        <p class="tip">${mine ? 'This is your stocking. Only you can add to it — and only the fireplace owner can remove it.' : 'Your stocking is yours: pick the fabric and trim first, then leave as many gifts as you like.'}</p>
        ${ownerBox}
      </aside>
    </main>`;

  async function copyShare() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast('Invite link copied. Send it to your people.');
    } catch { toast('Select the link in the panel to copy it.'); }
  }

  document.getElementById('top-share').addEventListener('click', copyShare);
  document.getElementById('primary-btn').addEventListener('click', () => mine ? openComposer(mine) : openCustomizer());

  const editButton = document.getElementById('edit-stocking');
  if (editButton) editButton.addEventListener('click', () => openCustomizer(mine));

  document.getElementById('stocking-row').addEventListener('click', async (event) => {
    const remove = event.target.closest('.del-stocking');
    if (remove) {
      event.stopPropagation();
      const ok = await askConfirm('Remove this stocking?', 'Its gifts will be removed too. This cannot be undone.');
      if (!ok) return;
      try {
        await request(`/api/hearths/${hearthId}/stockings/${remove.dataset.sid}`, {
          method: 'DELETE', body: JSON.stringify({ key: state.key })
        });
        if (state.mine && state.mine.stockingId === remove.dataset.sid) {
          localStorage.removeItem(`hearthside:mine:${hearthId}`);
          state.mine = null;
        }
        toast('Stocking removed.');
        await reload();
      } catch (error) { toast(error.message); }
      return;
    }
    const wrap = event.target.closest('.stocking-wrap');
    if (wrap) await openGifts(wrap.dataset.sid);
  });

  const copy = document.getElementById('copy-link');
  if (copy) copy.addEventListener('click', copyShare);

  const save = document.getElementById('save-settings');
  if (save) save.addEventListener('click', async () => {
    save.disabled = true;
    try {
      const updated = await request(`/api/hearths/${hearthId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          key: state.key,
          forceUnlock: document.getElementById('force-open').checked
        })
      });
      toast('Settings saved.');
      renderHearth(updated);
    } catch (error) { toast(error.message); save.disabled = false; }
  });

  clearInterval(state.countdownTimer);
  if (!data.unlocked) {
    state.countdownTimer = setInterval(() => {
      const element = document.getElementById('countdown');
      if (element) element.textContent = countdownText(data.unlockAt);
    }, 1000);
  }
}

async function reload() {
  const query = state.key ? `?key=${encodeURIComponent(state.key)}` : '';
  const data = await request(`/api/hearths/${hearthId}${query}`);
  renderHearth(data);
}

/* ---------------- Modals ---------------- */

function openModal(inner, resolver = null) {
  modalRoot.innerHTML = `<div class="backdrop" id="backdrop"><div class="modal" role="dialog" aria-modal="true">${inner}</div></div>`;
  state.modalResolver = resolver;
  document.getElementById('backdrop').addEventListener('click', (event) => {
    if (event.target.id === 'backdrop') closeModal();
  });
  modalRoot.querySelectorAll('.close-btn').forEach((button) => button.addEventListener('click', () => closeModal()));
}

function closeModal(value) {
  const resolver = state.modalResolver;
  modalRoot.innerHTML = '';
  state.modalResolver = null;
  if (resolver) resolver(value);
}

function askConfirm(title, message) {
  return new Promise((resolve) => {
    openModal(`${modalHead(title, message)}
      <p class="owner-line">Take a moment — this removes it for everyone who visits.</p>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="confirm-no">Keep it</button>
        <button class="btn btn-danger" id="confirm-yes">Yes, remove it</button>
      </div>`, (value) => resolve(value === true));
    document.getElementById('confirm-no').addEventListener('click', () => closeModal(false));
    document.getElementById('confirm-yes').addEventListener('click', () => closeModal(true));
  });
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && modalRoot.innerHTML) closeModal();
});

function modalHead(title, subtitle) {
  return `<div class="modal-head"><div><h2>${escapeHtml(title)}</h2><p>${escapeHtml(subtitle)}</p></div><button class="close-btn" aria-label="Close">×</button></div>`;
}

function openCustomizer(existing) {
  let selected = existing ? existing.style : 'red';
  let selectedTrim = existing ? existing.trim : 'fur';

  const options = STYLES.map((style) => `
    <button type="button" class="style-option ${selected === style.id ? 'active' : ''}" data-style="${style.id}">
      ${stockingSvg({ name: '', style: style.id, trim: 'fur', pompom: false })}<span>${style.label}</span>
    </button>`).join('');

  openModal(`${modalHead(existing ? 'Decorate your stocking' : 'Hang your stocking', 'Pick the fabric and trim first. This is how everyone will see you by the fire.')}
    <form id="custom-form">
      <label class="field"><span>Name on the cuff</span><input id="stock-name" type="text" maxlength="24" placeholder="Your name" value="${escapeHtml(existing ? existing.name : '')}" required></label>
      <div class="field"><span>Choose a stocking</span><div class="style-grid" id="style-grid">${options}</div></div>
      <label class="field"><span>Cuff trim</span><select id="trim-select">${TRIMS.map((trim) => `<option value="${trim.id}" ${selectedTrim === trim.id ? 'selected' : ''}>${trim.label}</option>`).join('')}</select></label>
      <label class="check-row"><input type="checkbox" id="pompom" ${existing && existing.pompom ? 'checked' : ''}> Add a fluffy pom-pom</label>
      <div class="modal-foot"><button class="btn btn-ghost" type="button" id="cancel-custom">Cancel</button><button class="btn" type="submit">${existing ? 'Save my look' : 'Hang it up'}</button></div>
    </form>`);

  document.getElementById('style-grid').addEventListener('click', (event) => {
    const option = event.target.closest('.style-option');
    if (!option) return;
    selected = option.dataset.style;
    document.querySelectorAll('.style-option').forEach((node) => node.classList.toggle('active', node === option));
  });
  document.getElementById('cancel-custom').addEventListener('click', () => closeModal());

  document.getElementById('custom-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = event.target.querySelector('button[type="submit"]');
    button.disabled = true;
    const payload = {
      name: document.getElementById('stock-name').value,
      style: selected,
      trim: document.getElementById('trim-select').value,
      pompom: document.getElementById('pompom').checked
    };
    try {
      if (existing) {
        await request(`/api/hearths/${hearthId}/stockings/${existing.stockingId}`, {
          method: 'PATCH', body: JSON.stringify({ editKey: existing.editKey, ...payload })
        });
        toast('Stocking updated.');
        await reload();
        closeModal();
      } else {
        const result = await request(`/api/hearths/${hearthId}/stockings`, {
          method: 'POST', body: JSON.stringify(payload)
        });
        localStorage.setItem(`hearthside:mine:${hearthId}`, JSON.stringify({ stockingId: result.id, editKey: result.editKey }));
        state.mine = { stockingId: result.id, editKey: result.editKey };
        await reload();
        closeModal();
        openComposer({ ...result, stockingId: result.id });
      }
    } catch (error) { toast(error.message); button.disabled = false; }
  });
}

function openComposer(stocking) {
  let photoDataUrl = null;
  let audioDataUrl = null;
  let audioMime = null;
  let audioDuration = 0;
  let recorder = null;
  let timer = null;
  let elapsed = 0;

  openModal(`${modalHead(`A gift for ${stocking.name}`, 'Write something, add a photo, record your voice — any mix is fine.')}
    <div class="tabs">
      <button class="tab active" data-tab="text">✍️ Message</button>
      <button class="tab" data-tab="photo">📷 Photo</button>
      <button class="tab" data-tab="voice">🎙️ Voice note</button>
    </div>
    <div class="tab-panel active" id="tab-text">
      <label class="field"><span>Your message</span><textarea id="gift-text" maxlength="500" placeholder="Something only they should hear…"></textarea></label>
      <div class="counter"><span id="char-count">0</span> / 500</div>
    </div>
    <div class="tab-panel" id="tab-photo">
      <label class="field"><span>Choose a photo</span><input id="photo-input" type="file" accept="image/jpeg,image/png,image/webp"></label>
      <div class="preview-box" id="photo-preview">No photo chosen yet</div>
    </div>
    <div class="tab-panel" id="tab-voice">
      <div class="record-row">
        <button class="btn" type="button" id="record-btn">● Record</button>
        <span id="record-time">0s</span>
        <span class="waveform" id="waveform">${'<i></i>'.repeat(12)}</span>
      </div>
      <div class="preview-box" id="audio-preview">No voice note yet</div>
    </div>
    <div class="modal-foot"><button class="btn btn-ghost" id="composer-close">Done for now</button><button class="btn" id="submit-gift">Tie the ribbon 🎁</button></div>`);

  document.querySelectorAll('.tab').forEach((tab) => tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((node) => node.classList.toggle('active', node === tab));
    document.querySelectorAll('.tab-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `tab-${tab.dataset.tab}`));
  }));
  document.getElementById('composer-close').addEventListener('click', () => closeModal());

  const textarea = document.getElementById('gift-text');
  textarea.addEventListener('input', () => { document.getElementById('char-count').textContent = textarea.value.length; });

  document.getElementById('photo-input').addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        photoDataUrl = canvas.toDataURL('image/jpeg', 0.82);
        document.getElementById('photo-preview').innerHTML = `<img src="${photoDataUrl}" alt="Photo preview">`;
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  const recordBtn = document.getElementById('record-btn');
  const waveform = document.getElementById('waveform');
  recordBtn.addEventListener('click', async () => {
    if (recorder && recorder.state === 'recording') {
      recorder.stop();
      clearInterval(timer);
      waveform.classList.remove('live');
      recordBtn.textContent = '● Record again';
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!window.MediaRecorder) throw new Error('Voice recording is not supported in this browser.');
      const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const mimeType = candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks = [];
      elapsed = 0;
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        audioMime = blob.type || 'audio/webm';
        audioDuration = elapsed;
        const url = URL.createObjectURL(blob);
        document.getElementById('audio-preview').innerHTML = `<audio controls src="${url}"></audio>`;
        const reader = new FileReader();
        reader.onload = () => { audioDataUrl = reader.result; };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((track) => track.stop());
        waveform.classList.remove('live');
      };
      recorder.start();
      waveform.classList.add('live');
      recordBtn.textContent = '■ Stop';
      timer = setInterval(() => {
        elapsed += 1;
        document.getElementById('record-time').textContent = `${elapsed}s`;
        if (elapsed >= 120) recordBtn.click();
      }, 1000);
    } catch (error) {
      toast('Microphone unavailable: ' + error.message);
    }
  });

  document.getElementById('submit-gift').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const text = textarea.value.trim();
    if (!text && !photoDataUrl && !audioDataUrl) return toast('Add a message, photo, or voice note first.');
    button.disabled = true;
    try {
      await request(`/api/hearths/${hearthId}/stockings/${stocking.stockingId}/gifts`, {
        method: 'POST',
        body: JSON.stringify({
          editKey: stocking.editKey,
          text,
          photo: photoDataUrl,
          audio: audioDataUrl ? { dataUrl: audioDataUrl, mime: audioMime, duration: audioDuration } : null
        })
      });
      closeModal();
      toast('Ribbon tied. Your gift is tucked away.');
      await reload();
    } catch (error) { toast(error.message); button.disabled = false; }
  });
}

async function openGifts(stockingId) {
  const query = state.key ? `?key=${encodeURIComponent(state.key)}` : '';
  try {
    const result = await request(`/api/hearths/${hearthId}/stockings/${stockingId}/gifts${query}`);
    const preview = state.data.owner && !state.data.unlocked
      ? '<div class="preview-note">Owner preview — nobody else can see these yet.</div>' : '';
    const gifts = result.gifts.map((gift, i) => `
      <article class="gift-card" style="--i:${i}">
        <div class="meta"><span>${escapeHtml(result.name)}</span><span>${escapeHtml(new Date(gift.createdAt).toLocaleString())}</span></div>
        ${gift.text ? `<div class="gift-text">${escapeHtml(gift.text)}</div>` : ''}
        ${gift.photo ? `<img src="${gift.photo}" alt="Gift photo">` : ''}
        ${gift.audio ? `<audio controls preload="metadata" src="${gift.audio.url}"></audio>` : ''}
        ${state.data.owner ? `<div class="modal-foot"><button class="btn btn-danger btn-small" data-gift="${gift.id}">Delete gift</button></div>` : ''}
      </article>`).join('') || '<div class="empty-gifts">This stocking is empty. The first gift is still waiting.</div>';

    openModal(`${modalHead(`${result.name}'s stocking`, `${result.gifts.length} gift${result.gifts.length === 1 ? '' : 's'} inside`)}${preview}${gifts}
      <div class="modal-foot"><button class="btn btn-ghost" id="gifts-close">Close</button></div>`);
    document.getElementById('gifts-close').addEventListener('click', () => closeModal());

    modalRoot.querySelectorAll('[data-gift]').forEach((button) => button.addEventListener('click', async () => {
      const ok = await askConfirm('Delete this gift?', 'It will disappear from this stocking for everyone.');
      if (!ok) return;
      try {
        await request(`/api/hearths/${hearthId}/stockings/${stockingId}/gifts/${button.dataset.gift}`, {
          method: 'DELETE', body: JSON.stringify({ key: state.key })
        });
        toast('Gift deleted.');
        closeModal();
        await reload();
        await openGifts(stockingId);
      } catch (error) { toast(error.message); }
    }));
  } catch (error) { toast(error.message); }
}

/* ---------------- Boot ---------------- */

(async function boot() {
  try {
    if (!hearthId) {
      renderHome();
      return;
    }
    const stored = localStorage.getItem(`hearthside:mine:${hearthId}`);
    if (stored) state.mine = JSON.parse(stored);
    const query = state.key ? `?key=${encodeURIComponent(state.key)}` : '';
    const data = await request(`/api/hearths/${hearthId}${query}`);
    renderHearth(data);
  } catch (error) {
    app.innerHTML = `<main class="home"><section class="create-card" style="margin-top:80px"><p class="eyebrow">Oh no</p><h1>Fireplace not found</h1><p class="owner-line">${escapeHtml(error.message)}</p><a class="btn" href="/">Make your own</a></section></main>`;
  }
})();
