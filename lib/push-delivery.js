// Durable per-device outbox. Provider acceptance is not proof of device delivery.
export async function enqueueAlert(db, eventId, eventTime, recipients, payload, now = Date.now(), stateStatements = []) {
  const statements = recipients.map(row => db.prepare(`INSERT OR IGNORE INTO push_deliveries
    (event_id, endpoint, payload, status, attempts, next_attempt_at, expires_at)
    SELECT ?, ?, ?, 'pending', 0, ?, ?
    WHERE NOT EXISTS (SELECT 1 FROM push_events WHERE event_id = ?)`)
    .bind(eventId, row.endpoint, JSON.stringify(payload), now, now + 3600000, eventId));
  // D1 batch is atomic: an event is sealed only with all its intended recipients.
  statements.push(db.prepare('INSERT OR IGNORE INTO push_events (event_id, event_time) VALUES (?, ?)').bind(eventId, eventTime));
  statements.push(...stateStatements);
  await db.batch(statements);
}

export async function drainAlerts(db, send, now = Date.now()) {
  const result = await db.prepare(`SELECT d.*, s.p256dh, s.auth FROM push_deliveries d
    JOIN push_subscriptions s ON s.endpoint = d.endpoint
    WHERE d.expires_at > ? AND ((d.status = 'pending' AND d.next_attempt_at <= ?)
      OR (d.status = 'sending' AND d.lease_until <= ?))
    ORDER BY d.next_attempt_at, d.event_id LIMIT 100`).bind(now, now, now).all();
  const rows = result.results || [];
  const summary = {accepted:0, retrying:0, expiredSubscriptions:0, permanentFailures:0};
  let cursor = 0;
  async function consume() {
    while (cursor < rows.length) {
      const row = rows[cursor++], claimId = crypto.randomUUID();
      const claim = await db.prepare(`UPDATE push_deliveries SET status = 'sending', lease_id = ?, lease_until = ?, attempts = attempts + 1
        WHERE event_id = ? AND endpoint = ? AND expires_at > ?
        AND ((status = 'pending' AND next_attempt_at <= ?) OR (status = 'sending' AND lease_until <= ?))`)
        .bind(claimId, Date.now()+60000, row.event_id, row.endpoint, now, now, now).run();
      if (!claim.meta?.changes) continue;
      try {
        await send({endpoint:row.endpoint, keys:{p256dh:row.p256dh,auth:row.auth}}, JSON.parse(row.payload));
        await db.prepare(`UPDATE push_deliveries SET status = 'sent', accepted_at = ?, lease_until = 0
          WHERE event_id = ? AND endpoint = ? AND lease_id = ?`).bind(Date.now(),row.event_id,row.endpoint,claimId).run();
        summary.accepted++;
      } catch (error) {
        const status = Number(error?.statusCode || 0);
        if (status === 404 || status === 410) {
          await db.batch([
            db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(row.endpoint),
            db.prepare('DELETE FROM push_deliveries WHERE endpoint = ?').bind(row.endpoint),
          ]);
          summary.expiredSubscriptions++;
        } else {
          const retryable = !status || status === 408 || status === 429 || status >= 500;
          const retryAfter = Number(error?.headers?.['retry-after']);
          const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter*1000,900000)
            : Math.min(30000 * 2 ** Math.min(row.attempts,5),900000);
          await db.prepare(`UPDATE push_deliveries SET status = ?, next_attempt_at = ?, last_status = ?, lease_until = 0
            WHERE event_id = ? AND endpoint = ? AND lease_id = ?`)
            .bind(retryable?'pending':'failed',Date.now()+delay,status,row.event_id,row.endpoint,claimId).run();
          summary[retryable?'retrying':'permanentFailures']++;
        }
      }
    }
  }
  await Promise.all(Array.from({length:4},consume));
  await db.prepare('DELETE FROM push_deliveries WHERE expires_at < ?').bind(now-86400000).run();
  return summary;
}
