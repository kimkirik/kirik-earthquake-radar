# 해수면 자료 교차 검토 · 2026-09-11

이번 변경은 국가기관의 **수치 지형자료**를 실제 계산에 연결한다. 세계의 모든 해안을 정밀 침수 예측으로 바꾸는 변경은 아니다. 해수면 상승량의 기준기간과 DEM의 수직 기준면이 아직 일치하지 않으므로, 색칠은 잠재 침수 지형 비교이며 대피·보험·부동산·도시계획 판단에 사용하면 안 된다.

## 기관별 검토와 적용

| 기관 / 공식 자료 | 성격·기준 | 이번 적용 |
| --- | --- | --- |
| [IPCC AR6 / NASA 배포](https://sealevel.nasa.gov/ipcc-ar6-sea-level-projection-tool/) | 상대 해수면 전망, 1995–2014 평균 대비, SSP·백분위별 | 기존 지역 전망 유지. 중간값·17/83백분위를 구분하고 10년 원자료 사이만 5년 보간 |
| [네덜란드 AHN](https://www.ahn.nl/kwaliteitsbeschrijving), [PDOK 서비스](https://www.pdok.nl/ogc-webservices/-/article/actueel-hoogtebestand-nederland-ahn3-) | 지면 DTM, 원자료 0.5m, NAP 기준. 물·건물 등 제외 과정에서 공백 존재 | WCS `dtm_05m`의 숫자 GeoTIFF 사용. 256² 화면 격자로 최근접 표본화; EPSG:3857·좌표 경계·단일 밴드 확인. AHN 판본/측량시기는 서비스에 의존하므로 특정 연도·AHN5라고 표시하지 않음 |
| [일본 국토지리원 GSI 목록](https://maps.gsi.go.jp/development/ichiran.html), [수치 표고 규격](https://maps.gsi.go.jp/development/demtile.html) | 국가 표고 기준, 5m 항공 레이저 / 10m DEM, PNG에 signed 24-bit 센티미터 기록 | `dem5a_png` 우선, 조각 전체가 없으면 `dem_png`. 0.01m 인코딩 단위를 정확도로 광고하지 않음. 갱신이 중단된 TXT를 사용하지 않음 |
| [ESA WorldCover](https://esa-worldcover.org/en/data-access) | 2021 v200, 10m급 토지피복 | 기존 실제 분류값 유지. 상시 수역은 색칠하지 않음. 혼합 해안·모르는 육지는 침수 면적에서 제외 |
| [NOAA Sea Level Rise Viewer](https://coast.noaa.gov/slr/), [오차 처리 방법](https://coast.noaa.gov/data/digitalcoast/pdf/slr-new-mapping-tool.pdf) | 현지 평균최고고조위 MHHW 대비 수위. 지형·조석 기준 오차와 바다 연결성 구분 | 방법과 한계 교차 검토. NASA의 평균해수면 대비 연도별 변화와 MHHW 수위 지도를 합치거나 같은 연도로 치환하지 않음. 실제 NOAA 지도를 재현했다고 표시하지 않음 |
| [KNMI'23 자료](https://www.klimaatscenarios-data.knmi.nl/), [기술자료](https://cdn.knmi.nl/system/data_center_publications/files/000/072/160/original/KNMI-publicatie24-07.pdf?1729245590=) | 네덜란드 기후 시나리오. 해수면 기준기간과 배출 시나리오를 개별 확인해야 함 | 독립 검토 자료. SSP5-8.5를 앱의 SSP3-7.0에 대응시키거나 기관별 전망을 평균 내지 않음 |
| [Deltares Zeespiegelmonitor](https://www.deltares.nl/en/expertise/areas-of-expertise/sea-level-rise/zeespiegelmonitor), [PSMSL 자료 설명](https://psmsl.org/data/obtaining/rlr.php) | 조위계 관측·상대 해수면 추세. RLR은 관측소별 기준이며 DEM의 0m가 아님 | 전망과 관측을 구분. 단기 관측 추세를 2150년까지 직선 외삽하거나 IPCC 전망에 더해 중복 계산하지 않음 |

## 계산 변경

- 네덜란드·일본 상세 계산은 줌 14까지, 기존 나머지 지역은 줌 13까지. 줌 14의 격자는 위도에 따라 약 6~10m이며, AHN의 0.5m 원자료를 0.5m 침수 경계로 보여 주는 것은 아니다. 물·육지 구분은 여전히 10m급이다.
- 국가 자료 내부의 결측 지형을 다른 DEM이나 0m로 채우지 않는다. 선택한 출처·육지 결측·출처 대체 여부를 표시한다. 대체 여부는 자료 미제공과 일시적인 실패 모두를 포함한다.
- AHN처럼 지면 DEM에서 수역 높이가 빠져 있어도, ESA에서 확인한 상시 수역은 연결 경로로 통과할 수 있다. Natural Earth의 바다 시작점만 연결을 시작하며, 호수 자체는 시작점이 아니다. 미분류 육지·고도 없는 육지·고도 없는 혼합 경계는 통과하지 않는다.
- 수위 변경은 캐시된 지형을 다시 분류한다. 새 DEM 요청은 4개 동시 처리, 조각별 제한, 취소, 서버 512KiB 제한·15초 제한을 적용한다. 국가 자료는 갱신될 수 있어 AHN 응답은 1일 캐시한다.

## 남은 한계

NAP·일본 국가 표고·Mapzen 원자료의 높이를 1995–2014 현지 평균해수면으로 변환하는 보정은 없다. 제방 운용, 수문, 배수, 미래 지반침하, 조석·파랑·폭풍해일 역시 계산하지 않는다. 정밀 지형자료도 좁은 방어시설을 화면 격자로 표본화할 때 놓칠 수 있다. 이 이유로 ‘±몇 cm 정확도’나 침수 확률을 제공하지 않는다. 세계 축소 개요는 국가 고도 자료를 전 세계에 적용한 결과가 아니며, 상세 화면에서 확인한 위치를 별도로 유지한다.

## 검증 기록

실제 PDOK 13/4189/2706 GeoTIFF와 GSI 13/7277/3226 PNG를 수신해 수치, 결측, 좌표계를 확인했다. AHN 검증 조각은 256×256, EPSG:3857, 유효 30,841칸, 최저 약 −1.084m·최고 약 21.011m이다. 이 값은 조각의 원시 고도 통계이며 침수 면적·정확도가 아니다. 수신 자료의 일부를 회귀 검증용으로 보관한다. 인공 제방·호수·결측 지형 검증은 실제 재난 예측 검증을 대신하지 않는다.
