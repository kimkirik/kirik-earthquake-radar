// Cloudflare D1 HTTP Bridge adapter implementing the D1 prepare/bind/all/first/run/batch interface.
export function createPushDbBridge(baseUrl = process.env.PUSH_DB_URL, secret = process.env.PUSH_DB_SECRET) {
  if (!baseUrl || !secret) return null;
  const endpoint = baseUrl.replace(/\/+$/, "");

  async function callBridge(path, body) {
    const res = await fetch(`${endpoint}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-bridge-secret": secret,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.ok === false) {
      throw new Error(data?.error || `Push DB bridge HTTP ${res.status}`);
    }
    return data;
  }

  function makeStatement(sql, params = []) {
    return {
      _sql: sql,
      _params: params,
      bind(...values) {
        return makeStatement(sql, values);
      },
      async all() {
        const data = await callBridge("/db/query", { sql, params, mode: "all" });
        return { results: data.results || [], meta: data.meta || {}, success: true };
      },
      async first(colName) {
        const data = await callBridge("/db/query", { sql, params, mode: "first" });
        const row = data.row ?? null;
        if (!row) return null;
        return colName ? row[colName] : row;
      },
      async run() {
        const data = await callBridge("/db/query", { sql, params, mode: "run" });
        return { meta: data.meta || {}, success: data.success !== false };
      },
    };
  }

  return {
    prepare(sql) {
      return makeStatement(sql, []);
    },
    async batch(statements) {
      const serialized = (statements || []).map((s) => ({
        sql: s._sql,
        params: s._params || [],
      }));
      if (!serialized.length) return [];
      const data = await callBridge("/db/batch", { statements: serialized });
      return data.results || [];
    },
  };
}
