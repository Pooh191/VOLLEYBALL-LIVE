/**
 * Safe DOM helpers & HTML escaping utility
 */

export function escapeHTML(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function qs(selector, root = document) {
  return root.querySelector(selector);
}

export function qsa(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

export function createEl(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  for (const [key, val] of Object.entries(attrs)) {
    if (val === null || val === undefined || val === false) continue;
    if (key === 'className') {
      el.className = val;
    } else if (key === 'dataset') {
      Object.assign(el.dataset, val);
    } else if (key === 'text') {
      el.textContent = val;
    } else {
      el.setAttribute(key, val === true ? '' : val);
    }
  }
  for (const child of children) {
    if (child !== null && child !== undefined) {
      el.append(child);
    }
  }
  return el;
}

/**
 * Resolve root prefix relative to current page depth
 * Root pages use ".", nested pages (/admin/*, /control/*, /public/*) use ".."
 */
export function getBasePath() {
  const attr = document.body?.dataset?.base;
  if (attr) return attr;
  return '.';
}

export function resolvePath(path) {
  const base = getBasePath();
  const clean = String(path).replace(/^\/+/, '');
  return base === '.' ? `./${clean}` : `${base}/${clean}`;
}
