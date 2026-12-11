const JMA_EARTHQUAKE_TITLE = "震源・震度情報";
const OFFSHORE_NAME = /沖|海域|海|近海/;

function parseJmaCoordinatePart(value, degreeDigits) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  const sign = numeric < 0 ? -1 : 1;
  const absolute = Math.abs(numeric);
  // JMA normally supplies decimal degrees, but some older records use DDMM.m.
  if (absolute <= (degreeDigits === 2 ? 90 : 180)) return sign * absolute;
  const text = String(absolute);
  const degrees = Number(text.slice(0, degreeDigits));
  const minutes = Number(text.slice(degreeDigits));
  if (!Number.isFinite(degrees) || !Number.isFinite(minutes) || minutes >= 60) return null;
  return sign * (degrees + minutes / 60);
}

export function parseJmaCoordinates(cod) {
  const match = String(cod || "").match(/^([+-][0-9.]+)([+-][0-9.]+)([+-][0-9.]+)/);
  if (!match) return null;
  const lat = parseJmaCoordinatePart(match[1], 2);
  const lng = parseJmaCoordinatePart(match[2], 3);
  const depthMeters = Number(match[3]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || !Number.isFinite(depthMeters)) return null;
  return {lat,lng,depth:Math.abs(depthMeters) / 1000};
}

export function normalizeJmaEarthquakeList(payload, sinceMs = 0) {
  const latestById = new Map();
  for (const item of Array.isArray(payload) ? payload : []) {
    if (item?.ttl !== JMA_EARTHQUAKE_TITLE || !/^\d{14}$/.test(String(item?.eid || ""))) continue;
    const time = Date.parse(item.at);
    const updated = Date.parse(item.rdt) || time;
    const mag = Number(item.mag);
    const intensity = Number(item.maxi);
    const coordinates = parseJmaCoordinates(item.cod);
    if (!Number.isFinite(time) || time < sinceMs || !Number.isFinite(updated) || !Number.isFinite(mag) || mag <= 0 || !Number.isFinite(intensity) || !coordinates) continue;
    const name = String(item.anm || "일본").trim() || "일본";
    const event = {
      id:`jma-${item.eid}`,
      mag,
      place:`일본 ${name}`,
      originalPlace:name,
      time,
      updated,
      tsunami:0,
      alert:null,
      mmi:null,
      cdi:null,
      sig:null,
      ...coordinates,
      url:"https://www.data.jma.go.jp/eew/data/ltpgm/eq_list.php",
      source:"JMA",
      sourceLabel:"일본 기상청 공식 발표",
      status:"official",
      magType:"Mj",
      nst:null,
      gap:null,
      dmin:null,
      rms:null,
      intensity:`최대진도 ${intensity}`,
      jmaMaxIntensity:intensity,
      surface:OFFSHORE_NAME.test(name) ? "ocean" : "land",
      country:"Japan",
    };
    const previous = latestById.get(event.id);
    if (!previous || event.updated >= previous.updated) latestById.set(event.id,event);
  }
  return Array.from(latestById.values()).sort((a,b) => a.time-b.time);
}

export function isJmaJapanLandAlert(event) {
  return event?.source === "JMA" && event.surface === "land" && Number(event.mag) >= 3.5 && Number(event.jmaMaxIntensity) >= 3;
}
