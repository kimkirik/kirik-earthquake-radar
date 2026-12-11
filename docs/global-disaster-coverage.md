# Global disaster coverage — 2026-09-08

## Diagnosis and correction

The current GDACS flood map omitted Japan while its recent-event search retained
Japan. The application queried recent records only for Nepal/Korea, filtered
other countries out of the merged payload, and always focused Nepal when the
flood layer opened. NASA closed events and standalone Copernicus flood mapping
activations were also hidden. These filters are removed. The default flood view
fits all records; Japan and Nepal have explicit optional focus buttons.

Floods use global GDACS current + 45-day recent, NASA EONET open/closed records,
and valid recent Copernicus EMS activations. Wildfires use global GDACS current
+ 30-day recent, NASA open/closed records, and Korea Forest Service supplements.
Tropical cyclones now combine JMA northwest-Pacific forecasts with NASA global
observed tracks and GDACS worldwide event representative points. GDACS peak
lifetime wind is never presented as current wind. Historical tracks are not
labelled forecasts; dateline crossings are unwrapped. Cross-source storm names
are merged only with compatible time and location.

Earthquakes already query global USGS M4.5+; Korea M2+ is supplementary. Volcano
locations already use the global GVP Holocene catalogue (not currently erupting
volcanoes). NEW ISSUE consumes the expanded feeds and global NASA volcano events.
The 100 compound-risk sites remain a selected research catalogue, not exhaustive
worldwide landslide/flood coverage. No fabricated sites were added.

## Reliability and performance

GDACS search includes an explicit empty country parameter, pages of 100, up to
five pages, and one 28-second budget. Repeated/capped/failed later pages are
explicitly partial. Complete results cache for six minutes; a previous result
under 24 hours can be displayed with a delayed-source warning during background
refresh. Older snapshots require a successful refresh. Failed refreshes never
erase the last complete snapshot. The browser allows 35 seconds while its map
remains interactive. Flood/fire markers cluster at wider zoom levels, use
chunked insertion, and omit redundant per-event rings for large lists.

This is international major-event coverage, not every small local incident.
Missing markers do not prove safety. Publication snapshots, ongoing monitoring,
ended records and Copernicus mapping workflow states are distinguished.

## Japan evidence

Verified dated reports include Iwaki (Sept 7), Toyama/Ishikawa (Aug 27), Fukui
(Aug 29–30), renewed Toyama/Himi flooding (Sept 3), and Chiba (Aug 13).
Known GDACS aliases prevent duplicate Toyama/Chiba points. These published
snapshots expire after 45 days, cannot appear before publication, and never
claim an ongoing warning or automatic update of the explanatory text.

- https://www.fdma.go.jp/disaster/info/items/20260827ooame26.pdf
- https://www.bousai.go.jp/updates/r8hokuriku_ooame/pdf/260907_0800.pdf
- https://www.bousai.go.jp/updates/r8chiba_ooame/pdf/260831_1700.pdf
- https://www.gdacs.org/report.aspx?eventid=1104140&episodeid=1&eventtype=FL

## Verification

104 automated checks pass, including a real 98-event multinational GDACS fixture,
pagination beyond 100, late source failure, latest same-source revision replacing
an older current flag, cache expiry, closed NASA/Copernicus records, storm source
identity and dateline geometry. A live local flood response returned 103 records
in 66 countries (5 Japan records), with all four source groups available. Live
cyclone response returned 23 records including Atlantic/Pacific storms. Counts
and source availability change with upstream updates.

Sea-level verification is recorded in sea-level.md. No notification was sent,
no paid service was enabled, and unrelated bots/services were not modified.
