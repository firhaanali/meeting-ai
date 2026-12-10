// Chunks are persisted as they arrive so a crash or closed browser never loses a recording.
const request = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

let connection = null;

function db() {
  connection ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("meeting-ai-recorder", 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("recordings", { keyPath: "id" });
      req.result.createObjectStore("chunks", { autoIncrement: true }).createIndex("recordingId", "recordingId");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return connection;
}

async function stores(names, mode = "readonly") {
  const tx = (await db()).transaction(names, mode);
  return names.map((name) => tx.objectStore(name));
}

export async function createRecording(meta) {
  const [recordings] = await stores(["recordings"], "readwrite");
  await request(recordings.put({ ...meta, bytes: 0, updatedAt: meta.startedAt }));
}

export async function appendChunk(id, data) {
  const [recordings, chunks] = await stores(["recordings", "chunks"], "readwrite");
  chunks.add({ recordingId: id, data });
  const meta = await request(recordings.get(id));
  if (meta) await request(recordings.put({ ...meta, bytes: meta.bytes + data.size, updatedAt: new Date().toISOString() }));
}

export async function listRecordings() {
  const [recordings] = await stores(["recordings"]);
  return request(recordings.getAll());
}

export async function loadRecording(id) {
  const [recordings, chunks] = await stores(["recordings", "chunks"]);
  const meta = await request(recordings.get(id));
  if (!meta) return null;
  const parts = await request(chunks.index("recordingId").getAll(id));
  return { meta, blob: new Blob(parts.map((p) => p.data), { type: meta.contentType }) };
}

export async function deleteRecording(id) {
  const [recordings, chunks] = await stores(["recordings", "chunks"], "readwrite");
  recordings.delete(id);
  const keys = await request(chunks.index("recordingId").getAllKeys(id));
  await Promise.all(keys.map((key) => request(chunks.delete(key))));
}
