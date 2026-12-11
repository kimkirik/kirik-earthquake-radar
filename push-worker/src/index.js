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

async function triggerDispatch(env) {
  const url = env.DISPATCH_URL;
  if (!url || !env.PUSH_DISPATCH_SECRET) {
    console.error("Missing DISPATCH_URL or PUSH_DISPATCH_SECRET");
    return { ok: false, error: "Not configured" };
  }
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "x-dispatch-secret": env.PUSH_DISPATCH_SECRET,
      "content-type": "application/json",
      "user-agent": "Earthquake-Radar-Cron/1.0",
    },
    body: JSON.stringify({ source: "cloudflare-cron", ts: Date.now() }),
    signal: AbortSignal.timeout(25000),
  });
  const text = await res.text();
  console.log("dispatch_result", res.status, text.slice(0, 300));
  return { ok: res.ok, status: res.status, body: text.slice(0, 500) };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return json({ ok: true, service: "earthquake-radar-push-bridge" });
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
    ctx.waitUntil(triggerDispatch(env));
  },
};
