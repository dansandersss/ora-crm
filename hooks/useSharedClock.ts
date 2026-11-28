"use client";

import { useSyncExternalStore } from "react";
import { getClockSnapshot, getServerClockSnapshot, subscribeClock } from "@/lib/clock";

export function useSharedClock() {
  return useSyncExternalStore(subscribeClock, getClockSnapshot, getServerClockSnapshot);
}
