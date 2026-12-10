"use client";

import { useState } from "react";
import { TaskCheckbox } from "@/components/task-checkbox";
import { card } from "@/components/ui";

export type TaskItem = {
  meetingId: string;
  meetingTitle: string;
  meetingDate: string;
  seq: number;
  task: string;
  owner: string | null;
  due: string | null;
  done: boolean;
};

function groupByOwner(items: TaskItem[]) {
  const groups = new Map<string, { owner: string | null; items: TaskItem[] }>();
  for (const item of items) {
    const key = item.owner?.toLowerCase() ?? "";
    const group = groups.get(key) ?? { owner: item.owner, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) =>
    a.owner === null ? 1 : b.owner === null ? -1 : b.items.length - a.items.length,
  );
}

export function TaskBoard({ items }: { items: TaskItem[] }) {
  const [showDone, setShowDone] = useState(false);
  const open = items.filter((i) => !i.done);
  const finished = items.filter((i) => i.done);
  const visible = showDone ? finished : open;

  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-lg bg-raised p-0.5">
        {[
          { label: "Terbuka", count: open.length, active: !showDone, value: false },
          { label: "Selesai", count: finished.length, active: showDone, value: true },
        ].map((tab) => (
          <button
            key={tab.label}
            aria-pressed={tab.active}
            onClick={() => setShowDone(tab.value)}
            className={`flex h-8 items-center gap-2 rounded-md px-3 text-[13px] transition-colors duration-150 ${
              tab.active ? "bg-card font-medium text-fg shadow-sm" : "text-fg2 hover:text-fg"
            }`}
          >
            {tab.label}
            <span className="font-mono text-xs tabular-nums text-fg3">{tab.count}</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="text-sm text-fg3">{showDone ? "Belum ada yang dicentang selesai" : "Semua tugas sudah selesai"}</p>
      ) : (
        groupByOwner(visible).map((group) => (
          <section key={group.owner ?? "_none"} className={`${card} overflow-hidden`}>
            <div className="flex items-center gap-2 border-b border-line px-4 py-3">
              <span className={`text-sm font-medium ${group.owner ? "" : "text-fg2"}`}>
                {group.owner ?? "Belum ada PIC"}
              </span>
              <span className="font-mono text-xs tabular-nums text-fg3">{group.items.length}</span>
            </div>
            <ul className="divide-y divide-line">
              {group.items.map((item) => (
                <li key={`${item.meetingId}:${item.seq}:${item.task}`} className="flex gap-3 px-4 py-3">
                  <TaskCheckbox meetingId={item.meetingId} task={item.task} done={item.done} />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className={`text-[15px] leading-6 ${item.done ? "text-fg3 line-through" : ""}`}>{item.task}</p>
                    <p className="flex flex-wrap gap-x-2 text-[13px] text-fg3">
                      {item.due && <span>Tenggat: {item.due}</span>}
                      {item.due && <span aria-hidden>·</span>}
                      <a href={`/meetings/${item.meetingId}#seg-${item.seq}`} className="truncate hover:text-fg hover:underline">
                        {item.meetingTitle}
                      </a>
                      <span className="font-mono tabular-nums">{item.meetingDate}</span>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
