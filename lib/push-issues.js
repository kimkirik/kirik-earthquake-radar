import {enqueueAlert} from './push-delivery.js';

const TYPES = ['typhoon', 'flood', 'wildfire', 'volcano'];
const AVAILABILITY = {typhoon:'typhoons', flood:'floods', wildfire:'wildfires', volcano:'volcanoes'};
const rank = severity => ({event:0, orange:1, red:2})[severity] ?? 0;

// GDACS episode numbers change as an ongoing incident receives new reports.
export function issueAlertId(issue) {
  return String(issue.id).replace(/^((?:flood-FL|wildfire-WF)-\d+)-\d+$/, '$1');
}

export async function enqueueDisasterIssues(db, payload, recipients, makePayload, now = Date.now()) {
  const stored = await db.prepare('SELECT issue_id, severity_rank, source_updated_at FROM push_issue_state').all();
  const states = new Map((stored.results || []).map(row => [row.issue_id, row]));
  const baseline = await db.prepare("SELECT id FROM push_health WHERE id LIKE 'issue-baseline:%'").all();
  const initialized = new Set((baseline.results || []).map(row => row.id.slice('issue-baseline:'.length)));
  const counts = Object.fromEntries(TYPES.map(type => [type, {available:payload.availability?.[AVAILABILITY[type]] === true, candidates:0, matched:0}]));
  const candidates = new Map();
  const observations = [];
  for (const issue of payload.currentIssues || []) {
    if (!TYPES.includes(issue.type) || !Number.isFinite(issue.updatedAt) || issue.updatedAt > now + 60000) continue;
    const id = issueAlertId(issue), previous = candidates.get(id);
    if (!previous || rank(issue.severity) > rank(previous.severity) || (rank(issue.severity) === rank(previous.severity) && issue.updatedAt > previous.updatedAt)) candidates.set(id, issue);
  }
  for (const [id, issue] of candidates) {
    counts[issue.type].candidates++;
    const level = issue.alertEligible === false ? -1 : rank(issue.severity), previous = states.get(id);
    if (previous && (issue.updatedAt < previous.source_updated_at || (level === previous.severity_rank && issue.updatedAt === previous.source_updated_at))) continue;
    const fresh = Number.isFinite(issue.firstAt) && issue.firstAt >= now - 3600000 && issue.firstAt <= now + 60000;
    // First successful inventory establishes a baseline, without replaying the backlog.
    // Later discoveries may have old onset timestamps: first discovery is the trigger.
    const notify = level >= 0 && (previous ? level > previous.severity_rank : initialized.has(issue.type) || fresh);
    const state = db.prepare(`INSERT INTO push_issue_state (issue_id, type, first_seen_at, severity_rank, source_updated_at)
      VALUES (?, ?, ?, ?, ?) ON CONFLICT(issue_id) DO UPDATE SET severity_rank = excluded.severity_rank, source_updated_at = excluded.source_updated_at
      WHERE excluded.source_updated_at >= push_issue_state.source_updated_at`)
      .bind(id, issue.type, now, level, issue.updatedAt);
    if (notify) {
      const reason = previous !== undefined ? 'severity-increased' : 'first-seen';
      const eventId = 'issue:' + id + ':' + issue.severity + (previous ? ':' + issue.updatedAt : '');
      await enqueueAlert(db, eventId, issue.updatedAt, recipients, makePayload(issue, reason), now, [state]);
      counts[issue.type].matched++;
    } else {
      observations.push(state);
    }
    states.set(id, {severity_rank:level, source_updated_at:issue.updatedAt});
  }
  for (let start = 0; start < observations.length; start += 50) await db.batch(observations.slice(start, start + 50));
  // Do not seed a failed source: its first successful inventory must stay quiet too.
  for (const type of TYPES) {
    if (!initialized.has(type) && counts[type].available) {
      await db.prepare("INSERT OR IGNORE INTO push_health (id, checked_at) VALUES (?, ?)").bind('issue-baseline:' + type, now).run();
    }
  }
  return {events:candidates.size, subscriptions:recipients.length, categories:counts};
}
