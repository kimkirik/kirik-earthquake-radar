> 2026-09-11: [국가기관 지형자료 적용 및 기관별 교차 검토](sea-level-source-review-2026-09.md)가 고도 출처와 상세 해상도에 관한 이전 설명보다 우선합니다.

> Current implementation: see **Regional projections and bounded ocean connectivity (2026-09-09)** below. Earlier sections document prior releases and are superseded where they differ. Implementation tests are not field validation of inundation accuracy.

# Potential inundation simulation

Added 2026-09-08 to Map settings → 미래 해수면. This is a global-mean,
elevation-threshold screening visualization, not a local flood forecast.

## Data and interpretation

- NASA IPCC AR6 tool: https://sealevel.nasa.gov/ipcc-ar6-sea-level-projection-tool/
- Actual source endpoint: https://sealevel.nasa.gov/projection-passthru/?type=global&data_layer=ssp
- Select `type=global`, `process=total`, `confidence=medium`, scenarios `ssp126`,
  `ssp245`, `ssp370`. These are low, intermediate, and high emissions respectively.
- `height_50` is the median; `height_83` is the upper edge of the likely
  17th–83rd percentile range. It is not a maximum or a pixelwise flood probability.
- Values are metres relative to 1995–2014. Retain the real decadal anchors from
  2030 to 2150. Odd five-year steps use linear interpolation of each quantile.
  Do not label the interpolated values as new IPCC forecasts.
- Independent ice-loss experiments: +0.65 m, +3.3 m, +70 m. They replace the
  selected SSP water level; they are never added together or added to an SSP.
  No occurrence date/probability is assigned. All land ice includes the ice sheets.
- Ice references: https://www.bas.ac.uk/news/grim-outlook-for-antarcticas-thwaites-glacier/
  and https://sealevel.jpl.nasa.gov/news/1302/whats-up-with-sea-level/
- Elevation: https://registry.opendata.aws/terrain-tiles/ (Mapzen Terrain Tiles).
  Terrarium decoding is R×256 + G + B/256 − 32768 metres. Disable color-space
  conversion when decoding PNGs. Alpha-zero and invalid elevations are unknown.
- Open-ocean exclusion: Natural Earth 1:10,000,000 land polygons, public domain,
  https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/
  “10m” means the map scale, NOT ten-metre ground resolution.

The map compares absolute DEM elevations directly with the selected rise as a
screening approximation. No local vertical datum/baseline transformation,
regional relative sea-level adjustment, ocean-connectivity analysis, defence,
tide, surge, land subsidence, groundwater or hydrodynamic model is applied.
DEM and generalized coastlines may omit reclaimed land, small islands, or
misclassify the coast and lakes. Below-sea-level land stays eligible; disconnected
depressions may be colored. These limitations are explicit in the UI. No color
means neither safety nor verified absence of exposure. Source errors are shown
separately from no low-lying pixels. Do not artificially inflate elevations or
water levels to make a larger visual effect.

## Implementation and speed

- `scripts/prepare-sea-level-data.py` reproducibly snapshots NASA anchors and
  clips Natural Earth land into zoom-5 geographic shards. Source URLs, access
  date and SHA-256 hashes are retained in the public metadata. No runtime GitHub
  dependency or API key. No paid subscription or new account.
- The tool is disabled by default. Its JS/data/terrain load only on opening.
- 5.4 KB coastline index; the largest regional shard is under 222 KB, rather
  than downloading the entire 9.7 MB coastline to every client.
- The dedicated module Worker performs PNG decode, land rasterization and
  classification, leaving the main thread to draw finished canvases.
- At most four terrain tasks run concurrently. Elevation LRU: 40 tiles; coastline
  LRU: 12 shards. Visible tiles only, no prefetch buffer. Recoloring a cached tile
  does not refetch elevation on year/scenario changes.
- 90 ms input coalescing. Revisions discard stale results. Existing colors are
  cleared while recalculating so the previous year cannot masquerade as current.
- OffscreenCanvas/createImageBitmap support is required; unsupported clients
  receive a readable message. Closing terminates the Worker and restores the
  quake timeline. Source zoom capped at 13; extra zoom does not create detail.
- Controls sit below the map in normal flex flow, not as a map-covering modal.

## Validation

- All three scenarios across all 25 year positions: bounds, quantiles, anchors
  and interpolation; independent experiments and no double counting.
- Terrain fractional/negative/nodata decoding; disjoint median and upper masks;
  ocean exclusion; negative-elevation land; source tile boundaries and LRU limits.
- Real coastline samples in Korea, Rotterdam and Miami versus offshore samples.
- Browser: Incheon and Rotterdam source terrain, 2035 interpolation, 2150 high
  emissions, each ice experiment, and closing/restoring the timeline.
- 1440×900 PC, 390×844 and 319×879 mobile layouts. At 319px, document width is
  319px and the map bottom equals the panel top (no overlap).
- Existing webcam, disaster, push and map performance regression tests retained.

Do not interpret these implementation checks as validation of real-world flood
prediction accuracy. No live disaster notifications were sent for this change.

## Year-change visibility improvement (2026-09-08)

The selected median is compared with the same scenario's 2030 median. Cyan
highlights only genuinely additional median-classified cells. It changes colour,
not thresholds or footprint. The user can toggle this highlight or temporarily
show the actual 2030 map while retaining the selected year. The display reports
centimetres added since 2030 and since the previous five-year position. Some
steps do not cross any DEM cell threshold, which is shown explicitly. Preset
coasts open at zoom 13, the maximum source zoom already supported.

All 75 scenario/year combinations have monotonic median and upper footprints in
the classification tests, including negative elevations and quantized terrain.
The highlight toggle does not change membership. Browser verification at Incheon
showed additional cyan areas at 2150 versus 2030, and the comparison button
restored the 2030 median (+0.09 m in SSP3-7.0). At 390×844 the document width was
390, with map bottom and panel top both 483.90625: no overlap or horizontal
scroll. Desktop 1440×900 controls and the map remained separate.

## Empty world-view entry correction (2026-09-08)

Public-site reproduction: opening Future sea level from the global disaster map
left the map below the terrain layer's minimum zoom of 6. No terrain tiles were
created, while the zoom instruction and coast buttons were below the initially
visible controls. Opening an Incheon preset did render real terrain normally;
the public module and AWS tile both returned HTTP 200.

Opening from zoom below 6 now explicitly moves to an Incheon coastal example
at source zoom 13, labelled as an example. Existing regional views are preserved.
Terrain status, coast navigation and an explicit current-map zoom button are now
above scenario controls. No sea-level thresholds, elevations or coastline masks
changed. Four new lifecycle checks cover world entry through a tile render,
close/reopen, regional-view preservation, and fetch-failure recovery. All 108
regression tests pass. Browser checks cover public reproduction, automatic coast
entry, manual zoom recovery, reopening, and responsive controls.

## Retry-loop correction (2026-09-08)

A separate initialization bug was reproduced using an older open page: it lacked
new controls such as seaLevelZoom, but /sea-level/map.mjs always returned the newest
controller. Mounting threw while registering a missing control, before a usable
controller existed. The old button only displayed a generic retry label.

The controller now carries and installs its matching control markup and CSS.
Vite's existing Rolldown compiler generates self-contained content-addressed map
and terrain-worker modules before dev/build. Prior hashed assets remain available;
the original /sea-level/map.mjs URL is a self-contained compatibility copy for
older pages. Editable controller source is lib/sea-level-map.js; do not edit the
generated public module. scripts/prepare-sea-level-client.mjs updates the manifest
and runs automatically from vite.config.ts. Build generation is idempotent.

Failed imports have a bounded wait, fresh retry URL and visible retry/reload
controls. A successful retry restores the button label. An already-cached broken
module from an older deployment requires one page refresh to use this correction.

Verification includes an actual local page missing the older controls, served
with the current compatibility module: controls were rebuilt and terrain rendered.
The regression suite covers that migration, failure then success, and asset hashes
with no runtime module dependencies. Scientific thresholds and notification state
remain unchanged.

### 2026-09-08 연도 조절 가시성 수정

- 모바일에서 상태·해안 예시·설명·배출 시나리오 뒤에 연도 슬라이더가 배치되어, 높이 340px인 패널 아래로 밀리던 문제를 수정했다.
- 슬라이더를 제목 바로 아래로 옮기고 −10년·−5년·+5년·+10년 이동 버튼을 추가했다. 모든 이동은 2030~2150년 범위로 제한하며, 슬라이더·연도 표시·실제 계산 수위를 함께 갱신한다. 비교 중 이동하면 선택 연도의 지도로 돌아간다.
- 모바일에서는 화면 높이에 맞춰 지도 높이를 줄여 작은 320×568 화면에서도 연도 이동 버튼을 볼 수 있게 했다. PC는 패널과 지도에 필요한 높이를 함께 확보한다.
- 가상실험은 특정 연도를 의미하지 않으므로 기존처럼 연도 조절을 숨기며, ‘연도별 시나리오로 돌아가기’를 패널 상단에서 제공한다.

### 2026-09-08 연도 이동 버튼 정리

사용자 요청에 따라 −10년·−5년 버튼을 제거하고 +5년·+10년 버튼만 두 칸으로 배치했다. 연도 슬라이더의 2030~2150년 범위는 유지한다.

### 2026-09-08 NASA 자료 기간 재검증 및 장기 선택

- NASA PO.DAAC 공식 설명과 실시간 원본 응답을 재검증했다. 현재 사용 중인 전 지구 평균·중간 신뢰도 SSP1-2.6/2-4.5/3-7.0 자료는 2020~2150년 10년 간격이며, 저장된 모든 중간값·17/83백분위 및 원본 SHA-256이 일치했다.
- 공식 안내: https://sealevel.nasa.gov/data_tools/17 및 https://podaac.jpl.nasa.gov/announcements/2021-08-09-Sea-level-projections-from-the-IPCC-6th-Assessment-Report
- 미래 선택은 2030년부터 시작한다. +5년·+10년에 +50년·+100년 및 최대 2150년 바로가기를 추가했다. +버튼의 기준은 현재 선택된 연도다(예: 2030→2130). 오늘로부터 정확히 100년 뒤라는 의미가 아니다.
- 마지막 연도는 실제 시나리오의 원본 기준연도에서 계산한다. 범위를 넘는 이동은 비활성화하며, +100년을 눌러 실제로는 50년만 이동하는 식의 축약을 하지 않는다. 마지막 연도로 바로 갈 때는 별도 최대 버튼을 쓴다.
- 2150년 이후의 연속 수치를 외삽하거나 NASA 예측으로 표시하지 않는다. IPCC의 별도 장기 문헌평가 범위를 현재 시나리오별 연속 자료와 섞지 않는다. 5년 사이 값은 기존대로 실제 10년 간격 기준값 사이의 보간이다.

### 2026-09-08 5년 변화 가시성 검증

- 2030→2035년 중간 시나리오의 중간값은 0.093→0.1175m(2.45cm), 예상 범위 상단은 0.117→0.1485m로 갱신됨을 확인했다.
- 실제 AWS 인천 지형 타일 `13/6976/3175`와 동일한 Natural Earth 경계를 독립 계산했다. 픽셀 중심의 홀짝 경계 판정으로, 전체 파랑 후보 격자는 790→814개(추가 24개), 중간값 격자는 772→792개였다. 이는 해당 256×256 타일의 표본 검산이며 현재 화면 전체 면적이나 정밀 침수 면적이 아니다. 브라우저 캔버스의 경계 안티앨리어싱으로 가장자리 격자는 다를 수 있다.
- 연도 옆에 직전 5년 수위 변화(cm)를 표시한다. ‘5년 변화만’은 직전 5년 예상 범위 상단보다 높고 현재 상단 이하인 육지 격자만 청록색으로 표시한다. 기존 옅은 파랑이 진한 파랑으로 바뀌는 변화는 새 외곽 면적으로 세지 않는다.
- 이 모드에서 기존 영역을 숨기고 바탕을 어둡게 하며, ‘새 영역 확대’는 실제 추가 격자로 지도를 이동·확대한다. 색칠 면적의 팽창, 임의 수위 증폭, 가짜 격자 추가는 하지 않는다.
- 새 격자가 없으면 그 사실을 표시한다. 2030년에는 직전 미래 연도 비교가 없으므로 비교 버튼을 비활성화한다. 별도 가상실험과 2030년 기준 비교에서는 변화 전용 모드를 해제한다.

- 실제 확대 화면에서 일부 추가 격자가 위성사진의 바다와 겹치는 기존 경계 자료 오차도 확인했다. 변화 보기 안에 이를 알리는 안내를 표시한다. 이 변경은 지형 원자료의 정확도를 개선한 작업이 아니다.

### 2026-09-08 누적 5년 구간 색상

- 기본 표시를 ‘처음 포함된 5년 구간’별 색상으로 변경했다. 2030년 기준 영역은 파랑, 2030–2035년 추가는 청록, 2035–2040년 추가는 분홍으로 구별한다. 이후 구간도 연도에 고정된 고유 색상을 쓰며, 선택 연도·클릭 순서·시나리오가 바뀌어도 같은 연도 구간의 색은 같다.
- 각 격자의 고도가 예상 범위 상단(83백분위)에 처음 포함되는 5년 구간을 계산한다. 이 색상은 침수 시점·위험 크기를 의미하지 않는다. 원자료와 선형 보간, 육지 경계, 최종 색칠 대상 및 중간값/상단 수치는 그대로 유지했다.
- 접을 수 있는 누적 범례에 연도와 색을 함께 표시한다. 구간을 선택하면 해당 연도로 이동하여 그 5년 동안 추가된 격자만 같은 색으로 표시한다. ‘5년 변화만’을 해제하면 누적 표시로 돌아온다. 범례는 화면을 덮지 않고 패널 안에서 스크롤된다.
- ‘5년 구간 색상 꺼짐’에서는 기존 중간값/상단 파랑 표시를 사용한다. 2030년 비교와 연도 없는 빙하 가상실험은 구간 색상을 사용하지 않는다.
- 3개 시나리오×25개 연도에서 물리적 대상 격자 수 유지, 이전 색 고정, 정확한 경계값, 신규 구간 색 일치, 시나리오·비교·가상실험 전환을 회귀검사했다. 전체 119개 테스트 통과. 캐시된 256×256 타일의 25개 연도 구간 색상 재계산은 이 기기에서 약 45ms였으며 네트워크 작업은 없다(실제 화면 전체 지연 보장 수치가 아님).

## 2026-09-08 물·육지 구분 및 표현 보완

이 절은 위의 Natural Earth 기반 현재 구현 설명을 대체한다. 1:1,000만 육지 경계는 이전에 열린 페이지의 호환 파일로만 유지한다. 새 계산은 ESA WorldCover 2021 v200의 원본 COG 분류값을 읽는다. 화면용 WMS RGB는 분석에 쓰지 않는다. 공식 2,651개 타일 목록과 해시를 `prepare-worldcover-index.py`로 저장했다. GeoTIFF.js 3.0.5로 화면에 필요한 바이트 범위와 개요 해상도만 읽는다.

각 DEM 격자 내부 4개 지점을 최근접 방식으로 재표본화한다. 모두 알려진 육지 유형일 때만 후보로 삼는다. 상시 수역(80), 미분류(0), 알 수 없는 유형 및 물이 섞인 경계는 제외한다. 해수면보다 낮은 실제 육지는 유지한다. 세계 자료 범위 밖이나 원자료 읽기 실패 시 거친 해안선으로 대체하지 않고 해당 타일을 표시하지 않으며 상태에 알린다. 원자료는 10m급이나 DEM 및 최종 화면 격자가 10m 정확도를 얻는 것은 아니다. 관측년도 이후 간척, 조간대·계절 수역, 분류 오차, 기준면·해수 유입 경로·방파제의 한계는 남는다.

AWS 범위 요청은 같은 사이트의 고정 출처 경로를 사용한다. 공식 타일 ID와 1MiB 이하 단일 범위만 허용하며 206 상태·범위·본문 크기를 검증한다. 전체 파일 응답이나 리디렉션은 거절한다. 범위별 캐시를 사용한다. 지형 Worker는 최대 4개 작업, 40개 DEM 타일, 6개 COG 파일 메타데이터를 유지한다. 인천 표본 1개를 읽는 독립 확인에서는 5개의 범위 요청, 약 384KiB를 사용했다. 연도 변경은 기존 고도·물육지 마스크를 재사용한다.

기본 표시는 물을 연상시키는 진한 파랑/옅은 파랑이다. 5년 구간별 색은 선택 가능한 비교 모드로 유지하며 불투명도를 낮췄다. 패널 상단에 ‘색칠 = 물에 잠길 후보 육지 · 새 땅이 아닙니다’를 명시한다. 현재 위성사진이 미래 영상으로 변하는 기능이 아님을 설명한다.

실제 인천 표본 타일 13/6976/3175를 독립 계산해 2030년 상단 0.117m에서 기존 후보 790개 중 581개가 물·혼합·미분류 등의 새 마스크 기준으로 제외되고, 기존 경계 밖 육지 33개가 추가되어 최종 후보 242개임을 확인했다. 이 수는 한 타일의 격자 비교이며 침수 면적 정확도·현장 검증 점수가 아니다. 자동 검사에는 수역·혼합 셀 제외, 음수 고도 육지 보존, 범위 경계·캐시, 배포 런타임 HTTP, 색상 기본값·연도 변경을 포함한다.

## Cumulative change visibility (2026-09-08, after v64)

A long jump previously still reported only the final five-year increment, and
both baseline and newly included cells used similar blue colors. The default
comparison now keeps the 2030 upper-bound footprint muted blue and highlights
only cells outside that footprint but inside the selected year's upper bound in
cyan. This changes neither threshold nor eligibility. The year controls show
median rise since 2030, and expose a cumulative-only view plus a button to zoom
to an actual added cell. The separate last-five-years filter and interval palette
remain available; a long year jump exits the last-five-years-only filter.

The same Incheon z13/6976/3175 DEM and WorldCover mask used in the water audit
contain 242 upper-bound candidate cells in 2030, 244 in 2035, and 466 in 2130 for
SSP2-4.5 (2 and 224 cumulative additions). These are sample-grid counts, not
measured flooding or a statement about all Incheon. The corresponding median
rises since 2030 are 2.45 cm and 68.20 cm. Five-year increments need not cross a
DEM threshold, and map area does not scale linearly with time or water height.
Source elevation, water masking, vertical-datum limitations and future ranges
are unchanged. Extra zoom enlarges existing cells rather than improving accuracy.

Year changes restore the panel to its top and return the map section into view,
so a focused jump button cannot scroll the year/slider underneath the sticky
panel heading on mobile. Verified in a real 320×568 browser frame.

## Reverification and state consistency (2026-09-08, after v65)

Reproduced three faults before changing code:
- Baseline comparison painted 2030 while the large selected-year control still
  showed a future year, alongside that future year's cumulative rise.
- A continuous slider gesture advancing through five-year positions could keep
  the last-five-years-only filter active across a much longer movement.
- A delayed failure from an old render could erase a newer completed tile, and
  a callback from a retired worker could terminate its replacement.

Baseline comparison now shows only its own year/metrics and a prominent return
button preserving the chosen future year. Slider inputs return to cumulative
comparison; the explicit five-year filter remains available. Both successful
and failed terrain results carry a revision and are accepted only from the
current worker and selection. Controlled asynchronous queue tests cover source
reuse, failure revisions, region changes and closing before completion. These
changes do not alter projection values, elevation thresholds or land eligibility.

## Regional projections and bounded ocean connectivity (2026-09-09)

The previous release used global mean projections with a pure elevation threshold. The current release adds NASA AR6 regional grid projections and an explicit, bounded sea-connection screen. It does **not** supply a calibrated local flood forecast.

### Regional water levels

- Follow the NASA tool's floor-to-degree convention for the map center, normalizing longitude at the dateline. Query the official `projection-passthru` for the exact returned grid, total process, medium confidence, and SSP1-2.6 / SSP2-4.5 / SSP3-7.0.
- Validate type, coordinates, confidence, process, uniqueness, all 14 ten-year anchors (2020–2150), finite values, and quantile ordering. Dates selectable remain 2030–2150. Five-year values use linear interpolation, with no spatial interpolation or extrapolation.
- Retain baseline 1995–2014 and metre units. Relative projections can decline: retain negative values, disable increasing-footprint shortcuts when required, and explain this in the panel.
- Same-origin API has bounded integer coordinates, fixed upstream origin, a 15 second timeout, a 300 KB response limit, and optional seven-day cache. Cache hits return mutable headers for the hosting runtime. Two validated coastal snapshots (Incheon and Miami) eliminate repeated external lookups for the preset examples; source hashes and access dates are recorded. Refresh only explicitly with `scripts/prepare-sea-regional.mjs`.
- NASA returned an empty array at 51°, 4° in this verification. The Netherlands example therefore clearly says it uses the global mean. Do not invent or silently substitute a nearby point. Other unsupported or failed regional requests likewise show the global fallback and retry control.
- A region request revision prevents late answers from applying to a newly selected region or reopening a closed layer. Clear old colors immediately while changing region.

### Connectivity and uncertainty categories

- Keep the original WorldCover four-sample land eligibility. Maintain separate classes for permanent water, known mixed coast (path only), and unknown (barrier). Do not infer ocean from unknown/missing data, negative terrain or a tile edge.
- Use WorldCover permanent-water samples outside individually filled Natural Earth land rings and an approximately 1 km coast exclusion as conservative offshore seeds. Natural Earth remains a coarse source with documented coastline errors; the exclusion is a heuristic, not a surveyed certainty boundary. It is never used as the painted land mask. Filling rings individually excludes inland-lake holes from seeds.
- For each 256×256 tile, join its eight neighbouring tiles into a fixed 768×768 window. Longitude wraps; polar or failed neighbours are unknown. A four-neighbour minimax search finds the lowest static water level needed for a route from a seed. This accounts for DEM-resolved intervening ridges. Diagonal-only gaps do not connect. Cache this threshold so year/scenario changes only recolor.
- Blue/cyan candidates require both eligible land and a path threshold at/below the selected level. Classify median versus upper range using the path threshold, rather than ground height alone. A depression behind a ridge enters the timeline when the ridge is crossed, including in baseline, last-five-year and interval comparisons.
- Low land without a confirmed path at the selected level is shown with ochre hatching, separate from blue candidates. It is omitted from added-connected-area filters. It may be disconnected, blocked by missing data or connected outside the fixed analysis window; none of these is an assurance of safety. Neighbour failures expose a partial-data warning and retry; center-tile failures withhold the tile.
- Minimum display zoom is 10; native terrain zoom remains capped at 13. More zoom enlarges existing cells. Limit active tile analyses to two, deduplicate/bound raw loads to four, retain 48 raw tiles and 32 connected results, and keep work off the main UI thread.

### Verification and unresolved limits

Synthetic independent flood-fill checks verify ridge overtopping, an enclosed depression, unseeded lakes, missing heights, tile boundaries, longitude wrapping and diagonal leaks. API checks cover malformed/mixed source responses, negative relative sea levels, cache, response limits and visible fallback. UI checks cover changing region out of order, closing while loading, and previous year/worker regressions.

A real Incheon sample (13/6976/3175), using the regional SSP2-4.5 values, produced:

| Year | Connected median cells | Connected upper-only cells | Unconfirmed low-land cells |
| --- | ---: | ---: | ---: |
| 2030 | 157 | 3 | 85 |
| 2035 | 157 | 7 | 85 |
| 2130 | 236 | 74 | 173 |

All neighbour data loaded for that sample. Its repeated year renders took 1–2 ms after loading/caching. These are raster counts and warm render measurements for one sample, not hectares, observed inundation, whole-app cold-load timing or accuracy scores.

**Still unresolved:** alignment of DEM datum/epoch with baseline local mean sea level, locally surveyed high-accuracy bare-earth DEM coverage, calibrated defences/sluices/drainage, tides/surge/waves, future subsidence, coastline changes since WorldCover 2021, groundwater/hydrodynamics, paths beyond the local window, and independent validation against authoritative local inundation maps or observations. Regional AR6 terms do not by themselves establish a parcel's future land motion. No arbitrary vertical correction or accuracy percentage is applied. The persistent panel header explicitly says the local height datum is uncorrected. The site is for exploratory potential-inundation screening and cannot determine that a specific property will flood in a particular year.

Final local verification: 167 automated checks passed. The 320×568 iframe had no horizontal overflow; all year controls ended at y=564.47, below the sticky header and within the viewport. The 1440×900 frame also had no horizontal overflow and passed baseline comparison/return to 2130.

## Comparison visibility and verification (2026-09-09, after v68)

Rechecked NASA's official projection-passthru response for grid 37,126, total, medium confidence, SSP2-4.5. Median/83rd percentile values were 0.092/0.171 m (2030), 0.116/0.211 m (2035, interpolation), 0.779/1.314 m (2130), and 0.816/1.3765 m (2135, interpolation), relative to 1995–2014. Therefore the five-year median increase is 2.40 cm; 2030 to 2130 is 68.70 cm. Confirmed matching values and changing cyan pixels on the public Incheon example. Neither this check nor raster counts validate a local inundation boundary. The unresolved datum and terrain limitations above still apply.

The UI previously allowed year changes at regional zoom 6–9 although the terrain layer was hidden below zoom 10, with its explanation below the first controls. Regional opening now preserves the chosen center and enlarges to zoom 13. Manually zooming below 10 replaces the year controls with the hidden-layer explanation and an enlarge action. World opening retains the explicitly labelled Incheon example.

The existing 2030 comparison is now beside the slider; its return control preserves the chosen future year. Change focus now combines zooming to a real added cell with the existing added-only filter and dim background. Median rise and the added eligible-cell count appear together beside the year. Counts refer to loaded map tiles (including offscreen parts), depend on map extent/zoom, and are not hectares, probabilities, accuracy or observed inundation. Stale counts clear on recalculation and partial data suppresses the aggregate claim. No terrain height, mask, connection threshold, projection or painted-cell eligibility changed.

In sea mode, search and map actions share one row to uncover more map on small screens. The 320×568 frame showed all year controls through y=564.47 without horizontal overflow, including after counts arrived; 1440×900 used the full map width without horizontal overflow. Browser checks covered short/long jumps, 2030 comparison/return, and added-only focus.


## Global coast search and popup repair — 2026-09-09

- Opening sea-level mode preserves the current country/world extent instead of automatically jumping to Incheon. Below zoom 10, the panel explains that coastal detail is hidden; clicking a map location zooms to 13 and loads its actual regional grid. This is not a country-wide inundation map at low zoom.
- Every geocoded result has a direct sea-level action and a 44px close action. Searching while in sea-level mode preserves the panel, selected year and scenario, resets prior comparison-only/experiment filters, and transfers the selected place bounds. The weather popup no longer intercepts this flow or reopens on a delayed timer.
- Search results have explicit close and Escape handling. Closing or changing map mode invalidates late search responses. The exact common misspelling 몰리브 is sent to the geocoder as 몰디브; other search terms are unchanged.
- A compact global coast selector includes Incheon, Funafuti, Tarawa, Malé, Rotterdam and Miami; these are navigation examples, not a country coverage whitelist. Any country/city can be searched, and any supported coastal map location can be selected.
- Retrieved and validated NASA exact grids -9/179, 1/173, 4/73 on 2026-09-09, with original-response SHA-256 values in regional-examples.json. SSP245 2100 medians are 0.652m, 0.627m, 0.600m respectively, relative to 1995–2014. No neighboring cells or artificial elevation adjustments were substituted.
- Added a small-island explanation and official NASA Pacific flooding reference (https://sealevel.nasa.gov/data_tools/19/). Terrain cells may omit narrow islands, and high-tide/wave/groundwater flooding is not modeled. No color does not establish safety. All existing datum, terrain, connectivity and latitude-coverage limits still apply.
- Browser verification: 몰리브 resolves to the Maldives popup; direct sea-level action closes the popup and opens the panel; Maldives 2030 and 2130 render with grid 4/73 (2,351 newly added loaded cells at the test viewport); New Zealand search retains sea mode and year 2130. Kiribati and Tuvalu receive their exact regional grids. These counts describe loaded calculation cells, not measured inundation area.
- Responsive QA at 320×568 and 1440×900: no horizontal overflow; mobile year controls end at 566.875px, including +5/+10/+50/+100; zoom buttons and map controls do not overlap. Automated tests cover late search cancellation, generic country transfer, preserved year/reset filters and coast-click navigation.


## Risk communication and additional-water sensitivity — 2026-09-09

The user interpreted a small painted area as low real-world sea-level risk and asked about tides or exaggeration. The app now explicitly states that the map cannot establish safety. It does not enlarge the default footprint or relabel arbitrary levels as actual tides.

- A persistent map label says tides/waves are not modeled, and the panel heading says safety cannot be determined. An amber explanation names high tides, waves, storm surge and saltwater intrusion as unmodeled processes.
- An optional disclosure explains high vs low tide and provides additional-water sensitivity offsets of 0, 0.5, 1 and 2m. These user-chosen constants shift the selected projection's median and percentile levels together. They are not tide-gauge observations, tidal predictions, a hazard probability, or calibrated local water elevations. Default offset is zero.
- The map watermark and numerical labels identify the assumption while active. Calendar expansion comparisons are disabled during the experiment. Selecting a different place resets the assumption; independent ice experiments and additional-water assumptions cannot combine. Returning to default restores the exact source projection without mutation.
- No live tidal observations or global tidal model were integrated. Local datum/epoch correction, hydrodynamics, tides, waves and flood defenses still require a separate validated implementation. Source explanation: NOAA, https://oceanservice.noaa.gov/facts/high-tide-flooding.html (accessed 2026-09-09).
- Automated validation: 180 tests passed, including numerical restoration, invalid offsets, experiment separation, zero-candidate safety language and place reset. Browser QA: Maldives grid 4/73 at 2100, SSP245 median 0.60m → 1.60m with +1m → 0.60m on return; +2m gives 2.60m. 320×568 and 1440×900 had no horizontal overflow; mobile year controls end at 566.875px; the watermark does not overlap zoom or location controls. These are implementation checks, not validation of real-world inundation boundaries.


### 2026-09-09 Red/orange visibility update

Changed only the display palette: median candidates use red, upper-range candidates orange; the default year comparison uses muted red for the 2030 footprint and bright orange for additions. The comparison legend shows both colors, and added-only mode uses orange. Optional five-year intervals retain stable, distinct per-year colors within the red/orange family. Unconfirmed lowlands now use neutral gray hatching to avoid confusion with orange connected candidates. Updated all sea-level color descriptions, including ice and additional-water experiments. Projection values, thresholds, eligible cells, ocean connectivity, counted additions and the simulation limitations are unchanged. Earlier blue/cyan descriptions above document historical versions.


### 2026-09-10 Overview at country and world zoom

Removed the blank zoom-out experience while preserving the detailed classifier. The detailed layer uses native tile zooms 10–13. At rounded tile zoom 1–9 the app renders small red/orange location symbols. Both layers align with Leaflet's rounded tile zoom and its unrounded visibility/pruning limits because the map uses quarter-step zoom. The detailed minimum is 9.5; overview remains allowed up to 9.5 and is explicitly removed when the rounded tile zoom reaches 10. This prevents empty fractional-zoom intervals at the transition. Year and scenario controls remain available in the overview, including the minimum world zoom.

The reproducible overview snapshot processes 1,146 coastal zoom-6 AWS Mapzen tiles against the existing Natural Earth 1:10M land snapshot. Each 4×4 block contributes the position and elevation of its lowest eligible nonnegative land sample, rounded upward to centimetres. Pure inland/open-water tiles, unsupported coastal cells, negative coarse elevations and heights above 70m are excluded. Negative coarse values can be bathymetry misaligned with the generalized land boundary; they are withheld rather than made into apparent flooded land. The result contains 468,429 samples in a 2,810,574-byte binary, spatially bucketed for drawing. Source URLs, individual terrain tile checksums, aggregation and limitations are in the matching manifest. Generation is explicit, never performed in a user's browser. No paid API or key is used.

This overview only screens coastal lowland elevations using the selected global sea-level scenario. It does not establish sea connectivity or reproduce the detailed WorldCover mask, and it can miss narrow islands, below-sea-level land and fine terrain. Its minimum-size symbols are expressly labeled as **locations, not inundated areas**. The map watermark, status, legend and source explanation say this. A missing marker is not a safety finding. No defenses, datum correction, tides, surge or waves are added.

When a detailed tile completes without missing neighbors, the worker also returns actual eligible cell positions with their ocean-path thresholds, summarized in 8×8 cell blocks. The controller keeps at most 128 recent tile summaries, preserving confirmed negative-elevation land. On zoom-out it evaluates these summaries against their own regional projection data for the current year/scenario/experiment. They replace coarse global points inside the visited tile; finer cached tiles take precedence over coarser cached tiles, including empty summaries. This is bounded in-memory retention, not permanent storage of every visited coastline.

Regression checks cover the overview binary/hash and multiple continents, land versus water eligibility, missing connections, path thresholds, year and experiment transitions, visible detail retention after zoom-out, load retry/deduplication, world minimum zoom and fractional zoom transitions. These verify implementation; they do not validate real-world inundation boundaries or protective infrastructure.

Browser verification: Netherlands 2150 detailed candidates remained visible as location symbols after five Shift-minus zoom steps (13→9.25); returning to 9.5 restored the detailed canvas without a blank interval. The minimum world zoom (1, zoom-out button disabled) still displayed cross-continent candidates. At 320×568 the page had no horizontal overflow and the year-step controls ended at 555.875px. The 390px mobile and 1200px desktop views were also checked.
