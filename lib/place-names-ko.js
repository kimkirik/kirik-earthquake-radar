import { COUNTRY_NAMES_KO } from './place-names-ko-data.js';

// Display only: never change source names, coordinates, IDs, or search queries.
export function createPlaceNamesKo(countries) {
  const places = {
    'off the east coast of Honshu': '혼슈 동쪽 해역', 'off the west coast of Honshu': '혼슈 서쪽 해역',
    'Kermadec Islands': '케르마데크 제도', 'Macquarie Island': '매쿼리섬',
    'Bonin Islands': '오가사와라 제도', 'Izu Islands': '이즈 제도', 'Ryukyu Islands': '류큐 제도',
    'Kuril Islands': '쿠릴 열도', 'Aleutian Islands': '알류샨 열도', 'Fiji Islands': '피지 제도',
    'South Sandwich Islands': '사우스샌드위치 제도', 'South Shetland Islands': '사우스셰틀랜드 제도',
    'Mariana Islands': '마리아나 제도', 'Mid-Atlantic Ridge': '대서양 중앙 해령',
    'East Pacific Rise': '동태평양 해팽', 'Pacific-Antarctic Ridge': '태평양·남극 해령',
    'Indian Ocean': '인도양', 'Pacific Ocean': '태평양', 'Atlantic Ocean': '대서양',
    'Sea of Japan': '동해', 'East Sea': '동해', 'Dokdo': '독도', 'Liancourt Rocks': '독도', 'Takeshima': '독도', 'South China Sea': '남중국해', 'Philippine Sea': '필리핀해',
    'Gulf of California': '캘리포니아만', 'Gulf of Alaska': '알래스카만', 'Gulf of Aden': '아덴만',
    'Banda Sea': '반다해', 'Molucca Sea': '몰루카해', 'Flores Sea': '플로레스해', 'Celebes Sea': '술라웨시해',
    'Bismarck Sea': '비스마르크해', 'Coral Sea': '산호해', 'Mediterranean Sea': '지중해',
    'Kamchatka Peninsula': '캄차카반도', 'Alaska Peninsula': '알래스카반도',
    'Severo-Kuril’sk': '세베로쿠릴스크', 'Severo-Kurilsk': '세베로쿠릴스크',
    'Hokkaido': '홋카이도', 'Honshu': '혼슈', 'Kyushu': '규슈', 'Shikoku': '시코쿠',
    'Tokyo': '도쿄', 'Osaka': '오사카', 'Okinawa': '오키나와', 'Fukushima': '후쿠시마', 'Miyagi': '미야기',
    'Hawaii': '하와이', 'Alaska': '알래스카', 'California': '캘리포니아', 'Oregon': '오리건',
    'Washington': '워싱턴', 'Nevada': '네바다', 'Texas': '텍사스', 'Oklahoma': '오클라호마',
    'New Mexico': '뉴멕시코', 'Montana': '몬태나', 'Utah': '유타', 'Idaho': '아이다호',
    'British Columbia': '브리티시컬럼비아', 'Alberta': '앨버타', 'Saskatchewan': '서스캐처원',
    'Sumatra': '수마트라', 'Java': '자바', 'Sulawesi': '술라웨시', 'Luzon': '루손', 'Mindanao': '민다나오',
    'Bali': '발리', 'Lombok': '롬복', 'Sumbawa': '숨바와', 'Banda': '반다', 'Flores': '플로레스',
    'Kilauea': '킬라우에아', 'Kīlauea': '킬라우에아', 'Mauna Loa': '마우나로아',
    'Great Sitkin': '그레이트싯킨', 'Shishaldin': '시샬딘', 'Semeru': '스메루', 'Merapi': '므라피',
    'Sakurajima': '사쿠라지마', 'Etna': '에트나', 'Stromboli': '스트롬볼리', 'Popocatepetl': '포포카테페틀',
    'Reykjanes': '레이캬네스', 'Reykjavik': '레이캬비크',
    'Rasuwa': '라수와', 'Bhote Koshi': '보테코시', 'Kathmandu': '카트만두',
    'Seoul': '서울', 'Busan': '부산', 'Incheon': '인천', 'Jeju': '제주',
    'Amsterdam': '암스테르담', 'Rotterdam': '로테르담', 'Malé': '말레', 'Male': '말레',
  };
  const lookup = Object.assign(Object.create(null), countries, places);
  const keys = Object.keys(lookup).filter(k => k.length > 3).sort((a,b) => b.length-a.length);
  const matcher = new RegExp('(^|[^A-Za-zÀ-ž])(' + keys.map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|') + ')(?=$|[^A-Za-zÀ-ž])', 'gi');
  const lower = Object.fromEntries(Object.entries(lookup).map(([key,value])=>[key.toLowerCase(),value]));
  const directions = {N:'북쪽',NNE:'북북동쪽',NE:'북동쪽',ENE:'동북동쪽',E:'동쪽',ESE:'동남동쪽',SE:'남동쪽',SSE:'남남동쪽',S:'남쪽',SSW:'남남서쪽',SW:'남서쪽',WSW:'서남서쪽',W:'서쪽',WNW:'서북서쪽',NW:'북서쪽',NNW:'북북서쪽'};
  const cardinal = {north:'북쪽',south:'남쪽',east:'동쪽',west:'서쪽',northern:'북부',southern:'남부',eastern:'동부',western:'서부',central:'중부'};
  const cache = new Map();
  function place(value) {
    const input=String(value||'').trim();
    if(!input)return '';
    if(cache.has(input))return cache.get(input);
    if(lookup[input])return lookup[input];
    const distance=input.match(/^(\d+(?:\.\d+)?)\s*km\s+(NNE|ENE|ESE|SSE|SSW|WSW|WNW|NNW|NE|SE|SW|NW|N|E|S|W)\s+of\s+(.+)$/i);
    let result;
    if(distance)result=place(distance[3])+'에서 '+directions[distance[2].toUpperCase()]+' '+distance[1]+'㎞';
    else {
      result=input.replace(matcher,(_,before,key)=>before+lower[key.toLowerCase()]);
      result=result.replace(/^(north|south|east|west) of (.+)$/i,(_,direction,name)=>name+' '+cardinal[direction.toLowerCase()]+' 지역');
      result=result.replace(/^(northern|southern|eastern|western|central) (.+)$/i,(_,direction,name)=>name+' '+cardinal[direction.toLowerCase()]);
      result=result.replace(/^near the coast of (.+)$/i,(_,name)=>name+' 해안 인근').replace(/\boffshore\b/gi,'앞바다').replace(/\bregion\b/gi,'지역');
      result=result.replace(/\bWildfire in\s*/gi,'산불 · ').replace(/\bFlood in\s*/gi,'홍수 · ').replace(/\bflash flood\b/gi,'급류 홍수').replace(/\bVolcano\b/gi,'화산');
      result=result.replace(/\s+,/g,',').trim();
    }
    if(cache.size>=2000)cache.clear();
    cache.set(input,result);
    return result;
  }
  function country(value,iso3) {
    const name=String(value||'').trim();
    if(name==='Location identified by NASA EONET')return 'NASA 확인 위치';
    if(name==='Location identified by Copernicus EMS')return 'Copernicus 확인 위치';
    // Prefer a named multi-country report over its first country's ISO code.
    if(name)return lookup[name]||place(name);
    return lookup[iso3]||'지역 미상';
  }
  return {place,country};
}

export const placeNamesKo = createPlaceNamesKo(COUNTRY_NAMES_KO);
export { COUNTRY_NAMES_KO };
