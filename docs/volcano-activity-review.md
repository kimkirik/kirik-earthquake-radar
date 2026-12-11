# Volcano activity upgrade — 2026-09-10

## Confirmed production issue

The public `/api/monthly-disasters` response contained `volcano: 0` while USGS HVO reported lava overflows at Kilauea and AVO reported continuing lava effusion at Great Sitkin. The old monthly source was NASA EONET alone. Its 90-day response contained one Chilean volcano with a June 15 geometry date, outside the map's 30-day window. The standalone volcano mode showed 1,214 Holocene catalog locations and eruption years, not current observations.

## Source contracts

- USGS elevated volcano JSON: https://volcanoes.usgs.gov/vsc/api/volcanoApi/elevated
- USGS alert definitions: https://www.usgs.gov/programs/VHP/volcanic-alert-levels-characterize-conditions-us-volcanoes
- GVP / USGS weekly GeoRSS: https://volcano.si.edu/news/WeeklyVolcanoRSS.xml
- Weekly coverage and criteria: https://volcano.si.edu/reports_weekly.cfm?vtab=criteria
- NASA EONET public event API remains supplementary.

No key or paid provider is used. Fetches are concurrent, limited to 12 seconds and 2 MB, shared in memory for 2 minutes; partial failures retry sooner and remain visible. The GVP server returns HTTP 403 for an explicit RSS Accept header; the same documented feed with standard default content negotiation returns XML. Use the default header for this feed.

## Interpretation

- An explicit present-tense statement in a USGS synopsis can identify eruption. WATCH/ORANGE, WARNING/RED, eruption forecasts and the long-term national threat rating cannot establish eruption by themselves.
- Negative, paused, speculative or unrecognized text stays separate. The original synopsis and exact official publication time are displayed, with a direct link to that notice. Forecasts are not converted to observed episode numbers or fountain heights.
- GVP weekly categories are displayed as weekly reports, not real-time eruption status. Their report period is parsed from the title; publication time is not substituted for observation time. A recent administrative publication cannot renew an old report period.
- USGS notice publication times are not eruption onset times. `firstAt` remains null for official and weekly reports, preventing daily notices from masquerading as new events in the unrelated 1-hour NEW ISSUE feed.
- Volcano number joins GVP, EONET and USGS. Close but distinct volcanoes are not merged spatially. The more recent dated record wins; same-date USGS takes priority. A newer pause replaces an older weekly eruption report.
- Older USGS WATCH/WARNING records (over 48 hours), other USGS notices (over 9 days) and weekly records (over 10 days) are visibly marked as previous information. Recent activities exclude records outside 30 days.
- The USGS list only covers elevated monitored volcanoes. Absence is not a safety conclusion. Weekly reporting is selective and the latest feed is not an exhaustive 30-day archive.
- USGS legacy `volcanoMessageApi/volcanoNewest/332010` still returned January 2021 data during testing. It is deliberately not used. Kilauea popups link to HVO's current short messages and official cameras; the automated state explicitly uses the timestamped HANS notice.

## Product behavior

`화산` now opens recent activity reports, with a selector for explicit current-eruption notices or the existing complete catalog. Korean name and country search are retained. The full catalog loads on demand. Recent monthly disasters uses the same merged activity feed. Popup times distinguish official notices, weekly observation periods and EONET observations. Red, orange, gray and purple encode published status, not affected area.

Fixtures capture USGS notices and the GVP feed accessed on September 10, 2026. Tests cover eruption-vs-forecast/negative wording, stale/future timestamps, report periods, agency deduplication, partial outages, caching, Korean search and popup escaping.
