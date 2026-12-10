const form = document.getElementById("connection");
const serverUrl = document.getElementById("serverUrl");
const token = document.getElementById("token");
const connectionStatus = document.getElementById("connectionStatus");
const micStatus = document.getElementById("micStatus");
const micButton = document.getElementById("micButton");

const stored = await chrome.storage.local.get(["serverUrl", "token"]);
serverUrl.value = stored.serverUrl ?? "";
token.value = stored.token ?? "";

function setStatus(el, text, tone) {
  el.textContent = text;
  el.className = tone === "error" ? "error" : "muted";
}

function parseOrigin(value) {
  try {
    const url = new URL(value.trim());
    const local = url.hostname === "localhost";
    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
    return url.origin;
  } catch {
    return null;
  }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const origin = parseOrigin(serverUrl.value);
  if (!origin) return setStatus(connectionStatus, "Alamat harus diawali https://", "error");
  // Must run before any other await so Chrome still sees the click as the user gesture.
  const granted = await chrome.permissions.request({ origins: [`${origin}/*`] });
  if (!granted) return setStatus(connectionStatus, "Izin akses ke alamat ini ditolak", "error");

  await chrome.storage.local.set({ serverUrl: origin, token: token.value.trim() });
  serverUrl.value = origin;
  setStatus(connectionStatus, "Menguji koneksi…");
  try {
    const res = await fetch(`${origin}/api/uploads/init`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token.value.trim()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ filename: "tes-koneksi.m4a", source: "extension" }),
    });
    if (res.status === 401) return setStatus(connectionStatus, "Token tidak valid atau sudah dicabut", "error");
    if (!res.ok) return setStatus(connectionStatus, `Server menjawab ${res.status}. Periksa alamatnya`, "error");
    setStatus(connectionStatus, "Terhubung. Ekstensi siap dipakai");
  } catch {
    setStatus(connectionStatus, "Tidak bisa menghubungi server. Periksa alamatnya", "error");
  }
});

async function renderMic() {
  const status = await navigator.permissions.query({ name: "microphone" });
  const granted = status.state === "granted";
  micStatus.replaceChildren(
    Object.assign(document.createElement("span"), { className: granted ? "dot ok" : "dot" }),
    granted ? "Mikrofon diizinkan" : status.state === "denied" ? "Mikrofon diblokir" : "Mikrofon belum diizinkan",
  );
  micButton.hidden = granted;
  status.onchange = renderMic;
}

micButton.addEventListener("click", async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
  } catch {
    micStatus.lastChild.textContent = "Mikrofon diblokir. Izinkan lewat ikon gembok di address bar halaman ini";
  }
  renderMic();
});

renderMic();
