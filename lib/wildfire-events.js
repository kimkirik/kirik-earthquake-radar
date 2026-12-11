const GDACS_HOSTS = new Set(["gdacs.org", "www.gdacs.org"]);
const EONET_HOSTS = new Set(["eonet.gsfc.nasa.gov"]);
const KFS_REPORT_URL = "https://fd.forest.go.kr/ffas/pubConn/movePage/sub1.do";
const SOURCE_HOSTS = new Set([
  "eonet.gsfc.nasa.gov",
  "earthobservatory.nasa.gov",
  "inciweb.wildfire.gov",
  "firms.modaps.eosdis.nasa.gov",
  "gdacs.org",
  "www.gdacs.org",
  "reliefweb.int",
  "www.reliefweb.int",
]);
const ALERT_LEVELS = new Map([
  ["green", "Green"],
  ["orange", "Orange"],
  ["red", "Red"],
]);

function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function cleanText(value, limit = 280) {
  return String(value == null ? "" : value).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, limit);
}

function parseBoolean(value) {
  return value === true || String(value).toLowerCase() === "true";
}

function parseDate(value) {
  let raw = String(value || "").trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(raw)) raw += "Z";
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseKoreaDate(value) {
  const raw = String(value || "").trim();
  let match = raw.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/);
  if (match) return parseDate(`${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}+09:00`);
  match = raw.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (match) return parseDate(`${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6] || "00"}+09:00`);
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(raw)) return parseDate(raw);
  return null;
}

function safeUrl(value, hosts) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && hosts.has(url.hostname.toLowerCase()) ? url.href : "";
  } catch {
    return "";
  }
}

function isPlausibleKfsCoordinate(lat, lng) {
  return lat >= 32.5 && lat <= 39.5 && lng >= 123.5 && lng <= 132.5;
}

function affectedCountries(properties) {
  const countries = Array.isArray(properties && properties.affectedcountries) ? properties.affectedcountries : [];
  const codes = countries.map((country) => cleanText(country && country.iso3, 3).toUpperCase()).filter((code) => /^[A-Z]{3}$/.test(code));
  const primary = cleanText(properties && properties.iso3, 3).toUpperCase();
  if (/^[A-Z]{3}$/.test(primary)) codes.push(primary);
  return Array.from(new Set(codes));
}

function sourceReferences(rawSources, eonetLink) {
  const references = [];
  const eventUrl = safeUrl(eonetLink, EONET_HOSTS);
  if (eventUrl) references.push({ label: "NASA EONET 사건 기록", url: eventUrl });
  for (const source of Array.isArray(rawSources) ? rawSources : []) {
    const url = safeUrl(source && source.url, SOURCE_HOSTS);
    const label = cleanText(source && (source.title || source.id), 80);
    if (url && label && !references.some((item) => item.url === url)) references.push({ label, url });
    if (references.length >= 5) break;
  }
  return references;
}

function aliasesFromReferences(references, fallback) {
  const aliases = new Set([fallback]);
  for (const reference of references) {
    try {
      const url = new URL(reference.url);
      if (GDACS_HOSTS.has(url.hostname.toLowerCase())) {
        const eventId = url.searchParams.get("eventid");
        if (/^\d+$/.test(eventId || "")) aliases.add(`GDACS-WF-${eventId}`);
      }
    } catch {
      // Safe URLs were already validated; ignore malformed aliases defensively.
    }
  }
  return Array.from(aliases);
}

function pointFromGeometry(geometry) {
  if (!geometry || !Array.isArray(geometry.coordinates)) return null;
  if (geometry.type === "Point") {
    const lng = finiteNumber(geometry.coordinates[0]);
    const lat = finiteNumber(geometry.coordinates[1]);
    return lat != null && lng != null ? { lat, lng } : null;
  }
  if (geometry.type === "Polygon") {
    const ring = Array.isArray(geometry.coordinates[0]) ? geometry.coordinates[0] : [];
    const points = ring.map((pair) => ({ lng: finiteNumber(pair && pair[0]), lat: finiteNumber(pair && pair[1]) })).filter((point) => point.lat != null && point.lng != null);
    if (!points.length) return null;
    const lat = points.reduce((sum, point) => sum + point.lat, 0) / points.length;
    const lng = points.reduce((sum, point) => sum + point.lng, 0) / points.length;
    return { lat, lng };
  }
  return null;
}

export function parseGdacsWildfireFeature(feature, now = Date.now()) {
  const properties = feature && feature.properties;
  const coordinates = feature && feature.geometry && feature.geometry.type === "Point" ? feature.geometry.coordinates : null;
  if (!properties || String(properties.eventtype || "").toUpperCase() !== "WF" || !Array.isArray(coordinates) || coordinates.length < 2) return null;

  const lng = finiteNumber(coordinates[0]);
  const lat = finiteNumber(coordinates[1]);
  const eventId = finiteNumber(properties.eventid);
  const episodeId = finiteNumber(properties.episodeid);
  if (lat == null || lng == null || lat < -90 || lat > 90 || lng < -180 || lng > 180 || !Number.isInteger(eventId) || eventId <= 0 || !Number.isInteger(episodeId) || episodeId <= 0) return null;

  const alertLevel = ALERT_LEVELS.get(String(properties.alertlevel || properties.episodealertlevel || "").toLowerCase());
  const fromAt = parseDate(properties.fromdate);
  const toAt = parseDate(properties.todate);
  const updatedAt = parseDate(properties.datemodified);
  const name = cleanText(properties.name || properties.description, 180);
  const country = cleanText(properties.country, 100);
  const iso3 = cleanText(properties.iso3, 3).toUpperCase();
  if (!alertLevel || !fromAt || !toAt || !updatedAt || !name || !country || !/^[A-Z]{3}$/.test(iso3)) return null;
  if (fromAt > now + 7 * 86400000 || updatedAt > now + 7 * 86400000 || toAt < fromAt - 2 * 86400000) return null;

  const urls = properties.url || {};
  const reportUrl = safeUrl(urls.report, GDACS_HOSTS);
  if (!reportUrl) return null;
  const severityData = properties.severitydata || {};
  const rawSeverity = finiteNumber(severityData.severity);
  const severity = rawSeverity != null && rawSeverity > 0 ? rawSeverity : null;
  const severityText = severity == null ? "" : cleanText(severityData.severitytext, 200);
  const alertScore = finiteNumber(properties.alertscore);
  const isCurrent = parseBoolean(properties.iscurrent);
  const affected = affectedCountries(properties);
  const id = `WF-${eventId}-${episodeId}`;

  return {
    id,
    eventId,
    episodeId,
    aliases: [id, `GDACS-WF-${eventId}`],
    name,
    description: cleanText(properties.description || properties.htmldescription, 320),
    country,
    iso3,
    affectedCountries: affected,
    domestic: affected.includes("KOR"),
    lat,
    lng,
    alertLevel,
    alertScore: alertScore == null ? 0 : alertScore,
    isCurrent,
    status: isCurrent ? "active" : "recent-ended",
    fromAt,
    toAt,
    updatedAt,
    verifiedAt: updatedAt,
    source: "GDACS",
    sourceType: "gdacs",
    reportUrl,
    severity,
    severityText,
    severityUnit: severity == null ? "" : cleanText(severityData.severityunit, 40),
    causeSummary: "",
    causeStatus: "not-confirmed",
    impactSummary: severityText,
    impactStatus: severityText ? "reported" : "not-provided",
    sources: [{ label: "GDACS 공식 사건", url: reportUrl }],
  };
}

export function parseEonetWildfireEvent(raw, now = Date.now()) {
  const categories = Array.isArray(raw && raw.categories) ? raw.categories : [];
  if (!raw || !categories.some((category) => String(category && category.id).toLowerCase() === "wildfires")) return null;
  const idPart = cleanText(raw.id, 80);
  const title = cleanText(raw.title, 180);
  const geometries = (Array.isArray(raw.geometry) ? raw.geometry : []).map((geometry) => ({ geometry, at: parseDate(geometry && geometry.date), point: pointFromGeometry(geometry) })).filter((item) => item.at && item.point && item.point.lat >= -90 && item.point.lat <= 90 && item.point.lng >= -180 && item.point.lng <= 180).sort((a, b) => a.at - b.at);
  if (!idPart || !title || !geometries.length) return null;
  const first = geometries[0];
  const latest = geometries[geometries.length - 1];
  if (first.at > now + 7 * 86400000 || latest.at > now + 7 * 86400000) return null;
  const closedAt = parseDate(raw.closed);
  const isCurrent = !closedAt;
  const references = sourceReferences(raw.sources, raw.link);
  const reportUrl = references[0] && references[0].url;
  if (!reportUrl) return null;
  const id = `EONET-${idPart}`;
  const magnitude = finiteNumber(latest.geometry && latest.geometry.magnitudeValue);
  const magnitudeUnit = cleanText(latest.geometry && latest.geometry.magnitudeUnit, 40);
  const magnitudeDescription = cleanText(latest.geometry && latest.geometry.magnitudeDescription, 120);
  const impactSummary = magnitude != null ? [magnitude.toLocaleString("en-US"), magnitudeUnit, magnitudeDescription].filter(Boolean).join(" ") : "";

  return {
    id,
    aliases: aliasesFromReferences(references, id),
    name: title,
    description: cleanText(raw.description, 320),
    country: "Location identified by NASA EONET",
    iso3: "UNK",
    affectedCountries: [],
    domestic: false,
    lat: latest.point.lat,
    lng: latest.point.lng,
    alertLevel: "Unknown",
    alertScore: 0,
    isCurrent,
    status: isCurrent ? "active" : "recent-ended",
    fromAt: first.at,
    toAt: closedAt || latest.at,
    updatedAt: latest.at,
    verifiedAt: latest.at,
    source: "NASA EONET",
    sourceType: "eonet",
    reportUrl,
    severity: magnitude,
    severityText: impactSummary,
    severityUnit: magnitudeUnit,
    causeSummary: "",
    causeStatus: "not-confirmed",
    impactSummary: impactSummary || cleanText(raw.description, 220),
    impactStatus: impactSummary || raw.description ? "reported" : "not-provided",
    sources: references,
  };
}

export function parseKfsWildfireRecord(raw, now = Date.now()) {
  const idPart = cleanText(raw && raw.frfrInfoId, 80);
  const statusCode = cleanText(raw && raw.frfrPrgrsStcd, 8);
  if (!idPart || !["02", "03"].includes(statusCode)) return null;
  const lng = finiteNumber(raw && raw.frfrLctnXcrd);
  const lat = finiteNumber(raw && raw.frfrLctnYcrd);
  const fromAt = parseKoreaDate(raw && raw.frfrFrngDtm);
  const completedAt = parseKoreaDate(raw && raw.potfrCmpleDtm);
  if (lat == null || lng == null || !isPlausibleKfsCoordinate(lat, lng) || !fromAt || fromAt > now + 10 * 60000) return null;
  if (completedAt && completedAt < fromAt) return null;
  const isCurrent = statusCode !== "03" && !completedAt;
  const statusName = cleanText(raw && raw.frfrPrgrsStcdNm, 80) || (isCurrent ? "진행 상황 확인 중" : "진화 완료");
  const responseStage = cleanText(raw && raw.frfrStepIssuNm, 80);
  const address = cleanText(raw && raw.frfrSttmnAddr, 180) || "대한민국 산불 발생 지점";
  const impactSummary = ["산림청 상태: "+statusName, responseStage ? "대응 단계: "+responseStage : ""].filter(Boolean).join(" · ");
  return {
    id: `KFS-WF-${idPart}`,
    aliases: [`KFS-WF-${idPart}`],
    name: address,
    description: impactSummary,
    country: "South Korea",
    iso3: "KOR",
    affectedCountries: ["KOR"],
    domestic: true,
    lat,
    lng,
    alertLevel: "Unknown",
    alertScore: responseStage ? 1 : 0,
    isCurrent,
    status: isCurrent ? "active" : "recent-ended",
    fromAt,
    toAt: completedAt || fromAt,
    updatedAt: completedAt || fromAt,
    verifiedAt: now,
    source: "산림청 국가산불정보시스템",
    sourceType: "kfs",
    reportUrl: KFS_REPORT_URL,
    severity: null,
    severityText: impactSummary,
    severityUnit: "",
    causeSummary: "",
    causeStatus: "not-confirmed",
    impactSummary,
    impactStatus: "reported",
    sources: [{ label: "산림청 실시간 산불발생정보", url: KFS_REPORT_URL }],
  };
}

function audit(rows, parser, now) {
  const events = [];
  let rejected = 0;
  for (const row of Array.isArray(rows) ? rows : []) {
    const event = parser(row, now);
    if (event) events.push(event);
    else rejected += 1;
  }
  return { events, quality: { received: Array.isArray(rows) ? rows.length : 0, accepted: events.length, rejected } };
}

function mergeSources(a, b) {
  const sources = [];
  for (const source of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]) {
    if (source && source.url && !sources.some((item) => item.url === source.url)) sources.push(source);
  }
  return sources.slice(0, 6);
}

function mergeEvents(a, b) {
  const sameSource = a.sourceType === b.sourceType;
  const gdacs = a.sourceType === "gdacs" ? a : b.sourceType === "gdacs" ? b : null;
  const newest = b.updatedAt >= a.updatedAt ? b : a;
  const primary = sameSource ? newest : gdacs || newest;
  const isCurrent = sameSource ? newest.isCurrent : a.isCurrent || b.isCurrent;
  return {
    ...primary,
    id: primary.id,
    aliases: Array.from(new Set([...(a.aliases || [a.id]), ...(b.aliases || [b.id])])),
    fromAt: Math.min(a.fromAt, b.fromAt),
    toAt: Math.max(a.toAt, b.toAt),
    updatedAt: Math.max(a.updatedAt, b.updatedAt),
    verifiedAt: Math.max(a.verifiedAt || a.updatedAt, b.verifiedAt || b.updatedAt),
    isCurrent,
    status: isCurrent ? "active" : "recent-ended",
    domestic: a.domestic || b.domestic,
    affectedCountries: Array.from(new Set([...(a.affectedCountries || []), ...(b.affectedCountries || [])])),
    description: a.description || b.description,
    impactSummary: a.impactSummary || b.impactSummary,
    impactStatus: a.impactStatus === "reported" || b.impactStatus === "reported" ? "reported" : "not-provided",
    source: a.sourceType !== b.sourceType ? "GDACS + NASA EONET" : primary.source,
    sourceType: a.sourceType !== b.sourceType ? "merged" : primary.sourceType,
    sources: mergeSources(a.sources, b.sources),
  };
}

function mergeByAliases(events) {
  const byId = new Map();
  const aliasOwner = new Map();
  for (const event of events) {
    const aliases = event.aliases || [event.id];
    const ownerId = aliases.map((alias) => aliasOwner.get(alias)).find(Boolean);
    if (!ownerId) {
      byId.set(event.id, event);
      for (const alias of aliases) aliasOwner.set(alias, event.id);
      continue;
    }
    const merged = mergeEvents(byId.get(ownerId), event);
    byId.set(ownerId, { ...merged, id: ownerId });
    for (const alias of merged.aliases) aliasOwner.set(alias, ownerId);
  }
  return Array.from(byId.values());
}

export function buildWildfirePayload({ gdacsFeatures = [], recentFeatures = [], eonetEvents = [], koreaFeatures = [], kfsRecords = [], now = Date.now(), lookbackDays = 30, sourceAvailability = {} } = {}) {
  const recentAfter = now - Math.max(1, Math.min(60, Number(lookbackDays) || 30)) * 86400000;
  const gdacsAudit = audit(gdacsFeatures, parseGdacsWildfireFeature, now);
  const koreaAudit = audit([...recentFeatures,...koreaFeatures], parseGdacsWildfireFeature, now);
  const eonetAudit = audit(eonetEvents, parseEonetWildfireEvent, now);
  const kfsAudit = audit(kfsRecords, parseKfsWildfireRecord, now);
  const candidates = [
    ...gdacsAudit.events.filter((event) => event.isCurrent),
    ...koreaAudit.events.filter((event) => event.isCurrent || Math.max(event.toAt, event.updatedAt) >= recentAfter),
    ...eonetAudit.events.filter((event) => Math.max(event.toAt,event.updatedAt) >= recentAfter),
    ...kfsAudit.events.filter((event) => Math.max(event.toAt, event.updatedAt) >= recentAfter),
  ];
  const events = mergeByAliases(candidates).sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || b.alertScore - a.alertScore || b.updatedAt - a.updatedAt);
  const currentEvents = events.filter((event) => event.isCurrent);
  const availability = { gdacs: sourceAvailability.gdacs !== false, eonet: sourceAvailability.eonet !== false, recent: sourceAvailability.recent !== false, kfs: sourceAvailability.kfs !== false };

  return {
    generated: now,
    sourceUpdatedAt: events.reduce((latest, event) => Math.max(latest, event.updatedAt), 0) || null,
    source: "GDACS + NASA EONET + Korea Forest Service",
    sourceUrl: "https://eonet.gsfc.nasa.gov/",
    scope: "worldwide major active wildfires and recent 30-day records, without country filters",
    coverageNote: "국가 제한 없이 전 세계 주요 산불과 최근 30일 기록, 산림청 국내 발생정보를 표시합니다. 대표 위치이며 모든 위성 열점·소규모 화재 신고를 뜻하지 않습니다.",
    validationComplete: true,
    degraded: Object.values(availability).some(value=>!value),
    sourceAvailability: availability,
    currentCount: currentEvents.length,
    domesticCurrentCount: currentEvents.filter((event) => event.domestic).length,
    recentContextCount: events.length - currentEvents.length,
    eventCount: events.length,
    countryCount: new Set(events.flatMap(event=>event.affectedCountries||[]).filter(code=>code!=='UNK')).size,
    quality: {
      received: gdacsAudit.quality.received + eonetAudit.quality.received + koreaAudit.quality.received + kfsAudit.quality.received,
      accepted: events.length,
      rejected: gdacsAudit.quality.rejected + eonetAudit.quality.rejected + koreaAudit.quality.rejected + kfsAudit.quality.rejected,
      checks: { wildfireType: true, coordinateRange: true, eventIdentity: true, timestampRange: true, safeSourceLinks: true, canonicalAliasMerge: true, kfsStatusEnum: true },
    },
    officialLinks: {
      gdacs: "https://www.gdacs.org/",
      eonet: "https://eonet.gsfc.nasa.gov/",
      korea: "https://fd.forest.go.kr/ffas/pubConn/movePage/sub1.do",
    },
    events,
  };
}
