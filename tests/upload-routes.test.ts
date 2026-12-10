import assert from "node:assert/strict";
import { before, beforeEach, describe, it, mock } from "node:test";

const state = {
  authorized: true,
  uploaded: true as boolean,
  existingMeeting: false,
  inserted: [] as Record<string, unknown>[],
  updated: [] as Record<string, unknown>[],
  started: [] as unknown[][],
};

function query(result: () => unknown) {
  const chain = { from: () => chain, where: () => chain, limit: () => chain, then: (ok: (v: unknown) => unknown) => ok(result()) };
  return chain;
}

const fakeDb = {
  select: () => query(() => (state.existingMeeting ? [{ id: "existing" }] : [])),
  insert: () => ({ values: (v: Record<string, unknown>) => state.inserted.push(v) }),
  batch: async (ops: unknown[]) => ops,
  update: () => ({ set: (v: Record<string, unknown>) => ({ where: async () => state.updated.push(v) }) }),
};

type Route = { POST: (req: Request) => Promise<Response> };
let init: Route;
let complete: Route;

before(async () => {
  const blob = await import("@/lib/blob");
  const schema = await import("@/lib/db/schema");
  mock.module("@/lib/auth", { namedExports: { isAuthorized: async () => state.authorized } });
  mock.module("@/lib/blob", {
    namedExports: {
      ...blob,
      createUploadUrl: async () => ({ url: "https://blob.example/put", validUntil: Date.UTC(2026, 11, 10) }),
      headOrNull: async () => (state.uploaded ? { contentType: "audio/mp4", size: 1234 } : null),
    },
  });
  mock.module("@/lib/db", { namedExports: { getDb: () => fakeDb, t: schema } });
  mock.module("workflow/api", { namedExports: { start: async (...args: unknown[]) => (state.started.push(args), { runId: "run_1" }) } });
  mock.module("@/workflows/process-meeting", { namedExports: { processMeeting: () => {} } });
  init = await import("@/app/api/uploads/init/route");
  complete = await import("@/app/api/uploads/complete/route");
});

beforeEach(() => {
  Object.assign(state, { authorized: true, uploaded: true, existingMeeting: false, inserted: [], updated: [], started: [] });
});

const post = (route: Route, url: string, body: unknown) =>
  route.POST(new Request(url, { method: "POST", body: JSON.stringify(body) }));

describe("POST /api/uploads/init", () => {
  const url = "https://app.example/api/uploads/init";

  it("rejects requests without a valid token", async () => {
    state.authorized = false;
    assert.equal((await post(init, url, { filename: "a.m4a" })).status, 401);
  });

  it("validates the body and the audio format", async () => {
    assert.equal((await post(init, url, {})).status, 400);
    assert.equal((await post(init, url, { filename: "a.m4a", size: 600 * 1024 * 1024 })).status, 400);
    const unsupported = await post(init, url, { filename: "notes.txt" });
    assert.equal(unsupported.status, 415);
  });

  it("returns a presigned upload URL and a complete URL carrying the upload", async () => {
    const res = await post(init, url, { filename: "Rapat.M4A", size: 1000, source: "extension" });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.upload_url, "https://blob.example/put");
    assert.equal(body.method, "PUT");
    assert.equal(body.content_type, "audio/mp4");
    const completeUrl = new URL(body.complete_url);
    assert.equal(completeUrl.pathname, "/api/uploads/complete");
    assert.equal(completeUrl.searchParams.get("upload_id"), body.upload_id);
    assert.equal(completeUrl.searchParams.get("filename"), "Rapat.M4A");
    assert.equal(completeUrl.searchParams.get("source"), "extension");
  });
});

describe("POST /api/uploads/complete", () => {
  const uploadId = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
  const url = `https://app.example/api/uploads/complete?upload_id=${uploadId}&filename=rapat.m4a&source=ios_shortcut`;

  it("answers every failure with a message the Shortcut can show", async () => {
    state.authorized = false;
    const unauthorized = await post(complete, url, {});
    assert.equal(unauthorized.status, 401);
    assert.match((await unauthorized.json()).message, /token/);

    state.authorized = true;
    const invalid = await post(complete, "https://app.example/api/uploads/complete", {});
    assert.equal(invalid.status, 400);
    assert.ok((await invalid.json()).message);

    state.uploaded = false;
    const missing = await post(complete, url, {});
    assert.equal(missing.status, 409);
    assert.match((await missing.json()).message, /belum ter-upload/);
    assert.equal(state.inserted.length, 0);
  });

  it("creates the meeting and starts the pipeline", async () => {
    const res = await post(complete, url, { recorded_at: "2026-12-10T08:00:00+07:00" });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.meeting_id, uploadId);
    assert.equal(body.meeting_url, `https://app.example/meetings/${uploadId}`);

    const [meeting, audio] = state.inserted;
    assert.equal(meeting.source, "ios_shortcut");
    assert.equal(meeting.autoTitle, true);
    assert.match(String(meeting.title), /^Rekaman /);
    assert.deepEqual(meeting.recordedAt, new Date("2026-12-10T01:00:00Z"));
    assert.equal(audio.blobPathname, `meetings/${uploadId}/original.m4a`);
    assert.equal(audio.sizeBytes, 1234);
    assert.equal(state.started.length, 1);
    assert.deepEqual(state.updated[0], { workflowRunId: "run_1", status: "processing", currentStep: "queued" });
  });

  it("keeps a user title and lets the JSON body override query params", async () => {
    await post(complete, url, { title: "Sprint review", source: "extension" });
    assert.equal(state.inserted[0].title, "Sprint review");
    assert.equal(state.inserted[0].autoTitle, false);
    assert.equal(state.inserted[0].source, "extension");
  });

  it("is idempotent when the same upload is completed twice", async () => {
    state.existingMeeting = true;
    const res = await post(complete, url, {});
    assert.equal(res.status, 200);
    assert.equal((await res.json()).message, "Sudah terkirim sebelumnya");
    assert.equal(state.inserted.length, 0);
    assert.equal(state.started.length, 0);
  });
});
