"use client";

const KEY = "student-prep:userId";
const NAME_KEY = "student-prep:userName";

export function getUserId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(KEY);
}

export function setUserId(id: string): void {
  window.localStorage.setItem(KEY, id);
}

export function getUserName(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(NAME_KEY);
}

export function setUserName(name: string): void {
  window.localStorage.setItem(NAME_KEY, name);
}

export function clearSession(): void {
  window.localStorage.removeItem(KEY);
  window.localStorage.removeItem(NAME_KEY);
}
