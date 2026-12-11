const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;

function finiteOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function safeUsgsUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && (url.hostname === "earthquake.usgs.gov" || url.hostname.endsWith(".usgs.gov")) ? url.href : null;
  } catch {
    return null;
  }
}

export function parseUsgsFeature(feature, now = Date.now()) {
  const coordinates = feature?.geometry?.coordinates;
  const properties = feature?.properties;
  if (!Array.isArray(coordinates) || coordinates.length < 3 || !properties) return null;

  const lng = finiteOrNull(coordinates[0]);
  const lat = finiteOrNull(coordinates[1]);
  const depth = finiteOrNull(coordinates[2]);
  const mag = finiteOrNull(properties.mag);
  const time = finiteOrNull(properties.time);
  if (lat === null || lng === null || depth === null || mag === null || time === null) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  if (depth < -10 || depth > 1000 || mag < -2 || mag > 10.5 || time <= 0 || time > now + MAX_FUTURE_SKEW_MS) return null;
  if (properties.type && properties.type !== "earthquake") return null;

  const updatedCandidate = finiteOrNull(properties.updated);
  const updated = updatedCandidate !== null && updatedCandidate >= time ? updatedCandidate : time;
  const status = properties.status === "reviewed" || properties.status === "automatic" ? properties.status : "unknown";
  return {
    id: String(feature.id || properties.code || `${time}-${lat}-${lng}`),
    mag,
    place: String(properties.place || "알 수 없는 위치"),
    time,
    updated,
    tsunami: Number(properties.tsunami) === 1 ? 1 : 0,
    alert: properties.alert || null,
    mmi: finiteOrNull(properties.mmi),
    cdi: finiteOrNull(properties.cdi),
    sig: finiteOrNull(properties.sig),
    lng,
    lat,
    depth,
    url: safeUsgsUrl(properties.url),
    source: "USGS",
    sourceLabel: "USGS 세계 지진 관측",
    status,
    magType: properties.magType ? String(properties.magType) : null,
    nst: finiteOrNull(properties.nst),
    gap: finiteOrNull(properties.gap),
    dmin: finiteOrNull(properties.dmin),
    rms: finiteOrNull(properties.rms),
  };
}

export function auditUsgsFeatures(features, now = Date.now()) {
  const input = Array.isArray(features) ? features : [];
  const byId = new Map();
  let rejected = 0;
  let duplicateIds = 0;

  for (const feature of input) {
    const event = parseUsgsFeature(feature, now);
    if (!event) {
      rejected += 1;
      continue;
    }
    const previous = byId.get(event.id);
    if (previous) duplicateIds += 1;
    if (!previous || event.updated >= previous.updated) byId.set(event.id, event);
  }

  const events = Array.from(byId.values()).sort((a, b) => a.time - b.time);
  const reviewed = events.filter((event) => event.status === "reviewed").length;
  const automatic = events.filter((event) => event.status === "automatic").length;
  const withDiagnostics = events.filter((event) => [event.nst, event.gap, event.dmin, event.rms].filter((value) => value !== null).length >= 2).length;
  return {
    events,
    quality: {
      received: input.length,
      accepted: events.length,
      rejected,
      duplicateIds,
      reviewed,
      automatic,
      unknownReview: events.length - reviewed - automatic,
      withDiagnostics,
      newestEventAt: events.reduce((latest, event) => Math.max(latest, event.time), 0),
      newestUpdateAt: events.reduce((latest, event) => Math.max(latest, event.updated), 0),
      checks: {
        coordinateRange: true,
        magnitudeRange: true,
        depthRange: true,
        timestampRange: true,
        earthquakeTypeOnly: true,
        newestRevisionWins: true,
      },
    },
  };
}

export function wilsonInterval(successes, total, z = 1.959963984540054) {
  const n = Number(total);
  const x = Number(successes);
  if (!Number.isFinite(n) || !Number.isFinite(x) || n <= 0 || x < 0 || x > n) return null;
  const p = x / n;
  const z2 = z * z;
  const denominator = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denominator;
  const margin = (z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)) / denominator;
  return {
    low: Number(Math.max(0, center - margin).toFixed(4)),
    high: Number(Math.min(1, center + margin).toFixed(4)),
  };
}
