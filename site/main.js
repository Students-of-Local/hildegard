// SPDX-License-Identifier: AGPL-3.0-only
// The skill pack page: switches the install tabs and remembers the visitor's agent, copies commands, and lets
// sections rise in as they are reached.

const KEY = 'hildegard.install.agent';

function remember(agent) {
  try {
    localStorage.setItem(KEY, agent);
  } catch {}
}

function recalled() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function select(list, agent, focus = false) {
  for (const tab of list.querySelectorAll('[role="tab"]')) {
    const on = tab.dataset.tab === agent;
    tab.setAttribute('aria-selected', String(on));
    if (on) tab.removeAttribute('tabindex');
    else tab.setAttribute('tabindex', '-1');
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    if (panel) panel.hidden = !on;
    if (on && focus) tab.focus();
  }
}

function wireTabs() {
  for (const list of document.querySelectorAll('[data-tabs]')) {
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    const saved = recalled();
    if (saved && tabs.some((t) => t.dataset.tab === saved)) select(list, saved);
    list.addEventListener('click', (e) => {
      const tab = e.target.closest('[role="tab"]');
      if (!tab) return;
      select(list, tab.dataset.tab);
      remember(tab.dataset.tab);
    });
    list.addEventListener('keydown', (e) => {
      const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      const next = {
        ArrowRight: (i + 1) % tabs.length,
        ArrowDown: (i + 1) % tabs.length,
        ArrowLeft: (i - 1 + tabs.length) % tabs.length,
        ArrowUp: (i - 1 + tabs.length) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      select(list, tabs[next].dataset.tab, true);
      remember(tabs[next].dataset.tab);
    });
  }
}

const live = () => document.querySelector('[data-live]');

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, or a page served without a secure context.
    const area = Object.assign(document.createElement('textarea'), { value: text });
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {}
    area.remove();
    return ok;
  }
}

function wireCopy() {
  for (const btn of document.querySelectorAll('button.copy')) {
    const label = btn.querySelector('.copy__label');
    const idle = label?.textContent ?? '';
    const use = btn.querySelector('use');
    let timer;
    btn.addEventListener('click', async () => {
      const text = btn.closest('.cmd')?.querySelector('pre')?.textContent.trim() ?? '';
      const ok = text !== '' && (await copyText(text));
      if (label) label.textContent = ok ? 'Copied' : 'Select and copy';
      if (use && ok) use.setAttribute('href', '#i-check');
      btn.toggleAttribute('data-copied', ok);
      const say = live();
      if (say) say.textContent = ok ? 'Copied.' : 'Couldn’t copy. Select the text and copy it yourself.';
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (label) label.textContent = idle;
        if (use) use.setAttribute('href', '#i-copy');
        btn.removeAttribute('data-copied');
      }, 1800);
    });
  }
}

/** Sections rise in once as they come into view. Without IntersectionObserver they're just there. */
function wireReveal() {
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) return;
  document.documentElement.classList.add('motion');
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('in');
        io.unobserve(e.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  );
  for (const i of items) io.observe(i);
}

function wireTop() {
  const top = document.querySelector('[data-top]');
  if (!top) return;
  const on = () => top.toggleAttribute('data-scrolled', window.scrollY > 8);
  on();
  window.addEventListener('scroll', on, { passive: true });
}

wireReveal();
wireTop();
wireTabs();
wireCopy();
