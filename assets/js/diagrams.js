'use strict';

import { MERMAID_CDN_URL } from './config.js';
import { getCurrentTheme } from './theme.js';

let mermaidPromise = null;
let renderSeq = 0;
let lastInitializedSignature = '';
const panelRegistry = new WeakMap();
const expandedPanels = new Set();

export function loadMermaid() {
  if (window.mermaid && typeof window.mermaid.render === 'function') {
    return Promise.resolve(window.mermaid);
  }
  if (mermaidPromise) {
    return mermaidPromise;
  }

  mermaidPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = MERMAID_CDN_URL;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = () => {
      if (window.mermaid && typeof window.mermaid.render === 'function') {
        resolve(window.mermaid);
      } else {
        mermaidPromise = null;
        reject(new Error('Mermaid global missing after script load'));
      }
    };
    script.onerror = () => {
      mermaidPromise = null;
      reject(new Error('Failed to load Mermaid CDN script'));
    };
    document.head.appendChild(script);
  });

  return mermaidPromise;
}

export function getMermaidThemeConfig(theme, accentRuleColor) {
  const isDark = theme === 'dark';
  const accent =
    accentRuleColor || (isDark ? '#849EF8' : '#3B5BDB');

  return {
    startOnLoad: false,
    securityLevel: 'strict',
    suppressErrorRendering: true,
    theme: 'base',
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
    flowchart: {
      curve: 'basis',
      htmlLabels: true,
      useMaxWidth: true,
      padding: 14,
    },
    sequence: {
      useMaxWidth: true,
      diagramMarginX: 16,
      diagramMarginY: 12,
      actorMargin: 36,
      boxMargin: 8,
    },
    themeVariables: isDark
      ? {
          darkMode: true,
          background: '#1D1B16',
          fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
          fontSize: '13px',
          primaryColor: '#26231D',
          primaryTextColor: '#ECE6DC',
          primaryBorderColor: accent,
          secondaryColor: '#211E18',
          secondaryTextColor: '#ECE6DC',
          secondaryBorderColor: '#4A4338',
          tertiaryColor: '#191712',
          tertiaryTextColor: '#ECE6DC',
          tertiaryBorderColor: '#3B362E',
          lineColor: '#A89F92',
          textColor: '#ECE6DC',
          nodeBorder: accent,
          clusterBkg: '#191712',
          clusterBorder: '#443E35',
          edgeLabelBackground: '#1D1B16',
          actorBkg: '#26231D',
          actorBorder: accent,
          actorTextColor: '#ECE6DC',
          actorLineColor: '#A89F92',
          signalColor: '#ECE6DC',
          signalTextColor: '#ECE6DC',
          labelBoxBkgColor: '#26231D',
          labelBoxBorderColor: '#443E35',
          labelTextColor: '#ECE6DC',
          noteBkgColor: '#2A261E',
          noteTextColor: '#ECE6DC',
          noteBorderColor: '#5C5449',
        }
      : {
          darkMode: false,
          background: '#F3EEE5',
          fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
          fontSize: '13px',
          primaryColor: '#FAF7F2',
          primaryTextColor: '#1F1B16',
          primaryBorderColor: accent,
          secondaryColor: '#EFE9DD',
          secondaryTextColor: '#1F1B16',
          secondaryBorderColor: '#CFC5B4',
          tertiaryColor: '#FAF7F2',
          tertiaryTextColor: '#1F1B16',
          tertiaryBorderColor: '#D6CCBC',
          lineColor: '#6B6358',
          textColor: '#1F1B16',
          nodeBorder: accent,
          clusterBkg: '#FAF7F2',
          clusterBorder: '#CFC5B4',
          edgeLabelBackground: '#F3EEE5',
          actorBkg: '#FAF7F2',
          actorBorder: accent,
          actorTextColor: '#1F1B16',
          actorLineColor: '#6B6358',
          signalColor: '#1F1B16',
          signalTextColor: '#1F1B16',
          labelBoxBkgColor: '#FAF7F2',
          labelBoxBorderColor: '#CFC5B4',
          labelTextColor: '#1F1B16',
          noteBkgColor: '#FFFDF9',
          noteTextColor: '#1F1B16',
          noteBorderColor: '#CFC5B4',
        },
  };
}

function cleanupMermaidTemp(renderId) {
  const orphan = document.getElementById(`d${renderId}`);
  if (orphan && orphan.parentNode) {
    orphan.parentNode.removeChild(orphan);
  }
}

function renderUnavailable(canvas) {
  canvas.innerHTML = '';
  const p = document.createElement('p');
  p.className = 'diagram-unavailable';
  p.setAttribute('role', 'status');
  p.textContent = 'Diagram unavailable';
  canvas.appendChild(p);
}

export async function renderDiagramInto(panelEl, code, accentColor) {
  if (!panelEl) return;
  const canvas = panelEl.querySelector('.diagram-canvas') || panelEl;
  const trimmed = typeof code === 'string' ? code.trim() : '';

  panelRegistry.set(panelEl, { code: trimmed, accentColor });
  expandedPanels.add(panelEl);

  if (!trimmed) {
    renderUnavailable(canvas);
    return;
  }

  const theme = getCurrentTheme();
  if (panelEl.dataset.renderedTheme === theme && canvas.querySelector('svg')) {
    return;
  }

  canvas.innerHTML = '<p class="diagram-loading" role="status">Rendering diagram…</p>';

  renderSeq += 1;
  const renderId = `mb-mermaid-${renderSeq}`;

  try {
    const mermaid = await loadMermaid();
    const signature = `${theme}:${accentColor || ''}`;
    if (lastInitializedSignature !== signature) {
      mermaid.initialize(getMermaidThemeConfig(theme, accentColor));
      lastInitializedSignature = signature;
    }

    const parsedOk = await mermaid.parse(trimmed, { suppressErrors: false });
    if (parsedOk === false) {
      renderUnavailable(canvas);
      return;
    }
    const result = await mermaid.render(renderId, trimmed);
    cleanupMermaidTemp(renderId);

    if (!result || !result.svg) {
      renderUnavailable(canvas);
      return;
    }

    canvas.innerHTML = result.svg;
    const svg = canvas.querySelector('svg');
    if (svg) {
      svg.style.maxWidth = '100%';
      svg.style.height = 'auto';
      svg.removeAttribute('height');
      if (typeof result.bindFunctions === 'function') {
        result.bindFunctions(canvas);
      }
      panelEl.dataset.renderedTheme = theme;
    } else {
      renderUnavailable(canvas);
    }
  } catch {
    cleanupMermaidTemp(renderId);
    delete panelEl.dataset.renderedTheme;
    renderUnavailable(canvas);
  }
}

export function unregisterDiagramPanel(panelEl) {
  expandedPanels.delete(panelEl);
}

window.addEventListener('themechange', () => {
  lastInitializedSignature = '';
  for (const panelEl of expandedPanels) {
    if (!panelEl.isConnected || panelEl.hidden) continue;
    const meta = panelRegistry.get(panelEl);
    if (meta) {
      delete panelEl.dataset.renderedTheme;
      renderDiagramInto(panelEl, meta.code, meta.accentColor);
    }
  }
});
