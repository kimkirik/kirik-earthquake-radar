// Reviewed 2026-09-08 JST. These are dated damage reports, not live warnings.
// Points are approximate city centres; no inundation boundary is inferred.
const FDMA = 'https://www.fdma.go.jp/disaster/info/items/20260827ooame26.pdf';
const CABINET = 'https://www.bousai.go.jp/updates/r8hokuriku_ooame/pdf/260907_0800.pdf';
const CHIBA = 'https://www.bousai.go.jp/updates/r8chiba_ooame/pdf/260831_1700.pdf';
const reports = [
  {
    id:'JP-IWAKI-20260907', name:'후쿠시마현 이와키 · 9월 7일 차량 침수',
    date:'2026-09-07', published:'2026-09-07T17:00:00+09:00', lat:37.05, lng:140.89,
    causeSummary:'전선 북상으로 9월 6~7일 동일본에 강한 비가 내렸습니다. 개별 도로의 침수 경위는 별도 조사가 필요합니다.',
    impactSummary:'일본 소방청 제26보는 9월 7일 이와키시의 침수 차량에서 1명을 구조했다고 기록했습니다. 이 보고서 시점의 부상 정도와 재해 관련성은 조사 중입니다. 이후 보도와 집계는 원문에서 확인하세요.',
    sources:[{label:'일본 소방청 · 9월 7일 17시 제26보 (2쪽)',url:FDMA},{label:'일본 내각부 · 9월 7일 기상·피해 보고',url:CABINET}],
  },
  {
    id:'JP-HOKURIKU-20260827', name:'도야마·이시카와 · 8월 27일 호쿠리쿠 침수',
    date:'2026-08-27', published:'2026-09-07T08:00:00+09:00', lat:36.86, lng:136.99,
    causeSummary:'활발한 전선과 선상 강수대에 따른 기록적인 집중호우가 보고됐습니다.',
    impactSummary:'도야마·이시카와에서 주택과 시설 침수 피해가 보고됐습니다. 지도 점은 히미시 부근 대표점이며 여러 시정촌의 피해를 포함한 광역 참고 기록입니다. 9월 3일 도야마 재침수와는 별개입니다.',
    sources:[{label:'일본 내각부 · 호쿠리쿠 호우 피해 보고',url:CABINET},{label:'일본 소방청 · 피해·대응 제26보',url:FDMA}],
  },
  {
    id:'JP-FUKUI-20260830', name:'후쿠이현 · 8월 29~30일 집중호우·침수',
    date:'2026-08-29', published:'2026-09-07T08:00:00+09:00', lat:36.06, lng:136.22,
    causeSummary:'정체 전선에 따뜻하고 습한 공기가 유입되며 8월 29일 밤부터 강한 비가 이어졌습니다.',
    impactSummary:'후쿠이현에서 주택·복지시설 등의 침수가 보고됐습니다. 후쿠이시 부근 대표점으로 광역 피해 기록을 표시하며 현재 침수 여부는 확인하지 않습니다.',
    sources:[{label:'일본 내각부 · 후쿠이 호우 피해 보고',url:CABINET},{label:'일본 소방청 · 피해·대응 제26보',url:FDMA}],
  },
  {
    id:'JP-TOYAMA-20260903', aliases:['GDACS-FL-1104140'], name:'도야마현 · 9월 3일 재침수',
    date:'2026-09-03', published:'2026-09-04T11:22:08Z', lat:36.6468, lng:137.2184,
    causeSummary:'GDACS 사건 설명은 9월 3일 강한 비에 따른 도야마현의 재침수를 보고했습니다.',
    impactSummary:'도야마현에서 다시 침수가 발생했고 히미시에 대피명령이 발령됐다는 GDACS 기록입니다. 현재 대피명령의 유효 여부를 뜻하지 않습니다. 위치는 GDACS가 제공한 대표점입니다.',
    sources:[{label:'GDACS FL1104140 · 9월 3~5일 일본 홍수',url:'https://www.gdacs.org/report.aspx?eventid=1104140&episodeid=1&eventtype=FL'}],
  },
  {
    id:'JP-CHIBA-20260813', aliases:['GDACS-FL-1104090'], name:'지바현 · 8월 13일 호우·침수',
    date:'2026-08-13', published:'2026-08-31T17:00:00+09:00', lat:35.61, lng:140.11,
    causeSummary:'지바현의 기록적인 호우에 따른 침수 피해입니다.',
    impactSummary:'주택 침수와 인명 피해, 도로·전력·가스 피해가 집계됐습니다. 8월 31일 내각부 보고에서는 발령됐던 대피명령이 모두 해제된 것으로 기록했습니다. 9월 호우와 구분되는 지난 사건입니다.',
    sources:[{label:'일본 내각부 · 8월 지바 호우 (8월 31일 17시)',url:CHIBA},{label:'GDACS FL1104090 · 8월 일본 홍수',url:'https://www.gdacs.org/report.aspx?eventid=1104090&episodeid=2&eventtype=FL'}],
  },
];

export function buildVerifiedJapanFloodEvents(now=Date.now()) {
  return reports.filter(report => {
    const from=Date.parse(report.date+'T00:00:00+09:00');
    return now >= Date.parse(report.published) && now <= from+45*86400000;
  }).map(report => {
    const fromAt=Date.parse(report.date+'T00:00:00+09:00'), publishedAt=Date.parse(report.published);
    return {
      id:report.id, aliases:[report.id,...(report.aliases||[])], name:report.name,
      description:report.impactSummary, country:'Japan', iso3:'JPN', affectedCountries:['JPN'], domestic:false,
      lat:report.lat,lng:report.lng,locationPrecision:'representative-area',eventTimePrecision:'day',
      alertLevel:'Unknown',alertScore:0,isCurrent:false,isTemporary:false,status:'reported',
      fromAt,toAt:publishedAt,updatedAt:publishedAt,verifiedAt:publishedAt,
      source:'일본 공식기관·GDACS 확인 기록',sourceType:'verified-context',reportUrl:report.sources[0].url,
      geometryUrl:'',detailsUrl:'',severity:null,severityText:'',severityUnit:'',
      causeSummary:report.causeSummary,causeStatus:'reported',impactSummary:report.impactSummary,impactStatus:'reported',
      snapshot:true,contextPublishedAt:publishedAt,
      statusNote:'출처에 침수 피해가 보고된 사건입니다. 현재 침수 중인지·복구가 끝났는지는 이 기록만으로 확인할 수 없습니다.',
      sources:report.sources,
    };
  });
}
