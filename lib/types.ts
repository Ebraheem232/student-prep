export type RoleTag =
  | "AI/ML Engineer"
  | "Software Developer"
  | "Data Analyst"
  | "Cybersecurity Analyst";

export type ResourceType = "course" | "lab" | "video" | "article";

export interface BusySlot {
  day: number; // 0 = Monday ... 6 = Sunday
  start: string; // "HH:MM"
  end: string; // "HH:MM"
  label?: string;
}

export interface Gap {
  day: number; // 0 = Monday ... 6 = Sunday
  start: string; // "HH:MM"
  end: string; // "HH:MM"
  minutes: number;
}

export interface Resource {
  id: string;
  title: string;
  url: string;
  type: ResourceType;
  baseHours: number;
  roleTags: string[];
  skillTag: string;
}

export interface ScheduledTask {
  resourceId: string;
  date: string; // ISO "YYYY-MM-DD"
  start: string; // "HH:MM"
  end: string; // "HH:MM"
  effectiveHours: number;
}

export interface ExistingTask {
  id: string;
  resourceId: string;
  date: string; // ISO "YYYY-MM-DD"
  start: string; // "HH:MM"
  end: string; // "HH:MM"
  effectiveHours: number;
  status: "todo" | "done";
}

export const DAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;
