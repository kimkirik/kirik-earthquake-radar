import { createPlaceNamesKo, COUNTRY_NAMES_KO } from '../lib/place-names-ko.js';
import { mountMapWorkspace } from '../lib/map-workspace-ui.js';
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { mountNotificationDialog } from '../lib/notification-ui.js';

import {
  kmaEntryTime,
  mergeKmaAndUsgsEvents,
  parseKmaEvent,
  parseKmaTimestamp,
  safeKmaFileName,
} from "../lib/kma-events.js";
import { auditUsgsFeatures, parseUsgsFeature, wilsonInterval } from "../lib/earthquake-quality.js";
import { buildJmaTyphoonPayload, normalizeJmaTyphoon, safeJmaCycloneId } from "../lib/jma-typhoons.js";
import {
  auditGdacsFloodFeatures,
  buildGdacsFloodPayload,
  buildVerifiedRasuwaFloodEvent,
  parseCemsFloodActivation,
  parseEonetFloodEvent,
  parseGdacsFloodFeature,
} from "../lib/flood-events.js";
import { buildWildfirePayload, parseEonetWildfireEvent, parseGdacsWildfireFeature, parseKfsWildfireRecord } from "../lib/wildfire-events.js";
import { normalizeOpenMeteoWeather, weatherCodeDetails } from "../lib/weather.js";
import { buildCompoundRiskPayload, validateCompoundRiskSites } from "../lib/compound-risk-sites.js";
import { buildDisasterIssuePayload, normalizeEonetVolcanoIssue } from "../lib/disaster-issues.js";

const source = await readFile(new URL("../lib/earthquake-worker.js", import.meta.url), "utf8");
const html = source.match(/const HTML = `([\s\S]*?)`;\n\nconst APP_ICON_BASE64/)?.[1] ?? "";

test("parses an official KMA earthquake XML report in Korea time", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <eqk-rpt><tm_fc>202608230646</tm_fc><tm_eqk>20260823064301</tm_eqk><lat>34.66</lat><lon>126.40</lon><loc>전남 해남군 서북서쪽 21km 지역</loc><rem>지진피해는 없을 것으로 예상됨</rem><mt>3.1</mt><dep>21</dep><ins>최대진도 Ⅳ(전남)</ins><eqkid>2026007767</eqkid></eqk-rpt>`;
  const event = parseKmaEvent(xml, "eqk_web_3_20260823064301.xml");

  assert.ok(event);
  assert.equal(event.id, "kma-2026007767");
  assert.equal(event.mag, 3.1);
  assert.equal(event.depth, 21);
  assert.equal(event.source, "KMA");
  assert.equal(event.sourceLabel, "기상청 공식 발표");
  assert.equal(event.status, "official");
  assert.equal(event.magType, "ML");
  assert.equal(event.time, Date.parse("2026-08-23T06:43:01+09:00"));
  assert.equal(event.updated, Date.parse("2026-08-23T06:46:00+09:00"));
  assert.equal(event.intensity, "최대진도 Ⅳ(전남)");
});

test("keeps an omitted KMA depth unknown instead of inventing zero kilometres", () => {
  const xml = `<eqk-rpt><tm_fc>202608230646</tm_fc><tm_eqk>20260823064301</tm_eqk><lat>34.66</lat><lon>126.40</lon><loc>전남 해남군 인근</loc><mt>2.4</mt><eqkid>2026007768</eqkid></eqk-rpt>`;
  const event = parseKmaEvent(xml, "eqk_web_3_20260823064301.xml");
  assert.ok(event);
  assert.equal(event.depth, null);
});

test("accepts only KMA report filenames and extracts the event time", () => {
  const entry = { data: "eqk_web_3_20260823064301.xml", tmFc: "202608230646" };
  assert.equal(safeKmaFileName(entry.data), entry.data);
  assert.equal(safeKmaFileName("../secret.xml"), "");
  assert.equal(kmaEntryTime(entry), parseKmaTimestamp("20260823064301"));
});

test("prefers the KMA event when USGS reports the same Korean earthquake", () => {
  const kma = { id: "kma-1", mag: 3.1, time: 1000000, lat: 34.66, lng: 126.4, source: "KMA" };
  const duplicateUsgs = { id: "usgs-1", mag: 3.2, time: 1060000, lat: 34.7, lng: 126.45 };
  const distantUsgs = { id: "usgs-2", mag: 6.0, time: 1060000, lat: -20, lng: -170 };
  assert.deepEqual(mergeKmaAndUsgsEvents([kma], [duplicateUsgs, distantUsgs]).map((event) => event.id), ["kma-1", "usgs-2"]);
});

test("does not hide a distinct nearby earthquake during cross-agency deduplication", () => {
  const kma = { id: "kma-1", mag: 3.1, time: 1_000_000, lat: 34.66, lng: 126.4, source: "KMA" };
  const laterNearbyUsgs = { id: "usgs-2", mag: 3.2, time: 1_100_000, lat: 34.7, lng: 126.45 };
  assert.deepEqual(mergeKmaAndUsgsEvents([kma], [laterNearbyUsgs]).map((event) => event.id), ["kma-1", "usgs-2"]);
});

test("validates every core USGS value and preserves review diagnostics", () => {
  const now = Date.parse("2026-08-26T00:00:00Z");
  const feature = {
    id: "us-test-1",
    geometry: { coordinates: [142.25, 38.1, 32.4] },
    properties: {
      mag: 5.6,
      place: "off the east coast of Honshu, Japan",
      time: now - 60_000,
      updated: now - 30_000,
      status: "reviewed",
      type: "earthquake",
      magType: "mww",
      nst: 64,
      gap: 38,
      dmin: 1.2,
      rms: 0.71,
      tsunami: 1,
      url: "https://earthquake.usgs.gov/earthquakes/eventpage/us-test-1",
    },
  };
  const event = parseUsgsFeature(feature, now);
  assert.ok(event);
  assert.equal(event.status, "reviewed");
  assert.equal(event.magType, "mww");
  assert.equal(event.nst, 64);
  assert.equal(event.gap, 38);
  assert.equal(event.rms, 0.71);
  assert.equal(event.source, "USGS");
  assert.equal(event.tsunami, 1);
});

test("rejects impossible, future, and non-earthquake USGS records", () => {
  const now = Date.parse("2026-08-26T00:00:00Z");
  const base = { id: "x", geometry: { coordinates: [127, 36, 10] }, properties: { mag: 4.8, time: now, updated: now, status: "automatic", type: "earthquake" } };
  assert.equal(parseUsgsFeature({ ...base, geometry: { coordinates: [127, 96, 10] } }, now), null);
  assert.equal(parseUsgsFeature({ ...base, properties: { ...base.properties, mag: 99 } }, now), null);
  assert.equal(parseUsgsFeature({ ...base, geometry: { coordinates: [127, 36, 1500] } }, now), null);
  assert.equal(parseUsgsFeature({ ...base, properties: { ...base.properties, time: now + 6 * 60_000 } }, now), null);
  assert.equal(parseUsgsFeature({ ...base, properties: { ...base.properties, type: "quarry blast" } }, now), null);
});

test("deduplicates USGS revisions by id and keeps the newest update", () => {
  const now = Date.parse("2026-08-26T00:00:00Z");
  const feature = (updated, mag) => ({ id: "same-id", geometry: { coordinates: [140, 35, 20] }, properties: { mag, time: now - 60_000, updated, status: "automatic", type: "earthquake" } });
  const audit = auditUsgsFeatures([feature(now - 30_000, 5.0), feature(now, 5.2), { bad: true }], now);
  assert.equal(audit.events.length, 1);
  assert.equal(audit.events[0].mag, 5.2);
  assert.equal(audit.quality.received, 3);
  assert.equal(audit.quality.rejected, 1);
  assert.equal(audit.quality.duplicateIds, 1);
  assert.equal(audit.quality.automatic, 1);
});

test("reports a 95% Wilson interval instead of presenting a small-sample hit rate as exact", () => {
  assert.deepEqual(wilsonInterval(5, 10), { low: 0.2366, high: 0.7634 });
  assert.equal(wilsonInterval(0, 0), null);
});

test("validates and classifies official GDACS flood event points", () => {
  const now = Date.parse("2026-08-27T00:00:00Z");
  const feature = {
    type: "Feature",
    geometry: { type: "Point", coordinates: [82.7103, 28.4993] },
    properties: {
      eventtype: "FL",
      eventid: 1104091,
      episodeid: 1,
      name: "Flood in Nepal",
      description: "Flood in Nepal",
      alertlevel: "Green",
      alertscore: 1,
      iscurrent: "false",
      istemporary: "false",
      country: "Nepal",
      iso3: "NPL",
      fromdate: "2026-08-12T01:00:00",
      todate: "2026-08-14T01:00:00",
      datemodified: "2026-08-15T06:04:29",
      source: "GLOFAS",
      affectedcountries: [{ iso3: "NPL" }],
      url: {
        report: "https://www.gdacs.org/report.aspx?eventid=1104091&episodeid=1&eventtype=FL",
        details: "https://www.gdacs.org/gdacsapi/api/events/geteventdata?eventtype=FL&eventid=1104091",
        geometry: "https://www.gdacs.org/gdacsapi/api/polygons/getgeometry?eventtype=FL&eventid=1104091&episodeid=1",
      },
      severitydata: { severity: 0, severitytext: "Magnitude 0 ", severityunit: "" },
    },
  };
  const event = parseGdacsFloodFeature(feature, now);
  assert.ok(event);
  assert.equal(event.id, "FL-1104091-1");
  assert.equal(event.status, "recent-ended");
  assert.equal(event.fromAt, Date.parse("2026-08-12T01:00:00Z"));
  assert.equal(event.toAt, Date.parse("2026-08-14T01:00:00Z"));
  assert.equal(event.severity, null);
  assert.equal(event.severityText, "");
  assert.deepEqual(event.affectedCountries, ["NPL"]);

  const invalid = structuredClone(feature);
  invalid.geometry.coordinates = [182, 28.5];
  assert.equal(parseGdacsFloodFeature(invalid, now), null);
  const wrongType = structuredClone(feature);
  wrongType.properties.eventtype = "TC";
  assert.equal(parseGdacsFloodFeature(wrongType, now), null);
});

test("keeps active floods separate from recent Nepal and South Korea context", () => {
  const now = Date.parse("2026-08-27T00:00:00Z");
  const feature = ({ eventid, episodeid = 1, iso3, country, current, updated = "2026-08-26T12:00:00", to = "2026-08-26T01:00:00", coordinates = [127, 36] }) => ({
    type: "Feature",
    geometry: { type: "Point", coordinates },
    properties: {
      eventtype: "FL", eventid, episodeid, name: `Flood in ${country}`, description: `Flood in ${country}`,
      alertlevel: "Green", alertscore: 1, iscurrent: String(current), istemporary: "false", country, iso3,
      fromdate: "2026-08-12T01:00:00", todate: to, datemodified: updated, source: "GLOFAS",
      affectedcountries: [{ iso3 }], severitydata: { severity: 0, severitytext: "Magnitude 0 ", severityunit: "" },
      url: { report: `https://www.gdacs.org/report.aspx?eventid=${eventid}&episodeid=${episodeid}&eventtype=FL` },
    },
  });
  const active = feature({ eventid: 1105000, iso3: "IDN", country: "Indonesia", current: true, coordinates: [120, -1] });
  const nepal = feature({ eventid: 1104091, iso3: "NPL", country: "Nepal", current: false, updated: "2026-08-15T06:04:29", to: "2026-08-14T01:00:00", coordinates: [82.7103, 28.4993] });
  const korea = feature({ eventid: 1104095, iso3: "KOR", country: "South Korea", current: false, updated: "2026-08-17T07:32:02", to: "2026-08-17T01:00:00", coordinates: [126.3876, 34.7921] });
  const payload = buildGdacsFloodPayload({ activeFeatures: [active, active], nepalFeatures: [nepal], koreaFeatures: [korea], now });
  assert.equal(payload.currentCount, 1);
  assert.equal(payload.domesticCurrentCount, 0);
  assert.equal(payload.nepalCurrentCount, 0);
  assert.equal(payload.recentContextCount, 2);
  assert.equal(payload.eventCount, 3);
  assert.equal(payload.quality.duplicateIds, 1);
  assert.equal(auditGdacsFloodFeatures([nepal], { now, currentOnly: true }).events.length, 0);
});

test("adds the verified August 26 Rasuwa flood without confusing it with the older GDACS event", () => {
  const now = Date.parse("2026-08-27T00:00:00Z");
  const older = {
    type: "Feature",
    geometry: { type: "Point", coordinates: [82.7103, 28.4993] },
    properties: {
      eventtype: "FL", eventid: 1104091, episodeid: 1, name: "Flood in Nepal", description: "Flood in Nepal",
      alertlevel: "Green", alertscore: 1, iscurrent: "false", istemporary: "false", country: "Nepal", iso3: "NPL",
      fromdate: "2026-08-12T01:00:00", todate: "2026-08-14T01:00:00", datemodified: "2026-08-15T06:04:29", source: "GLOFAS",
      affectedcountries: [{ iso3: "NPL" }], severitydata: { severity: 0, severitytext: "Magnitude 0 ", severityunit: "" },
      url: { report: "https://www.gdacs.org/report.aspx?eventid=1104091&episodeid=1&eventtype=FL" },
    },
  };
  const rasuwa = buildVerifiedRasuwaFloodEvent(now);
  assert.ok(rasuwa);
  assert.equal(rasuwa.fromAt, Date.parse("2026-08-26T02:55:00Z"));
  assert.equal(rasuwa.causeStatus, "preliminary");
  assert.equal(rasuwa.isCurrent, true);
  const payload = buildGdacsFloodPayload({ nepalFeatures: [older], supplementalEvents: [rasuwa], now });
  assert.equal(payload.nepalCurrentCount, 1);
  assert.equal(payload.eventCount, 2);
  assert.deepEqual(new Set(payload.events.map((event) => event.id)), new Set(["FL-1104091-1", "RW-NPL-RASUWA-20260826"]));
});

test("normalizes NASA EONET floods and keeps absent causes explicitly unconfirmed", () => {
  const now = Date.parse("2026-08-27T00:00:00Z");
  const event = parseEonetFloodEvent({
    id: "EONET_1234",
    title: "Flood in Test Region",
    link: "https://eonet.gsfc.nasa.gov/api/v3/events/EONET_1234",
    categories: [{ id: "floods", title: "Floods" }],
    sources: [{ id: "GDACS", url: "https://www.gdacs.org/report.aspx?eventid=1105000&episodeid=1&eventtype=FL" }],
    geometry: [{ date: "2026-08-26T12:00:00Z", type: "Point", coordinates: [120.5, 15.2] }],
  }, now);
  assert.ok(event);
  assert.equal(event.updatedAt, Date.parse("2026-08-26T12:00:00Z"));
  assert.equal(event.causeSummary, "");
  assert.equal(event.causeStatus, "not-confirmed");
  assert.ok(event.aliases.includes("GDACS-FL-1105000"));
});

test("normalizes the official Copernicus Nepal flood activation and merges its known event alias", () => {
  const now = Date.parse("2026-08-27T00:00:00Z");
  const cems = {
    code: "EMSR927",
    countries: [{ name: "Nepal" }],
    eventTime: "2026-08-25T22:00:00",
    activationTime: "2026-08-26T09:53:00",
    lastUpdate: "2026-08-26T14:58:45.538464",
    name: "Flood in Nepal",
    centroid: "POINT (85.35376299877846 28.212231792029492)",
    category: "Flood",
    closed: false,
    gdacsId: null,
    reason: "On 26 August 2026, a flash flood reportedly triggered by a Glacial Lake Outburst Flood caused significant damage in Rasuwa District.",
    stats: { "Roads [km]": "-", "Population [No.]": "-" },
  };
  const event = parseCemsFloodActivation(cems, now);
  assert.ok(event);
  assert.equal(event.id, "CEMS-EMSR927");
  assert.equal(event.fromAt, Date.parse("2026-08-25T22:00:00Z"));
  assert.equal(event.lat, 28.212231792029492);
  assert.equal(event.lng, 85.35376299877846);
  assert.equal(event.causeStatus, "preliminary");
  assert.equal(event.isCurrent, false);
  assert.equal(event.status, "mapping-open");
  assert.equal(event.severityText, "");
  const noCause = parseCemsFloodActivation({ ...cems, code: "EMSR928", reason: "Emergency mapping was requested to assess the affected area." }, now);
  assert.ok(noCause);
  assert.equal(noCause.causeSummary, "");
  assert.equal(noCause.causeStatus, "not-confirmed");
  const prefixedGdacs = parseCemsFloodActivation({ ...cems, code: "EMSR929", gdacsId: "FL1105000" }, now);
  assert.ok(prefixedGdacs.aliases.includes("GDACS-FL-1105000"));
  const payload = buildGdacsFloodPayload({ cemsEvents: [cems], supplementalEvents: [buildVerifiedRasuwaFloodEvent(now)], now });
  assert.equal(payload.eventCount, 1);
  assert.equal(payload.nepalCurrentCount, 1);
  assert.equal(payload.events[0].id, "RW-NPL-RASUWA-20260826");
  assert.equal(payload.events[0].sourceType, "merged");
});

test("normalizes and canonically merges GDACS and NASA EONET wildfire records", () => {
  const now = Date.parse("2026-08-27T00:00:00Z");
  const gdacs = {
    type: "Feature",
    geometry: { type: "Point", coordinates: [-121.4, 39.2] },
    properties: {
      eventtype: "WF", eventid: 10077, episodeid: 2, name: "Wildfire in United States", description: "Wildfire in United States",
      alertlevel: "Orange", alertscore: 2, iscurrent: "true", country: "United States", iso3: "USA",
      fromdate: "2026-08-20T01:00:00", todate: "2026-08-28T01:00:00", datemodified: "2026-08-26T18:00:00",
      affectedcountries: [{ iso3: "USA" }], severitydata: { severity: 1200, severitytext: "Burned area 1,200 ha", severityunit: "ha" },
      url: { report: "https://www.gdacs.org/report.aspx?eventid=10077&episodeid=2&eventtype=WF" },
    },
  };
  const eonet = {
    id: "EONET_5678",
    title: "Test Fire",
    link: "https://eonet.gsfc.nasa.gov/api/v3/events/EONET_5678",
    categories: [{ id: "wildfires", title: "Wildfires" }],
    sources: [{ id: "GDACS", url: "https://www.gdacs.org/report.aspx?eventid=10077&episodeid=2&eventtype=WF" }],
    geometry: [{ date: "2026-08-26T19:00:00Z", type: "Point", coordinates: [-121.3, 39.25], magnitudeValue: 1200, magnitudeUnit: "ha" }],
  };
  assert.ok(parseGdacsWildfireFeature(gdacs, now));
  const normalizedEonet = parseEonetWildfireEvent(eonet, now);
  assert.ok(normalizedEonet);
  assert.ok(normalizedEonet.aliases.includes("GDACS-WF-10077"));
  assert.equal(normalizedEonet.causeStatus, "not-confirmed");
  const payload = buildWildfirePayload({ gdacsFeatures: [gdacs], eonetEvents: [eonet], now });
  assert.equal(payload.eventCount, 1);
  assert.equal(payload.currentCount, 1);
  assert.equal(payload.events[0].sourceType, "merged");
  assert.ok(payload.events[0].sources.length >= 2);
  const kyushu = parseEonetWildfireEvent({ ...eonet, id: "EONET_KYUSHU", link: "https://eonet.gsfc.nasa.gov/api/v3/events/EONET_KYUSHU", sources: [], geometry: [{ date: "2026-08-26T20:00:00Z", type: "Point", coordinates: [130.4, 33.6] }] }, now);
  assert.ok(kyushu);
  assert.equal(kyushu.domestic, false);
  assert.equal(kyushu.iso3, "UNK");
});

test("parses official Korean Forest Service wildfire rows in Korea time and rejects non-fire closures", () => {
  const now = Date.parse("2026-08-27T03:30:00Z");
  const row = {
    frfrInfoId: "KFS-20260827-01",
    frfrFrngDtm: "2026-08-27 11:40:00",
    potfrCmpleDtm: null,
    frfrLctnXcrd: "127.1234",
    frfrLctnYcrd: "36.5678",
    frfrSttmnAddr: "충청남도 예산군 테스트리 산 1",
    frfrPrgrsStcd: "02",
    frfrPrgrsStcdNm: "진화중",
    frfrStepIssuNm: "산불 1단계",
  };
  const event = parseKfsWildfireRecord(row, now);
  assert.ok(event);
  assert.equal(event.fromAt, Date.parse("2026-08-27T11:40:00+09:00"));
  assert.equal(event.isCurrent, true);
  assert.equal(event.domestic, true);
  assert.equal(event.causeStatus, "not-confirmed");
  const payload = buildWildfirePayload({ kfsRecords: [row], now });
  assert.equal(payload.domesticCurrentCount, 1);
  assert.equal(parseKfsWildfireRecord({ ...row, frfrPrgrsStcd: "01" }, now), null);
  assert.equal(parseKfsWildfireRecord({ ...row, frfrPrgrsStcd: "05" }, now), null);
});

test("normalizes official JMA typhoon tracks, forecast times, and probability radii", () => {
  const target = { tropicalCyclone:"TC2621", typhoonNumber:"2618", category:"TY", issue:"2026-08-26T18:45:00+09:00" };
  const forecast = [
    { part:"title", typhoonNumber:"2618", name:{jp:"ソウデル",en:"Saudel"}, issue:{UTC:"2026-08-26T09:45:00Z"} },
    { advancedHours:0, validtime:{UTC:"2026-08-26T09:00:00Z"}, center:[28.4,126.3], track:{preTyphoon:[[27.9,126.9]],typhoon:[[28.0,126.7],[28.4,126.3]]} },
    { advancedHours:24, validtime:{UTC:"2026-08-27T09:00:00Z"}, center:[28.3,123.7], probabilityCircle:{radius:64820} },
  ];
  const specifications = [
    { part:"title", typhoonNumber:"2618", name:{jp:"ソウデル",en:"Saudel"}, category:{en:"TY"}, issue:{UTC:"2026-08-26T09:45:00Z"} },
    { advancedHours:0, validtime:{UTC:"2026-08-26T09:00:00Z"}, position:{deg:[28.4,126.3]}, pressure:"960", maximumWind:{sustained:{"m/s":"40"},gust:{"m/s":"55"}}, category:{en:"TY"} },
    { advancedHours:24, validtime:{UTC:"2026-08-27T09:00:00Z"}, position:{deg:[28.3,123.7]}, pressure:"965", probabilityCircleRadius:{km:65}, maximumWind:{sustained:{"m/s":"35"},gust:{"m/s":"50"}}, category:{en:"TY"} },
  ];
  const typhoon = normalizeJmaTyphoon(target,forecast,specifications);
  assert.equal(safeJmaCycloneId("../TC2621"), null);
  assert.equal(typhoon.name, "Saudel");
  assert.equal(typhoon.points.length, 2);
  assert.equal(typhoon.points[1].validAt, Date.parse("2026-08-27T09:00:00Z"));
  assert.equal(typhoon.points[1].probabilityRadiusKm, 65);
  assert.equal(typhoon.points[0].maxWindMs, 40);
  assert.deepEqual(typhoon.observedTrack, [[27.9,126.9],[28,126.7],[28.4,126.3]]);
  const payload = buildJmaTyphoonPayload([target],[{forecast,specifications}],Date.parse("2026-08-26T10:00:00Z"));
  assert.equal(payload.activeCount, 1);
  assert.equal(payload.sourceLabel, "일본 기상청 웹 공개 태풍 정보");
  assert.deepEqual(payload.quality, {received:1,accepted:1,rejected:0});
});

test("ships official-source, safety-copy, and dispatch-security contracts", () => {
  assert.match(source, /<title>지진 레이더<\/title>/);
  assert.match(source, /기상청 국내 지진 공식발표/);
  assert.match(source, /weather\.go\.kr\/w\/wnuri-eqk-vol\/rest\/eqk\/list\.do\?eqkType=d/);
  assert.match(source, /url\.pathname === "\/api\/kma"/);
  assert.match(source, /request\.headers\.get\("cf-worker"\) === "kimkirik00\.workers\.dev"/);
  assert.match(source, /발생확률·미래 정확도 아님/);
  assert.match(source, /quality:audited\.quality/);
  assert.match(source, /wilsonInterval/);
  assert.doesNotMatch(source, /향후 7일 세계 활동권/);
});

test("ships a default-on KMA M2+ map layer and Japan rank explanation", () => {
  assert.match(html, /id="kmaMapToggle" class="kmaActive"/);
  assert.match(html, /기상청 국내 M2\.0\+/);
  assert.match(html, /loadKmaLayer\(1\)/);
  assert.match(html, /function activeKmaEvents\(\)/);
  assert.match(html, /kmaDaysForPeriod/);
  assert.match(html, /map\.createPane\('kmaPane'\)/);
  assert.match(html, /고정 관찰권 세계/);
  assert.match(html, /활동 변화 세계/);
  assert.match(html, /지도에는 별도 원이나 JP 마커를 띄우지 않습니다/);
  assert.doesNotMatch(html, /mapZones\.push\(japan\)/);
  assert.doesNotMatch(html, /일본 비교 신호/);
});

test("keeps tablet map gestures, zoom, and landscape view stable", () => {
  assert.match(html, /touch-action:none/);
  assert.match(html, /touchZoom:true/);
  assert.match(html, /bounceAtZoomLimits:false/);
  assert.match(html, /ringquake-map-view-v1/);
  assert.match(html, /\.layout\{display:grid;grid-template-columns:minmax\(0,1fr\) 370px;min-height:calc\(100vh - 68px\)\}/);
  assert.match(html, /@media\(min-width:901px\) and \(min-height:600px\)\{\.layout\{height:calc\(100dvh - 68px\);min-height:0;overflow:hidden\}/);
  assert.match(html, /\.mapSection\{height:100%;min-height:0\}\.side\{height:100%;min-height:0;overflow-y:auto/);
  assert.match(html, /@media\(max-width:900px\),\(max-height:599px\) and \(orientation:landscape\)/);
  assert.match(html, /\.layout\{display:block;height:auto;min-height:auto;overflow:visible\}/);
  assert.match(html, /history\.scrollRestoration='manual'/);
  assert.match(html, /window\.scrollTo\(0,0\)/);
  assert.match(html, /invalidateSize\(\{pan:false,animate:false,debounceMoveend:true\}\)/);
  assert.doesNotMatch(html, /redrawVisibleBaseLayers|layer\.redraw\(/);
  assert.match(html, /new ResizeObserver\(preserveMapViewOnResize\)/);
  assert.match(html, /visualViewport\.addEventListener\('resize',handleViewportChange/);
  assert.doesNotMatch(html, /map\.setView\(center,zoom/);
  assert.match(source, /orientation: "any"/);
  assert.doesNotMatch(source, /orientation: "landscape"/);
  assert.match(html, /function isPhoneDevice\(\)/);
  assert.match(html, /var ringquakeInitialShortest=Math\.min\(Number\(window\.innerWidth\)/);
  assert.match(html, /ringquakeInitialShortest<600/);
  assert.match(html, /if\(ringquakePhoneLike\)document\.documentElement\.classList\.remove\('tabletLandscapeLocked'\)/);
  assert.doesNotMatch(html, /screen\.orientation\.lock\('portrait-primary'\)|lockPhonePortrait/);
  assert.match(html, /function viewportShortestEdge\(\)/);
  assert.match(html, /function setupPhoneOrientation\(\)/);
  assert.match(html, /screen\.orientation\.unlock\(\)/);
  assert.match(html, /setupPhoneOrientation\(\);setupTabletLandscapeLock\(\)/);
  assert.match(html, /navigator\.userAgentData\.mobile===true/);
  assert.match(html, /Android\.\+Mobile/);
  assert.match(html, /function isTabletDevice\(\)/);
  assert.match(html, /return !isPhoneDevice\(\)&&shortest>=600/);
  assert.match(html, /screen\.orientation\.lock\('landscape'\)/);
  assert.match(html, /id="orientationLockButton"/);
  assert.match(html, /setupTabletLandscapeLock\(\)/);
  assert.match(html, /screen\.orientation\.addEventListener\('change',handleOrientationChange\)/);
  assert.match(html, /html\.tabletLandscapeLocked \.app\{[^}]*rotate\(-90deg\)/);
  assert.match(html, /ringquake-tablet-landscape-lock-v2/);
  assert.match(html, /setTabletLandscapeMode\(saved!==\'off\',false\)/);
  assert.match(html, /if\(!tablet\)\{tabletLandscapeLocked=false;document\.documentElement\.classList\.remove\('tabletLandscapeLocked'\)/);
  assert.match(html, /screen\.orientation\.unlock\(\)/);
  assert.match(html, /브라우저 잠금 대신 사이트 보조 고정을 적용했습니다/);
  assert.match(html, /function handleViewportChange\(\)/);
  assert.match(html, /function rotatedMapGestureNeeded\(\)/);
  assert.match(html, /map\.panBy\(\[dy,-dx\],\{animate:false\}\)/);
  assert.match(html, /map\.dragging\.disable\(\)/);
  assert.match(html, /map\.touchZoom\.disable\(\)/);
  assert.match(html, /setupRotatedMapGestures\(\)/);
  assert.match(html, /pointermove',rotatedMapPointerMove,\{passive:false\}/);
  assert.doesNotMatch(html, /setTimeout\(function\(\)\{map\.fitWorld\(\{padding:\[8,8\]\}\);syncLabels\(\)\},0\)/);
});

test("keeps desktop cards full-height and lets users drag the entire right panel", () => {
  assert.match(html, /class="side" aria-label="선택 레이어 설정과 목록"/);
  assert.match(html, /\.side>\.statusDeck,\.side>\.card\{flex:0 0 auto\}/);
  assert.match(html, /@media\(min-width:901px\) and \(min-height:600px\) and \(pointer:fine\)/);
  assert.match(html, /\.side\.sideDragReady\{cursor:grab;scrollbar-gutter:stable\}/);
  assert.match(html, /\.side\.sideDragging,\.side\.sideDragging \*\{cursor:grabbing!important/);
  assert.match(html, /function setupDesktopSideDrag\(\)/);
  assert.match(html, /event\.pointerType!==\'mouse\'/);
  assert.match(html, /a,button,input,select,textarea,label,summary,\[role="button"\],\[role="link"\].*\[tabindex\]:not\(\[tabindex="-1"\]\),\.event\[data-id\]/);
  assert.doesNotMatch(html, /function startsOnText\(target\)/);
  assert.match(html, /if\(target&&target\.closest\(interactive\)\)return/);
  assert.match(html, /side\.setPointerCapture\(event\.pointerId\)/);
  assert.match(html, /side\.scrollTop=startScrollTop-dy/);
  assert.doesNotMatch(html, /removeAllRanges\(\)/);
  assert.match(html, /setupDesktopSideDrag\(\);setupControls\(\)/);
});

test("shows date, coordinate-centered Windy webcams, damage news, and videos for every earthquake marker", () => {
  assert.match(html, /📅 발생 날짜·시간/);
  assert.match(html, /CCTV·근처 웹캠 확인/);
  assert.match(html, /📰 사고·피해 뉴스/);
  assert.match(html, /▶ 관련 영상/);
  assert.match(html, /https:\/\/www\.windy\.com\/webcams\?/);
  assert.match(html, /windyZoom=isKma\?10:8/);
  assert.match(html, /p:cams/);
  assert.doesNotMatch(html, /live CCTV/);
  assert.doesNotMatch(html, /www\.windy\.com\/-Webcams/);
  assert.doesNotMatch(html, /cameraMini/);
  assert.match(html, /function kmaPopupHtml\(e\).*eventQualityHtml\(e\).*mediaLinksHtml\(e\)/);
  assert.match(html, /className:'outlook-match'.*eventQualityHtml\(m\).*mediaLinksHtml\(m\)/);
  assert.match(html, /function popupHtml\(e\).*eventQualityHtml\(e\).*mediaLinksHtml\(e\)/);
  assert.match(html, /Math\.abs\(lat\)\.toFixed\(2\)/);
  assert.match(html, /쓰나미 정보 링크 대상\(발생·경보 의미 아님\)/);
});

test("keeps an opened earthquake popup through background marker refreshes", () => {
  assert.match(html, /activeEarthquakeId=null,earthquakeRenderInProgress=false/);
  assert.match(html, /closePopupOnClick:false/);
  assert.match(html, /bindPopup\(function\(\)\{return earthquakePopupContent\(marker\)\},\{closeOnClick:false,quakeId:e\.id\}\)/);
  assert.match(html, /bindPopup\(kmaPopupHtml\(e\),\{closeOnClick:false,quakeId:e\.id\}\)/);
  assert.match(html, /function openEarthquakePopupById\(id\)/);
  assert.match(html, /event&&event\.popup,quakeId=popup&&popup\.options&&popup\.options\.quakeId/);
  assert.match(html, /leaflet-popup-close-button/);
  assert.match(html, /addEventListener\('click',function\(\)\{if\(activeEarthquakeId===quakeId\)activeEarthquakeId=null\},true\)/);
  assert.match(html, /if\(quakeId&&!earthquakeRenderInProgress&&activeEarthquakeId===quakeId\)activeEarthquakeId=null/);
  assert.doesNotMatch(html, /map\.on\('popupclose'.*setTimeout/);
  assert.match(html, /function ensureKmaLayer\(\).*removeOutsideVisibleBounds:false/);
  assert.doesNotMatch(html, /marker\.on\('popupclose'/);
  assert.match(html, /var reopenId=activeEarthquakeId;earthquakeRenderInProgress=true/);
  assert.match(html, /if\(activeEarthquakeId===reopenId\)openEarthquakePopupById\(reopenId\)/);
});

test("highlights and focuses newly reported earthquakes in a calmer map UI", () => {
  assert.match(html, /id="latestQuakeButton"/);
  assert.match(html, /function isFresh\(e\).*6\*HOUR/);
  assert.match(html, /class="newTag">NEW/);
  assert.match(html, /function focusLatestQuake\(\)/);
  assert.match(html, /class="layerMenu"/);
  assert.match(html, /<details class="legend">/);
  assert.match(html, /☰ 지도 설정/);
});

test("keeps the portrait-mobile map settings below search with its own scroll area", () => {
  assert.match(html, /@media\(max-width:900px\) and \(orientation:portrait\)/);
  assert.match(html, /\.mapActions \.mapTools\{top:calc\(100% \+ 60px\)/);
  assert.match(html, /width:calc\(100vw - 16px\)/);
  assert.match(html, /max-height:min\(42svh,310px,calc\(100svh - 160px\)\)/);
  assert.match(html, /overscroll-behavior:contain;-webkit-overflow-scrolling:touch/);
});

test("keeps narrow portrait phones readable without overlapping controls", () => {
  assert.match(html, /@media\(max-width:600px\) and \(orientation:portrait\)/);
  assert.match(html, /height:clamp\(470px,64svh,590px\)/);
  assert.match(html, /\.leaflet-popup-content-wrapper\{width:calc\(100vw - 24px\);max-width:calc\(100vw - 24px\);border-radius:16px\}/);
  assert.match(html, /\.leaflet-popup-content\{width:calc\(100vw - 52px\)!important;min-width:calc\(100vw - 52px\);max-width:calc\(100vw - 52px\);max-height:min\(44svh,370px\)/);
  assert.match(html, /\.leaflet-popup-content \.popupPlace\{word-break:keep-all;overflow-wrap:break-word\}/);
  assert.match(html, /\.leaflet-popup-close-button\{width:40px!important;height:40px!important/);
  assert.match(html, /\.placeWeatherGrid\{grid-template-columns:1fr 1fr/);
  assert.match(html, /\.reportPanel,\.helpPanel\{width:100%;max-height:90dvh/);
  assert.match(html, /layerMenu\.addEventListener\('toggle'/);
  assert.match(html, /if\(layerMenu\.open\)closePlaceSearch\(\)/);
});

test("starts with six-hour earthquakes at a continent-scale current-location view", () => {
  assert.match(html, /data-days="0\.25" class="active">6시간/);
  assert.match(html, /periodDays=\.25,periodSteps=6,stepIndex=5/);
  assert.match(html, /function focusInitialLocation\(\)/);
  assert.match(html, /map\.setView\(\[lat,lng\],3,\{animate:false\}\)/);
  assert.match(html, /setPeriod\(periodDays\)/);
});

test("offers a fire-ring layer and fine-grained map zoom", () => {
  assert.match(html, /id="fireRingMapToggle"/);
  assert.match(html, /function createFireRingLayer\(\)/);
  assert.match(html, /환태평양 조산대 · 불의 고리/);
  assert.match(html, /zoomSnap:\.25,zoomDelta:\.25,wheelPxPerZoomLevel:120/);
  assert.match(html, /rotatedGestureZoomProgress>0\?\.25:-\.25/);
});

test("searches named places and moves the map to a selected result", () => {
  assert.match(html, /id="placeSearch" class="placeSearch" role="search"/);
  assert.match(html, /placeholder="지역명·날씨 검색 · 예: 파리"/);
  assert.match(html, /function searchPlace\(\)/);
  assert.match(html, /function focusPlaceSearchResult\(item\)/);
  assert.match(html, /\/api\/geocode\?q=/);
  assert.match(source, /nominatim\.openstreetmap\.org\/search/);
  assert.match(source, /now-lastGeocodeRequestAt < 1000/);
  assert.match(source, /cacheTtl:604800,cacheEverything:true/);
  assert.match(html, /OpenStreetMap 기여자/);
});

test("shows validated current weather when a named place is selected", () => {
  const weather = normalizeOpenMeteoWeather({
    latitude: 48.8566,
    longitude: 2.3522,
    timezone: "Europe/Paris",
    timezone_abbreviation: "CEST",
    current: {
      time: "2026-08-28T14:15",
      interval: 900,
      temperature_2m: 23.4,
      relative_humidity_2m: 61,
      apparent_temperature: 24.1,
      precipitation: 0.3,
      rain: 0.3,
      snowfall: 0,
      weather_code: 61,
      wind_speed_10m: 12.6,
      is_day: 1,
    },
  });
  assert.ok(weather);
  assert.equal(weather.label, "약한 비");
  assert.equal(weather.temperature, 23.4);
  assert.equal(weather.rain, 0.3);
  assert.equal(weather.snowfall, 0);
  assert.deepEqual(weatherCodeDetails(75), { code: 75, label: "강한 눈", icon: "❄️" });
  assert.equal(normalizeOpenMeteoWeather({ latitude: 95, longitude: 2, current: { temperature_2m: 20 } }), null);
  assert.match(html, /지역명·날씨 검색 · 예: 파리/);
  assert.match(html, /function loadPlaceWeather\(item,weatherId\)/);
  assert.match(html, /function openMeteoBrowserUrl\(item\)/);
  assert.match(html, /normalizeBrowserWeather\(await fetchJson\(openMeteoBrowserUrl\(item\),7000\)\)/);
  assert.match(html, /\/api\/weather\?lat=/);
  assert.match(html, /현재 추정/);
  assert.match(source, /api\.open-meteo\.com\/v1\/forecast/);
  assert.match(source, /await fetch\(endpoint,\{headers:\{accept:"application\/json"\}\}\)/);
});

test("labels major and regional tectonic plates with touch-friendly information", () => {
  assert.match(html, /id="plateMapToggle" class="active"/);
  assert.match(html, /var PLATES=\[/);
  assert.match(html, /태평양판/);
  assert.match(html, /필리핀해판/);
  assert.match(html, /아무르 소판/);
  assert.match(html, /function platePopupHtml\(p\)/);
  assert.match(html, /맞닿는 주요 판/);
  assert.match(html, /대표 경계 활동/);
  assert.match(html, /map\.getZoom\(\)>=3/);
  assert.match(html, /ringquake-plate-labels/);
  assert.match(html, /USGS 판 구조 지도·설명/);
  assert.match(html, /판 경계는 폭이 있는 변형대/);
});

test("opens an information guide and preserves recent outlook hits", () => {
  assert.match(html, /id="mapHelpButton"/);
  assert.match(html, /id="mapHelpModal" role="dialog"/);
  assert.match(html, /지도 보는 방법/);
  assert.match(html, /관찰권은 지진이 앞으로 발생할 장소를 확정하는 예측이 아닙니다/);
  assert.match(html, /자료 형식·최신성 자동 점검/);
  assert.match(html, /USGS 검토 완료/);
  assert.match(html, /USGS 자동 관측/);
  assert.match(html, /독립성 가정 참고구간/);
  assert.match(html, /id="hitHistoryList"/);
  assert.match(html, /✓ 최근 관찰조건 일치/);
  assert.match(html, /function focusOutlookHit\(id\)/);
  assert.match(html, /outlookData\.recentHits/);
  assert.match(source, /function recentGlobalHits\(issues, limit = 6\)/);
  assert.match(source, /recentHits:recentGlobalHits\(modelIssues\)/);
});

test("loads the first map quickly and keeps source completeness claims bounded", () => {
  assert.match(html, /loadEventRange\(7,true\)/);
  assert.doesNotMatch(html, /monthTask/);
  assert.match(html, /Date\.now\(\)-savedAt>30\*60000/);
  assert.match(source, /for \(let index=0; index<entries\.length; index\+=6\)/);
  assert.match(source, /earthquake-static-v7/);
  assert.match(source, /url\.pathname\.startsWith\("\/api\/"\)/);
  assert.match(source, /quake-icon\.svg/);
  assert.doesNotMatch(source, /APP_ICON_BYTES/);
  assert.match(source, /maxFeatures=5000/);
  assert.match(source, /completeDataset:true/);
  assert.match(source, /validationComplete:true/);
  assert.doesNotMatch(source, /complete:true/);
});

test("prevents map overlays from covering popups and offers home-screen install", () => {
  assert.match(html, /map\.on\('popupopen'.*classList\.add\('popupOpen'\)/);
  assert.match(html, /map\.on\('popupclose'.*classList\.remove\('popupOpen'\)/);
  assert.match(html, /\.mapCanvas\.popupOpen \.mapActions/);
  assert.match(html, /\.mapCanvas\.popupOpen \.leaflet-control-zoom\{opacity:0;visibility:hidden;pointer-events:none\}/);
  assert.match(html, /id="installAppButton"/);
  assert.match(html, /beforeinstallprompt/);
  assert.match(html, /function installToHome\(\)/);
  assert.match(html, /홈 화면에 바로 추가/);
});

test("adds private on-device location and official JMA typhoon forecast controls", () => {
  assert.match(html, /id="myLocationButton" class="myLocationFloat"/);
  assert.match(html, /\.myLocationFloat\{position:absolute;z-index:510;right:12px;bottom:119px;width:42px;height:42px/);
  assert.match(html, /\.myLocationFloat\{right:10px;bottom:40px;width:44px;height:44px/);
  assert.match(html, /<svg viewBox="0 0 24 24" aria-hidden="true"><circle/);
  assert.match(html, /b\.dataset\.state=state/);
  assert.doesNotMatch(html, /b\.textContent='📍/);
  assert.match(html, /navigator\.geolocation\.getCurrentPosition/);
  assert.match(html, /enableHighAccuracy:true/);
  assert.match(html, /기기 오차 반경 약/);
  assert.match(html, /서버로 전송하거나 저장하지 않습니다/);
  assert.doesNotMatch(html, /watchPosition/);
  assert.match(html, /id="typhoonMapToggle"/);
  assert.match(html, /\/api\/typhoons/);
  assert.match(html, /70% 예상 중심 반경/);
  assert.match(html, /function fitTyphoons\(\)/);
  assert.match(html, /if\(typhoonVisible\)fitTyphoons\(\)/);
  assert.match(source, /url\.pathname === "\/api\/typhoons"/);
  assert.match(source, /www\.jma\.go\.jp\/bosai\/typhoon\/data\//);
});

test("adds lazy flood and wildfire layers with source-backed live reports", () => {
  assert.match(html, /id="floodMapToggle"/);
  assert.match(html, /🌊 세계·국내 홍수 보기/);
  assert.match(html, /function floodPopupHtml\(e\)/);
  assert.match(html, /function focusRequestedFlood\(iso3\)/);
  assert.match(html, /e\.iso3==='NPL'/);
  assert.match(html, /\/api\/floods/);
  assert.match(html, /www\.windy\.com\/webcams/);
  assert.match(html, /주변 공개 CCTV/);
  assert.match(html, /실제 침수 경계·수심·현재 물의 위치를 뜻하지 않습니다/);
  assert.doesNotMatch(html, /GDACS 현재 활성 목록에는 네팔 홍수가 없습니다/);
  assert.match(html, /hrfco\.go\.kr\/flood\/fldfctCurrentList\.do/);
  assert.doesNotMatch(html, /loadFloods\(false\).*setTimeout/);
  assert.match(html, /id="wildfireMapToggle"/);
  assert.match(html, /🔥 세계·국내 산불 보기/);
  assert.match(html, /function wildfirePopupHtml\(e\)/);
  assert.match(html, /\/api\/wildfires/);
  assert.match(html, /산림청 실시간 산불발생정보/);
  assert.match(html, /id="disasterReportModal" role="dialog"/);
  assert.match(html, /장소·시간·원인·결과 최신 보고서/);
  assert.match(html, /원인 미확인/);
  assert.match(html, /임의로 추정하지 않습니다/);
  assert.match(html, /자료 한계/);
  assert.match(html, /약 10분마다 확인/);
  assert.match(html, /일부 자료원 연결 지연/);
  assert.match(html, /최신 목록에서 더 이상 확인되지 않습니다/);
  assert.match(html, /data-disaster-kind.*\}\},true\)/);
  assert.match(source, /url\.pathname === "\/api\/floods"/);
  assert.match(source, /url\.pathname === "\/api\/wildfires"/);
  assert.match(source, /geteventlist\/map\?eventtype=FL/);
  assert.match(source, /fetchGlobalGdacsRecent\('FL',45,now\)/);
  assert.match(source, /geteventlist\/map\?eventtype=WF/);
  assert.match(source, /selectPublicFireShowList\.do/);
  assert.match(source, /public-activations-info\/\?category=Flood/);
  assert.ok(source.includes('"&status="+(category==="severeStorms"&&!includeClosed?"open":"all")'));
  assert.match(source, /buildGdacsFloodPayload/);
  assert.match(source, /buildWildfirePayload/);
  assert.match(source, /buildVerifiedRasuwaFloodEvent/);
});

test("validates exactly 100 compound mountain-risk screening sites without inventing causation", () => {
  const payload = buildCompoundRiskPayload(Date.parse("2026-08-31T00:00:00Z"));
  assert.equal(payload.count,100);
  assert.equal(payload.thirdPoleCount,85);
  assert.equal(payload.himalayaDetailedCount,7);
  assert.equal(payload.detailedCount,19);
  assert.equal(new Set(payload.sites.map((site) => site.id)).size,100);
  assert.deepEqual(validateCompoundRiskSites(payload.sites),{valid:true,errors:[],count:100,uniqueCount:100});
  assert.ok(payload.sites.every((site) => Number.isInteger(site.naturalScore) && site.naturalScore >= 0 && site.naturalScore <= 100));
  assert.ok(payload.sites.some((site) => site.developmentScore == null));
  assert.ok(payload.sites.every((site) => site.developmentScore == null || Number.isInteger(site.developmentScore) && site.developmentScore >= 0 && site.developmentScore <= 100));
  assert.ok(payload.sites.every((site) => site.sources.length > 0 && site.sources.every((item) => item.url.startsWith("https://"))));
  assert.match(payload.methodology.natural,/발생확률이 아닙니다/);
  assert.match(payload.methodology.development,/‘미산정’/);
  assert.match(payload.methodology.causation,/인과관계를 분리/);
  assert.match(payload.sites.find((site) => site.id === "case-rasuwa-lhende").currentWarning,/2026-08-26/);
  assert.match(payload.sites.find((site) => site.id === "tp-033").development.causationNote,/인과판정이 아닙니다/);
});

test("adds a separate lazy compound-risk layer with two scores and evidence reports", () => {
  assert.match(html,/id="compoundRiskMapToggle"/);
  assert.match(html,/⚠️ 복합재난 취약지 100곳/);
  assert.match(html,/function loadCompoundRisks\(\)/);
  assert.match(html,/fetchJson\('\/api\/compound-risks',18000\)/);
  assert.match(html,/function compoundRiskReportHtml\(e\)/);
  assert.match(html,/자연재해 위험 선별점수/);
  assert.match(html,/개발사업 피해증폭 가능성/);
  assert.match(html,/근거가 없는 개발 점수는 0이 아니라 미산정/);
  assert.match(html,/function compoundRiskUrls\(site\)/);
  assert.match(html,/function compoundRiskMediaLinksHtml\(site\)/);
  assert.match(html,/site\.detailed\?9:7/);
  assert.match(html,/www\.windy\.com\/webcams\?/);
  assert.match(html,/youtube\.com\/results\?search_query/);
  assert.match(html,/관련 현장·분석 영상/);
  assert.match(html,/실제 재난 현장·실시간 영상·검증된 원인 자료를 보장하지 않습니다/);
  assert.match(html,/disableClusteringAtZoom:7/);
  assert.match(html,/복합 산악재난 취약지 100곳/);
  assert.doesNotMatch(html,/loadCompoundRisks\(\).*setTimeout/);
  assert.match(source,/url\.pathname === "\/api\/compound-risks"/);
  assert.match(source,/buildCompoundRiskPayload\(\)/);
  assert.match(source,/"cache-control":"public, max-age=86400"/);
});

test("adds a NEW ISSUE layer and background alerts for new source-backed disasters", () => {
  const now = Date.parse("2026-09-03T00:00:00Z");
  const volcano = normalizeEonetVolcanoIssue({id:"EONET-1",title:"Example Volcano",closed:null,categories:[{id:"volcanoes"}],geometry:[{type:"Point",date:"2026-09-02T23:00:00Z",coordinates:[140.1,35.2]}],sources:[{id:"GVP",url:"https://volcano.si.edu/"}]},now);
  assert.equal(volcano.type,"volcano");
  assert.equal(volcano.isCurrent,true);
  const payload = buildDisasterIssuePayload({now,volcanoEvents:[{id:"EONET-1",title:"Example Volcano",closed:null,categories:[{id:"volcanoes"}],geometry:[{type:"Point",date:"2026-09-02T23:00:00Z",coordinates:[140.1,35.2]}]}]});
  assert.equal(payload.count,1);
  assert.equal(payload.newCount,1);
  assert.equal(payload.windowMinutes,60);
  const expired = buildDisasterIssuePayload({now,volcanoEvents:[{id:"EONET-OLD",title:"Old Volcano",closed:null,categories:[{id:"volcanoes"}],geometry:[{type:"Point",date:"2026-09-02T22:59:00Z",coordinates:[140.1,35.2]}]}]});
  assert.equal(expired.count,0);
  assert.match(html,/id="issueMapToggle"/);
  assert.match(html,/태풍·화산 활동·홍수·산불 · 새 사건과 단계 상승/);
  assert.match(html,/function loadIssues\(silent\)/);
  assert.match(source,/url\.pathname === "\/api\/issues"/);
  assert.match(source,/volcanoActivity:results\[3\]/);
  assert.match(source,/title:"재난 소식 · "\+issue\.typeLabel/);
  assert.match(source,/issues:prefs\.issues !== false/);
  assert.match(html,/NEW ISSUE · 1시간 이내/);
  assert.match(html,/function issueMediaLinksHtml\(issue\)/);
  assert.match(html,/CCTV·근처 웹캠 확인/);
  assert.match(html,/📰 재난 상황 뉴스/);
  assert.match(html,/▶ 관련 현장 영상/);
});

test("embedded client scripts remain valid JavaScript", () => {
  const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), (match) => match[1]);
  assert.ok(scripts.length >= 1);
  for (const script of scripts) assert.doesNotThrow(() => new Function(script.replace('${createPlaceNamesKo.toString()}', () => createPlaceNamesKo.toString()).replaceAll('${JSON.stringify(COUNTRY_NAMES_KO)}', () => JSON.stringify(COUNTRY_NAMES_KO)).replace('${mountNotificationDialog.toString()}', () => mountNotificationDialog.toString()).replace('${mountMapWorkspace.toString()}', () => mountMapWorkspace.toString())));
});
