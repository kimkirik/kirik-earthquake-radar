const USGS_HOUR_FEED = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson";
const JMA_LIST_FEED = "https://www.jma.go.jp/bosai/quake/data/list.json";

const feedValidators = {
  usgs: { lastModified: "", etag: "" },
  jma: { lastModified: "", etag: "" },
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function authorized(request, env) {
  const secret = env.PUSH_DB_SECRET;
  const given = request.headers.get("x-bridge-secret") || "";
  return Boolean(secret && given && secret === given);
}

async function fetchFeedConditional(url, key, fetchImpl = fetch) {
  const headers = { "user-agent": "Earthquake-Radar-Worker/2.0", accept: "application/json" };
  const val = feedValidators[key];
  if (val?.lastModified) headers["if-modified-since"] = val.lastModified;
  if (val?.etag) headers["if-none-match"] = val.etag;
  const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(4500) });
  if (res.status === 304) return { modified: false, data: null };
  if (!res.ok) throw new Error(`Feed ${key} HTTP ${res.status}`);
  if (val) {
    val.lastModified = res.headers.get("last-modified") || val.lastModified;
    val.etag = res.headers.get("etag") || val.etag;
  }
  return { modified: true, data: await res.json() };
}

function extractUsgsCandidates(data, minMag, sinceMs) {
  const features = Array.isArray(data?.features) ? data.features : [];
  const out = [];
  for (const f of features) {
    const p = f?.properties || {};
    const mag = Number(p.mag);
    const time = Number(p.time);
    if (!f?.id || !Number.isFinite(mag) || mag < minMag || !Number.isFinite(time) || time < sinceMs) continue;
    out.push({ id: String(f.id), mag, time, title: String(p.place || p.title || "Earthquake") });
  }
  return out;
}

function extractJmaCandidates(data, minMag, sinceMs) {
  const rows = Array.isArray(data) ? data : [];
  const out = [];
  for (const r of rows) {
    const mag = Number(r?.mag);
    const time = Date.parse(r?.at || r?.rdt || "");
    if (!r?.eid || !Number.isFinite(mag) || mag < minMag || !Number.isFinite(time) || time < sinceMs) continue;
    out.push({ id: `jma:${r.eid}`, mag, time, title: String(r.en_anm || r.anm || "Japan Earthquake") });
  }
  return out;
}

async function triggerDispatch(env, fetchImpl = fetch) {
  const url = env.DISPATCH_URL;
  if (!url || !env.PUSH_DISPATCH_SECRET) {
    console.error("Missing DISPATCH_URL or PUSH_DISPATCH_SECRET");
    return { ok: false, error: "Not configured" };
  }
  const res = await fetchImpl(url, {
    method: "POST",
    headers: {
      "x-dispatch-secret": env.PUSH_DISPATCH_SECRET,
      "content-type": "application/json",
      "user-agent": "Earthquake-Radar-Cron/2.0",
    },
    body: JSON.stringify({ source: "cloudflare-feed-poll", ts: Date.now() }),
    signal: AbortSignal.timeout(25000),
  });
  const text = await res.text();
  console.log("dispatch_result", res.status, text.slice(0, 300));
  return { ok: res.ok, status: res.status, body: text.slice(0, 500) };
}

const OUTLOOK_WARM_INTERVAL_MS = 30 * 60 * 1000;
let lastOutlookWarmAt = 0;

export async function warmOutlookCache(env, { fetchImpl = fetch, now = Date.now(), force = false } = {}) {
  const minute = new Date(now).getUTCMinutes();
  if (!force && lastOutlookWarmAt > 0 && now - lastOutlookWarmAt < OUTLOOK_WARM_INTERVAL_MS) {
    return { skipped: true, reason: "within_30m_window" };
  }
  if (!force && lastOutlookWarmAt === 0 && minute % 30 !== 0) {
    return { skipped: true, reason: "waiting_for_30m_slot" };
  }
  const cycle = Math.floor(now / (7 * 86400000));
  const origin = env.DISPATCH_URL ? new URL(env.DISPATCH_URL).origin : "";
  const baseUrl = env.OUTLOOK_URL || (origin ? origin + "/api/outlook?cycle=" + cycle : "");
  if (!baseUrl) return { skipped: true, reason: "no_outlook_url" };
  lastOutlookWarmAt = now;
  try {
    const [res] = await Promise.all([
      fetchImpl(baseUrl, {
        headers: { "user-agent": "Earthquake-Radar-Outlook-Warm/1.0", accept: "application/json" },
        signal: AbortSignal.timeout(25000),
      }),
      origin
        ? fetchImpl(origin + "/api/kma-summary", {
            headers: { "user-agent": "Earthquake-Radar-Kma-Warm/1.0", accept: "application/json" },
            signal: AbortSignal.timeout(10000),
          }).catch(() => null)
        : Promise.resolve(null),
    ]);
    return { warmed: res.ok, status: res.status, cache: res.headers.get("x-vercel-cache") || "" };
  } catch (err) {
    return { warmed: false, error: err?.message || "warm_failed" };
  }
}

export async function checkAndDispatch(env, { fetchImpl = fetch, testEvents = null, now = Date.now() } = {}) {
  const minMag = Number(env.MIN_ALERT_MAG || 3.5);
  const sinceMs = now - 2 * 60 * 60 * 1000;
  let candidates = [];
  let notModifiedCount = 0;

  if (Array.isArray(testEvents)) {
    candidates = testEvents.filter((e) => e && e.id && Number(e.mag) >= minMag);
  } else {
    const [usgsRes, jmaRes] = await Promise.allSettled([
      fetchFeedConditional(USGS_HOUR_FEED, "usgs", fetchImpl),
      fetchFeedConditional(JMA_LIST_FEED, "jma", fetchImpl),
    ]);
    if (usgsRes.status === "fulfilled") {
      if (!usgsRes.value.modified) notModifiedCount++;
      else candidates.push(...extractUsgsCandidates(usgsRes.value.data, minMag, sinceMs));
    }
    if (jmaRes.status === "fulfilled") {
      if (!jmaRes.value.modified) notModifiedCount++;
      else candidates.push(...extractJmaCandidates(jmaRes.value.data, minMag, sinceMs));
    }
  }

  if (!candidates.length) {
    return { ok: true, checked: true, notModifiedCount, newEvents: 0, dispatched: false, vercelCalls: 0 };
  }

  const seenSet = new Set();
  if (env.DB) {
    const placeholders = candidates.map(() => "?").join(",");
    const seenRows = await env.DB.prepare(
      `SELECT event_id FROM push_events WHERE event_id IN (${placeholders})`
    ).bind(...candidates.map((c) => c.id)).all();
    for (const row of seenRows.results || []) seenSet.add(row.event_id);
  }

  const unseen = candidates.filter((c) => !seenSet.has(c.id));
  if (!unseen.length) {
    return { ok: true, checked: true, newEvents: 0, alreadyAlerted: candidates.length, dispatched: false, vercelCalls: 0 };
  }

  let subscribers = 0;
  if (env.DB) {
    const subRow = await env.DB.prepare("SELECT COUNT(*) AS cnt FROM push_subscriptions").first();
    subscribers = Number(subRow?.cnt || 0);
    const stmts = unseen.map((e) =>
      env.DB.prepare("INSERT OR IGNORE INTO push_events (event_id, event_time) VALUES (?, ?)").bind(e.id, e.time || now)
    );
    if (stmts.length) await env.DB.batch(stmts);
  }

  if (subscribers === 0) {
    console.log("worker_poll_skip_no_subscribers", unseen.length);
    return { ok: true, checked: true, newEvents: unseen.length, subscribers: 0, skipped: "no_subscribers", dispatched: false, vercelCalls: 0 };
  }

  const dispatchResult = await triggerDispatch(env, fetchImpl);
  return { ok: true, checked: true, newEvents: unseen.length, subscribers, dispatched: true, vercelCalls: 1, dispatchResult };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return json({ ok: true, service: "earthquake-radar-push-bridge", mode: "feed-poll-1m" });
    }
    if (!authorized(request, env)) {
      return json({ error: "Forbidden" }, 403);
    }
    if (request.method === "POST" && url.pathname === "/db/query") {
      try {
        const { sql, params = [], mode = "all" } = await request.json();
        const stmt = env.DB.prepare(sql).bind(...params);
        if (mode === "first") {
          const row = await stmt.first();
          return json({ ok: true, row: row ?? null });
        }
        if (mode === "run") {
          const res = await stmt.run();
          return json({ ok: true, meta: res.meta || {}, success: res.success !== false });
        }
        const res = await stmt.all();
        return json({ ok: true, results: res.results || [], meta: res.meta || {} });
      } catch (err) {
        return json({ ok: false, error: err?.message || "DB query error" }, 500);
      }
    }
    if (request.method === "POST" && url.pathname === "/db/batch") {
      try {
        const { statements = [] } = await request.json();
        if (!statements.length) return json({ ok: true, results: [] });
        const prepared = statements.map((s) => env.DB.prepare(s.sql).bind(...(s.params || [])));
        const results = await env.DB.batch(prepared);
        return json({
          ok: true,
          results: results.map((r) => ({ results: r.results || [], meta: r.meta || {}, success: r.success !== false })),
        });
      } catch (err) {
        return json({ ok: false, error: err?.message || "DB batch error" }, 500);
      }
    }
    if (request.method === "POST" && url.pathname === "/trigger-dispatch") {
      const result = await triggerDispatch(env);
      return json(result, result.ok ? 200 : 502);
    }
    return json({ error: "Not found" }, 404);
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(Promise.allSettled([checkAndDispatch(env), warmOutlookCache(env)]));
  },
};
