"use client";

import { AudioLines } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { buttonPrimary, card, input } from "@/components/ui";

type InitResponse = { upload_id: string; upload_url: string; content_type: string };

function putWithProgress(url: string, file: File, contentType: string, onProgress: (pct: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(`Upload gagal (${xhr.status})`)));
    xhr.onerror = () => reject(new Error("Upload gagal: koneksi terputus"));
    xhr.send(file);
  });
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request gagal (${res.status})`);
  return data as T;
}

const formatSize = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export function UploadForm() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  async function upload() {
    if (!file) return;
    setError(null);
    setProgress(0);
    try {
      const init = await postJson<InitResponse>("/api/uploads/init", { filename: file.name, size: file.size });
      await putWithProgress(init.upload_url, file, file.type || init.content_type, setProgress);
      const done = await postJson<{ meeting_id: string }>("/api/uploads/complete", {
        upload_id: init.upload_id,
        filename: file.name,
        title: title || undefined,
        recorded_at: new Date(file.lastModified).toISOString(),
      });
      router.push(`/meetings/${done.meeting_id}`);
    } catch (err) {
      setError((err as Error).message);
      setProgress(null);
    }
  }

  const busy = progress !== null;

  return (
    <div className={card}>
      <button
        type="button"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          setFile(e.dataTransfer.files[0] ?? null);
        }}
        onClick={() => inputRef.current?.click()}
        className={`m-2 flex w-[calc(100%-16px)] items-center gap-4 rounded-xl border border-dashed px-4 py-5 text-left transition-colors duration-150 ${
          dragging ? "border-accent bg-accent-soft" : "border-line-strong hover:bg-raised"
        }`}
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-raised text-fg2">
          <AudioLines size={18} strokeWidth={1.5} />
        </span>
        <span className="min-w-0 space-y-0.5">
          <span className="block truncate text-[15px] font-medium">{file ? file.name : "Upload rekaman meeting"}</span>
          <span className="block text-[13px] text-fg3">
            {file
              ? `${formatSize(file.size)} · klik untuk mengganti`
              : "Seret file ke sini atau klik untuk memilih · m4a, mp3, wav"}
          </span>
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="audio/*,.m4a,.mp3,.wav,.webm,.ogg,.aac,.flac"
        className="hidden"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
      />
      <div className="flex flex-col gap-2 border-t border-line p-3 sm:flex-row">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Judul (opsional, dibuat otomatis jika kosong)"
          className={input}
        />
        <button onClick={upload} disabled={!file || busy} className={buttonPrimary}>
          {busy ? `Mengunggah ${progress}%` : "Upload dan proses"}
        </button>
      </div>
      {error && <p className="px-4 pb-3 text-[13px] text-negative">{error}</p>}
    </div>
  );
}
