const IDLE = { status: "idle" };
const BADGES = { recording: ["REC", "#dc2626"], uploading: ["…", "#171717"], error: ["!", "#dc2626"] };

async function setState(state) {
  await chrome.storage.session.set({ state });
  const [text, color] = BADGES[state.status] ?? [""];
  await chrome.action.setBadgeText({ text });
  if (color) await chrome.action.setBadgeBackgroundColor({ color });
}

async function getConfig() {
  const { serverUrl = "", token = "" } = await chrome.storage.local.get(["serverUrl", "token"]);
  return { serverUrl, token };
}

async function ensureOffscreen() {
  if (await hasOffscreen()) return;
  await chrome.offscreen.createDocument({
    url: "offscreen.html",
    reasons: ["USER_MEDIA"],
    justification: "Merekam audio tab meeting dan mikrofon",
  });
}

async function hasOffscreen() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
  return contexts.length > 0;
}

async function closeOffscreen() {
  if (await hasOffscreen()) await chrome.offscreen.closeDocument();
}

async function toOffscreen(message) {
  const response = await chrome.runtime.sendMessage({ ...message, target: "offscreen" });
  if (response?.error) throw new Error(response.error);
  return response;
}

const handlers = {
  async start({ tabId, title }) {
    const config = await getConfig();
    if (!config.serverUrl || !config.token) throw new Error("Isi alamat Meeting AI dan token di pengaturan ekstensi");
    const origin = `${new URL(config.serverUrl).origin}/*`;
    if (!(await chrome.permissions.contains({ origins: [origin] }))) {
      throw new Error("Izin akses ke Meeting AI belum diberikan. Buka pengaturan ekstensi lalu simpan ulang");
    }
    await ensureOffscreen();
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
    try {
      const { startedAt, micMissing } = await toOffscreen({ type: "start", streamId, title, config });
      await setState({ status: "recording", startedAt, title, micMissing });
    } catch (err) {
      await closeOffscreen();
      throw err;
    }
  },
  async stop() {
    if (!(await hasOffscreen())) {
      await setState(IDLE);
      throw new Error("Perekam sudah tidak berjalan");
    }
    await toOffscreen({ type: "stop" });
  },
  async retry() {
    await toOffscreen({ type: "retry", config: await getConfig() });
  },
  async download() {
    const { url, filename } = await toOffscreen({ type: "export" });
    await chrome.downloads.download({ url, filename, saveAs: true });
  },
  async recover({ recordingId }) {
    const config = await getConfig();
    if (!config.serverUrl || !config.token) throw new Error("Isi alamat Meeting AI dan token di pengaturan ekstensi");
    await ensureOffscreen();
    await toOffscreen({ type: "recover", recordingId, config });
  },
  async reset() {
    if (await hasOffscreen()) await toOffscreen({ type: "discard" });
    await closeOffscreen();
    await setState(IDLE);
  },
  async state({ state }) {
    await setState(state);
    if (state.status === "done") await closeOffscreen();
  },
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.target !== "background" || !handlers[message.type]) return;
  handlers[message.type](message).then(
    () => sendResponse({ ok: true }),
    (err) => sendResponse({ error: err.message }),
  );
  return true;
});

// A browser restart drops the offscreen recorder, so a stale "recording" state must not survive it.
chrome.runtime.onStartup.addListener(() => setState(IDLE));
