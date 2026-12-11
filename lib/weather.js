const WEATHER_CODES = {
  0: ["맑음", "☀️"],
  1: ["대체로 맑음", "🌤️"],
  2: ["부분적으로 흐림", "⛅"],
  3: ["흐림", "☁️"],
  45: ["안개", "🌫️"],
  48: ["서리 안개", "🌫️"],
  51: ["약한 이슬비", "🌦️"],
  53: ["이슬비", "🌦️"],
  55: ["강한 이슬비", "🌧️"],
  56: ["약한 어는 이슬비", "🌧️"],
  57: ["강한 어는 이슬비", "🌧️"],
  61: ["약한 비", "🌦️"],
  63: ["비", "🌧️"],
  65: ["강한 비", "🌧️"],
  66: ["약한 어는 비", "🌧️"],
  67: ["강한 어는 비", "🌧️"],
  71: ["약한 눈", "🌨️"],
  73: ["눈", "🌨️"],
  75: ["강한 눈", "❄️"],
  77: ["싸락눈", "🌨️"],
  80: ["약한 소나기", "🌦️"],
  81: ["소나기", "🌧️"],
  82: ["강한 소나기", "⛈️"],
  85: ["약한 눈 소나기", "🌨️"],
  86: ["강한 눈 소나기", "❄️"],
  95: ["뇌우", "⛈️"],
  96: ["약한 우박을 동반한 뇌우", "⛈️"],
  99: ["강한 우박을 동반한 뇌우", "⛈️"],
};

function finite(value) {
  if (value == null || value === "" || typeof value === "boolean") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function rounded(value, digits = 1) {
  const number = finite(value);
  return number === null ? null : Number(number.toFixed(digits));
}

export function weatherCodeDetails(code) {
  const numeric = finite(code);
  const match = (numeric === null ? null : WEATHER_CODES[numeric]) || ["날씨 정보", "🌡️"];
  return { code: Number.isInteger(numeric) ? numeric : null, label: match[0], icon: match[1] };
}

export function normalizeOpenMeteoWeather(payload) {
  const current = payload && payload.current;
  const latitude = finite(payload && payload.latitude);
  const longitude = finite(payload && payload.longitude);
  if (!current || latitude === null || longitude === null || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  const temperature = rounded(current.temperature_2m);
  if (temperature === null || temperature < -100 || temperature > 70) return null;
  const condition = weatherCodeDetails(current.weather_code);
  const humidity = rounded(current.relative_humidity_2m, 0);
  return {
    latitude,
    longitude,
    timezone: String(payload.timezone || "GMT").slice(0, 80),
    timezoneAbbreviation: String(payload.timezone_abbreviation || "").slice(0, 16),
    observedAt: String(current.time || "").slice(0, 40),
    intervalSeconds: finite(current.interval),
    temperature,
    apparentTemperature: rounded(current.apparent_temperature),
    humidity: humidity !== null && humidity >= 0 && humidity <= 100 ? humidity : null,
    precipitation: rounded(current.precipitation) == null ? null : Math.max(0, rounded(current.precipitation)),
    rain: rounded(current.rain) == null ? null : Math.max(0, rounded(current.rain)),
    snowfall: rounded(current.snowfall) == null ? null : Math.max(0, rounded(current.snowfall)),
    windSpeed: rounded(current.wind_speed_10m) == null ? null : Math.max(0, rounded(current.wind_speed_10m)),
    isDay: Number(current.is_day) === 1,
    ...condition,
  };
}
