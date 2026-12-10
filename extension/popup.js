const view = document.getElementById("view");
let timer = null;

function h(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter((c) => c !== null && c !== false));
  return el;
}

async function send(type, data = {}) {
  const res = await chrome.runtime.sendMessage({ target: "background", type, ...data });
  if (res?.error) throw new Error(res.error);
}

function button(label, onClick, className = "") {
  const el = h("button", { textContent: label, className });
  el.addEventListener("click", async () => {
    el.disabled = true;
    try {
      await onClick();
    } catch (err) {
      showError(err.message);
    } finally {
      el.disabled = false;
    }
  });
  return el;
}

function showError(message) {
  view.querySelector(".error")?.remove();
  view.append(h("p", { className: "error", textContent: message }));
}

const clock = (ms) => {
  const total = Math.floor(ms / 1000);
  const pad = (n) => String(n).padStart(2, "0");
  const hours = Math.floor(total / 3600);
  return `${hours ? `${hours}:` : ""}${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
};

async function micGranted() {
  const status = await navigator.permissions.query({ name: "microphone" }).catch(() => null);
  return status?.state === "granted";
}

const isMeetingTab = (url = "") => /^https:\/\/(meet\.google\.com|([a-z0-9-]+\.)?zoom\.us)\//.test(url);

async function idleView(config) {
  if (!config.serverUrl || !config.token) {
    return [
      h("p", { textContent: "Hubungkan ekstensi ke Meeting AI dulu: isi alamat app dan token API" }),
      button("Buka pengaturan", () => chrome.runtime.openOptionsPage(), "primary"),
    ];
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const title = h("input", { placeholder: "Judul (opsional, dibuat otomatis)", maxLength: 200 });
  const mic = await micGranted();
  return [
    h(
      "div",
      { className: "card" },
      h("p", { className: "muted", textContent: "Tab yang direkam" }),
      h("p", { className: "truncate", textContent: tab?.title || "Tab ini" }),
      !isMeetingTab(tab?.url) &&
        h("p", { className: "muted", textContent: "Bukan tab Google Meet atau Zoom web, tetap bisa direkam" }),
    ),
    h("label", {}, "Judul", title),
    button("Mulai rekam", () => send("start", { tabId: tab.id, title: title.value.trim() }), "primary"),
    mic
      ? h("p", { className: "muted", textContent: "Pakai headphone agar suara peserta tidak terekam dua kali lewat mikrofon" })
      : h(
          "p",
          { className: "error" },
          "Mikrofon belum diizinkan, suaramu tidak ikut terekam. ",
          button("Izinkan di pengaturan", () => chrome.runtime.openOptionsPage(), "link"),
        ),
  ];
}

function recordingView(state) {
  const time = h("p", { className: "clock", textContent: clock(Date.now() - Date.parse(state.startedAt)) });
  timer = setInterval(() => (time.textContent = clock(Date.now() - Date.parse(state.startedAt))), 1000);
  return [
    h("p", { className: "status" }, h("span", { className: "dot live" }), "Merekam"),
    time,
    state.title && h("p", { className: "secondary truncate", textContent: state.title }),
    state.micMissing && h("p", { className: "error", textContent: "Mikrofon tidak tersedia, hanya audio tab yang terekam" }),
    button("Berhenti & kirim", () => send("stop"), "primary"),
    h("p", { className: "muted", textContent: "Popup boleh ditutup, rekaman tetap berjalan" }),
  ];
}

function uploadingView(state) {
  return [
    h("p", { className: "status", textContent: `Mengirim ke Meeting AI… ${state.progress ?? 0}%` }),
    h("div", { className: "bar" }, h("span", { style: `width: ${state.progress ?? 0}%` })),
    h("p", { className: "muted", textContent: "Jangan tutup Chrome sampai selesai" }),
  ];
}

function doneView(state) {
  return [
    h("p", { className: "status" }, h("span", { className: "dot ok" }), state.message || "Terkirim, sedang diproses"),
    h(
      "div",
      { className: "row" },
      button("Buka meeting", () => chrome.tabs.create({ url: state.meetingUrl }), "primary"),
      button("Selesai", () => send("reset")),
    ),
  ];
}

function errorView(state) {
  const size = state.sizeBytes ? ` (${(state.sizeBytes / 1024 / 1024).toFixed(1)} MB)` : "";
  return [
    h("p", { className: "error", textContent: `Gagal mengirim: ${state.message}` }),
    h("p", { className: "muted", textContent: `Rekaman${size} masih tersimpan selama Chrome terbuka` }),
    h(
      "div",
      { className: "row" },
      button("Coba kirim lagi", () => send("retry"), "primary"),
      button("Unduh rekaman", () => send("download")),
    ),
    button(
      "Buang rekaman",
      () => confirm("Buang rekaman ini? Tidak bisa dikembalikan.") && send("reset"),
      "danger",
    ),
  ];
}

async function render() {
  clearInterval(timer);
  const [{ state = { status: "idle" } }, config] = await Promise.all([
    chrome.storage.session.get("state"),
    chrome.storage.local.get(["serverUrl", "token"]),
  ]);
  const views = { recording: recordingView, uploading: uploadingView, done: doneView, error: errorView };
  const children = await (views[state.status] ?? (() => idleView(config)))(state);
  view.replaceChildren(...children.filter(Boolean));
}

chrome.storage.onChanged.addListener(render);
render();
