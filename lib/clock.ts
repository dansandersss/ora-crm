/** One stable, visibility-aware clock shared by all mounted countdowns. */
const listeners = new Set<() => void>();
let snapshot = 0;
let interval: ReturnType<typeof setInterval> | undefined;

function publish() {
  snapshot = Date.now();
  listeners.forEach(notify => notify());
}
function updateVisibility() {
  clearInterval(interval);
  interval = undefined;
  if (document.visibilityState === "visible") {
    publish();
    interval = setInterval(publish, 1000);
  }
}
export function subscribeClock(notify: () => void) {
  listeners.add(notify);
  if (listeners.size === 1) {
    document.addEventListener("visibilitychange", updateVisibility);
    updateVisibility();
  }
  return () => {
    listeners.delete(notify);
    if (!listeners.size) {
      clearInterval(interval);
      interval = undefined;
      document.removeEventListener("visibilitychange", updateVisibility);
      snapshot = 0;
    }
  };
}
export const getClockSnapshot = () => snapshot;
export const getServerClockSnapshot = () => 0;
