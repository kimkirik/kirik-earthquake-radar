const GDACS_HOSTS = new Set(["gdacs.org", "www.gdacs.org"]);
const EONET_HOSTS = new Set(["eonet.gsfc.nasa.gov"]);
const CEMS_HOSTS = new Set(["rapidmapping.emergency.copernicus.eu"]);
const EONET_SOURCE_HOSTS = new Set([
  "eonet.gsfc.nasa.gov",
  "earthobservatory.nasa.gov",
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

function safeGdacsUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && GDACS_HOSTS.has(url.hostname.toLowerCase()) ? url.href : "";
  } catch {
    return "";
  }
}

function safeSourceUrl(value, hosts) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && hosts.has(url.hostname.toLowerCase()) ? url.href : "";
  } catch {
    return "";
  }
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
    return {
      lat: points.reduce((sum, point) => sum + point.lat, 0) / points.length,
      lng: points.reduce((sum, point) => sum + point.lng, 0) / points.length,
    };
  }
  return null;
}

function pointFromWkt(value) {
  const match = String(value || "").trim().match(/^POINT\s*\(\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\)$/i);
  if (!match) return null;
  const lng = finiteNumber(match[1]);
  const lat = finiteNumber(match[2]);
  return lat != null && lng != null && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 ? { lat, lng } : null;
}

function eonetReferences(rawSources, eventLink) {
  const references = [];
  const eventUrl = safeSourceUrl(eventLink, EONET_HOSTS);
  if (eventUrl) references.push({ label: "NASA EONET 사건 기록", url: eventUrl });
  for (const source of Array.isArray(rawSources) ? rawSources : []) {
    const url = safeSourceUrl(source && source.url, EONET_SOURCE_HOSTS);
    const label = cleanText(source && (source.title || source.id), 80);
    if (url && label && !references.some((item) => item.url === url)) references.push({ label, url });
    if (references.length >= 5) break;
  }
  return references;
}

function affectedCountries(properties) {
  const countries = Array.isArray(properties && properties.affectedcountries) ? properties.affectedcountries : [];
  const codes = countries.map((country) => cleanText(country && country.iso3, 3).toUpperCase()).filter((code) => /^[A-Z]{3}$/.test(code));
  const primary = cleanText(properties && properties.iso3, 3).toUpperCase();
  if (/^[A-Z]{3}$/.test(primary)) codes.push(primary);
  return Array.from(new Set(codes));
}

export function parseGdacsFloodFeature(feature, now = Date.now()) {
  const properties = feature && feature.properties;
  const coordinates = feature && feature.geometry && feature.geometry.type === "Point" ? feature.geometry.coordinates : null;
  if (!properties || String(properties.eventtype || "").toUpperCase() !== "FL" || !Array.isArray(coordinates) || coordinates.length < 2) return null;

  const lng = finiteNumber(coordinates[0]);
  const lat = finiteNumber(coordinates[1]);
  const eventId = finiteNumber(properties.eventid);
  const episodeId = finiteNumber(properties.episodeid);
  if (lat == null || lng == null || lat < -90 || lat > 90 || lng < -180 || lng > 180 || !Number.isInteger(eventId) || eventId <= 0 || !Number.isInteger(episodeId) || episodeId <= 0) return null;

  const alertLevel = ALERT_LEVELS.get(String(properties.alertlevel || properties.episodealertlevel || "").toLowerCase());
  const fromAt = parseDate(properties.fromdate);
  const toAt = parseDate(properties.todate);
  const updatedAt = parseDate(properties.datemodified);
  const name = cleanText(properties.name || properties.description, 160);
  const country = cleanText(properties.country, 100);
  const iso3 = cleanText(properties.iso3, 3).toUpperCase();
  if (!alertLevel || !fromAt || !toAt || !updatedAt || !name || !country || !/^[A-Z]{3}$/.test(iso3)) return null;
  if (fromAt > now + 7 * 86400000 || updatedAt > now + 7 * 86400000 || toAt < fromAt - 2 * 86400000) return null;

  const urls = properties.url || {};
  const reportUrl = safeGdacsUrl(urls.report);
  const geometryUrl = safeGdacsUrl(urls.geometry);
  const detailsUrl = safeGdacsUrl(urls.details);
  if (!reportUrl) return null;

  const severityData = properties.severitydata || {};
  const rawSeverity = finiteNumber(severityData.severity);
  const severity = rawSeverity != null && rawSeverity > 0 ? rawSeverity : null;
  const severityTextRaw = cleanText(severityData.severitytext, 180);
  const severityText = severity != null && !/^magnitude\s+0\b/i.test(severityTextRaw) ? severityTextRaw : "";
  const alertScore = finiteNumber(properties.alertscore);
  const isCurrent = parseBoolean(properties.iscurrent);
  const affected = affectedCountries(properties);

  return {
    id: `FL-${eventId}-${episodeId}`,
    eventId,
    episodeId,
    aliases: [`FL-${eventId}-${episodeId}`, `GDACS-FL-${eventId}`],
    name,
    description: cleanText(properties.description || properties.htmldescription, 280),
    country,
    iso3,
    affectedCountries: affected,
    domestic: affected.includes("KOR"),
    lat,
    lng,
    alertLevel,
    alertScore: alertScore == null ? 0 : alertScore,
    isCurrent,
    isTemporary: parseBoolean(properties.istemporary),
    status: isCurrent ? "active" : "recent-ended",
    fromAt,
    toAt,
    updatedAt,
    verifiedAt: updatedAt,
    source: cleanText(properties.source || "GDACS", 80),
    sourceType: "gdacs",
    reportUrl,
    geometryUrl,
    detailsUrl,
    severity,
    severityText,
    severityUnit: severity == null ? "" : cleanText(severityData.severityunit, 40),
    causeSummary: "",
    causeStatus: "not-confirmed",
    impactSummary: severityText || cleanText(properties.htmldescription, 220),
    impactStatus: severityText || properties.htmldescription ? "reported" : "not-provided",
    sources: [{ label: "GDACS 공식 사건", url: reportUrl }],
  };
}

export function parseEonetFloodEvent(raw, now = Date.now()) {
  const categories = Array.isArray(raw && raw.categories) ? raw.categories : [];
  if (!raw || !categories.some((category) => String(category && category.id).toLowerCase() === "floods")) return null;
  const idPart = cleanText(raw.id, 80);
  const title = cleanText(raw.title, 180);
  const geometries = (Array.isArray(raw.geometry) ? raw.geometry : []).map((geometry) => ({ geometry, at: parseDate(geometry && geometry.date), point: pointFromGeometry(geometry) })).filter((item) => item.at && item.point && item.point.lat >= -90 && item.point.lat <= 90 && item.point.lng >= -180 && item.point.lng <= 180).sort((a, b) => a.at - b.at);
  if (!idPart || !title || !geometries.length) return null;
  const first = geometries[0];
  const latest = geometries[geometries.length - 1];
  if (first.at > now + 7 * 86400000 || latest.at > now + 7 * 86400000) return null;
  const closedAt = parseDate(raw.closed);
  const isCurrent = !closedAt;
  const references = eonetReferences(raw.sources, raw.link);
  const reportUrl = references[0] && references[0].url;
  if (!reportUrl) return null;
  const id = `EONET-${idPart}`;
  const aliases = new Set([id]);
  for (const reference of references) {
    try {
      const url = new URL(reference.url);
      if (GDACS_HOSTS.has(url.hostname.toLowerCase())) {
        const eventId = url.searchParams.get("eventid");
        if (/^\d+$/.test(eventId || "")) aliases.add(`GDACS-FL-${eventId}`);
      }
    } catch {
      // Ignore malformed source aliases after URL validation.
    }
  }
  const magnitude = finiteNumber(latest.geometry && latest.geometry.magnitudeValue);
  const magnitudeUnit = cleanText(latest.geometry && latest.geometry.magnitudeUnit, 40);
  const magnitudeDescription = cleanText(latest.geometry && latest.geometry.magnitudeDescription, 120);
  const impactSummary = magnitude != null ? [magnitude.toLocaleString("en-US"), magnitudeUnit, magnitudeDescription].filter(Boolean).join(" ") : cleanText(raw.description, 220);
  const domestic = false;

  return {
    id,
    aliases: Array.from(aliases),
    name: title,
    description: cleanText(raw.description, 320),
    country: domestic ? "South Korea" : "Location identified by NASA EONET",
    iso3: domestic ? "KOR" : "UNK",
    affectedCountries: domestic ? ["KOR"] : [],
    domestic,
    lat: latest.point.lat,
    lng: latest.point.lng,
    alertLevel: "Unknown",
    alertScore: 0,
    isCurrent,
    isTemporary: false,
    status: isCurrent ? "active" : "recent-ended",
    fromAt: first.at,
    toAt: closedAt || latest.at,
    updatedAt: latest.at,
    verifiedAt: latest.at,
    source: "NASA EONET",
    sourceType: "eonet",
    reportUrl,
    geometryUrl: "",
    detailsUrl: "",
    severity: magnitude,
    severityText: impactSummary,
    severityUnit: magnitudeUnit,
    causeSummary: "",
    causeStatus: "not-confirmed",
    impactSummary,
    impactStatus: impactSummary ? "reported" : "not-provided",
    sources: references,
  };
}

export function parseCemsFloodActivation(raw, now = Date.now()) {
  const code = cleanText(raw && raw.code, 24).toUpperCase();
  const category = cleanText(raw && raw.category, 40).toLowerCase();
  const name = cleanText(raw && raw.name, 180);
  const activationAt = parseDate(raw && raw.activationTime);
  const eventAt = parseDate(raw && raw.eventTime) || activationAt;
  const updatedAt = parseDate(raw && raw.lastUpdate) || activationAt;
  const point = pointFromWkt(raw && raw.centroid);
  if (!/^EMSR\d+$/.test(code) || category !== "flood" || !name || !activationAt || !eventAt || !updatedAt || !point) return null;
  if (eventAt > now + 7 * 86400000 || activationAt > now + 7 * 86400000 || updatedAt > now + 7 * 86400000) return null;
  const rawCountries = Array.isArray(raw && raw.countries) ? raw.countries : [];
  const countries = rawCountries.map((country) => cleanText(typeof country === "string" ? country : country && country.name, 100)).filter(Boolean);
  const country = countries[0] || "Location identified by Copernicus EMS";
  const domestic = countries.some((value) => /^(south )?korea|republic of korea$/i.test(value));
  const iso3 = domestic ? "KOR" : /^nepal$/i.test(country) ? "NPL" : "UNK";
  const reason = cleanText(raw && raw.reason, 520);
  const explicitCause = /\b(?:triggered by|caused by|due to|result(?:ed|ing) from|glacial lake outburst flood|GLOF)\b/i.test(reason) ? reason : "";
  const stats = raw && raw.stats && typeof raw.stats === "object" && !Array.isArray(raw.stats) ? raw.stats : {};
  const impactRows = Object.entries(stats).filter(([, value]) => typeof value === "string" || typeof value === "number").map(([label, value]) => [cleanText(label, 80), cleanText(value, 80)]).filter(([label, value]) => label && value && value !== "-").slice(0, 6);
  const impactSummary = impactRows.length ? impactRows.map(([label, value]) => `${label}: ${value}`).join(" · ") : reason;
  const gdacsId = cleanText(raw && raw.gdacsId, 30);
  const aliases = [`CEMS-${code}`];
  const gdacsMatch = gdacsId.match(/^(?:FL)?(\d+)$/i);
  if (gdacsMatch) aliases.push(`GDACS-FL-${gdacsMatch[1]}`);
  const reportUrl = `https://rapidmapping.emergency.copernicus.eu/backend/dashboard-api/public-activations/?code=${code}`;
  if (!safeSourceUrl(reportUrl, CEMS_HOSTS)) return null;
  const closed = parseBoolean(raw && raw.closed);

  return {
    id: `CEMS-${code}`,
    aliases,
    name,
    description: reason,
    country,
    iso3,
    affectedCountries: domestic ? ["KOR"] : iso3 === "NPL" ? ["NPL"] : [],
    domestic,
    lat: point.lat,
    lng: point.lng,
    alertLevel: "Unknown",
    alertScore: 0,
    isCurrent: false,
    isTemporary: false,
    status: closed ? "mapping-closed" : "mapping-open",
    fromAt: eventAt,
    toAt: updatedAt,
    updatedAt,
    verifiedAt: updatedAt,
    source: "Copernicus EMS Rapid Mapping",
    sourceType: "cems",
    reportUrl,
    geometryUrl: "",
    detailsUrl: reportUrl,
    severity: null,
    severityText: impactRows.length ? impactSummary : "",
    severityUnit: "",
    causeSummary: explicitCause,
    causeStatus: explicitCause ? "preliminary" : "not-confirmed",
    impactSummary,
    impactStatus: impactSummary ? (impactRows.length ? "reported" : "preliminary-narrative") : "not-provided",
    sources: [{ label: `Copernicus EMS ${code} 공식 기록`, url: reportUrl }],
  };
}

export function buildVerifiedRasuwaFloodEvent(now = Date.now()) {
  const fromAt = Date.parse("2026-08-26T02:55:00Z");
  const verifiedAt = Date.parse("2026-08-26T22:30:00Z");
  if (now < fromAt - 86400000 || now > fromAt + 45 * 86400000) return null;
  const isCurrent = now <= fromAt + 3 * 86400000;
  const reportUrl = "https://reliefweb.int/report/nepal/npl-flood-08-2026-rasuwa-flood-2026-08-26";
  return {
    id: "RW-NPL-RASUWA-20260826",
    aliases: ["RW-NPL-RASUWA-20260826", "CEMS-EMSR927"],
    name: "Rasuwa–Bhote Koshi flash flood",
    description: "A sudden flood entered the Bhote Koshi from the Tibet side and caused catastrophic damage in Rasuwa and downstream districts.",
    country: "Nepal",
    iso3: "NPL",
    affectedCountries: ["NPL", "CHN"],
    domestic: false,
    lat: 28.27,
    lng: 85.38,
    alertLevel: "Unknown",
    alertScore: 0,
    isCurrent,
    isTemporary: false,
    status: isCurrent ? "monitoring" : "recent-ended",
    fromAt,
    toAt: verifiedAt,
    updatedAt: verifiedAt,
    verifiedAt,
    source: "IFRC·Nepal Red Cross / ReliefWeb",
    sourceType: "verified-context",
    reportUrl,
    geometryUrl: "",
    detailsUrl: "",
    severity: null,
    severityText: "",
    severityUnit: "",
    causeSummary: "빙하·암석 붕괴가 강을 일시적으로 막은 뒤 대규모 급류를 일으킨 것으로 분석되지만 세부 원인은 조사 중입니다.",
    causeStatus: "preliminary",
    impactSummary: "대규모 인명 피해와 실종, 주택·도로·교량·수력발전 시설 피해가 보고됐으며 구조·수색에 따라 수치는 계속 갱신되고 있습니다.",
    impactStatus: "rapidly-changing",
    sources: [
      { label: "IFRC·네팔적십자 상황보고", url: reportUrl },
      { label: "네팔 DHM 수문정보", url: "https://www.dhm.gov.np/" },
      { label: "Reuters 원인·피해 검증", url: "https://www.reuters.com/business/environment/nepal-flash-flood-washes-away-villages-project-sites-near-tibet-border-2026-08-26/" },
    ],
  };
}

export function auditGdacsFloodFeatures(features, options = {}) {
  const now = Number(options.now) || Date.now();
  const currentOnly = options.currentOnly === true;
  const recentAfter = Number(options.recentAfter) || 0;
  const rows = Array.isArray(features) ? features : [];
  const byId = new Map();
  let rejected = 0;
  let inactive = 0;
  let outdated = 0;
  let duplicateIds = 0;

  for (const feature of rows) {
    const event = parseGdacsFloodFeature(feature, now);
    if (!event) {
      rejected += 1;
      continue;
    }
    if (currentOnly && !event.isCurrent) {
      inactive += 1;
      continue;
    }
    if (!event.isCurrent && recentAfter && Math.max(event.toAt, event.updatedAt) < recentAfter) {
      outdated += 1;
      continue;
    }
    const previous = byId.get(event.id);
    if (previous) duplicateIds += 1;
    if (!previous || event.updatedAt >= previous.updatedAt) byId.set(event.id, event);
  }

  const events = Array.from(byId.values()).sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || b.alertScore - a.alertScore || b.updatedAt - a.updatedAt);
  return {
    events,
    quality: {
      received: rows.length,
      accepted: events.length,
      rejected,
      inactive,
      outdated,
      duplicateIds,
      checks: {
        floodType: true,
        coordinateRange: true,
        eventIdentity: true,
        alertEnum: true,
        timestampRange: true,
        gdacsLinks: true,
        newestRevisionWins: true,
      },
    },
  };
}

export function auditEonetFloodEvents(rows, options = {}) {
  const now = Number(options.now) || Date.now();
  const events = [];
  let rejected = 0;
  for (const row of Array.isArray(rows) ? rows : []) {
    const event = parseEonetFloodEvent(row, now);
    if (event) events.push(event);
    else rejected += 1;
  }
  return { events, quality: { received: Array.isArray(rows) ? rows.length : 0, accepted: events.length, rejected } };
}

export function auditCemsFloodActivations(rows, options = {}) {
  const now = Number(options.now) || Date.now();
  const events = [];
  let rejected = 0;
  for (const row of Array.isArray(rows) ? rows : []) {
    const event = parseCemsFloodActivation(row, now);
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

function mergeFloodEvents(a, b) {
  const sameSource = a.sourceType === b.sourceType;
  const newest = b.updatedAt >= a.updatedAt ? b : a;
  const preferred = sameSource ? newest : a.sourceType === "cems" ? a : b.sourceType === "cems" ? b : a.sourceType === "verified-context" ? a : b.sourceType === "verified-context" ? b : a.sourceType === "gdacs" ? a : b.sourceType === "gdacs" ? b : newest;
  const verifiedContext = a.sourceType === "verified-context" ? a : b.sourceType === "verified-context" ? b : null;
  const gdacs = a.sourceType === "gdacs" ? a : b.sourceType === "gdacs" ? b : null;
  const isCurrent = sameSource ? newest.isCurrent : a.isCurrent || b.isCurrent;
  return {
    ...preferred,
    alertLevel: verifiedContext && verifiedContext.snapshot && gdacs ? gdacs.alertLevel : preferred.alertLevel,
    alertScore: verifiedContext && verifiedContext.snapshot && gdacs ? gdacs.alertScore : preferred.alertScore,
    name: verifiedContext && verifiedContext.name || preferred.name,
    aliases: Array.from(new Set([...(a.aliases || [a.id]), ...(b.aliases || [b.id])])),
    fromAt: verifiedContext ? verifiedContext.fromAt : preferred.fromAt,
    toAt: Math.max(a.toAt, b.toAt),
    updatedAt: Math.max(a.updatedAt, b.updatedAt),
    verifiedAt: Math.max(a.verifiedAt || a.updatedAt, b.verifiedAt || b.updatedAt),
    isCurrent,
    status: preferred.status === "monitoring" && isCurrent ? "monitoring" : isCurrent ? "active" : verifiedContext && verifiedContext.snapshot ? "reported" : "recent-ended",
    domestic: a.domestic || b.domestic,
    affectedCountries: Array.from(new Set([...(a.affectedCountries || []), ...(b.affectedCountries || [])])),
    description: verifiedContext && verifiedContext.description || preferred.description || a.description || b.description,
    causeSummary: verifiedContext && verifiedContext.causeSummary || preferred.causeSummary || a.causeSummary || b.causeSummary,
    causeStatus: verifiedContext && verifiedContext.causeSummary ? verifiedContext.causeStatus : preferred.causeSummary ? preferred.causeStatus : a.causeSummary ? a.causeStatus : b.causeStatus,
    impactSummary: verifiedContext && verifiedContext.impactSummary || preferred.impactSummary || a.impactSummary || b.impactSummary,
    impactStatus: verifiedContext && verifiedContext.impactSummary ? verifiedContext.impactStatus : preferred.impactSummary ? preferred.impactStatus : a.impactSummary ? a.impactStatus : b.impactStatus,
    source: a.sourceType !== b.sourceType ? [a.source, b.source].filter(Boolean).join(" + ") : preferred.source,
    sourceType: a.sourceType !== b.sourceType ? "merged" : preferred.sourceType,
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
    const merged = mergeFloodEvents(byId.get(ownerId), event);
    byId.set(ownerId, { ...merged, id: ownerId });
    for (const alias of merged.aliases) aliasOwner.set(alias, ownerId);
  }
  return Array.from(byId.values());
}

export function buildGdacsFloodPayload({ activeFeatures = [], recentFeatures = [], nepalFeatures = [], koreaFeatures = [], japanFeatures = [], eonetEvents = [], cemsEvents = [], supplementalEvents = [], now = Date.now(), lookbackDays = 45, sourceAvailability = {} } = {}) {
  const recentAfter = now - Math.max(1, Math.min(90, Number(lookbackDays) || 45)) * 86400000;
  const activeAudit = auditGdacsFloodFeatures(activeFeatures, { now, currentOnly: true });
  const contextAudit = auditGdacsFloodFeatures([...(Array.isArray(recentFeatures) ? recentFeatures : []), ...(Array.isArray(nepalFeatures) ? nepalFeatures : []), ...(Array.isArray(koreaFeatures) ? koreaFeatures : []), ...(Array.isArray(japanFeatures) ? japanFeatures : [])], { now, recentAfter });
  const eonetAudit = auditEonetFloodEvents(eonetEvents, { now });
  const cemsAudit = auditCemsFloodActivations(cemsEvents, { now });
  const supplemental = (Array.isArray(supplementalEvents) ? supplementalEvents : []).filter((event) => event && event.id && Number.isFinite(event.lat) && Number.isFinite(event.lng) && event.lat >= -90 && event.lat <= 90 && event.lng >= -180 && event.lng <= 180 && event.fromAt <= now + 7 * 86400000);
  const baseCandidates = [
    ...activeAudit.events,
    ...contextAudit.events,
    ...eonetAudit.events.filter((event) => Math.max(event.toAt,event.updatedAt) >= recentAfter),
    ...supplemental,
  ];
  const corroboratingCems = cemsAudit.events.filter((event) => Math.max(event.fromAt,event.updatedAt) >= recentAfter);
  const candidates = [...baseCandidates, ...corroboratingCems];
  const events = mergeByAliases(candidates).sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || b.alertScore - a.alertScore || b.updatedAt - a.updatedAt);
  const currentEvents = events.filter((event) => event.isCurrent);
  const availability = {
    active: sourceAvailability.active !== false,
    recent: sourceAvailability.recent !== false,
    eonet: sourceAvailability.eonet !== false,
    cems: sourceAvailability.cems !== false,
  };

  return {
    generated: now,
    sourceUpdatedAt: events.reduce((latest, event) => Math.max(latest, event.updatedAt), 0) || null,
    source: "GDACS + NASA EONET + Copernicus EMS + verified official and humanitarian reports",
    sourceUrl: "https://www.gdacs.org/",
    scope: "worldwide major active floods and recent 45-day records, without country filters",
    coverageNote: "국가 제한 없이 전 세계 주요 홍수와 최근 45일 기록을 표시합니다. 피해 보고·위성지도 제작 기록은 실시간 특보가 아닙니다. 국제 자료에 없는 소규모 침수까지 모두 수집되는 것은 아니며, 지도에 없다고 안전하다는 뜻은 아닙니다.",
    validationComplete: true,
    degraded: Object.values(availability).some((available) => !available),
    sourceAvailability: availability,
    currentCount: currentEvents.length,
    domesticCurrentCount: currentEvents.filter((event) => event.domestic).length,
    nepalCurrentCount: currentEvents.filter((event) => event.iso3 === "NPL").length,
    japanCurrentCount: currentEvents.filter((event) => event.iso3 === "JPN").length,
    japanEventCount: events.filter((event) => event.iso3 === "JPN").length,
    recentContextCount: events.length - currentEvents.length,
    eventCount: events.length,
    countryCount: new Set(events.flatMap(event=>event.affectedCountries||[]).filter(code=>code!=='UNK')).size,
    quality: {
      received: activeAudit.quality.received + contextAudit.quality.received + eonetAudit.quality.received + cemsAudit.quality.received + supplemental.length,
      accepted: events.length,
      rejected: activeAudit.quality.rejected + contextAudit.quality.rejected + eonetAudit.quality.rejected + cemsAudit.quality.rejected,
      inactiveExcludedFromCurrent: activeAudit.quality.inactive,
      outdated: contextAudit.quality.outdated,
      cemsUncorroboratedExcluded: cemsAudit.events.length - corroboratingCems.length,
      duplicateIds: Math.max(0, activeAudit.quality.duplicateIds + contextAudit.quality.duplicateIds + candidates.length - events.length),
      checks: { ...activeAudit.quality.checks, eonetCategory: true, cemsCategory: true, cemsUtcDates: true, sourceProvenance: true, canonicalAliasMerge: true },
    },
    officialLinks: {
      gdacs: "https://www.gdacs.org/",
      eonet: "https://eonet.gsfc.nasa.gov/",
      cems: "https://rapidmapping.emergency.copernicus.eu/",
      reliefweb: "https://reliefweb.int/disasters",
      nepal: "https://www.dhm.gov.np/",
      korea: "https://hrfco.go.kr/flood/fldfctCurrentList.do",
      japan: "https://www.jma.go.jp/bosai/#contents=warning",
      japanDamage: "https://www.fdma.go.jp/disaster/info/",
    },
    events,
  };
}
