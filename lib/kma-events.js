const KMA_DETAIL_PREFIX = "https://www.weather.go.kr/w/repositary/xml/eqk/";

function decodeXml(value) {
  return String(value || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

function xmlText(xml, tag) {
  const match = String(xml || "").match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "i"));
  return match ? decodeXml(match[1]) : "";
}

export function parseKmaTimestamp(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length !== 12 && digits.length !== 14) return 0;
  const full = digits.length === 12 ? `${digits}00` : digits;
  const stamp = `${full.slice(0, 4)}-${full.slice(4, 6)}-${full.slice(6, 8)}T${full.slice(8, 10)}:${full.slice(10, 12)}:${full.slice(12, 14)}+09:00`;
  const parsed = Date.parse(stamp);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function safeKmaFileName(value) {
  const fileName = String(value || "").trim();
  return /^eqk_web_[A-Za-z0-9_.-]+\.xml$/.test(fileName) ? fileName : "";
}

export function kmaEntryTime(entry) {
  const fileName = safeKmaFileName(entry && entry.data);
  const match = fileName.match(/(\d{14})\.xml$/);
  return match ? parseKmaTimestamp(match[1]) : parseKmaTimestamp(entry && entry.tmFc);
}

export function parseKmaEvent(xml, fileName) {
  const mag = Number(xmlText(xml, "mt"));
  const lat = Number(xmlText(xml, "lat"));
  const lng = Number(xmlText(xml, "lon"));
  const depthText = xmlText(xml, "dep");
  const depth = depthText === "" ? null : Number(depthText);
  const time = parseKmaTimestamp(xmlText(xml, "tm_eqk"));
  const updated = parseKmaTimestamp(xmlText(xml, "tm_fc")) || time;
  if (!Number.isFinite(mag) || mag <= 0 || !Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180 || !time) return null;
  const officialId = xmlText(xml, "eqkid") || String(time);
  return {
    id: `kma-${officialId}`,
    mag,
    place: xmlText(xml, "loc") || "대한민국 인근",
    time,
    updated,
    tsunami: 0,
    alert: null,
    mmi: null,
    cdi: null,
    sig: null,
    lng,
    lat,
    depth: Number.isFinite(depth) && depth >= 0 && depth <= 1000 ? depth : null,
    url: KMA_DETAIL_PREFIX + encodeURIComponent(safeKmaFileName(fileName)),
    source: "KMA",
    sourceLabel: "기상청 공식 발표",
    status: "official",
    magType: "ML",
    nst: null,
    gap: null,
    dmin: null,
    rms: null,
    intensity: xmlText(xml, "ins") || null,
    note: xmlText(xml, "rem") || null,
  };
}

function wrapLng(value) {
  return ((value + 180) % 360 + 360) % 360 - 180;
}

function distanceKm(aLat, aLng, bLat, bLng) {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = wrapLng(bLng - aLng) * rad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export function mergeKmaAndUsgsEvents(kmaEvents, usgsEvents) {
  const official = Array.isArray(kmaEvents) ? kmaEvents : [];
  const secondary = Array.isArray(usgsEvents) ? usgsEvents : [];
  const merged = official.slice();
  for (const event of secondary) {
    // Prefer retaining two real nearby events over hiding one. Cross-agency reports
    // are treated as the same event only when time, magnitude, and hypocenter all
    // agree closely.
    const duplicate = official.some((kma) => Math.abs(kma.time - event.time) <= 90 * 1000 && Math.abs(kma.mag - event.mag) <= 0.5 && distanceKm(kma.lat, kma.lng, event.lat, event.lng) <= 40);
    if (!duplicate) merged.push(event);
  }
  return merged.sort((a, b) => a.time - b.time);
}
