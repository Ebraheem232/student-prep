/**
 * Compute "Part i of n" labels for repeated sessions of the same resource.
 * Pure: derived from the task list ordered by date; nothing is stored.
 */

export interface PartLabelInput {
  id: string;
  resourceId: string;
  date: string; // ISO
  start: string; // "HH:MM"
}

export interface PartLabels {
  /** taskId -> "Part i of n" (1-based) or null when the resource has one session */
  partOf: Map<string, string | null>;
}

/**
 * Given a task list, return a map from task id to its part label.
 * Sessions are ordered by date then start time; a resource with n>1
 * sessions gets "Part 1 of n" … "Part n of n"; single-session resources
 * get null.
 */
export function computePartLabels(tasks: PartLabelInput[]): PartLabels {
  const byResource = new Map<string, PartLabelInput[]>();
  for (const t of tasks) {
    const list = byResource.get(t.resourceId) ?? [];
    list.push(t);
    byResource.set(t.resourceId, list);
  }

  const partOf = new Map<string, string | null>();
  for (const list of Array.from(byResource.values())) {
    const sorted = list
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
    const n = sorted.length;
    for (let i = 0; i < n; i++) {
      partOf.set(sorted[i].id, n > 1 ? `Part ${i + 1} of ${n}` : null);
    }
  }
  return { partOf };
}
