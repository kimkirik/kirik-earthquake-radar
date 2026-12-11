const TPRCC_TABLE_SOURCE = "https://www.rccra2.org/tp-rcc/upload/userfiles/202601/Table%20Glacial%20lakes%20in%20very-high%20risk%20and%20the%20estimated%20GLOF%20propagation.pdf";
const THIRD_POLE_STUDY_SOURCE = "https://www.nature.com/articles/s41467-023-44123-z";
const GLOBAL_EXPOSURE_SOURCE = "https://www.nature.com/articles/s41467-023-36033-x";
const ICIMOD_INVENTORY_SOURCE = "https://lib.icimod.org/records/cy6vf-vnc91";
const GLOBAL_DAM_WATCH_SOURCE = "https://www.globaldamwatch.org/database";
const GLOBAL_HYDROPOWER_SOURCE = "https://globalenergymonitor.org/projects/global-hydropower-tracker";
const NASA_LHASA_SOURCE = "https://gpm.nasa.gov/applications/landslides";

// FID, region, latitude, longitude, elevation (m), area (km2), estimated volume,
// estimated maximum runout (km), estimated flood area (km2). Values reproduce the
// linked TPRCC/Third Pole table; this application does not reinterpret them as a
// probability or a site-specific engineering assessment.
const THIRD_POLE_ROWS = `
1|North Tianshan|43.14|94.3|3676|0.059702|0.64871|53.65|5.07
2|North Tianshan|43.82|88.41|3331|0.118946|1.824282|128.6|18.43
3|North Tianshan|43.81|88.28|3537|0.522605|16.8|138.3|94.82
4|North Tianshan|43.79|88.28|3482|0.170095|2.236451|95.35|20.6
5|Pamir|37.95|72.65|4525|3.067094|62.23|111.2|26.08
6|Karakoram|36.64|73.41|2728|0.17557|3.271467|49.03|7.72
7|Inner Tibet|29.91|90.06|5128|0.363681|9.727546|100.8|17.33
8|Inner Tibet|28.93|90.22|5105|0.511763|16.74|283.9|41.19
9|Western Himalaya|31.66|78.17|4269|0.359484|9.584876|43.35|5.61
10|Western Himalaya|32.5|77.55|4162|1.545607|85.45|118.5|23.51
11|Western Himalaya|34.04|75.84|4086|0.487439|15.13|43.63|10.19
12|Western Himalaya|34.92|74.52|4055|0.746247|30.5|67.54|11.23
13|Central Himalaya|28.47|85.52|4449|0.442556|13.29|97.59|6.33
14|Central Himalaya|28.49|84.49|4048|0.970394|42.51|109.9|13.85
15|Central Himalaya|28.69|83.85|4913|3.590719|302.6|131.2|16.56
16|Central Himalaya|29.93|82.21|4558|0.459728|13.86|63.23|8.27
17|Central Himalaya|29.9|81.58|3579|0.328826|8.385257|64.74|7.83
18|Central Himalaya|30.27|81.35|5212|0.511346|16.26|67.57|7.63
19|Eastern Himalaya|28.02|91.6|4823|0.400924|11.29|71.32|5.68
20|Eastern Himalaya|28.02|90.71|4878|1.660818|95.18|81.13|18.62
21|Eastern Himalaya|28.27|90.59|5423|0.480521|14.81|105.5|12.69
22|Eastern Himalaya|28.24|90.5|5605|0.223372|4.694726|89.63|6.32
23|Eastern Himalaya|28.2|90.38|5428|0.433086|12.67|105.8|15.23
24|Eastern Himalaya|27.8|89.35|4345|0.157598|2.782231|71.67|7.74
25|Eastern Himalaya|27.81|89.23|5141|0.587218|20.84|125.9|23.82
26|Eastern Himalaya|27.99|88.82|5305|1.877728|114.4|144.8|25.71
27|Eastern Himalaya|28|88.71|5247|1.26414|63.21|120.2|16.91
28|Eastern Himalaya|28.01|88.7|5220|1.080797|49.97|120.1|16.77
29|Eastern Himalaya|27.98|88.62|4960|0.577494|20.29|108|13.19
30|Eastern Himalaya|27.96|88.71|5087|0.391829|10.91|108.9|11.15
31|Eastern Himalaya|27.99|88.55|5154|0.663294|25.29|125.5|15.55
32|Eastern Himalaya|27.98|88.51|4928|0.376219|10.27|93.71|9.54
33|Eastern Himalaya|27.91|88.19|5209|1.675934|96.48|137.6|23.25
34|Eastern Himalaya|27.92|88.16|5451|0.835951|33.99|131.1|18.98
35|Eastern Himalaya|27.85|88.24|5205|0.355868|9.44062|118.2|12.2
36|Eastern Himalaya|27.82|88.25|5413|0.880342|36.73|139.2|23.45
37|Eastern Himalaya|27.96|87.82|5260|0.500128|15.73|83.37|11.42
38|Eastern Himalaya|28.19|87.64|5355|0.529949|17.16|166.1|51.37
39|Eastern Himalaya|28.21|87.47|4788|1.296583|23.12|104.3|14.41
40|Eastern Himalaya|27.9|86.93|5014|1.734423|101.6|131.4|13
41|Eastern Himalaya|27.86|86.48|4548|1.672821|96.21|91.41|12.77
42|Eastern Himalaya|27.95|86.45|5050|1.901146|116.6|83.51|13.13
43|Eastern Himalaya|28.03|86.5|5067|0.848001|34.73|84.55|12.13
44|Eastern Himalaya|28.13|86.53|4995|1.100315|51.33|89.47|12
45|Eastern Himalaya|28.11|86.86|5217|0.551969|18.24|167|37.6
46|Eastern Himalaya|28.39|86.38|5492|1.256415|62.63|452.3|119.5
47|Eastern Himalaya|28.37|86.3|5348|3.985538|353.8|477.4|117.7
48|Eastern Himalaya|28.37|86.26|5548|0.378786|10.37|116.4|10.21
49|Eastern Himalaya|28.35|86.23|5360|0.64037|22.79|137.7|14.19
50|Eastern Himalaya|28.34|86.19|5418|0.543372|18.42|99.29|14.39
51|Eastern Himalaya|28.3|86.16|5307|0.59059|21.03|130.9|11.55
52|Eastern Himalaya|28.21|85.85|4367|0.486565|15.45|87.92|7
53|Eastern Himalaya|28.32|85.84|5074|5.508161|732.2|139.5|14.9
54|Eastern Himalaya|28.36|85.87|5217|4.678417|450|181.3|18.84
55|SE Tibet|28.8|91.94|5202|0.134799|1.711606|51.05|8.4
56|SE Tibet|30.35|93.63|4449|0.265163|5.886309|25.76|4.77
57|SE Tibet|30.26|93.46|4187|0.088782|1.176399|13.79|3.72
58|SE Tibet|30.27|93.46|4077|0.707852|11.53|31.8|9.14
59|SE Tibet|30.24|93.64|4185|1.111667|52.12|59.02|17.08
60|SE Tibet|30.52|93.44|4784|1.156795|55.33|64.88|11.39
61|SE Tibet|30.2|93.8|4213|0.481646|14.86|39.23|17.63
62|SE Tibet|30.26|93.76|4039|1.003794|44.72|44.67|25.23
63|SE Tibet|30.12|94.19|3906|0.968592|46.18|57.61|30.79
64|SE Tibet|30.1|94.27|3920|0.85628|37.96|52.07|12.04
65|SE Tibet|30.94|93.81|4760|1.863648|113.1|77.95|15.18
66|SE Tibet|30.64|94.96|4362|1.354264|70.08|54.55|23.28
67|SE Tibet|30.67|94.84|4508|0.286533|6.820702|38.08|16.2
68|SE Tibet|30.67|94.7|4206|0.76097|29.52|57.67|30.56
69|SE Tibet|30.65|94.49|3971|5.42687|562.2|57.22|20.84
70|SE Tibet|30.63|94.44|4115|0.754944|29.17|59.52|20.42
71|SE Tibet|30.68|94.32|4134|0.303899|7.450082|41.44|8.54
72|SE Tibet|30.44|94.54|3306|0.374095|5.535965|25.72|8.31
73|SE Tibet|30.45|94.6|4023|2.127756|138|47.69|33.28
74|SE Tibet|30.54|94.76|3646|0.610696|22.18|53.74|25.34
75|SE Tibet|31.74|94.73|4323|0.921853|39.36|72.51|14.77
76|SE Tibet|31.76|94.65|4216|0.712686|26.76|66.45|13.83
77|SE Tibet|31.84|94.6|4855|0.340511|8.836166|54.95|7.82
78|SE Tibet|30.48|95.03|4326|0.306956|7.562777|51.04|18.04
79|Hengduan Shan|30.6|95.18|4299|1.334652|68.57|97.77|21.58
80|Hengduan Shan|30.27|95.61|4476|0.425218|12.33|69.43|11.57
81|Hengduan Shan|30.22|95.58|4345|0.886743|40.13|104.9|31.49
82|Hengduan Shan|29.99|95.87|4324|0.464866|14.37|76.73|26.87
83|Hengduan Shan|29.99|95.8|4158|0.092046|1.241865|34.74|5.12
84|Hengduan Shan|29.46|96.5|3846|0.602858|20.82|9.98|1.62
85|Hengduan Shan|29.73|96.59|4778|0.448286|13.57|65.08|15.52
`.trim();

const REGION_META = {
  "North Tianshan": { ko:"북톈산", country:"중국 신장" },
  Pamir: { ko:"파미르", country:"타지키스탄·중국 접경권" },
  Karakoram: { ko:"카라코람", country:"파키스탄 북부 산악권" },
  "Inner Tibet": { ko:"티베트 내륙", country:"중국 티베트" },
  "Western Himalaya": { ko:"서부 히말라야", country:"인도·파키스탄 히말라야권" },
  "Central Himalaya": { ko:"중부 히말라야", country:"네팔·티베트 접경권" },
  "Eastern Himalaya": { ko:"동부 히말라야", country:"네팔·인도·부탄·티베트 산악권" },
  "SE Tibet": { ko:"티베트 남동부", country:"중국 티베트" },
  "Hengduan Shan": { ko:"헝돤산맥", country:"중국 서남부" },
};

const THIRD_POLE_DETAILS = {
  14: {
    nameKo:"툴라기 빙하호",
    nameEn:"Thulagi glacial lake",
    evidenceTier:"B",
    evidenceWhy:"좌표와 잠재위험 호수 식별은 ICIMOD 연구로 교차확인했으나, 현장 공사·발파 정보는 별도 조사가 필요합니다.",
    downstreamSummary:"모델 선별표의 최대 도달거리 약 109.9㎞·홍수면적 약 13.85㎢. 건물·도로·수력시설 노출이 큰 네팔 호수군으로 별도 연구된 지점입니다.",
    developmentSummary:"하류 수력시설 영향 가능성이 연구됐으나 이 화면은 특정 공사나 운영이 붕괴를 유발한다고 판단하지 않습니다.",
    developmentScore:48,
    developmentEvidence:"하류 시설 노출 연구 있음 · 발파·터널 인과 근거 없음",
    history:"예방·완화가 필요한 네팔의 잠재위험 빙하호로 장기간 조사돼 왔습니다.",
    recentChange:"최신 국가노출 연구에서 건물·도로·기존 수력시설 영향이 큰 핵심 호수로 분류됐습니다.",
    sources:[
      {label:"ICIMOD 네팔 GLOF 국가노출 연구",url:"https://lib.icimod.org/records/a12f9-8cg98"},
      {label:"ICIMOD 힌두쿠시-히말라야 빙하호 자료",url:ICIMOD_INVENTORY_SOURCE},
    ],
  },
  33: {
    nameKo:"사우스 로낙 빙하호",
    nameEn:"South Lhonak Lake",
    evidenceTier:"A",
    evidenceWhy:"정부 발표·현장 및 위성 분석·동료평가 연구가 사건과 하류 수력시설 피해를 함께 확인합니다.",
    downstreamSummary:"2023년 GLOF가 티스타 계곡의 정착지·교량·국도·수력시설을 연쇄적으로 훼손했습니다. 연구 선별표의 최대 도달거리는 약 137.6㎞입니다.",
    developmentSummary:"하류 Teesta III 수력댐 붕괴로 피해가 확대됐다는 직접 기록이 있습니다. 다만 댐 건설이나 발파가 최초 호수붕괴를 일으켰다는 근거는 없습니다.",
    developmentScore:82,
    developmentEvidence:"하류 대형 수력시설과 연쇄피해 직접 확인 · 최초 자연 트리거와 공사 인과는 미확인",
    history:"2023년 10월 동결 측퇴석 붕괴가 호수에 충격파를 만들고 GLOF로 이어져 대규모 인명·시설 피해가 발생했습니다.",
    recentChange:"후속 연구는 실패사면의 소규모 움직임과 남은 호수의 재위험을 지적하며, 인도 당국은 GLOF 취약 댐의 설계홍수 검토를 강화했습니다.",
    currentWarning:"상시 고위험 감시 대상 · 실시간 대피경보는 인도 CWC·Sikkim 당국 원문 재확인",
    sources:[
      {label:"ICIMOD 2023 South Lhonak 종합분석",url:"https://www.icimod.org/press-release/new-scientific-study-confirms-climate-change-played-key-role-in-deadly-2023-lake-outburst-in-sikkim/"},
      {label:"인도 CWC GLOF 공식자료",url:"https://www.cwc.gov.in/en/glacial-lake-outburst-floods-glof"},
      {label:"인도 정부 GLOF 대응 발표",url:"https://www.pib.gov.in/PressReleasePage.aspx?PRID=2150261&lang=2&reg=3"},
    ],
  },
  40: {
    nameKo:"임자 초 빙하호",
    nameEn:"Imja Tsho",
    evidenceTier:"B",
    evidenceWhy:"좌표·빙하호 위험·완화사업은 다수 과학자료로 확인되지만, 이 화면에 현지 실시간 수위는 연계되지 않습니다.",
    downstreamSummary:"연구 선별표의 최대 도달거리 약 131.4㎞·홍수면적 약 13㎢. 하류 쿰부 계곡의 마을·교량·관광 기반시설을 현장별로 재조사해야 합니다.",
    developmentSummary:"호수 수위저감과 조기경보 같은 완화사업이 시행됐습니다. 발파·터널이 위험을 키웠다는 근거는 확인되지 않았습니다.",
    developmentScore:32,
    developmentEvidence:"인공 수위저감·조기경보 운영 확인 · 개발사업 피해증폭 근거는 제한적",
    history:"네팔의 대표 잠재위험 빙하호로 장기간 위험평가와 완화사업이 진행됐습니다.",
    recentChange:"완화시설이 있어도 잔여 위험과 유지관리 상태는 현지 기관의 최신 점검이 필요합니다.",
    sources:[
      {label:"ICIMOD 원격 GLOF 위험평가",url:"https://lib.icimod.org/records/k7nz3-v7h97"},
      {label:"ICIMOD 네팔 국가노출 연구",url:"https://lib.icimod.org/records/a12f9-8cg98"},
    ],
  },
  41: {
    nameKo:"초 롤파 빙하호",
    nameEn:"Tsho Rolpa",
    evidenceTier:"B",
    evidenceWhy:"잠재위험 분류와 수위저감 사업은 과학·기관 자료로 확인되지만, 현장 사면·시설 상태는 추가 조사가 필요합니다.",
    downstreamSummary:"연구 선별표의 최대 도달거리 약 91.4㎞·홍수면적 약 12.77㎢. 롤왈링·타마코시 계곡의 마을과 기반시설이 조사 대상입니다.",
    developmentSummary:"위험저감을 위해 수로를 건설해 호수 수위를 낮춘 대표 사례입니다. 하류 개발사업이 최초 GLOF를 유발했다는 뜻은 아닙니다.",
    developmentScore:38,
    developmentEvidence:"인공 배수·완화시설 확인 · 발파·터널 인과 근거 없음",
    history:"네팔에서 가장 집중적으로 조사·완화된 잠재위험 빙하호 중 하나입니다.",
    recentChange:"완화 뒤에도 잠재위험 호수로 남아 있어 시설 유지와 하류 대응계획의 최신 확인이 필요합니다.",
    sources:[
      {label:"ICIMOD 원격 GLOF 위험평가",url:"https://lib.icimod.org/records/k7nz3-v7h97"},
      {label:"ICIMOD Tsho Rolpa 지역협력 자료",url:"https://lib.icimod.org/records/bzw1f-j1m33"},
    ],
  },
};

function parseThirdPoleRows() {
  return THIRD_POLE_ROWS.split("\n").map((line) => {
    const [fid,region,lat,lng,elevationM,lakeAreaKm2,estimatedVolume,runoutKm,floodAreaKm2] = line.split("|");
    return {
      fid:Number(fid),region,lat:Number(lat),lng:Number(lng),elevationM:Number(elevationM),
      lakeAreaKm2:Number(lakeAreaKm2),estimatedVolume:Number(estimatedVolume),
      runoutKm:Number(runoutKm),floodAreaKm2:Number(floodAreaKm2),
    };
  });
}

function percentile(values, value) {
  const sorted = values.slice().sort((a,b) => a-b);
  let count = 0;
  while (count < sorted.length && sorted[count] <= value) count += 1;
  return sorted.length ? count / sorted.length : 0;
}

function scoreLabel(score) {
  if (score == null) return "미산정";
  if (score >= 85) return "매우 높음";
  if (score >= 70) return "높음";
  if (score >= 50) return "주의";
  return "관찰";
}

function buildThirdPoleSites() {
  const rows = parseThirdPoleRows();
  const volumeLogs = rows.map((row) => Math.log1p(row.estimatedVolume));
  const runoutLogs = rows.map((row) => Math.log1p(row.runoutKm));
  const floodLogs = rows.map((row) => Math.log1p(row.floodAreaKm2));
  return rows.map((row) => {
    const region = REGION_META[row.region] || {ko:row.region,country:"제3극 산악권"};
    const detail = THIRD_POLE_DETAILS[row.fid] || {};
    const naturalScore = Math.min(100,Math.round(
      70 + 12*percentile(volumeLogs,Math.log1p(row.estimatedVolume))
      + 10*percentile(runoutLogs,Math.log1p(row.runoutKm))
      + 8*percentile(floodLogs,Math.log1p(row.floodAreaKm2))
    ));
    const genericName = `제3극 고위험 빙하호 ${String(row.fid).padStart(3,"0")}`;
    const sources = [
      {label:"TPRCC 매우 높은 위험 빙하호 표",url:TPRCC_TABLE_SOURCE},
      {label:"Nature Communications 제3극 GLOF 연구",url:THIRD_POLE_STUDY_SOURCE},
      ...(detail.sources || []),
    ];
    const developmentScore = Number.isFinite(detail.developmentScore) ? detail.developmentScore : null;
    return {
      id:`tp-${String(row.fid).padStart(3,"0")}`,
      nameKo:detail.nameKo || genericName,
      nameEn:detail.nameEn || `Third Pole very-high-risk glacial lake ${row.fid}`,
      regionKo:region.ko,
      country:region.country,
      lat:row.lat,
      lng:row.lng,
      focus:detail.nameKo ? "himalaya" : "third-pole",
      category:"third-pole-glof",
      detailed:Boolean(detail.nameKo),
      naturalScore,
      naturalScoreLabel:scoreLabel(naturalScore),
      developmentScore,
      developmentScoreLabel:scoreLabel(developmentScore),
      evidence:{
        tier:detail.evidenceTier || "C",
        label:detail.evidenceTier === "A" ? "높은 신뢰" : detail.evidenceTier === "B" ? "보통 신뢰" : "선별자료",
        why:detail.evidenceWhy || "빙하호와 GLOF 전파 수치는 광역 연구표로 확인되지만, 댐·공사·마을별 현장조사는 아직 연결되지 않았습니다.",
        needsResearch:detail.evidenceTier !== "A",
      },
      hazards:{
        glacialLake:"연구에서 GLOF 감수성 ‘매우 높음’으로 분류",
        slopeDebris:"호수 유입 암석·빙하 붕괴와 급경사 토석류 경로는 현장별 추가 조사 필요",
        naturalSummary:`광역 연구의 매우 높은 GLOF 감수성 지점 · 호수면적 ${row.lakeAreaKm2.toFixed(3)}㎢ · 표고 ${Math.round(row.elevationM).toLocaleString()}m`,
      },
      development:{
        upstreamDams:"연구표에 상류 댐 정보 없음 · Global Dam Watch 대조 조사 필요",
        hydropowerStatus:detail.developmentSummary || "인근·하류 수력발전 사업을 Global Hydropower Tracker와 현지 인허가 자료로 추가 대조해야 합니다.",
        disturbanceStatus:detail.developmentEvidence || "발파·터널·채석 인과 근거 없음 · 사업 존재와 재해 원인을 혼동하지 않음",
        causationNote:"개발사업 점수는 피해가 커질 통로와 시설 노출을 보는 선별값이며, 공사가 자연재해를 일으켰다는 인과판정이 아닙니다.",
      },
      downstream:{
        summary:detail.downstreamSummary || `모델상 최대 도달거리 약 ${row.runoutKm.toFixed(1)}㎞ · 예상 홍수면적 약 ${row.floodAreaKm2.toFixed(2)}㎢. 도시·마을 이름과 인구는 현지자료 추가 조사 필요.`,
        runoutKm:row.runoutKm,
        floodAreaKm2:row.floodAreaKm2,
        places:detail.downstreamPlaces || [],
      },
      history:detail.history || "TPRCC 광역 선별표에서 매우 높은 위험군으로 확인됐습니다. 과거 개별 사고 기록은 이 자료만으로 확정하지 않습니다.",
      currentWarning:detail.currentWarning || "실시간 현지 경보 미연계 · 국가 수문·재난기관 원문 재확인 필요",
      recentChange:detail.recentChange || "2023년 제3극 연구와 2026년 공개 위험표 기준 · 이후 현장 변화는 추가 조사 필요",
      sources,
      scoreNote:"자연재해 점수는 연구의 ‘매우 높음’ 분류를 70점 바닥값으로 두고, 표의 호수체적·도달거리·홍수면적 백분위를 합한 비교용 선별지수입니다. 발생확률이 아닙니다.",
    };
  });
}

// Fifteen site-specific cases outside the 85-point Third Pole table are appended
// below. Each score is a bounded screening index with an explicit evidence note;
// missing development evidence remains null rather than being treated as zero.
function curatedSite(site) {
  const developmentScore = Number.isFinite(site.developmentScore) ? Math.round(site.developmentScore) : null;
  return {
    detailed:true,
    category:"documented-mountain-cascade",
    focus:"global",
    developmentScore,
    naturalScoreLabel:scoreLabel(site.naturalScore),
    developmentScoreLabel:scoreLabel(developmentScore),
    scoreNote:"자연재해 점수는 원천 불안정성 35·관측/모의 강도와 도달범위 30·재발/최근 변화 20·공식 경보 15점, 개발 피해증폭 점수는 시설집중 35·노동자/공사 노출 25·시설 파손·흐름 상호작용 25·감시/설계 공백 15점의 선별 루브릭을 적용했습니다. 확률이나 인과판정이 아닙니다.",
    ...site,
  };
}

const CURATED_GLOBAL_SITES = [
  curatedSite({
    id:"case-rasuwa-lhende",
    nameKo:"라수와–렌데·라수와가디 회랑",
    nameEn:"Rasuwa–Lhende/Rasuwagadhi corridor",
    regionKo:"중부 히말라야",
    country:"네팔–티베트 국경",
    lat:28.27875,lng:85.37808,focus:"himalaya",
    naturalScore:96,developmentScore:90,
    evidence:{tier:"B",label:"보통 신뢰",needsResearch:true,why:"2025·2026 사건과 하류 피해·시설은 기관자료로 확인됐지만, 2026년 발원점과 빙설/암석사태 기작은 아직 잠정입니다."},
    hazards:{glacialLake:"2025년 Purepu 빙하의 표면 빙하호 배수에 따른 GLOF가 확인됨",slopeDebris:"2026년 렌데 계곡 급류·토석류는 빙설/암석사태가 의심되지만 원인 미확정",naturalSummary:"국경 산악협곡의 반복 GLOF·빙설/암석 붕괴·토석류·하도폐색 가능성이 겹치는 현재 조사 지점"},
    development:{upstreamDams:"상류 티베트 수계의 하도폐색·임시호 가능성 조사 중 · 특정 댐 파손 확인 없음",hydropowerStatus:"Rasuwagadhi 111MW 수력발전소가 2024-12-31 상업운전을 시작했고 취수시설은 Kerung/Lende 합류부 약 400m 하류",disturbanceStatus:"4.185㎞ 도수터널과 도로·발전시설 존재만 확인 · 발파·터널이 사건을 유발했다는 증거 없음",causationNote:"높은 개발 점수는 국경항·도로·수력시설·노동자가 좁은 하류 회랑에 집중된 노출을 뜻하며, 사업을 자연재해 원인으로 판단한 값이 아닙니다."},
    downstream:{summary:"2026년 Trishuli 수위가 Galchhi에서 약 30분에 9m 상승했다는 잠정 보고가 있으며, 국경항·도로·발전시설과 여러 하류 정착지가 연쇄 노출됩니다.",places:["Timure","Syabrubesi","Betrawati","Trishuli","Rasuwa·Nuwakot·Dhading 회랑"]},
    history:"2025-07-07 GLOF 뒤 2026-08-26 대규모 급류·토석류가 같은 회랑에서 재발했습니다.",
    currentWarning:"2026-08-26 사건은 원인·상류 하도폐색·2차 홍수 가능성을 조사 중 · 네팔 정부 구조포털과 ICIMOD 최신 공지 재확인",
    recentChange:"일부 수문계측소가 유실됐고 2026 사건의 발원좌표는 아직 확정되지 않아 피해거점인 Rasuwagadhi를 지도 대표점으로 사용합니다.",
    sources:[
      {label:"ICIMOD 2026 Rasuwa 급류 잠정분석",url:"https://www.icimod.org/press-release/major-flash-flood-sweeps-through-nepals-rasuwa-district-raising-fears-of-further-downstream-flooding/"},
      {label:"WMO 네팔 연쇄·국경 홍수 위험",url:"https://wmo.int/media/news/flood-tragedy-nepal-highlights-cross-border-and-cascading-risks"},
      {label:"Rasuwagadhi 수력발전 공식 사업정보",url:"https://rghpcl.com.np/about-the-project/"},
      {label:"네팔 정부 구조·복구 현황",url:"https://rescue.opmcm.gov.np/government-efforts"},
    ],
  }),
  curatedSite({
    id:"case-chamoli-rishiganga",
    nameKo:"차몰리–리시강가·다울리강가",
    nameEn:"Chamoli–Rishiganga/Dhauliganga",
    regionKo:"서부 히말라야",
    country:"인도 우타라칸드",
    lat:30.37,lng:79.73,focus:"himalaya",
    naturalScore:97,developmentScore:93,
    evidence:{tier:"A",label:"높은 신뢰",needsResearch:false,why:"발원 암빙 붕괴·흐름 전환·수력발전 현장 피해와 노동자 노출이 동료평가·정부·사업자 자료로 교차확인됩니다."},
    hazards:{glacialLake:"빙하호 붕괴가 아니라 Ronti Peak 북사면의 대규모 암석·빙하 붕괴 사례",slopeDebris:"약 2,700만㎥의 암석·빙하가 약 1,800m 낙하해 고속 토석류로 전환",naturalSummary:"자연 암빙 붕괴가 협곡 토석류로 바뀌며 하류 발전소와 작업장을 덮친 대표 연쇄재난"},
    development:{upstreamDams:"발원부 상류 댐이 최초 원인이라는 근거 없음",hydropowerStatus:"Rishiganga 13.2MW 운영시설과 건설 중 Tapovan Vishnugad 520MW가 심각한 피해를 입음",disturbanceStatus:"Tapovan 약 12.1㎞ 도수터널 공사 확인 · 발파·터널이 산사태를 촉발했다는 증거 없음",causationNote:"사망·실종 204명 중 190명이 두 수력발전 현장 노동자였다는 분석은 개발현장 노출이 인명피해를 크게 키운 직접 근거입니다."},
    downstream:{summary:"리시강가·다울리강가 협곡의 수력발전 시설, 터널 작업자, 교량·도로와 하류 정착지가 고속 토석류에 노출됐습니다.",places:["Reni","Tapovan","Joshimath 하류 회랑"]},
    history:"2021-02-07 암석·빙하사태와 토석류로 대규모 인명·발전시설 피해가 발생했습니다.",
    currentWarning:"과거 사고 분석 지점 · 공개된 발원사면 실시간 경보는 확인되지 않아 현지 기관 재확인 필요",
    recentChange:"NTPC 2026-06-30 자료에서도 Tapovan Vishnugad 520MW는 건설 중으로 분류됩니다.",
    sources:[
      {label:"USGS 차몰리 암빙 붕괴 연구",url:"https://www.usgs.gov/publications/a-massive-rock-and-ice-avalanche-caused-2021-disaster-chamoli-indian-himalaya"},
      {label:"인도 정부 차몰리 사고 발표",url:"https://www.pib.gov.in/PressReleasePage.aspx?PRID=1696057"},
      {label:"NTPC 2026 사업현황",url:"https://ntpc.co.in/sites/default/files/conference_call/2026/OFS_Q1_FY27.pdf"},
    ],
  }),
  curatedSite({
    id:"case-thame-ngole-cho",
    nameKo:"타메–응골레 초 회랑",
    nameEn:"Thame–Ngole Cho corridor",
    regionKo:"에베레스트·쿰부 히말라야",
    country:"네팔",
    lat:27.83,lng:86.60,focus:"himalaya",
    naturalScore:90,developmentScore:58,
    evidence:{tier:"B",label:"보통 신뢰",needsResearch:true,why:"2024 연쇄붕괴와 피해는 확인됐지만, 암석사태·융해/강수·빙하붕괴 중 세부 트리거와 방출량은 연구별로 다릅니다."},
    hazards:{glacialLake:"상·하부 Ngole Cho 호수의 연쇄 붕괴가 확인됨",slopeDebris:"암석사태 또는 융해·강수·빙하붕괴가 촉발했을 가능성이 연구되지만 단일 원인은 미확정",naturalSummary:"여러 작은 빙하호가 연쇄 붕괴해 짧은 시간 안에 마을과 계곡 기반시설에 도달한 사례"},
    development:{upstreamDams:"인공댐 확인 없음 · Upper Ngole Cho 등 자연호수군 감시 필요",hydropowerStatus:"930kW Thame Khola 소수력 시설이 2024 사건으로 피해·정전을 겪음",disturbanceStatus:"발파·터널 공사가 호수 붕괴를 유발했다는 근거 없음",causationNote:"개발 점수는 소수력·교량·호텔·관광기반시설의 하류 노출을 반영하며 원인 판정이 아닙니다."},
    downstream:{summary:"2024 흐름이 Thame까지 약 22~32분 만에 도달해 주택·학교·보건소·호텔·농경지·수력시설을 훼손했습니다.",places:["Thame","Namche 방향 계곡","쿰부 관광 회랑"]},
    history:"2024년 135명 이재. 인근 Dig Tsho의 1985 GLOF도 교량 14개와 Namche 소수력을 파괴했지만 현재 Dig Tsho 위험과 혼동하지 않습니다.",
    currentWarning:"실시간 활성 경보 확인 안 됨 · Upper Ngole Cho 취약성과 지역 조기경보 구축상태 추가 확인",
    recentChange:"ICIMOD와 Project RISE가 호수 감시·지역 조기경보를 추진 중이며 세부 트리거 추정에는 자료 간 차이가 있습니다.",
    sources:[
      {label:"ICIMOD Thame GLOF 평가",url:"https://lib.icimod.org/records/8g9ze-1r153"},
      {label:"NHESS 2026 Thame 재구성",url:"https://nhess.copernicus.org/articles/26/4131/2026/"},
      {label:"SPCC Project RISE 조기경보",url:"https://www.spcc.org.np/index.php/our-engagement/project-rise-research-and-innovation-for-sustainable-everest"},
    ],
  }),
  curatedSite({
    id:"case-birch-blatten",
    nameKo:"비르히 빙하–블라텐",
    nameEn:"Birchgletscher–Blatten",
    regionKo:"스위스 알프스",
    country:"스위스",
    lat:46.402542,lng:7.838604,
    naturalScore:96,developmentScore:68,
    evidence:{tier:"A",label:"높은 신뢰",needsResearch:false,why:"ETH·WSL 현장분석과 지자체 제한구역·감시 공지가 원인 사슬, 피해, 현재 관리를 구체적으로 확인합니다."},
    hazards:{glacialLake:"붕괴물이 Lonza 강을 막아 임시호를 형성",slopeDebris:"Kleines Nesthorn 암반 붕괴가 빙하 가속과 약 1,000만 톤 이상 암석·빙하 복합붕괴로 이어짐",naturalSummary:"암반–빙하 붕괴–하천폐색–임시호가 연쇄된 2025년 알프스 복합재난"},
    development:{upstreamDams:"자연 퇴적댐·임시호 형성 · 인공 상류댐이 원인은 아님",hydropowerStatus:"하류 Ferden 저수지를 사전 저수위로 운영하고 수력발전을 중단해 홍수 완충",disturbanceStatus:"수력발전 또는 공사가 붕괴를 촉발했다는 증거 없음",causationNote:"개발 점수는 하류 저수지·발전운영과 정착지 피해의 상호작용을 반영합니다. 시설은 이번에 완화 기능도 수행했습니다."},
    downstream:{summary:"Blatten 대부분이 매몰됐고 퇴적물이 Wiler 직전까지 도달했습니다. 약 300명이 사전 대피했습니다.",places:["Blatten","Wiler","Lötschental"]},
    history:"2025-05-28 대규모 암석·빙하 붕괴와 하천폐색이 발생했습니다.",
    currentWarning:"2026-05-22 공식 공지 기준 호수·퇴적원뿔 주변 출입금지구역을 24시간 감시",
    recentChange:"2026-06-27부터 제한구역 밖 일부 건물 거주가 허용됐지만 핵심 위험구역은 관리 중입니다.",
    sources:[
      {label:"ETH·WSL Birch Glacier 분석",url:"https://www.wsl.ch/en/news/what-glacier-researchers-know-about-the-collapse-of-the-birch-glacier/"},
      {label:"ETH 좌표·사건 팩트시트",url:"https://ethz.ch/content/dam/ethz/main/news/eth-news/2025/05/250530_Birchgletscher_mf/88028-VAW-2025-06_Birchgletscher_Factsheet_20250602.pdf"},
      {label:"Lötschental 2026 제한구역 공지",url:"https://www.loetschental.ch/en/general/news/information-on-the-blatten-exclusion-zone-as-of-22052026-641"},
    ],
  }),
  curatedSite({
    id:"case-tete-rousse",
    nameKo:"테트 루스 빙하",
    nameEn:"Tête Rousse Glacier",
    regionKo:"몽블랑 알프스",
    country:"프랑스",
    lat:45.856,lng:6.82,
    naturalScore:92,developmentScore:36,
    evidence:{tier:"A",label:"높은 신뢰",needsResearch:false,why:"역사사고·빙하 내부 수포·반복 배수·하류 대피구역이 동료평가 연구와 지방정부 자료로 확인됩니다."},
    hazards:{glacialLake:"빙하 내부 수포가 갑자기 배수될 수 있는 빙하하 호수 위험",slopeDebris:"급배수 물이 얼음·토사를 동반한 급류로 전환",naturalSummary:"1892년 대형 사고 뒤에도 빙하 내부 새 물 저장부를 관측·배수하는 장기 감시 지점"},
    development:{upstreamDams:"인공댐 없음 · 펌핑·배수는 완화시설",hydropowerStatus:"직접 수력발전 연계 근거 없음",disturbanceStatus:"배수·펌핑·경보·대피시설은 위험저감 조치 · 발파·터널이 위험을 키웠다는 근거 없음",causationNote:"개발 점수는 하류 정착지 노출을 반영하며 완화시설을 위험 원인으로 세지 않습니다."},
    downstream:{summary:"Saint-Gervais·Le Fayet 방향 협곡의 약 3,000명이 연구상 위험인구로 평가됐습니다.",places:["Bionnay","Saint-Gervais","Le Fayet"]},
    history:"1892년 약 20만㎥의 물·얼음이 방출돼 약 175명이 사망했습니다.",
    currentWarning:"공개 활성경보는 확인되지 않음 · 공식 대피구역과 지속 관측 운영",
    recentChange:"2024 GPR 조사에서 상부의 새로운 물 저장부가 확인됐다는 2025 연구가 발표됐습니다.",
    sources:[
      {label:"JGR 2025 Tête Rousse 연구",url:"https://agupubs.onlinelibrary.wiley.com/doi/10.1029/2025JF008506"},
      {label:"Journal of Glaciology 수포 탐지",url:"https://www.cambridge.org/core/journals/journal-of-glaciology/article/detection-of-a-subglacial-lake-in-glacier-de-tete-rousse-mont-blanc-area-france/9368B303B61028C2E5039574FC61BB22"},
      {label:"Saint-Gervais 공식 위험예방",url:"https://tourism.saintgervais.com/town-hall/every-day/security/risk-prevention/"},
    ],
  }),
  curatedSite({
    id:"case-planpincieux",
    nameKo:"플랑팽시외 빙하",
    nameEn:"Planpincieux Glacier",
    regionKo:"몽블랑 남동 알프스",
    country:"이탈리아",
    lat:45.8575,lng:6.9733,
    naturalScore:86,developmentScore:38,
    evidence:{tier:"A",label:"높은 신뢰",needsResearch:false,why:"과거 붕괴·급경사 빙하 운동·마을과 도로 노출·레이더 감시가 연구기관과 공식 관측자료로 확인됩니다."},
    hazards:{glacialLake:"주요 위험은 빙하호보다 현수빙하 붕괴·얼음사태",slopeDebris:"평균 약 32° 급경사 다온성 빙하의 속도 증가와 균열·빙벽 붕괴",naturalSummary:"빙하 가속·빙벽 붕괴가 도로와 마을에 직접 도달할 수 있어 자동 감시되는 알프스 지점"},
    development:{upstreamDams:"상류댐 연계 없음",hydropowerStatus:"수력발전 연계 근거 없음",disturbanceStatus:"마을·도로·관광노출 확인 · 발파·터널·사업이 불안정을 일으켰다는 근거 없음",causationNote:"레이더와 자동 도로폐쇄는 위험을 줄이는 시설입니다."},
    downstream:{summary:"Planpincieux 마을과 Val Ferret 도로·관광객이 얼음사태와 계류 급류에 노출됩니다.",places:["Planpincieux","Val Ferret 도로","Courmayeur 산악회랑"]},
    history:"1929·1952·1982·2005·2017년 붕괴·영향 기록이 있습니다.",
    currentWarning:"공식 감시 운영 · 공개 페이지를 현재 활성경보로 해석하지 않음",
    recentChange:"2013년부터 카메라·레이더 감시, 2020년에는 탐지 시 도로 자동폐쇄 체계를 운영했습니다.",
    sources:[
      {label:"Journal of Glaciology Planpincieux 연구",url:"https://www.cambridge.org/core/journals/journal-of-glaciology/article/classification-and-kinematics-of-the-planpincieux-glacier-breakoffs-using-photographic-timelapse-analysis/BB20EC2D40AD704A729F7A0A38CA8A86"},
      {label:"CNR 빙하 감시 설명",url:"https://www.irpi.cnr.it/en/focus/monitoring-planpincieux-glacier/"},
      {label:"Fondazione Montagna Sicura 공식정보",url:"https://www.fondazionemontagnasicura.org/informazioni-ghiacciaio-di-planpincieux"},
    ],
  }),
  curatedSite({
    id:"case-faverges-plaine-morte",
    nameKo:"파베르주 호수–플렌 모르트",
    nameEn:"Lac des Faverges–Plaine Morte",
    regionKo:"베른 알프스",
    country:"스위스",
    lat:46.37972,lng:7.52778,
    naturalScore:83,developmentScore:28,
    evidence:{tier:"A",label:"높은 신뢰",needsResearch:false,why:"계절 호수 성장·반복 급배수·2018 피해·인공수로와 감시 결과가 과학·기관자료로 확인됩니다."},
    hazards:{glacialLake:"빙하 가장자리 호수가 계절적으로 성장한 뒤 빙하 내부 통로로 급배수",slopeDebris:"급배수 홍수가 Trüebbach 계곡에서 토사·시설 피해를 동반",naturalSummary:"반복 GLOF를 인공 배수수로·마이크로터널과 계측으로 관리하는 알프스 사례"},
    development:{upstreamDams:"자연 빙하호 · 2019 인공 배수수로는 완화시설",hydropowerStatus:"직접 수력발전 연계 근거 없음",disturbanceStatus:"마이크로터널은 위험저감 공사이며 호수 형성 원인이나 피해증폭 근거가 아님",causationNote:"개발 점수는 하류 기반시설 노출만 반영하고 완화공사에는 증폭점을 주지 않습니다."},
    downstream:{summary:"2018년 약 200만㎥ 이상 호수가 배수돼 Lenk 기반시설에 피해를 줬습니다.",places:["Lenk","Trüebbach 계곡"]},
    history:"2011년 이후 반복 배수가 기록됐습니다.",
    currentWarning:"2025-07 배수는 피해 없이 끝나 당시 즉각적 위험 없음 · 계절 감시 지속",
    recentChange:"2019년 인공수로·마이크로터널, 수위계·카메라·하천레이더를 설치했습니다.",
    sources:[
      {label:"The Cryosphere Faverges 연구",url:"https://tc.copernicus.org/articles/15/5133/2021/"},
      {label:"GeoPraevent 관측체계",url:"https://www.geopraevent.ch/project/glacial-lake-plaine-morte/?lang=en"},
      {label:"Geotest 좌표·배수공사",url:"https://www.geotest.ch/en/references/geoinformatics-and-3d-modelling/handling-of-spontaneous-glacial-lake-drainage"},
    ],
  }),
  curatedSite({
    id:"case-triftsee",
    nameKo:"트리프트 빙하–트리프트 호수",
    nameEn:"Triftgletscher–Triftsee",
    regionKo:"우리 알프스",
    country:"스위스",
    lat:46.6904,lng:8.3591,
    naturalScore:84,developmentScore:48,
    evidence:{tier:"B",label:"보통 신뢰",needsResearch:true,why:"빙하·호수 감시와 수력사업 계획은 확인되지만, 미래 저수지·터널이 위험을 물리적으로 증폭할지는 검증되지 않았습니다."},
    hazards:{glacialLake:"가파른 암반 위 빙하말단 붕괴가 Triftsee에 충격파·범람을 만들 수 있음",slopeDebris:"급경사 빙하말단의 얼음붕괴와 호수 파랑 연쇄",naturalSummary:"빙하–호수 위험경로와 대규모 신규 저수지·수력사업 계획이 공간적으로 겹쳐 추가조사가 필요한 지점"},
    development:{upstreamDams:"현재 자연호수 · 8,500만㎥급 신규 저수지 계획",hydropowerStatus:"KWO Trift 신규 저수지·발전소는 2026년에도 계획·허가/소송 단계",disturbanceStatus:"접근터널 계획 존재 · 실제 발파·터널이 빙하 불안정을 키웠다는 증거 없음",causationNote:"개발 점수는 계획사업과 위험경로의 중첩을 반영한 잠재값이며, 사업 시행이나 물리적 증폭을 확인한 값이 아닙니다."},
    downstream:{summary:"호수 방문객·현수교·산장 접근로·케이블카 하부시설과 Trift 계곡이 노출됩니다.",places:["Triftsee","Trift 현수교","Trift 계곡"]},
    history:"빙하말단 불안정 때문에 호수 압력계·레이더·카메라·경보등을 운용해 왔습니다.",
    currentWarning:"공개 활성경보 확인 안 됨 · 관측체계와 사업 인허가 최신상태 재확인 필요",
    recentChange:"2026년에도 신규 저수지·발전소 접근방식과 허가·법적 절차가 남아 있습니다.",
    sources:[
      {label:"Trift Glacier 경보체계",url:"https://www.geopraevent.ch/project/trift-glacier-monitoring/?lang=en"},
      {label:"KWO Trift 공식 사업",url:"https://www.grimselstrom.ch/projekte/neubau-speichersee-und-kraftwerk-trift"},
      {label:"Innertkirchen 2026 사업현황",url:"https://www.innertkirchen.ch/aktuellesinformationen/2705603"},
    ],
  }),
  curatedSite({
    id:"case-suicide-basin",
    nameKo:"수어사이드 분지–멘덴홀 빙하",
    nameEn:"Suicide Basin–Mendenhall Glacier",
    regionKo:"알래스카 해안산맥",
    country:"미국 알래스카",
    lat:58.4596,lng:-134.504,
    naturalScore:95,developmentScore:50,
    evidence:{tier:"A",label:"높은 신뢰",needsResearch:false,why:"NWS·NOAA·USGS의 공식 좌표, 2026 사건상태, 수위·카메라 감시와 주택·기반시설 피해가 최신 자료로 확인됩니다."},
    hazards:{glacialLake:"빙하 옆 분지의 물이 수압 임계 뒤 Mendenhall Glacier 아래로 급배수",slopeDebris:"홍수와 침식·유목이 하류 제방·하도에 추가 부담",naturalSummary:"2011년 이후 거의 매년 반복되며 2026년에도 대피권고가 내려진 도시 인접 GLOF"},
    development:{upstreamDams:"인공댐 원인 없음 · 방재 장벽계획은 완화책",hydropowerStatus:"수력발전 연계 근거 없음",disturbanceStatus:"주택·도로·교량·연료탱크는 피해대상 · 인위적 촉발 증거 없음",causationNote:"개발 점수는 Juneau 도시확장과 기반시설 노출을 반영하며 GLOF의 자연 배수기작과 분리합니다."},
    downstream:{summary:"Mendenhall Lake·River 주변 주택·도로·산책로·교량이 반복 침수되고 2026년 약 1,900가구에 대피가 권고됐습니다.",places:["Juneau Mendenhall Valley","Mendenhall Lake","Mendenhall River"]},
    history:"2011년 이후 연례 GLOF. 2024년에는 300채 이상이 영향을 받았습니다.",
    currentWarning:"NWS 2026-08-18 기준 방류 종료·호수와 하천이 flood stage 아래 · 분지는 다시 충전 중",
    recentChange:"USGS/NWS가 카메라·레이저·수위계·교량센서를 운영하고 USACE가 장기 방재계획을 추진합니다.",
    sources:[
      {label:"NWS Suicide Basin 공식상태",url:"https://www.weather.gov/aprfc/gdlData?17="},
      {label:"NOAA 2026 사건기록",url:"https://incidentnews.noaa.gov/incident/11198"},
      {label:"USGS Mendenhall GLOF 감시",url:"https://www.usgs.gov/centers/alaska-science-center/news/science-spotlight-usgs-monitoring-glacial-outburst-flood-juneau"},
    ],
  }),
  curatedSite({
    id:"case-snow-glacier",
    nameKo:"스노 빙하댐 호수–스노 강",
    nameEn:"Snow Glacier Dammed Lake–Snow River",
    regionKo:"알래스카 케나이 산맥",
    country:"미국 알래스카",
    lat:60.4862,lng:-148.931,
    naturalScore:90,developmentScore:42,
    evidence:{tier:"A",label:"높은 신뢰",needsResearch:false,why:"NWS·USGS가 발원·주기·장기 유량과 하류 인프라 노출을 관측합니다. 현재 활성여부는 공식 실시간 화면을 재확인해야 합니다."},
    hazards:{glacialLake:"Snow Glacier가 막은 호수의 빙하하 급배수",slopeDebris:"하도 이동·토사·유목이 홍수피해를 확대",naturalSummary:"대체로 1~3년 주기로 반복하고 최근 수십 년 더 잦고 빠르게 방류된 알래스카 빙하댐 호수"},
    development:{upstreamDams:"자연 빙하댐",hydropowerStatus:"수력발전 연계 근거 없음",disturbanceStatus:"고속도로·철도·전력·통신은 피해대상 · 인위적 촉발 증거 없음",causationNote:"개발 점수는 교통·유틸리티 노출만 반영합니다."},
    downstream:{summary:"Snow River 회랑의 고속도로, Alaska Railroad, 전력·통신과 연어 서식지가 반복 홍수에 노출됩니다.",places:["Snow River","Kenai Peninsula 교통회랑"]},
    history:"1949년 이후 반복 방류가 기록됐습니다.",
    currentWarning:"현재 활성 상태는 NWS 실시간 화면 재확인 필요 · 고정된 과거 공지를 실시간 경보로 표시하지 않음",
    recentChange:"USGS 분석은 빙하 박화와 함께 최근 20년 방류가 대체로 더 잦고 빠르며 커졌음을 보고합니다.",
    sources:[
      {label:"NWS Snow Glacier 공식상태",url:"https://www.weather.gov/aprfc/gdlData?10="},
      {label:"USGS Snow River 연구",url:"https://pubs.usgs.gov/publication/sir20225099/full"},
      {label:"USGS Snow River 수위계",url:"https://waterdata.usgs.gov/monitoring-location/USGS-15243900/"},
    ],
  }),
  curatedSite({
    id:"case-katla-mulakvisl",
    nameKo:"카틀라–뮬라크비슬",
    nameEn:"Katla–Múlakvísl",
    regionKo:"미르달스예퀴들",
    country:"아이슬란드",
    lat:63.633333,lng:-19.116667,
    naturalScore:88,developmentScore:35,
    evidence:{tier:"A",label:"높은 신뢰",needsResearch:false,why:"아이슬란드 기상청·화산목록이 기작, 공식 좌표, 2026년 최근 홍수와 가스·유량 변화를 관측합니다."},
    hazards:{glacialLake:"Mýrdalsjökull 아래 지열융수가 아빙하 호수에 축적됐다 급배수",slopeDebris:"jökulhlaup가 토사와 H₂S 가스를 동반할 수 있음",naturalSummary:"화산 아래 빙하하 호수 배수와 도로·교량 노출이 겹치는 최근 감시 지점"},
    development:{upstreamDams:"자연 빙하하 호수",hydropowerStatus:"수력발전 연계 근거 없음",disturbanceStatus:"Route 1·교량은 피해대상 · 인위적 촉발 증거 없음",causationNote:"빙하홍수와 화산분화를 자동으로 동일시하지 않으며 개발시설은 노출로만 평가합니다."},
    downstream:{summary:"Kötlujökull–Múlakvísl–Láguhvolar 방향의 Route 1과 교량·여행자가 노출됩니다.",places:["Múlakvísl","Láguhvolar","Route 1"]},
    history:"카틀라계 빙하홍수는 반복되며 화산활동과 연계될 때도 있지만 모든 홍수가 분화로 이어지지는 않습니다.",
    currentWarning:"IMO 2026-08-21 공지 기준 8월 18일 시작 홍수의 유량·전도도 감소, 당시 가스 미검출 · 종료는 미확정",
    recentChange:"24시간 감시 중이며 8월 21일 이후 최신 공식 공지를 다시 확인해야 합니다.",
    sources:[
      {label:"Icelandic Volcano Catalogue Katla",url:"https://icelandicvolcanoes.is/?volcano=KAT"},
      {label:"IMO Múlakvísl 2026 공지",url:"https://en.vedur.is/about-imo/news/increased-discharge-and-significant-gas-pollution-in-mulakvisl"},
    ],
  }),
  curatedSite({
    id:"case-grimsvotn",
    nameKo:"그림스뵈튼–기규크비슬",
    nameEn:"Grímsvötn–Gígjukvísl",
    regionKo:"바트나예퀴들",
    country:"아이슬란드",
    lat:64.416667,lng:-17.333333,
    naturalScore:82,developmentScore:34,
    evidence:{tier:"A",label:"높은 신뢰",needsResearch:false,why:"아이슬란드 공식 화산목록과 기상청이 빙하하 칼데라호·반복 jökulhlaup·도로 노출을 장기 관측합니다."},
    hazards:{glacialLake:"지열·표면융수로 채워진 아빙하 칼데라호가 수압 임계 뒤 급배수",slopeDebris:"빙하홍수가 Skeiðarársandur에 물·토사를 확산",naturalSummary:"거의 연례로 변한 소규모 방류와 드문 대형 홍수가 공존하는 아이슬란드 빙하하 호수"},
    development:{upstreamDams:"자연 빙하하 칼데라호",hydropowerStatus:"수력발전 연계 근거 없음",disturbanceStatus:"Route 1·교량은 피해대상 · 개발 촉발·증폭 증거 없음",causationNote:"도로·교량 노출을 반영하며 압력해제 뒤 화산분화가 반드시 발생한다고 해석하지 않습니다."},
    downstream:{summary:"Gígjukvísl 수위계, Route 1 교량과 Skeiðarársandur 평원이 노출됩니다.",places:["Gígjukvísl","Skeiðarársandur","Route 1"]},
    history:"1996년 대형 홍수로 도로·교량이 피해를 입었습니다.",
    currentWarning:"마지막 확인 사건은 2025-01-13 · 현재 활성 경보로 표시하지 않음",
    recentChange:"2021-11 이후 거의 연례 방류가 관측됐으며 최근 사건은 기반시설 영향이 없을 것으로 평가됐습니다.",
    sources:[
      {label:"Icelandic Volcano Catalogue Grímsvötn",url:"https://icelandicvolcanoes.is/?volcano=GRV"},
      {label:"IMO Grímsvötn 최근 GLOF",url:"https://en.vedur.is/about-imo/news/glacial-outburst-flood-from-grimsvotn-likely-in-progress"},
    ],
  }),
  curatedSite({
    id:"case-palcacocha",
    nameKo:"팔카코차 빙하호",
    nameEn:"Lake Palcacocha",
    regionKo:"코르디예라 블랑카",
    country:"페루",
    lat:-9.394384,lng:-77.377996,
    naturalScore:92,developmentScore:62,
    evidence:{tier:"A",label:"높은 신뢰",needsResearch:false,why:"사고·호수 위험·Huaraz 노출·2026 경보체계 유지보수 공백이 과학연구와 페루 옴부즈만 공식자료로 확인됩니다."},
    hazards:{glacialLake:"빙하·암석 낙하가 호수 충격파와 모레인 월류를 일으킬 수 있음",slopeDebris:"Quillcay 계곡을 따라 고속 홍수·토석류로 전환 가능",naturalSummary:"대형 역사사고·커진 호수·대도시 하류노출과 경보체계 유지문제가 겹치는 안데스 핵심 지점"},
    development:{upstreamDams:"인공 배수로·댐·사이펀은 위험저감 시설",hydropowerStatus:"직접 수력발전 연계 근거 없음",disturbanceStatus:"Huaraz 도시팽창으로 노출 증가 · 발파·터널 원인 근거 없음",causationNote:"높은 개발 점수는 하류 도시 노출과 경보 유지관리 공백을 반영하며 완화시설을 위험 원인으로 보지 않습니다."},
    downstream:{summary:"Paria–Quillcay를 따라 Huaraz로 연결되며 연구상 약 22,500명이 고위험 구역에 거주합니다.",places:["Huaraz","Paria","Quillcay 하천회랑"]},
    history:"1941년 GLOF로 약 2,000명 사망, 2003년 소규모 월류가 기록됐습니다.",
    currentWarning:"활성 홍수경보 아님 · 페루 옴부즈만 2026-03-06 기준 경보장비 장기 미정비·안테나 고장 개선 요청",
    recentChange:"일부 감시 장비 장애와 백업 카메라 의존이 공식 확인돼 조기경보 운영상태 점검이 필요합니다.",
    sources:[
      {label:"NHESS Palcacocha·Huaraz 노출 연구",url:"https://nhess.copernicus.org/articles/20/2175/2020/"},
      {label:"페루 옴부즈만 2026 경보체계 점검",url:"https://www.defensoria.gob.pe/ancash-defensoria-del-pueblo-solicita-al-gore-agilizar-tramites-para-mantenimiento-de-sistema-de-alerta-de-lagunas-ubicadas-sobre-huaraz/"},
      {label:"세계 GLOF 데이터베이스",url:"https://essd.copernicus.org/articles/15/2983/2023/"},
    ],
  }),
  curatedSite({
    id:"case-lake-513",
    nameKo:"빙하호 513",
    nameEn:"Lake 513",
    regionKo:"코르디예라 블랑카",
    country:"페루",
    lat:-9.212722,lng:-77.550507,
    naturalScore:83,developmentScore:42,
    evidence:{tier:"A",label:"높은 신뢰",needsResearch:false,why:"2010 월류·하류 피해·수위저감·경보 교훈이 WMO와 과학자료로 확인되지만 현재 운영상태는 재확인해야 합니다."},
    hazards:{glacialLake:"Hualcán의 빙하·암석사태가 호수에 충격파를 만들 수 있음",slopeDebris:"월류가 Pampa Shonquil 계곡의 토석성 홍수로 전환",naturalSummary:"2010 월류 피해 뒤 수위저감·조기경보를 구축한 안데스 빙하호"},
    development:{upstreamDams:"호수 수위를 약 20m 낮춘 배수터널은 완화시설",hydropowerStatus:"직접 수력발전 연계 근거 없음",disturbanceStatus:"배수터널이 위험을 키웠다는 근거 없음",causationNote:"개발 점수는 하류 도시·상수도·교량 노출과 경보운영 공백을 반영합니다."},
    downstream:{summary:"2010년 월류가 교량·상수도·도로와 농경지 약 0.7㎢를 훼손했습니다.",places:["Pampa Shonquil","Pariacaca","Carhuaz"]},
    history:"2010년 빙하·암석사태 유발 월류가 발생했으나 사망자는 없었습니다.",
    currentWarning:"공개 활성경보 확인 안 됨 · 수위저감·경보체계 현재 가동상태 재확인 필요",
    recentChange:"경보체계 교훈은 국제적으로 공유됐지만 최신 완전가동 여부는 별도 현장확인이 필요합니다.",
    sources:[
      {label:"WMO Lake 513 조기경보 사례",url:"https://wmo.int/media/magazine-article/glacier-lake-513-peru-lessons-early-warning-service-development"},
      {label:"세계 GLOF 데이터베이스",url:"https://essd.copernicus.org/articles/15/2983/2023/"},
    ],
  }),
  curatedSite({
    id:"case-safuna-alta",
    nameKo:"사푸나 알타 빙하호",
    nameEn:"Safuna Alta",
    regionKo:"코르디예라 블랑카",
    country:"페루",
    lat:-8.8425,lng:-77.618611,
    naturalScore:88,developmentScore:45,
    evidence:{tier:"B",label:"보통 신뢰",needsResearch:true,why:"2002 암석사태·호수파랑은 연구로 확인되고 하류 수력발전소 존재도 공식 확인되지만, 현재 사면·호수상태와 시설 상호작용은 추가조사가 필요합니다."},
    hazards:{glacialLake:"호수 위 불안정 암반·빙하가 큰 충격파와 월류를 만들 수 있음",slopeDebris:"2002년 800만~2,000만㎥ 암석사태가 유입돼 100m 이상 파랑을 생성",naturalSummary:"대형 암석사태–호수충격파가 실제 관측됐고 하류 발전회랑 노출을 조사해야 하는 안데스 지점"},
    development:{upstreamDams:"자연 빙하호 · 특정 인공 상류댐 연계 없음",hydropowerStatus:"하류 Quitaracsa 유역에 운영 중인 수력발전소가 공식 확인됨",disturbanceStatus:"발전소·터널이 2002 사건을 유발하거나 증폭했다는 근거 없음",causationNote:"개발 점수는 하류 발전시설의 공간적 노출만 반영하며 인과근거가 부족해 보통 신뢰로 표시합니다."},
    downstream:{summary:"Quitaracsa 강을 따라 Huallanca와 수력발전 시설 방향으로 이어집니다. 현장별 홍수경계는 추가모델링이 필요합니다.",places:["Huallanca","Quitaracsa 하류 수력회랑"]},
    history:"2002년 대규모 암석사태·충격파·월류가 있었고 즉시 하류 피해는 제한적이었습니다.",
    currentWarning:"공개 활성경보 확인 안 됨 · 현재 사면·호수·하류 시설 상태 조사 필요",
    recentChange:"운영 수력발전소 존재는 확인되지만 2002년 이후 비교 가능한 재발·감시상태는 추가 확인이 필요합니다.",
    sources:[
      {label:"Frontiers Safuna 2002 암석사태 연구",url:"https://www.frontiersin.org/journals/earth-science/articles/10.3389/feart.2021.607277/full"},
      {label:"페루 MINEM Quitaracsa 발전소",url:"https://www.gob.pe/institucion/minem/informes-publicaciones/4960533-central-hidroelectrica-quitaracsa-enersur-s-a-engie-energia-peru"},
      {label:"세계 GLOF 데이터베이스",url:"https://essd.copernicus.org/articles/15/2983/2023/"},
    ],
  }),
];

function validateSource(source) {
  if (!source || typeof source.label !== "string") return false;
  try { return new URL(source.url).protocol === "https:"; } catch { return false; }
}

export function validateCompoundRiskSites(sites) {
  const errors = [];
  if (!Array.isArray(sites) || sites.length !== 100) errors.push("exactly 100 sites required");
  const ids = new Set();
  for (const site of sites || []) {
    if (!site || typeof site.id !== "string" || ids.has(site.id)) errors.push(`invalid or duplicate id: ${site && site.id}`);
    else ids.add(site.id);
    if (!Number.isFinite(site.lat) || site.lat < -90 || site.lat > 90 || !Number.isFinite(site.lng) || site.lng < -180 || site.lng > 180) errors.push(`invalid coordinate: ${site && site.id}`);
    if (!Number.isInteger(site.naturalScore) || site.naturalScore < 0 || site.naturalScore > 100) errors.push(`invalid natural score: ${site && site.id}`);
    if (site.developmentScore != null && (!Number.isInteger(site.developmentScore) || site.developmentScore < 0 || site.developmentScore > 100)) errors.push(`invalid development score: ${site && site.id}`);
    if (!site.evidence || !["A","B","C"].includes(site.evidence.tier)) errors.push(`invalid evidence tier: ${site && site.id}`);
    if (!Array.isArray(site.sources) || site.sources.length === 0 || !site.sources.every(validateSource)) errors.push(`invalid sources: ${site && site.id}`);
    const text = JSON.stringify(site);
    if (/(발파|터널|댐)(이|가) (직접 )?(붕괴|재해|사고)의? 원인(이다|으로 확인)/.test(text)) errors.push(`unsupported causal wording: ${site && site.id}`);
  }
  return {valid:errors.length === 0,errors,count:Array.isArray(sites) ? sites.length : 0,uniqueCount:ids.size};
}

export function buildCompoundRiskPayload(now = Date.now()) {
  const sites = [...buildThirdPoleSites(),...CURATED_GLOBAL_SITES];
  const audit = validateCompoundRiskSites(sites);
  if (!audit.valid) throw new Error(`Compound-risk dataset validation failed: ${audit.errors.join("; ")}`);
  return {
    generated:now,
    datasetAsOf:"2026-08-31",
    scope:"global-screening-100-with-himalaya-detail",
    count:sites.length,
    thirdPoleCount:sites.filter((site) => site.category === "third-pole-glof").length,
    himalayaDetailedCount:sites.filter((site) => site.focus === "himalaya" && site.detailed).length,
    detailedCount:sites.filter((site) => site.detailed).length,
    coverageNote:"전 세계의 확정적 위험 순위가 아니라, 공개 근거가 비교적 명확한 100곳을 선별한 조사 시작점입니다.",
    methodology:{
      natural:"자연재해 위험 0~100은 빙하호·사면·도달거리·하류 노출을 비교하는 선별지수이며 발생확률이 아닙니다.",
      development:"개발사업 피해증폭 가능성 0~100은 댐·수력발전·터널·공사와 위험경로의 연결 근거를 평가합니다. 근거가 부족하면 0점이 아니라 ‘미산정’입니다.",
      causation:"사업이 존재한다는 사실과 재해를 촉발했다는 인과관계를 분리합니다. 직접 근거 없는 발파·터널 원인은 표시하지 않습니다.",
      reliability:"A=복수의 현장·기관·동료평가 근거, B=지점별 과학·기관자료 있으나 일부 공백, C=광역 선별자료로 추가 현장조사 필요.",
    },
    referenceSources:[
      {label:"TPRCC 매우 높은 위험 빙하호 85곳",url:TPRCC_TABLE_SOURCE},
      {label:"Nature Communications 제3극 GLOF 연구",url:THIRD_POLE_STUDY_SOURCE},
      {label:"Nature Communications 세계 GLOF 노출",url:GLOBAL_EXPOSURE_SOURCE},
      {label:"ICIMOD 빙하·빙하호 목록",url:ICIMOD_INVENTORY_SOURCE},
      {label:"Global Dam Watch",url:GLOBAL_DAM_WATCH_SOURCE},
      {label:"Global Hydropower Tracker",url:GLOBAL_HYDROPOWER_SOURCE},
      {label:"NASA LHASA 산사태 자료",url:NASA_LHASA_SOURCE},
    ],
    audit,
    sites,
  };
}

export const compoundRiskSources = {
  TPRCC_TABLE_SOURCE,
  THIRD_POLE_STUDY_SOURCE,
  GLOBAL_EXPOSURE_SOURCE,
  ICIMOD_INVENTORY_SOURCE,
  GLOBAL_DAM_WATCH_SOURCE,
  GLOBAL_HYDROPOWER_SOURCE,
  NASA_LHASA_SOURCE,
};
