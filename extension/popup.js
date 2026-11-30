const DEFAULTS = {
  serverUrl: "http://127.0.0.1:8787",
  token: "",
  paused: false,
  idleSeconds: 120,
  excluded: ["mail.google.com", "accounts.google.com", "web.whatsapp.com", "bank"],
};

const $ = (id) => document.getElementById(id);

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

// Runs in the page: reads selected text and schema.org JobPosting data if the site provides it.
function extractFromPage() {
  const out = { selection: String(window.getSelection() || "").slice(0, 4000), role: "", company: "" };
  for (const el of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(el.textContent);
      const items = [].concat(data["@graph"] || data);
      const job = items.find((x) => x && (x["@type"] === "JobPosting" || [].concat(x["@type"]).includes("JobPosting")));
      if (job) {
        out.role = job.title || "";
        out.company = (job.hiringOrganization && (job.hiringOrganization.name || job.hiringOrganization)) || "";
        break;
      }
    } catch {}
  }
  return out;
}

async function render() {
  const cfg = await chrome.storage.local.get(DEFAULTS);
  const { lastSync, lastError, queue = [] } = await chrome.storage.local.get(["lastSync", "lastError", "queue"]);
  const { current } = await chrome.storage.session.get("current");
  const tab = await activeTab();

  $("status").textContent = cfg.paused ? "Paused" : "Tracking";
  $("status").className = cfg.paused ? "pill off" : "pill";
  $("toggle").textContent = cfg.paused ? "Resume" : "Pause";
  $("current").textContent = cfg.paused ? "Tracking is paused." : current ? `Now: ${current.domain}` : "Not recording this page.";
  $("sync").textContent = `${lastSync ? `Last sync ${new Date(lastSync).toLocaleTimeString()}` : "Not synced yet"}${queue.length ? ` · ${queue.length} queued` : ""}`;
  $("error").textContent = lastError || "";
  $("excluded").value = cfg.excluded.join("\n");
  $("server").value = cfg.serverUrl;
  $("token").value = cfg.token;
  $("pageTitle").textContent = tab?.title || "";
}

async function capture(kind) {
  const cfg = await chrome.storage.local.get(DEFAULTS);
  const tab = await activeTab();
  if (!tab?.url || !/^https?:/.test(tab.url)) return ($("captureMsg").textContent = "This page can't be captured.");
  let extra = { selection: "", role: "", company: "" };
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractFromPage });
    extra = res?.result || extra;
  } catch {}
  $("captureMsg").textContent = "Saving…";
  try {
    const res = await fetch(`${cfg.serverUrl}/api/capture`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(cfg.token ? { Authorization: `Bearer ${cfg.token}` } : {}) },
      body: JSON.stringify({ kind, url: tab.url, title: tab.title, ...extra }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.status);
    $("captureMsg").className = "ok";
    $("captureMsg").textContent = `${data.duplicate ? "Already saved" : "Saved"}: ${data.label}`;
  } catch (err) {
    $("captureMsg").className = "err";
    $("captureMsg").textContent = `Couldn't reach Daymark. Is it running? (${err.message})`;
  }
}

document.querySelectorAll("[data-kind]").forEach((b) => b.addEventListener("click", () => capture(b.dataset.kind)));

$("toggle").addEventListener("click", async () => {
  const { paused } = await chrome.storage.local.get(DEFAULTS);
  await chrome.storage.local.set({ paused: !paused });
  await chrome.runtime.sendMessage({ type: "config-changed" });
  render();
});

$("save").addEventListener("click", async () => {
  const excluded = $("excluded").value.split("\n").map((s) => s.trim().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "")).filter(Boolean);
  const serverUrl = $("server").value.trim().replace(/\/$/, "") || DEFAULTS.serverUrl;
  const token = $("token").value.trim();
  await chrome.storage.local.set({ excluded, serverUrl, token });
  await chrome.runtime.sendMessage({ type: "config-changed" });
  await chrome.runtime.sendMessage({ type: "flush-now" });
  render();
});

$("open").addEventListener("click", async () => {
  const { serverUrl } = await chrome.storage.local.get(DEFAULTS);
  chrome.tabs.create({ url: serverUrl });
});

render();
