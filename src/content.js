// PocketSchool Progress Helper - Standalone Overlay with Class Summaries
// Works on production without app changes. Injects checkboxes for items and summary badges per class.

(function () {
  const PANEL_ID = 'ps-progress-helper-panel';
  const CHECK_CLASS = 'ps-progress-check';
  const COMPLETED_CLASS = 'ps-progress-completed';
  const BADGE_CLASS = 'ps-progress-badge';
  const STYLE_ID = 'ps-progress-helper-style';
  const CONFIG_KEY = 'ps_ext_config';

  const state = {
    host: location.host,
    courseKey: location.pathname.replace(/\/$/, ''),
    itemSelector: '.space-y-3 h6.leading-tight',
    classTitleSelector: '.relative.p-3 h3[title]',
    items: [],
    completed: new Set(),
    observer: null,
  };

  // Storage helpers (chrome.storage if available, else localStorage fallback)
  const storage = (function () {
    const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
    return {
      async get(key) {
        if (hasChrome) {
          return new Promise((res) => chrome.storage.local.get(key, (v) => res(v[key])));
        }
        try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
      },
      async set(key, value) {
        if (hasChrome) {
          return new Promise((res) => chrome.storage.local.set({ [key]: value }, res));
        }
        localStorage.setItem(key, JSON.stringify(value));
      },
      async remove(key) {
        if (hasChrome) {
          return new Promise((res) => chrome.storage.local.remove(key, res));
        }
        localStorage.removeItem(key);
      }
    };
  })();

  function progressKey() {
    return `ps_ext_progress_${state.host}_${state.courseKey}`;
  }
  function configKey() {
    return `${CONFIG_KEY}_${state.host}`;
  }

  function hash(text) {
    let h = 0, i = 0, len = text.length;
    while (i < len) { h = (h << 5) - h + text.charCodeAt(i++) | 0; }
    return (h >>> 0).toString(36);
  }

  function computeId(el) {
    const link = el.closest('a') || el.querySelector('a');
    if (link && link.href) return `href:${new URL(link.href, location.href).pathname}`;
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    return `txt:${hash(text).slice(0,8)}`;
  }

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .${COMPLETED_CLASS} { opacity: .7; text-decoration: line-through; }
      .${CHECK_CLASS} { display:inline-flex; align-items:center; gap:6px; margin-right:6px; }
      .${BADGE_CLASS} { display:inline-flex; align-items:center; gap:6px; margin-left:8px; padding:2px 6px; border-radius:999px; font-size:11px; line-height:1; background:#ECFDF5; color:#065F46; border:1px solid #A7F3D0; }
      #${PANEL_ID} { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; background: #111827; color: #fff; padding: 10px; border-radius: 10px; box-shadow: 0 6px 20px rgba(0,0,0,.25); font: 12px/1.4 system-ui, sans-serif; width: 300px; }
      #${PANEL_ID} input[type="text"] { width: 100%; padding: 6px 8px; margin: 4px 0 8px; border-radius: 6px; border: 1px solid #374151; background: #111827; color: #fff; }
      #${PANEL_ID} button { display:block; width:100%; text-align:left; margin:4px 0; padding:6px 8px; background:#374151; color:#fff; border:none; border-radius:6px; cursor:pointer }
      #${PANEL_ID} button:hover { background:#4B5563 }
      #${PANEL_ID} .row { margin-bottom: 8px; }
      #${PANEL_ID} .muted { opacity: .8 }
    `;
    document.documentElement.appendChild(style);
  }

  async function loadConfig() {
    const cfg = await storage.get(configKey()) || {};
    state.itemSelector = cfg.itemSelector || state.itemSelector || '';
    state.classTitleSelector = cfg.classTitleSelector || state.classTitleSelector || '';
  }

  async function loadProgress() {
    const data = await storage.get(progressKey());
    const arr = Array.isArray(data) ? data : (data && Array.isArray(data.completed) ? data.completed : []);
    state.completed = new Set(arr);
  }

  async function saveProgress() {
    await storage.set(progressKey(), { completed: Array.from(state.completed) });
    updateSummaryPanel();
  }

  async function saveConfig() {
    await storage.set(configKey(), { itemSelector: state.itemSelector, classTitleSelector: state.classTitleSelector });
  }

  function queryAll(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

  function scanItems() {
    state.items.forEach((x) => x.checkbox && x.checkbox.remove());
    state.items = [];
    if (!state.itemSelector) return;
    const nodes = queryAll(state.itemSelector);
    nodes.forEach((node) => {
      const id = computeId(node);
      const label = document.createElement('span');
      label.className = CHECK_CLASS;
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = state.completed.has(id);
      cb.addEventListener('change', () => {
        if (cb.checked) state.completed.add(id); else state.completed.delete(id);
        node.classList.toggle(COMPLETED_CLASS, cb.checked);
        saveProgress();
        updateClassBadges();
      });
      label.appendChild(cb);
      const text = document.createElement('span'); text.textContent = 'Completed'; text.style.opacity = '.8'; text.style.fontSize = '11px';
      label.appendChild(text);
      node.classList.toggle(COMPLETED_CLASS, state.completed.has(id));
      node.prepend(label);
      state.items.push({ node, id, checkbox: label });
    });
    updateClassBadges();
    updateSummaryPanel();
  }

  function itemsWithinClassContainer(container) {
    if (!container || !state.itemSelector) return [];
    return queryAll(state.itemSelector, container);
  }

  function findClassContainers() {
    // Find all class title elements and map to their closest ".group" container
    const titles = queryAll(state.classTitleSelector);
    const pairs = titles.map((h3) => {
      const container = h3.closest('.group') || h3.closest('[class*="group"]') || h3.closest('.relative');
      return container ? { title: h3, container } : null;
    }).filter(Boolean);
    return pairs;
  }

  function updateClassBadges() {
    if (!state.classTitleSelector) return;
    const pairs = findClassContainers();
    pairs.forEach(({ title, container }) => {
      const items = itemsWithinClassContainer(container);
      const total = items.length;
      let done = 0;
      items.forEach((n) => { const id = computeId(n); if (state.completed.has(id)) done++; });
      let badge = title.parentElement && title.parentElement.querySelector(`.${BADGE_CLASS}`);
      if (!badge) {
        badge = document.createElement('span');
        badge.className = BADGE_CLASS;
        title.parentElement && title.parentElement.appendChild(badge);
      }
      badge.textContent = `${done}/${total}`;
      badge.style.background = total && done === total ? '#ECFDF5' : '#FEF3C7';
      badge.style.color = total && done === total ? '#065F46' : '#92400E';
      badge.style.borderColor = total && done === total ? '#A7F3D0' : '#FDE68A';
    });
  }

  function markAll(val) {
    state.items.forEach(({ id, node, checkbox }) => {
      const cb = checkbox.querySelector('input[type="checkbox"]');
      cb.checked = !!val;
      node.classList.toggle(COMPLETED_CLASS, !!val);
      if (val) state.completed.add(id); else state.completed.delete(id);
    });
    saveProgress();
    updateClassBadges();
  }

  function clearCourse() {
    state.completed.clear();
    saveProgress();
    scanItems();
  }

  function ensurePanel() {
    if (document.getElementById(PANEL_ID)) return;
    const panel = document.createElement('div');
    panel.id = PANEL_ID;

    const title = document.createElement('div');
    title.textContent = 'Progress Helper (Overlay)';
    title.style.fontWeight = '600';
    title.style.marginBottom = '6px';
    panel.appendChild(title);

    const where = document.createElement('div');
    where.className = 'row muted';
    where.textContent = `${state.host}`;
    panel.appendChild(where);

    const courseLabel = document.createElement('div');
    courseLabel.className = 'muted';
    courseLabel.textContent = 'Course Key (auto from path)';
    panel.appendChild(courseLabel);
    const courseInput = document.createElement('input');
    courseInput.type = 'text';
    courseInput.value = state.courseKey;
    courseInput.placeholder = '/courses-new/CODE_102 or any text';
    courseInput.addEventListener('change', () => {
      state.courseKey = courseInput.value.trim() || location.pathname;
      loadProgress().then(() => { scanItems(); updateClassBadges(); updateSummaryPanel(); });
    });
    panel.appendChild(courseInput);

    const selLabel = document.createElement('div');
    selLabel.className = 'muted';
    selLabel.textContent = 'Item CSS Selector';
    panel.appendChild(selLabel);
    const selInput = document.createElement('input');
    selInput.type = 'text';
    selInput.placeholder = 'e.g. .space-y-3 h6.leading-tight';
    selInput.value = state.itemSelector;
    selInput.addEventListener('change', () => { state.itemSelector = selInput.value.trim(); saveConfig(); scanItems(); });
    panel.appendChild(selInput);

    const classSelLabel = document.createElement('div');
    classSelLabel.className = 'muted';
    classSelLabel.textContent = 'Class Title Selector';
    panel.appendChild(classSelLabel);
    const classSelInput = document.createElement('input');
    classSelInput.type = 'text';
    classSelInput.placeholder = '.relative.p-3 h3[title]';
    classSelInput.value = state.classTitleSelector;
    classSelInput.addEventListener('change', () => { state.classTitleSelector = classSelInput.value.trim(); saveConfig(); updateClassBadges(); });
    panel.appendChild(classSelInput);

    const btnApply = document.createElement('button');
    btnApply.textContent = 'Apply selectors & scan';
    btnApply.onclick = () => { scanItems(); };
    panel.appendChild(btnApply);

    const btnExpand = document.createElement('button');
    btnExpand.textContent = 'Expand all classes';
    btnExpand.onclick = () => { expandAllClasses(); };
    panel.appendChild(btnExpand);

    const btnMarkAll = document.createElement('button');
    btnMarkAll.textContent = 'Mark all complete';
    btnMarkAll.onclick = () => markAll(true);
    panel.appendChild(btnMarkAll);

    const btnClearMarks = document.createElement('button');
    btnClearMarks.textContent = 'Clear all marks';
    btnClearMarks.onclick = () => markAll(false);
    panel.appendChild(btnClearMarks);

    const btnClearCourse = document.createElement('button');
    btnClearCourse.textContent = 'Clear course progress (storage)';
    btnClearCourse.onclick = () => clearCourse();
    panel.appendChild(btnClearCourse);

    const summary = document.createElement('div');
    summary.id = 'ps-progress-summary';
    summary.className = 'row muted';
    summary.textContent = '0/0 completed';
    panel.appendChild(summary);

    const close = document.createElement('div');
    close.textContent = '×';
    close.title = 'Hide panel';
    close.style.cssText = 'position:absolute;right:8px;top:4px;cursor:pointer;opacity:.7;font-size:14px;';
    close.onclick = () => panel.remove();
    panel.appendChild(close);

    document.documentElement.appendChild(panel);
  }

  function updateSummaryPanel() {
    const el = document.getElementById('ps-progress-summary');
    if (!el) return;
    const total = state.items.length;
    const done = Array.from(state.completed).length;
    el.textContent = `${done}/${total} completed`;
  }

  async function expandAllClasses() {
    // Click any expand buttons within visible class cards
    const buttons = queryAll('button[aria-label="Expand"]');
    buttons.forEach((b) => b.click());
    // Wait for expansion, then rescan
    await new Promise((r) => setTimeout(r, 400));
    scanItems();
  }

  function observeChanges() {
    if (state.observer) return;
    state.observer = new MutationObserver(() => {
      // Re-scan when DOM updates (e.g., expand/collapse loads content)
      setTimeout(() => { scanItems(); }, 150);
    });
    state.observer.observe(document.body, { childList: true, subtree: true });
  }

  async function boot() {
    if (!/pocketschool\.academy/.test(location.host)) return; // safety
    ensureStyles();
    await loadConfig();
    await loadProgress();
    ensurePanel();
    scanItems();
    observeChanges();
  }

  // Initial + SPA nav support
  boot();
  const pushState = history.pushState;
  history.pushState = function () { pushState.apply(this, arguments); setTimeout(boot, 60); };
  window.addEventListener('popstate', () => setTimeout(boot, 60));
})();
