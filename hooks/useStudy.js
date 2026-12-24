// hooks/useStudy.js
"use client";
import { useSyncExternalStore } from "react";
import { subscribe, getStudy, getServerStudy } from "@/lib/studyStore";

/** Progress, bookmarks and notes; re-renders when they change, in any tab. */
export default function useStudy() {
  return useSyncExternalStore(subscribe, getStudy, getServerStudy);
}
