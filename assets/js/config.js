'use strict';

export const APP_VERSION = 'v1.0.0';

// Single data source constant: raw GitHub URL of the `content` branch.
export const DATA_BASE_URL =
  'https://raw.githubusercontent.com/ankitshah692/daily-brief/content/content';

export const SAMPLE_BASE_URL = './content-sample';

export const MERMAID_CDN_URL =
  'https://cdn.jsdelivr.net/npm/mermaid@11.12.0/dist/mermaid.min.js';

export function isLocalMode(search = window.location.search) {
  const params = new URLSearchParams(search);
  return params.get('local') === '1';
}

export function getDataBaseUrl(search = window.location.search) {
  return isLocalMode(search) ? SAMPLE_BASE_URL : DATA_BASE_URL;
}

export function buildPageUrl(page, params = {}, currentSearch = window.location.search) {
  const current = new URLSearchParams(currentSearch);
  const next = new URLSearchParams();

  if (current.get('local') === '1' && !Object.prototype.hasOwnProperty.call(params, 'local')) {
    next.set('local', '1');
  }

  const themeParam = current.get('theme');
  if (
    (themeParam === 'light' || themeParam === 'dark') &&
    !Object.prototype.hasOwnProperty.call(params, 'theme')
  ) {
    next.set('theme', themeParam);
  }

  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== '') {
      next.set(key, String(value));
    }
  }

  const query = next.toString();
  const base = page === 'index' || page === '' ? './' : page;
  return query ? `${base}?${query}` : base;
}
