const MAX_TEXT_LENGTH = 120;

function finite(value) {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function safeText(value) {
  if (value == null) return "";
  return String(value).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, MAX_TEXT_LENGTH);
}

function safeTime(value) {
  const time = Date.parse(value || "");
  return Number.isFinite(time) ? time : null;
}

function safeCoordinate(value) {
  if (!Array.isArray(value) || value.length < 2) return null;
  const lat = finite(value[0]);
  const lng = finite(value[1]);
  if (lat == null || lng == null || lat < -90 || lat > 90 || lng < -360 || lng > 360) return null;
  return [lat, lng >= -180 && lng <= 180 ? lng : ((lng + 180) % 360 + 360) % 360 - 180];
}

function safeTrack(values) {
  const output = [];
  for (const value of Array.isArray(values) ? values : []) {
    const coordinate = safeCoordinate(value);
    if (!coordinate) continue;
    const prior = output[output.length - 1];
    if (!prior || prior[0] !== coordinate[0] || prior[1] !== coordinate[1]) output.push(coordinate);
  }
  return output.slice(-500);
}

function numberOrNull(value, minimum, maximum) {
  const number = finite(value);
  return number != null && number >= minimum && number <= maximum ? number : null;
}

export function safeJmaCycloneId(value) {
  const id = safeText(value);
  return /^TC\d{4}$/.test(id) ? id : null;
}

export function normalizeJmaTyphoon(target, forecastPayload, specificationPayload) {
  const id = safeJmaCycloneId(target && target.tropicalCyclone);
  if (!id) return null;
  const forecast = Array.isArray(forecastPayload) ? forecastPayload : [];
  const specifications = Array.isArray(specificationPayload) ? specificationPayload : [];
  const forecastTitle = forecast.find((row) => row && row.part === "title") || {};
  const specificationTitle = specifications.find((row) => row && row.part === "title") || {};
  const title = Object.keys(specificationTitle).length ? specificationTitle : forecastTitle;
  const forecastByHour = new Map();
  for (const row of forecast) {
    const hour = finite(row && row.advancedHours);
    if (hour != null) forecastByHour.set(hour, row);
  }
  const specificationRows = specifications.filter((row) => row && finite(row.advancedHours) != null);
  const fallbackRows = forecast.filter((row) => row && finite(row.advancedHours) != null);
  const rows = specificationRows.length ? specificationRows : fallbackRows;
  const points = [];
  for (const row of rows) {
    const advancedHours = finite(row.advancedHours);
    const matchingForecast = forecastByHour.get(advancedHours) || {};
    const coordinate = safeCoordinate((row.position && row.position.deg) || row.center || matchingForecast.center);
    const validAt = safeTime(row.validtime && (row.validtime.UTC || row.validtime.JST) || matchingForecast.validtime && (matchingForecast.validtime.UTC || matchingForecast.validtime.JST));
    if (!coordinate || validAt == null) continue;
    const rawProbabilityRadiusKm = row.probabilityCircleRadius && row.probabilityCircleRadius.km != null
      ? row.probabilityCircleRadius.km
      : matchingForecast.probabilityCircle && finite(matchingForecast.probabilityCircle.radius) != null
        ? Number(matchingForecast.probabilityCircle.radius) / 1000
        : null;
    const galeRadiusKm = matchingForecast.galeWarningArea && finite(matchingForecast.galeWarningArea.radius) != null
      ? Number(matchingForecast.galeWarningArea.radius) / 1000
      : null;
    points.push({
      kind: advancedHours === 0 ? "current" : "forecast",
      advancedHours,
      validAt,
      lat: coordinate[0],
      lng: coordinate[1],
      category: safeText(row.category && (row.category.en || row.category.jp) || target.category),
      intensity: safeText(row.intensity),
      location: safeText(row.location),
      course: safeText(row.course),
      speedKmh: numberOrNull(row.speed && row.speed["km/h"], 0, 400),
      pressureHpa: numberOrNull(row.pressure, 800, 1100),
      maxWindMs: numberOrNull(row.maximumWind && row.maximumWind.sustained && row.maximumWind.sustained["m/s"], 0, 150),
      gustMs: numberOrNull(row.maximumWind && row.maximumWind.gust && row.maximumWind.gust["m/s"], 0, 200),
      probabilityRadiusKm: numberOrNull(rawProbabilityRadiusKm, 0, 3000),
      galeRadiusKm: numberOrNull(galeRadiusKm, 0, 3000)
    });
  }
  points.sort((a, b) => a.advancedHours - b.advancedHours);
  if (!points.length) return null;
  const analysis = forecastByHour.get(0) || {};
  const preTyphoonTrack = safeTrack(analysis.track && analysis.track.preTyphoon);
  const typhoonTrack = safeTrack(analysis.track && analysis.track.typhoon);
  const observedTrack = safeTrack(preTyphoonTrack.concat(typhoonTrack));
  return {
    id,
    number: safeText(title.typhoonNumber || target.typhoonNumber),
    name: safeText(title.name && (title.name.en || title.name.jp)),
    japaneseName: safeText(title.name && title.name.jp),
    category: safeText(title.category && (title.category.en || title.category.jp) || target.category),
    issueAt: safeTime(title.issue && (title.issue.UTC || title.issue.JST) || target.issue),
    observedTrack,
    points
  };
}

export function buildJmaTyphoonPayload(targets, detailSets, generated = Date.now()) {
  const list = Array.isArray(targets) ? targets.slice(0, 8) : [];
  const typhoons = [];
  let rejected = 0;
  for (let index = 0; index < list.length; index += 1) {
    const detail = Array.isArray(detailSets) && detailSets[index] || {};
    const typhoon = normalizeJmaTyphoon(list[index], detail.forecast, detail.specifications);
    if (typhoon) typhoons.push(typhoon);
    else rejected += 1;
  }
  return {
    generated,
    source: "Japan Meteorological Agency",
    sourceLabel: "일본 기상청 웹 공개 태풍 정보",
    sourceUrl: "https://www.jma.go.jp/bosai/typhoon/",
    activeCount: typhoons.length,
    quality: {received:list.length, accepted:typhoons.length, rejected},
    typhoons
  };
}
