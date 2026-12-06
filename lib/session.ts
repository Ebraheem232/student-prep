"use client";

const KEY = "student-prep:userId";

export function getUserId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(KEY);
}

export function setUserId(id: string): void {
  window.localStorage.setItem(KEY, id);
}

export function clearUserId(): void {
  window.localStorage.removeItem(KEY);
}
