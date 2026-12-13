'use strict';

import {
  APP_VERSION,
  buildPageUrl,
  getDataBaseUrl,
  isLocalMode,
} from './config.js';
import { initTheme } from './theme.js';

let diagramsModulePromise = null;
function getDiagramsModule() {
  if (!diagramsModulePromise) {
    diagramsModulePromise = import('./diagrams.js');
  }
  return diagramsModulePromise;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const BRIEF_TZ = 'America/Chicago';
const READ_STORAGE_PREFIX = 'morning-brief-read:';

const SECTION_ACCENT_LIGHT = {
  ai: '#3B5BDB',
  fde: '#0C8599',
  india: '#E8590C',
  cricket: '#2B8A3E',
  kiaan: '#AE3EC9',
  kids: '#AE3EC9',
  property: '#A0522D',
  markets: '#087F5B',
  us: '#C92A2A',
};

const SECTION_ACCENT_DARK = {
  ai: '#849EF8',
  fde: '#42C0D4',
  india: '#F58142',
  cricket: '#5CC470',
  kiaan: '#DA8EEF',
  kids: '#DA8EEF',
  property: '#DF946E',
  markets: '#38D9A9',
  us: '#FF8787',
};

const SECTION_SHORT_LABELS = {
  ai: 'AI',
  fde: 'FDE',
  india: 'India',
  cricket: 'Cricket',
  kiaan: 'Kiaan',
  kids: 'Kids',
  property: 'Property',
  markets: 'Stocks',
  us: 'US & Austin',
};

function getTodayDateString() {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: BRIEF_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}

function parseIsoDateUtc(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

function diffDays(laterStr, earlierStr) {
  if (!DATE_RE.test(laterStr) || !DATE_RE.test(earlierStr)) return null;
  const ms = parseIsoDateUtc(laterStr) - parseIsoDateUtc(earlierStr);
  return Math.round(ms / 86400000);
}

function formatFullDate(dateStr) {
  if (!DATE_RE.test(dateStr)) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(parseIsoDateUtc(dateStr));
}

function formatShortMastheadDate(dateStr) {
  if (!DATE_RE.test(dateStr)) return '';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
    .format(parseIsoDateUtc(dateStr))
    .replace(',', ' ·');
}

function formatShortPagerDate(dateStr) {
  if (!DATE_RE.test(dateStr)) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  }).format(parseIsoDateUtc(dateStr));
}

function formatGeneratedTime(isoTimestamp) {
  if (!isoTimestamp) return '';
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: BRIEF_TZ,
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(dt);
  } catch {
    return dt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
}

function normalizeIndexDates(payload) {
  const raw = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.dates)
      ? payload.dates
      : [];
  const seen = new Set();
  for (const entry of raw) {
    const val = typeof entry === 'string' ? entry : entry?.date;
    if (typeof val === 'string' && DATE_RE.test(val)) {
      seen.add(val);
    }
  }
  return Array.from(seen).sort((a, b) => b.localeCompare(a));
}

function safeExternalUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function getSectionAccentColor(sectionId) {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  const map = theme === 'dark' ? SECTION_ACCENT_DARK : SECTION_ACCENT_LIGHT;
  return map[sectionId] || (theme === 'dark' ? '#B4AA9B' : '#7D7468');
}

function createSectionIconSvg(sectionId) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('section-icon');

  const pathsBySection = {
    ai: [
      'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z',
      'M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8Z',
    ],
    fde: [
      'M4 17l6-6-6-6',
      'M12 19h8',
    ],
    india: [
      'M3 21h18',
      'M5 21V10l7-6 7 6v11',
      'M9 21v-6h6v6',
    ],
    cricket: [
      'M8 20l10-10',
      'M16.5 3.5l4 4-3 3-4-4Z',
      'M6 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
    ],
    kiaan: [
      'M12 3v3M12 18v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M3 12h3M18 12h3M4.9 19.1L7 17M17 7l2.1-2.1',
      'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
    ],
    kids: [
      'M12 3v3M12 18v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M3 12h3M18 12h3M4.9 19.1L7 17M17 7l2.1-2.1',
      'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
    ],
    property: [
      'M3 10.5L12 3l9 7.5',
      'M5 9.5V21h14V9.5',
      'M9 21v-6h6v6',
    ],
    markets: [
      'M3 17l6-6 4 4 8-8',
      'M14 7h7v7',
    ],
    us: [
      'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z',
      'M12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
    ],
    default: [
      'M6 4h12v16l-6-4-6 4Z',
    ],
  };

  const dList = pathsBySection[sectionId] || pathsBySection.default;
  for (const d of dList) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  return svg;
}

function readCheckedSet(dateStr) {
  try {
    const raw = window.localStorage.getItem(`${READ_STORAGE_PREFIX}${dateStr}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr) : new Set();
  } catch {
    return new Set();
  }
}

function writeCheckedSet(dateStr, set) {
  try {
    window.localStorage.setItem(
      `${READ_STORAGE_PREFIX}${dateStr}`,
      JSON.stringify(Array.from(set))
    );
  } catch {
    // Ignore storage failures.
  }
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

async function loadEditionData(baseUrl, requestedDate, explicitDate) {
  let dates = [];
  let indexError = null;
  try {
    const indexData = await fetchJson(`${baseUrl}/index.json`);
    dates = normalizeIndexDates(indexData);
  } catch (err) {
    indexError = err;
  }

  const tryFetchDay = async (dateStr) => {
    const data = await fetchJson(`${baseUrl}/${dateStr}.json`);
    if (!data || !Array.isArray(data.sections)) {
      throw new Error('Malformed brief JSON');
    }
    return data;
  };

  if (dates.includes(requestedDate) || indexError) {
    try {
      const data = await tryFetchDay(requestedDate);
      if (!dates.includes(requestedDate)) {
        dates = [requestedDate, ...dates].sort((a, b) => b.localeCompare(a));
      }
      return {
        data,
        loadedDate: data.date || requestedDate,
        dates,
        fallbackInfo: null,
      };
    } catch {
      // Fall through to newest available in index.
    }
  }

  for (const candidate of dates) {
    if (candidate === requestedDate) continue;
    try {
      const data = await tryFetchDay(candidate);
      const loadedDate = data.date || candidate;
      const gap = diffDays(requestedDate, loadedDate);
      let message;
      if (!explicitDate) {
        message =
          gap === 1
            ? "Today’s brief is late — here’s yesterday’s."
            : `Today’s brief is late — here’s the latest edition (${formatFullDate(loadedDate)}).`;
      } else {
        message = `${formatFullDate(requestedDate)}’s brief is late or unavailable — showing the latest edition (${formatFullDate(loadedDate)}).`;
      }
      return {
        data,
        loadedDate,
        dates,
        fallbackInfo: { requestedDate, loadedDate, message },
      };
    } catch {
      // Try next date in index.
    }
  }

  throw indexError || new Error('No brief editions found');
}

function buildSectionChips(data) {
  const nav = document.createElement('nav');
  nav.className = 'section-chips';
  nav.setAttribute('aria-label', 'Sections');

  if (Array.isArray(data.top3) && data.top3.length > 0) {
    const topChip = document.createElement('a');
    topChip.className = 'section-chip';
    topChip.href = '#section-top3';
    topChip.textContent = 'Top 3';
    nav.appendChild(topChip);
  }

  for (const sec of data.sections || []) {
    const chip = document.createElement('a');
    chip.className = 'section-chip';
    chip.dataset.section = sec.id || 'default';
    chip.href = `#section-${sec.id || 'section'}`;

    const dot = document.createElement('span');
    dot.className = 'chip-dot';
    dot.setAttribute('aria-hidden', 'true');
    chip.appendChild(dot);

    const label = document.createElement('span');
    label.textContent = SECTION_SHORT_LABELS[sec.id] || sec.title || sec.id;
    chip.appendChild(label);

    const count = document.createElement('span');
    count.className = 'chip-count';
    count.textContent = String((sec.items || []).length);
    chip.appendChild(count);

    nav.appendChild(chip);
  }

  return nav;
}

function buildTop3Block(top3, sections) {
  if (!Array.isArray(top3) || top3.length === 0) return null;

  const sectionIds = new Set((sections || []).map((s) => s.id));
  const block = document.createElement('section');
  block.className = 'top3-block';
  block.id = 'section-top3';
  block.setAttribute('aria-labelledby', 'heading-top3');

  const header = document.createElement('div');
  header.className = 'top3-header';

  const h2 = document.createElement('h2');
  h2.className = 'top3-heading';
  h2.id = 'heading-top3';
  h2.textContent = 'Top 3 today';
  header.appendChild(h2);

  const sub = document.createElement('span');
  sub.className = 'top3-sub';
  sub.textContent = 'Across all sections';
  header.appendChild(sub);

  block.appendChild(header);

  const ol = document.createElement('ol');
  ol.className = 'top3-list';

  top3.forEach((entry, idx) => {
    const secId = entry?.section || 'default';
    const li = document.createElement('li');
    li.className = 'top3-item';
    li.dataset.section = secId;

    const num = document.createElement('span');
    num.className = 'top3-num';
    num.setAttribute('aria-hidden', 'true');
    num.textContent = String(idx + 1);
    li.appendChild(num);

    const body = document.createElement('div');
    body.className = 'top3-body';

    const targetHref = sectionIds.has(secId) ? `#section-${secId}` : '#main-content';
    const link = document.createElement('a');
    link.className = 'top3-link';
    link.href = targetHref;

    const textSpan = document.createElement('span');
    textSpan.className = 'top3-text';
    textSpan.textContent = entry?.text || '';
    link.appendChild(textSpan);

    if (entry?.section) {
      const secTag = document.createElement('span');
      secTag.className = 'top3-sec-tag';
      secTag.textContent = SECTION_SHORT_LABELS[secId] || secId;
      link.appendChild(secTag);
    }

    body.appendChild(link);
    li.appendChild(body);
    ol.appendChild(li);
  });

  block.appendChild(ol);
  return block;
}

function buildKidsExtraCard(extra) {
  if (!extra || typeof extra !== 'object') return null;
  const hasMaterials = Array.isArray(extra.materials) && extra.materials.length > 0;
  const hasMinutes = typeof extra.minutes === 'number' && extra.minutes > 0;
  const hasLearns = typeof extra.learns === 'string' && extra.learns.trim().length > 0;
  if (!hasMaterials && !hasMinutes && !hasLearns) return null;

  const card = document.createElement('div');
  card.className = 'item-extra-card';

  if (hasMinutes) {
    const row = document.createElement('div');
    row.className = 'extra-row';
    const k = document.createElement('span');
    k.className = 'extra-key';
    k.textContent = 'Time';
    const v = document.createElement('span');
    v.className = 'extra-val';
    v.textContent = `${extra.minutes} min`;
    row.append(k, v);
    card.appendChild(row);
  }

  if (hasMaterials) {
    const row = document.createElement('div');
    row.className = 'extra-row';
    const k = document.createElement('span');
    k.className = 'extra-key';
    k.textContent = 'Materials';
    const v = document.createElement('span');
    v.className = 'extra-val';
    v.textContent = extra.materials.join(' · ');
    row.append(k, v);
    card.appendChild(row);
  }

  if (hasLearns) {
    const row = document.createElement('div');
    row.className = 'extra-row';
    const k = document.createElement('span');
    k.className = 'extra-key';
    k.textContent = 'Learns';
    const v = document.createElement('span');
    v.className = 'extra-val';
    v.textContent = extra.learns;
    row.append(k, v);
    card.appendChild(row);
  }

  return card;
}

function buildPropertyFacts(extra) {
  if (!extra || typeof extra !== 'object') return null;
  const city = typeof extra.city === 'string' ? extra.city.trim() : '';
  const price = typeof extra.price_inr === 'string' ? extra.price_inr.trim() : '';
  const area = typeof extra.area_sqft === 'string' ? extra.area_sqft.trim() : '';
  const verify = extra.verify !== false;

  if (!city && !price && !area && !extra.verify) return null;

  const wrap = document.createElement('div');
  wrap.className = 'property-facts';

  if (city) {
    const chip = document.createElement('span');
    chip.className = 'property-fact';
    chip.textContent = city;
    wrap.appendChild(chip);
  }
  if (price) {
    const chip = document.createElement('span');
    chip.className = 'property-fact';
    chip.textContent = price;
    wrap.appendChild(chip);
  }
  if (area) {
    const chip = document.createElement('span');
    chip.className = 'property-fact';
    chip.textContent = area;
    wrap.appendChild(chip);
  }
  if (verify) {
    const chip = document.createElement('span');
    chip.className = 'property-fact property-verify';
    chip.textContent = 'Verify on portal';
    wrap.appendChild(chip);
  }

  return wrap;
}

function buildSectionElement(section, { loadedDate, readSet, onReadChange }) {
  const secId = section.id || 'default';
  const items = Array.isArray(section.items) ? section.items : [];

  const secEl = document.createElement('section');
  secEl.className = 'brief-section';
  secEl.id = `section-${secId}`;
  secEl.dataset.section = secId;
  secEl.setAttribute('aria-labelledby', `heading-${secId}`);

  const header = document.createElement('header');
  header.className = 'section-header';

  const titleGroup = document.createElement('div');
  titleGroup.className = 'section-title-group';
  titleGroup.appendChild(createSectionIconSvg(secId));

  const h2 = document.createElement('h2');
  h2.className = 'section-title';
  h2.id = `heading-${secId}`;
  h2.textContent = section.title || secId;
  titleGroup.appendChild(h2);

  header.appendChild(titleGroup);

  const countEl = document.createElement('span');
  countEl.className = 'section-count';
  countEl.textContent = `· ${items.length}`;
  header.appendChild(countEl);

  secEl.appendChild(header);

  const list = document.createElement('ul');
  list.className = 'item-list';

  items.forEach((item, idx) => {
    const itemKey = `${secId}:${idx}`;
    const isRead = readSet.has(itemKey);

    const li = document.createElement('li');
    li.className = 'brief-item';
    if (isRead) li.classList.add('is-read');

    const cbLabel = document.createElement('label');
    cbLabel.className = 'read-checkbox-wrap';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'read-checkbox';
    cb.checked = isRead;
    cb.dataset.itemKey = itemKey;
    cb.setAttribute(
      'aria-label',
      `Mark "${item.headline || 'item'}" as read`
    );
    cb.addEventListener('change', () => {
      if (cb.checked) {
        readSet.add(itemKey);
        li.classList.add('is-read');
      } else {
        readSet.delete(itemKey);
        li.classList.remove('is-read');
      }
      writeCheckedSet(loadedDate, readSet);
      onReadChange();
    });

    cbLabel.appendChild(cb);
    li.appendChild(cbLabel);

    const content = document.createElement('div');
    content.className = 'item-content';

    const h3 = document.createElement('h3');
    h3.className = 'item-headline';
    h3.textContent = item.headline || 'Untitled';
    content.appendChild(h3);

    if (item.what) {
      const whatP = document.createElement('p');
      whatP.className = 'item-what';
      whatP.textContent = item.what;
      content.appendChild(whatP);
    }

    if (item.use) {
      const useP = document.createElement('p');
      useP.className = 'item-use';
      const useLabel = document.createElement('span');
      useLabel.className = 'item-use-label';
      useLabel.textContent = 'Use it for';
      useP.appendChild(useLabel);
      useP.appendChild(document.createTextNode(item.use));
      content.appendChild(useP);
    }

    if (secId === 'kids' || secId === 'kiaan') {
      const extraCard = buildKidsExtraCard(item.extra);
      if (extraCard) content.appendChild(extraCard);
    } else if (secId === 'property') {
      const propFacts = buildPropertyFacts(item.extra);
      if (propFacts) content.appendChild(propFacts);
    }

    const metaRow = document.createElement('div');
    metaRow.className = 'item-meta-row';

    const skipDuplicatePropertyTag =
      secId === 'property' &&
      item.extra?.verify !== false &&
      typeof item.tag === 'string' &&
      item.tag.trim().toLowerCase() === 'verify on portal';

    if (item.tag && !skipDuplicatePropertyTag) {
      const tag = document.createElement('span');
      tag.className = 'item-tag';
      tag.textContent = item.tag;
      metaRow.appendChild(tag);
    }

    if (Array.isArray(item.sources)) {
      for (const src of item.sources) {
        const href = safeExternalUrl(src?.url);
        if (!href) continue;
        const a = document.createElement('a');
        a.className = 'source-link';
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = `${src.name || 'Source'} ↗`;
        metaRow.appendChild(a);
      }
    }

    const hasDiagram = typeof item.diagram === 'string' && item.diagram.trim().length > 0;
    let diagramPanel = null;

    if (hasDiagram) {
      const panelId = `diagram-${secId}-${idx}`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'diagram-toggle';
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', panelId);

      const caret = document.createElement('span');
      caret.className = 'diagram-caret';
      caret.setAttribute('aria-hidden', 'true');
      caret.textContent = '▸';

      const txt = document.createElement('span');
      txt.textContent = 'diagram';

      btn.append(caret, txt);
      metaRow.appendChild(btn);

      diagramPanel = document.createElement('div');
      diagramPanel.className = 'diagram-panel';
      diagramPanel.id = panelId;
      diagramPanel.hidden = true;

      const canvas = document.createElement('div');
      canvas.className = 'diagram-canvas';
      diagramPanel.appendChild(canvas);

      btn.addEventListener('click', () => {
        const willExpand = diagramPanel.hidden;
        diagramPanel.hidden = !willExpand;
        btn.setAttribute('aria-expanded', String(willExpand));
        getDiagramsModule()
          .then(({ renderDiagramInto, unregisterDiagramPanel }) => {
            if (willExpand) {
              renderDiagramInto(diagramPanel, item.diagram, getSectionAccentColor(secId));
            } else {
              unregisterDiagramPanel(diagramPanel);
            }
          })
          .catch(() => {
            if (willExpand) {
              const c = diagramPanel.querySelector('.diagram-canvas') || diagramPanel;
              c.innerHTML = '<p class="diagram-unavailable" role="status">Diagram unavailable</p>';
            }
          });
      });
    }

    if (metaRow.childElementCount > 0) {
      content.appendChild(metaRow);
    }
    if (diagramPanel) {
      content.appendChild(diagramPanel);
    }

    li.appendChild(content);
    list.appendChild(li);
  });

  secEl.appendChild(list);
  return secEl;
}

function buildDayPager(loadedDate, dates) {
  const nav = document.createElement('nav');
  nav.className = 'day-pager';
  nav.setAttribute('aria-label', 'Edition navigation');

  const idx = dates.indexOf(loadedDate);
  const olderDate = idx >= 0 && idx + 1 < dates.length ? dates[idx + 1] : null;
  const newerDate = idx > 0 ? dates[idx - 1] : null;

  if (olderDate) {
    const prev = document.createElement('a');
    prev.className = 'pager-link pager-prev';
    prev.href = buildPageUrl('index', { d: olderDate });
    const gap = diffDays(loadedDate, olderDate);
    prev.textContent = gap === 1 ? '← Yesterday' : `← ${formatShortPagerDate(olderDate)}`;
    nav.appendChild(prev);
  } else {
    const prevSpan = document.createElement('span');
    prevSpan.className = 'pager-link pager-prev pager-disabled';
    prevSpan.setAttribute('aria-disabled', 'true');
    prevSpan.textContent = '← Yesterday';
    nav.appendChild(prevSpan);
  }

  const archive = document.createElement('a');
  archive.className = 'pager-link pager-center';
  archive.href = buildPageUrl('archive.html');
  archive.textContent = 'Archive';
  nav.appendChild(archive);

  if (newerDate) {
    const next = document.createElement('a');
    next.className = 'pager-link pager-next';
    next.href = buildPageUrl('index', { d: newerDate });
    next.textContent = `${formatShortPagerDate(newerDate)} →`;
    nav.appendChild(next);
  } else {
    const nextSpan = document.createElement('span');
    nextSpan.className = 'pager-link pager-next pager-disabled';
    nextSpan.setAttribute('aria-disabled', 'true');
    nextSpan.textContent = 'Latest →';
    nav.appendChild(nextSpan);
  }

  return nav;
}

function renderFatalFallback(root, baseUrl) {
  root.innerHTML = '';
  const card = document.createElement('section');
  card.className = 'notice-card';

  const h1 = document.createElement('h1');
  h1.className = 'edition-date';
  h1.textContent = 'Today’s brief isn’t ready yet';
  card.appendChild(h1);

  const p = document.createElement('p');
  p.textContent = 'The first edition hasn’t been published yet, or the connection dropped. Try again in a minute, or open the sample edition.';
  card.appendChild(p);

  const actions = document.createElement('div');
  actions.className = 'notice-card-actions';

  const sampleBtn = document.createElement('a');
  sampleBtn.className = 'editorial-btn';
  sampleBtn.href = buildPageUrl('index', { local: '1' });
  sampleBtn.textContent = 'Open sample edition';
  actions.appendChild(sampleBtn);

  const retryBtn = document.createElement('button');
  retryBtn.type = 'button';
  retryBtn.className = 'editorial-btn';
  retryBtn.textContent = 'Retry';
  retryBtn.addEventListener('click', () => window.location.reload());
  actions.appendChild(retryBtn);

  card.appendChild(actions);
  root.appendChild(card);
  root.removeAttribute('aria-busy');
}

function renderEdition(root, result) {
  const { data, loadedDate, dates, fallbackInfo } = result;
  root.innerHTML = '';

  const shortDate = formatShortMastheadDate(loadedDate);
  const mastheadDateEl = document.getElementById('masthead-date-short');
  if (mastheadDateEl) {
    mastheadDateEl.textContent = shortDate;
  }
  document.title = shortDate ? `${shortDate} — Morning Brief` : 'Morning Brief';

  if (fallbackInfo) {
    const banner = document.createElement('div');
    banner.className = 'status-banner';
    banner.setAttribute('role', 'status');

    const msg = document.createElement('span');
    msg.className = 'status-banner-title';
    msg.textContent = fallbackInfo.message;
    banner.appendChild(msg);

    const archiveLink = document.createElement('a');
    archiveLink.className = 'status-banner-link';
    archiveLink.href = buildPageUrl('archive.html');
    archiveLink.textContent = 'Browse archive';
    banner.appendChild(archiveLink);

    root.appendChild(banner);
  }

  // Edition header
  const header = document.createElement('header');
  header.className = 'edition-header';

  const kickerRow = document.createElement('div');
  kickerRow.className = 'edition-kicker-row';

  const kicker = document.createElement('span');
  kicker.className = 'edition-kicker';
  kicker.textContent = isLocalMode() ? 'Sample edition' : 'Daily edition';
  kickerRow.appendChild(kicker);

  if (data.not_reviewed === true) {
    const warn = document.createElement('span');
    warn.className = 'edition-badge edition-badge-warn';
    warn.textContent = 'Not reviewed';
    kickerRow.appendChild(warn);
  }

  header.appendChild(kickerRow);

  const h1 = document.createElement('h1');
  h1.className = 'edition-date';
  h1.textContent = formatFullDate(loadedDate);
  header.appendChild(h1);

  const totalItems = (data.sections || []).reduce(
    (sum, sec) => sum + (Array.isArray(sec.items) ? sec.items.length : 0),
    0
  );
  const readSet = readCheckedSet(loadedDate);

  const meta = document.createElement('p');
  meta.className = 'edition-meta';

  const readMin = Number(data.read_minutes) || 5;
  const minSpan = document.createElement('span');
  minSpan.textContent = `${readMin} min read`;
  meta.appendChild(minSpan);

  const genText = formatGeneratedTime(data.generated_at);
  if (genText) {
    const sep1 = document.createElement('span');
    sep1.className = 'edition-meta-sep';
    sep1.setAttribute('aria-hidden', 'true');
    sep1.textContent = '·';
    const updSpan = document.createElement('span');
    updSpan.textContent = `Updated ${genText}`;
    meta.append(sep1, updSpan);
  }

  const sep2 = document.createElement('span');
  sep2.className = 'edition-meta-sep';
  sep2.setAttribute('aria-hidden', 'true');
  sep2.textContent = '·';

  const readCountSpan = document.createElement('span');
  readCountSpan.id = 'edition-read-count';
  meta.append(sep2, readCountSpan);

  header.appendChild(meta);
  root.appendChild(header);

  const clearBtn = document.getElementById('clear-read-btn');
  const syncReadSummary = () => {
    const count = readSet.size;
    readCountSpan.textContent = `${count} of ${totalItems} read`;
    if (clearBtn) {
      clearBtn.hidden = count === 0;
    }
  };
  syncReadSummary();

  if (clearBtn) {
    clearBtn.onclick = () => {
      readSet.clear();
      writeCheckedSet(loadedDate, readSet);
      root.querySelectorAll('.read-checkbox').forEach((box) => {
        box.checked = false;
      });
      root.querySelectorAll('.brief-item.is-read').forEach((itemEl) => {
        itemEl.classList.remove('is-read');
      });
      syncReadSummary();
    };
  }

  // Section Jump Chips
  root.appendChild(buildSectionChips(data));

  // Top 3
  const top3El = buildTop3Block(data.top3, data.sections);
  if (top3El) {
    root.appendChild(top3El);
  }

  // Sections Stack (pairing India + Cricket side-by-side on >= 900px)
  const stack = document.createElement('div');
  stack.className = 'sections-stack';

  const sections = Array.isArray(data.sections) ? data.sections : [];
  const indiaSec = sections.find((s) => s.id === 'india');
  const cricketSec = sections.find((s) => s.id === 'cricket');
  const canPair = Boolean(indiaSec && cricketSec);
  const renderedIds = new Set();

  for (const sec of sections) {
    const id = sec.id || 'default';
    if (renderedIds.has(id)) continue;

    if (canPair && (id === 'india' || id === 'cricket')) {
      const pairWrap = document.createElement('div');
      pairWrap.className = 'section-pair';
      pairWrap.appendChild(
        buildSectionElement(indiaSec, { loadedDate, readSet, onReadChange: syncReadSummary })
      );
      pairWrap.appendChild(
        buildSectionElement(cricketSec, { loadedDate, readSet, onReadChange: syncReadSummary })
      );
      renderedIds.add('india');
      renderedIds.add('cricket');
      stack.appendChild(pairWrap);
      continue;
    }

    renderedIds.add(id);
    stack.appendChild(
      buildSectionElement(sec, { loadedDate, readSet, onReadChange: syncReadSummary })
    );
  }

  root.appendChild(stack);
  root.appendChild(buildDayPager(loadedDate, dates));
  root.removeAttribute('aria-busy');
}

function updateChromeLinks() {
  const homeLink = document.getElementById('masthead-home-link');
  if (homeLink) homeLink.href = buildPageUrl('index');

  const archiveLink = document.getElementById('masthead-archive-link');
  if (archiveLink) archiveLink.href = buildPageUrl('archive.html');

  const versionEl = document.getElementById('footer-version');
  if (versionEl) versionEl.textContent = APP_VERSION;

  const sourceEl = document.getElementById('footer-source');
  if (sourceEl) {
    sourceEl.textContent = isLocalMode() ? 'Sample data (?local=1)' : 'Content branch';
  }
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}

async function main() {
  initTheme();
  updateChromeLinks();
  registerServiceWorker();

  const root = document.getElementById('brief-root');
  if (!root) return;

  const params = new URLSearchParams(window.location.search);
  const dParam = params.get('d');
  const explicitDate = Boolean(dParam && DATE_RE.test(dParam));
  const requestedDate = explicitDate ? dParam : getTodayDateString();
  const baseUrl = getDataBaseUrl();

  try {
    const result = await loadEditionData(baseUrl, requestedDate, explicitDate);
    renderEdition(root, result);
  } catch {
    renderFatalFallback(root, baseUrl);
  }
}

main();
