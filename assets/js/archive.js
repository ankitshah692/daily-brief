'use strict';

import {
  APP_VERSION,
  buildPageUrl,
  getDataBaseUrl,
  isLocalMode,
} from './config.js';
import { initTheme } from './theme.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const READ_STORAGE_PREFIX = 'morning-brief-read:';

function parseIsoDateUtc(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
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

function getSavedReadCount(dateStr) {
  try {
    const raw = window.localStorage.getItem(`${READ_STORAGE_PREFIX}${dateStr}`);
    if (!raw) return 0;
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.length : 0;
  } catch {
    return 0;
  }
}

function formatMonthYear(dateStr) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(parseIsoDateUtc(dateStr));
}

function formatArchiveDate(dateStr) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  }).format(parseIsoDateUtc(dateStr));
}

function updateChromeLinks() {
  const homeLink = document.getElementById('masthead-home-link');
  if (homeLink) homeLink.href = buildPageUrl('index');

  const todayLink = document.getElementById('masthead-today-link');
  if (todayLink) todayLink.href = buildPageUrl('index');

  const versionEl = document.getElementById('footer-version');
  if (versionEl) versionEl.textContent = APP_VERSION;

  const sourceEl = document.getElementById('footer-source');
  if (sourceEl) {
    sourceEl.textContent = isLocalMode() ? 'Sample data (?local=1)' : 'Content branch';
  }
}

function renderArchive(root, dates) {
  root.innerHTML = '';

  const header = document.createElement('header');
  header.className = 'edition-header';

  const kickerRow = document.createElement('div');
  kickerRow.className = 'edition-kicker-row';
  const kicker = document.createElement('span');
  kicker.className = 'edition-kicker';
  kicker.textContent = isLocalMode() ? 'Sample editions' : 'Past editions';
  kickerRow.appendChild(kicker);
  header.appendChild(kickerRow);

  const h1 = document.createElement('h1');
  h1.className = 'edition-date';
  h1.textContent = 'Archive';
  header.appendChild(h1);

  const meta = document.createElement('p');
  meta.className = 'edition-meta';
  meta.textContent = `${dates.length} ${dates.length === 1 ? 'edition' : 'editions'} available · newest first`;
  header.appendChild(meta);

  root.appendChild(header);

  if (dates.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'notice-card';
    const h2 = document.createElement('h2');
    h2.textContent = 'No editions published yet';
    const p = document.createElement('p');
    p.textContent = 'Once the daily brief pipeline publishes editions, they will appear here.';
    empty.append(h2, p);
    root.appendChild(empty);
    return;
  }

  const groups = new Map();
  for (const dateStr of dates) {
    const month = formatMonthYear(dateStr);
    if (!groups.has(month)) groups.set(month, []);
    groups.get(month).push(dateStr);
  }

  const container = document.createElement('div');
  container.className = 'archive-groups';
  container.style.marginTop = '24px';

  for (const [monthLabel, monthDates] of groups.entries()) {
    const groupSec = document.createElement('section');
    const h2 = document.createElement('h2');
    h2.className = 'archive-month-heading';
    h2.textContent = monthLabel;
    groupSec.appendChild(h2);

    const ul = document.createElement('ul');
    ul.className = 'archive-list';

    monthDates.forEach((dateStr, idx) => {
      const isOverallLatest = dateStr === dates[0] && idx === 0;
      const li = document.createElement('li');
      li.className = 'archive-row';

      const a = document.createElement('a');
      a.className = 'archive-row-link';
      a.href = buildPageUrl('index', { d: dateStr });

      const label = document.createElement('span');
      label.className = 'archive-date-label';
      label.textContent = formatArchiveDate(dateStr);
      a.appendChild(label);

      const rowMeta = document.createElement('span');
      rowMeta.className = 'archive-row-meta';

      if (isOverallLatest) {
        const badge = document.createElement('span');
        badge.className = 'edition-badge';
        badge.textContent = 'Latest';
        rowMeta.appendChild(badge);
      }

      const readCount = getSavedReadCount(dateStr);
      if (readCount > 0) {
        const readTag = document.createElement('span');
        readTag.textContent = `${readCount} read`;
        rowMeta.appendChild(readTag);
      }

      const isoTag = document.createElement('span');
      isoTag.textContent = dateStr;
      rowMeta.appendChild(isoTag);

      a.appendChild(rowMeta);
      li.appendChild(a);
      ul.appendChild(li);
    });

    groupSec.appendChild(ul);
    container.appendChild(groupSec);
  }

  root.appendChild(container);
}

function renderArchiveError(root, baseUrl) {
  root.innerHTML = '';

  const header = document.createElement('header');
  header.className = 'edition-header';
  const h1 = document.createElement('h1');
  h1.className = 'edition-date';
  h1.textContent = 'Archive';
  header.appendChild(h1);
  root.appendChild(header);

  const card = document.createElement('div');
  card.className = 'notice-card';

  const h2 = document.createElement('h2');
  h2.textContent = 'Could not load editions';
  const p = document.createElement('p');
  p.textContent = `Unable to fetch ${baseUrl}/index.json. You can browse the local sample archive instead.`;

  const actions = document.createElement('div');
  actions.className = 'notice-card-actions';

  const sampleBtn = document.createElement('a');
  sampleBtn.className = 'editorial-btn';
  sampleBtn.href = buildPageUrl('archive.html', { local: '1' });
  sampleBtn.textContent = 'Open sample archive';
  actions.appendChild(sampleBtn);

  card.append(h2, p, actions);
  root.appendChild(card);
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

  const root = document.getElementById('archive-root');
  if (!root) return;

  const baseUrl = getDataBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/index.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    const dates = normalizeIndexDates(payload);
    renderArchive(root, dates);
  } catch {
    renderArchiveError(root, baseUrl);
  }
}

main();
