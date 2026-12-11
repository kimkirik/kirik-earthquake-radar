import {WARMING_SOURCE, WARMING_HORIZONS, WARMING_TEMPERATURES, warmingProjection} from '../public/sea-level/warming.mjs';

export const SEA_WARMING_HTML = `<div id="seaWarmingControls" hidden>
  <div class="seaLongSelects seaWarmingSelects">
    <label><span id="seaWarmingTemperatureLabel">세기말 지구 평균 온난화</span><select id="seaWarmingTemperature" aria-label="온도 상승 조건">${WARMING_TEMPERATURES.map(t=>`<option value="${t}"${t===2?' selected':''}>+${t}°C</option>`).join('')}</select></label>
    <label>전망 시간<select id="seaWarmingHorizon" aria-label="온도별 전망 시간">${Object.entries(WARMING_HORIZONS).map(([key,p])=>`<option value="${key}"${key==='2100'?' selected':''}>${p.label}</option>`).join('')}</select></label>
  </div>
  <p id="seaWarmingSummary" class="seaWarmingSummary" role="status" aria-live="polite"></p>
  <p id="seaWarmingTimeNote" class="seaLevelNote"></p>
  <p id="seaWarmingConfidence" class="seaLevelNote"></p>
  <button id="seaWarmingMap" class="seaWarmingMap" type="button" aria-pressed="false">현재 지형에 범위 비교</button>
  <p class="seaLevelNote">지도 비교는 전 지구 평균 수치를 현재 지형 높이에 대입합니다. <strong>현지 평균해수면 기준을 보정하지 않아 실제 침수 경계가 아닙니다.</strong> 미래 지형·방어시설·침하·조석·해일은 반영하지 않습니다.</p>
  <details class="seaLevelDetails"><summary>원문 수치와 검증 근거</summary>
    <p><a href="${WARMING_SOURCE.url}" target="_blank" rel="noopener">${WARMING_SOURCE.title} · 원문 1305쪽</a>의 공개 수치입니다. NASA 지역 전망과 합산하거나 기관별 값을 평균내지 않았습니다. 2026-09-11 원문 표·본문 대조.</p>
    <p>온도는 1850–1900년 대비, 해수면은 표의 1995–2014년 기준 변화량입니다. 지금보다 추가로 그만큼 더워진다는 뜻이 아닙니다. 2050·2100년은 세기말 온난화 조건에 따른 예시 전망, 수천 년 범위는 최고 온난화에 따른 장기 반응입니다.</p>
    <div class="seaWarmingTableWrap"><table class="seaLongTable"><caption>전 지구 평균 해수면 · 원문 범위(m)</caption><thead><tr><th>온도</th><th>2100년<br>중간값 (범위)</th><th>2,000년<br>범위</th></tr></thead><tbody>${WARMING_TEMPERATURES.map(t=>{const n=warmingProjection(t,'2100'),l=warmingProjection(t,'commitment2000');return `<tr><th>+${t}°C</th><td>${n.median.toFixed(2)} (${n.lower.toFixed(2)}–${n.upper.toFixed(2)})</td><td>${l.lower}–${l.upper}</td></tr>`;}).join('')}</tbody></table></div>
    <p>2050·2100년은 17–83백분위 범위이며, 중간 신뢰도로 평가할 수 있는 과정을 반영합니다. 수천 년 범위는 낮은 신뢰도의 평가로 백분위·침수 확률이 아닙니다. 범위 상단을 가능한 최대치로 단정할 수 없습니다.</p>
    <p>수천 년 평가는 Clark 등(2016)·Van Breedam 등(2020)을 IPCC가 평가한 결과입니다. 연구별 가정 차이가 있으며, +1.5°C 장기 값은 한 연구에 근거합니다. 본문 2.3–3.1m를 앱에서 재반올림한 것이 아니라 표 9.10의 요약 범위 2–3m를 그대로 사용합니다.</p>
    <p>원문에 없는 온도·중간 연도는 보간하지 않습니다. 같은 온도라도 도달 경로와 걸리는 시간에 따라 해수면 반응이 다르므로 온도 하나로 침수 시점이나 국토 침수율을 계산하지 않습니다.</p>
  </details>
</div>`;
export const SEA_WARMING_CSS = `
.seaHorizon{grid-template-columns:repeat(3,minmax(0,1fr))}.seaHorizon button{padding:6px 3px;font-size:.8125rem;line-height:1.35}.seaHorizon small{display:block;font-size:.6875rem}.seaWarmingSelects{grid-template-columns:repeat(2,minmax(0,1fr));margin-top:8px}.seaWarmingSelects label{font-size:.8125rem}.seaWarmingSummary{margin:10px 0 0;color:#ffd3a2;font-size:1.125rem;font-weight:750;line-height:1.4}.seaWarmingMap{margin-top:10px;width:100%}.seaWarmingTableWrap{overflow-x:auto}.seaWarmingTableWrap td{white-space:normal}.seaWarmingTableWrap caption{text-align:left;margin:6px 0;color:#c2d8e2}#seaWarmingControls .seaLevelNote{line-height:1.55}
`;
