import { isJmaJapanLandAlert } from "./jma-earthquake-events.js";

// A dispatch gap must not silently discard an event. Delivery is idempotent
// by event ID in push_events, so a wider scan can recover missed cycles.
export const EARTHQUAKE_ALERT_LOOKBACK_MS = 24 * 60 * 60 * 1000;

export function recentEarthquakeAlertEvents(events, now = Date.now()) {
  const since = now - EARTHQUAKE_ALERT_LOOKBACK_MS;
  return (Array.isArray(events) ? events : [])
    .filter(event => Number.isFinite(event?.time) && event.time >= since && event.time <= now + 60_000)
    .sort((a, b) => a.time - b.time);
}

export function earthquakePushReasons(event, preferences, distanceKm, regionOf) {
  const reasons = [];
  if (preferences.korea && event.mag >= 3.5 && distanceKm(36.35, 127.85, event.lat, event.lng) <= 1000) reasons.push("한국 주변");
  // Japan's official feed records felt land quakes which can be absent from USGS.
  // Keep the user's ocean/deep-quake exclusion: only JMA land events at M3.5+
  // and maximum JMA intensity 3+ use the East Asia notification preference.
  if (preferences.eastasia && ((event.mag >= 5 && regionOf(event.lat, event.lng) === "eastasia") || isJmaJapanLandAlert(event))) reasons.push("동아시아");
  if (preferences.world && event.mag >= 6) reasons.push("전 세계 주요 지진");
  return reasons;
}
