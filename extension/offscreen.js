import { appendChunk, createRecording, deleteRecording, loadRecording } from "./store.js";

// MP4/AAC keeps duration metadata so the app's player can seek; Chrome's WebM output has none.
const MIME_TYPES = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus"];
const EXTENSIONS = { "audio/mp4": "m4a", "audio/webm": "webm" };

let session = null;

const report = (state) => chrome.runtime.sendMessage({ target: "background", type: "state", state });

function stamp(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

async function start({ streamId, title, config }) {
  const tab = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } },
  });
  const mic = await navigator.mediaDevices
    .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    .catch(() => null);

  const context = new AudioContext();
  const mix = context.createMediaStreamDestination();
  mix.channelCount = 1;
  mix.channelCountMode = "explicit";
  const tabSource = context.createMediaStreamSource(tab);
  // tabCapture mutes the tab; route it back to the speakers so the meeting stays audible.
  tabSource.connect(context.destination);
  tabSource.connect(mix);
  if (mic) context.createMediaStreamSource(mic).connect(mix);

  const mimeType = MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(mix.stream, { mimeType, audioBitsPerSecond: 64_000 });
  session = {
    id: crypto.randomUUID(),
    recorder,
    context,
    streams: [tab, mic].filter(Boolean),
    chunks: [],
    saved: Promise.resolve(),
    blob: null,
    contentType: mimeType.split(";")[0],
    startedAt: new Date().toISOString(),
    title,
    config,
  };
  const { id, contentType, startedAt } = session;
  await createRecording({ id, contentType, startedAt, title });
  recorder.ondataavailable = (e) => {
    if (!e.data.size) return;
    session.chunks.push(e.data);
    session.saved = session.saved.then(() => appendChunk(id, e.data)).catch((err) => console.warn("Chunk not saved", err));
  };
  tab.getAudioTracks()[0].addEventListener("ended", () => stop());
  recorder.start(10_000);
  return { startedAt: session.startedAt, micMissing: !mic };
}

async function stop() {
  if (!session || session.recorder.state === "inactive") return {};
  await new Promise((resolve) => {
    session.recorder.onstop = resolve;
    session.recorder.stop();
  });
  session.streams.forEach((s) => s.getTracks().forEach((track) => track.stop()));
  await session.context.close();
  await session.saved;
  session.blob = new Blob(session.chunks, { type: session.contentType });
  session.chunks = [];
  // Upload progress is reported through state messages; the caller must not wait minutes for a reply.
  upload(session);
  return {};
}

function retry({ config }) {
  if (!session?.blob) throw new Error("Rekaman tidak ditemukan");
  session.config = config;
  upload(session);
  return {};
}

async function recover({ recordingId, config }) {
  const saved = await loadRecording(recordingId);
  if (!saved) throw new Error("Rekaman tidak ditemukan");
  const { id, contentType, startedAt, title } = saved.meta;
  session = { id, blob: saved.blob, contentType, startedAt, title, config };
  upload(session);
  return {};
}

async function discard() {
  if (session?.id) await deleteRecording(session.id);
  session = null;
  return {};
}

function exportRecording() {
  if (!session?.blob) throw new Error("Rekaman tidak ditemukan");
  const ext = EXTENSIONS[session.contentType];
  return { url: URL.createObjectURL(session.blob), filename: `meeting-ai-${stamp(session.startedAt)}.${ext}` };
}

async function api(config, url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error("Token tidak valid atau sudah dicabut");
  if (!res.ok) throw new Error(data.message ?? data.error ?? `Server menolak (${res.status})`);
  return data;
}

function put(url, blob, contentType, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(`Upload gagal (${xhr.status})`)));
    xhr.onerror = () => reject(new Error("Upload gagal: koneksi terputus"));
    xhr.send(blob);
  });
}

async function upload(s) {
  const base = s.config.serverUrl.replace(/\/+$/, "");
  const filename = `meeting-ai-${stamp(s.startedAt)}.${EXTENSIONS[s.contentType]}`;
  let lastPct = -1;
  try {
    await report({ status: "uploading", progress: 0 });
    const init = await api(s.config, `${base}/api/uploads/init`, {
      filename,
      size: s.blob.size,
      source: "extension",
    });
    await put(init.upload_url, s.blob, s.contentType, (pct) => {
      if (pct - lastPct < 5) return;
      lastPct = pct;
      report({ status: "uploading", progress: pct });
    });
    const done = await api(s.config, init.complete_url, {
      title: s.title || undefined,
      recorded_at: s.startedAt,
    });
    await deleteRecording(s.id);
    await report({ status: "done", meetingUrl: done.meeting_url, message: done.message });
  } catch (err) {
    await report({ status: "error", message: err.message, sizeBytes: s.blob.size });
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.target !== "offscreen") return;
  const handler = { start, stop, retry, recover, discard, export: exportRecording }[message.type];
  if (!handler) return;
  Promise.resolve()
    .then(() => handler(message))
    .then(sendResponse, (err) => sendResponse({ error: err.message }));
  return true;
});
