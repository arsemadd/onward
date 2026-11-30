// Daymark activity tracker.
// Records only: domain, page title (optional, server setting), start and end time of the
// active tab while Chrome is focused and you are not idle. Never page contents.
// Incognito tabs, non-http(s) pages and excluded domains are never recorded.

const DEFAULTS = {
  serverUrl: "http://127.0.0.1:8787",
  token: "",
  paused: false,
  idleSeconds: 120,
  excluded: ["mail.google.com", "accounts.google.com", "web.whatsapp.com", "bank"],
};

let chain = Promise.resolve();
const serial = (fn) => (chain = chain.then(fn, fn));

const getConfig = () => chrome.storage.local.get(DEFAULTS);
const getCurrent = async () => (await chrome.storage.session.get("current")).current ?? null;
const setCurrent = (current) => chrome.storage.session.set({ current });

function domainOf(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function isExcluded(domain, cfg) {
  return cfg.excluded.some((x) => x && (domain === x || domain.endsWith(`.${x}`) || (!x.includes(".") && domain.includes(x))));
}

async function closeCurrent(endTs = Date.now()) {
  const cur = await getCurrent();
  if (!cur) return;
  await setCurrent(null);
  if (endTs - cur.start < 3000) return;
  const { queue = [] } = await chrome.storage.local.get("queue");
  queue.push({ domain: cur.domain, title: cur.title, start: new Date(cur.start).toISOString(), end: new Date(endTs).toISOString() });
  await chrome.storage.local.set({ queue: queue.slice(-5000) });
}

async function detectActive(cfg) {
  if (cfg.paused) return null;
  const state = await chrome.idle.queryState(cfg.idleSeconds);
  if (state !== "active") return null;
  const win = await chrome.windows.getLastFocused().catch(() => null);
  if (!win || !win.focused) return null;
  const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
  if (!tab || tab.incognito) return null;
  const domain = domainOf(tab.url || "");
  if (!domain || isExcluded(domain, cfg)) return null;
  return { domain, title: tab.title || "" };
}

async function updateBadge(cfg) {
  await chrome.action.setBadgeText({ text: cfg.paused ? "off" : "" });
  await chrome.action.setBadgeBackgroundColor({ color: "#78716c" });
}

async function refresh() {
  const cfg = await getConfig();
  const cur = await getCurrent();
  const next = await detectActive(cfg);
  await updateBadge(cfg);
  if (cur && next && cur.domain === next.domain) return;
  await closeCurrent();
  if (next) await setCurrent({ ...next, start: Date.now() });
}

async function flush() {
  // Split the running segment so long visits are synced incrementally.
  const cur = await getCurrent();
  if (cur) {
    await closeCurrent();
    await setCurrent({ ...cur, start: Date.now() });
  }
  await refresh();

  const cfg = await getConfig();
  const { queue = [] } = await chrome.storage.local.get("queue");
  if (!queue.length) return;
  try {
    const res = await fetch(`${cfg.serverUrl}/api/activity`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(cfg.token ? { Authorization: `Bearer ${cfg.token}` } : {}) },
      body: JSON.stringify({ segments: queue }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { queue: latest = [] } = await chrome.storage.local.get("queue");
    await chrome.storage.local.set({ queue: latest.slice(queue.length), lastSync: Date.now(), lastError: null });
  } catch (err) {
    await chrome.storage.local.set({ lastError: `Can't reach Daymark at ${cfg.serverUrl} (${err.message}). Activity is queued.` });
  }
}

async function setup() {
  const cfg = await getConfig();
  chrome.idle.setDetectionInterval(Math.max(15, cfg.idleSeconds));
  await chrome.alarms.create("flush", { periodInMinutes: 1 });
  await refresh();
}

chrome.runtime.onInstalled.addListener(() => serial(setup));
chrome.runtime.onStartup.addListener(() => serial(setup));
chrome.tabs.onActivated.addListener(() => serial(refresh));
chrome.tabs.onUpdated.addListener((_id, info, tab) => {
  if (tab.active && (info.url || info.status === "complete")) serial(refresh);
});
chrome.windows.onFocusChanged.addListener(() => serial(refresh));
chrome.idle.onStateChanged.addListener(() => serial(refresh));
chrome.alarms.onAlarm.addListener((a) => a.name === "flush" && serial(flush));

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "config-changed") serial(setup).then(() => sendResponse({ ok: true }));
  if (msg?.type === "flush-now") serial(flush).then(() => sendResponse({ ok: true }));
  return true;
});
