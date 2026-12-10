export const taskKey = (task: string) => task.trim().toLowerCase().replace(/\s+/g, " ");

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

// "Devi?" is an unconfirmed match for "Devi"; group them, but keep the "?" unless a confirmed name appears.
export function groupTasksByOwner(items: TaskItem[]) {
  const groups = new Map<string, { owner: string | null; items: TaskItem[] }>();
  for (const item of items) {
    const key = item.owner?.replace(/\?$/, "").trim().toLowerCase() ?? "";
    const group = groups.get(key) ?? { owner: item.owner, items: [] };
    if (group.owner?.endsWith("?") && item.owner && !item.owner.endsWith("?")) group.owner = item.owner;
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) =>
    a.owner === null ? 1 : b.owner === null ? -1 : b.items.length - a.items.length,
  );
}
