// One map workspace: each layer shares the same collapsible controls dock.
export const MAP_WORKSPACE_CSS = `
.workspaceReady{--workspace-nav:98px;--workspace-dock:340px}
html.workspaceReady,html.workspaceReady body{height:100%;overflow:hidden}
.workspaceReady .app{height:100dvh;min-height:0;overflow:hidden}
.workspaceReady header{height:46px;min-height:46px;position:relative;padding:0 14px}
.workspaceReady .brand small{display:none}.workspaceReady .brand strong{font-size:16px}.workspaceReady .logo{width:28px;height:28px}
.workspaceReady .quickNav{height:52px;min-height:52px;position:relative;top:auto;display:flex;padding:4px 12px;gap:6px;align-items:center}
.workspaceReady .quickNav>a,.workspaceReady .quickNav>button{min-height:44px;flex:0 1 auto;padding:6px 14px}
.workspaceReady .quickNav #mapHelpButton{margin-left:auto;width:44px;padding:0}
.workspaceReady .layout,.workspaceReady .layout.mapFocus{display:block;height:calc(100dvh - var(--workspace-nav));min-height:0;overflow:hidden}
.workspaceReady .layout .mapSection{display:flex;flex-direction:row;height:100%;min-height:0!important;overflow:hidden;scroll-margin-top:0}
.workspaceReady .layout .mapSection .mapCanvas{position:relative;inset:auto;flex:1 1 0;width:0;height:100%;min-width:0;min-height:0;overflow:hidden}
.workspaceReady .mapHero,.workspaceReady footer{display:none}
.workspaceReady .mapDetailPanel{flex:0 0 var(--workspace-dock);width:var(--workspace-dock);min-width:0;height:100%;background:#0b1d2a;border-left:1px solid #355368;overflow:hidden;display:flex;flex-direction:column}
.workspaceReady .mapDetailPanel[hidden]{display:none!important}
.workspaceReady [hidden]{display:none!important}
.workspaceReady .mapDetailHead{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 12px;border-bottom:1px solid #355368;flex:none;background:#102a3b}
.workspaceReady .mapDetailHead h2{font-size:14px;margin:0}.workspaceReady .mapDetailHead button{min-width:44px;min-height:44px;background:#173b50;color:#e4f7ff;border:1px solid #497083;border-radius:8px;font:inherit}
.workspaceReady .mapDetailBody{overflow:auto;min-height:0;overscroll-behavior:contain;flex:1}
.workspaceReady .layout .side{padding:10px;border:0;height:auto;overflow:visible;display:flex;flex-direction:column;gap:10px}
.workspaceReady .layout .side[hidden]{display:none!important}
.workspaceReady .side .card{margin:0;padding:12px;flex:none}.workspaceReady .side .controlsCard{order:-2}.workspaceReady .side .recentCard{order:-1}
.workspaceReady .side .statusDeck{order:1}.workspaceReady .side .timeline{order:-3}
.workspaceReady .layout .timeline{position:relative;inset:auto;width:100%;margin:0;padding:10px;border-radius:12px;box-shadow:none}
.workspaceReady .periods{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}.workspaceReady .periods button{min-height:36px;font-size:12px}
.workspaceReady .dateText b{font-size:13px}.workspaceReady .dateText small,.workspaceReady .ticks{display:none}
.workspaceReady .side .latestQuakeButton{width:100%;order:-4;min-height:36px;font-size:12px}
.workspaceReady .layerExplanation{border-top:1px solid #294556;margin-top:8px;padding-top:6px;font-size:12px;color:#b8cbd7}
.workspaceReady .layerExplanation>summary{min-height:36px;display:list-item;cursor:pointer;align-content:center;color:#d6e8f3;font-weight:650}
.workspaceReady .mapCanvas .mapActions,.workspaceReady .seaMode .mapActions{top:8px;right:8px;left:auto;display:flex;gap:6px;width:auto;pointer-events:none;z-index:550}
.workspaceReady .mapActions>*{pointer-events:auto}.workspaceReady .mapActions button,.workspaceReady .mapActions .layerMenu>summary{min-height:44px;font-size:12px}
.workspaceReady .mapDetailToggle{border:1px solid #5c899e;background:#12374beb;color:#e6f7ff;border-radius:10px;padding:8px 10px;white-space:nowrap}
.workspaceReady .mapDetailToggle[aria-expanded=true]{background:#195675;border-color:#83dcff}
.workspaceReady .layout .mapCanvas .placeSearch{top:8px;left:8px;right:230px;width:auto;max-width:340px;grid-template-columns:minmax(0,1fr) 44px}
.workspaceReady .mapCanvas .placeSearch input{min-width:0;font-size:13px;padding-left:10px}
.workspaceReady .mapCanvas .placeSearch>button{font-size:0;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23d8f8ff' stroke-width='2.4' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='6.5'/%3E%3Cpath d='m16 16 4.5 4.5'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:center;background-size:20px 20px}
.workspaceReady .mapCanvas .leaflet-control-zoom{margin-top:68px!important}
.workspaceReady .mapCanvas .mapActions .mapTools{position:absolute;top:50px;left:auto;right:0;width:min(330px,calc(100vw - 24px));max-height:calc(100dvh - var(--workspace-nav) - 76px);overflow:auto}
.workspaceReady .mapCanvas.menuOpen{z-index:auto}.workspaceReady .mapCanvas.menuOpen .placeSearch{visibility:visible}
.workspaceReady .mapModeStatus{font-size:12px;line-height:1.45}.workspaceReady .mapModeChoices button{min-height:44px}
.workspaceReady .layout .seaLevelPanel{width:100%;height:auto;max-height:none;overflow:visible;padding:10px 12px;border:0}
.workspaceReady .seaLevelHead{position:static;padding:0 0 8px;gap:6px}.workspaceReady .seaLevelHead>div:first-child{max-width:none;width:100%}
.workspaceReady #seaLevelClose{display:none}.workspaceReady #seaLevelMode{display:none}
.workspaceReady .seaLevelHead h2{font-size:13px}.workspaceReady .seaLevelHead .seaRiskBadge{font-size:12px}
.workspaceReady .seaLevelHead select{max-width:none}.workspaceReady .seaHorizon{gap:4px;margin:4px 0 0}
.workspaceReady .seaHorizon button{padding:5px 2px;font-size:12px}.workspaceReady .seaHorizon small{font-size:10px}
.workspaceReady .seaLevelGrid{grid-template-columns:1fr;gap:10px;margin:10px 0}.workspaceReady .seaLevelMetrics{gap:16px}
.workspaceReady .seaLevelNote,.workspaceReady .seaLevelStatus{font-size:12px;line-height:1.5}
.workspaceReady .seaLevelPanel .seaRiskNotice{padding:7px 8px}.workspaceReady .seaLevelYearHead output{font-size:20px}
.workspaceReady .seaLevelDetails>summary{min-height:44px;align-content:center;font-size:12px}
.workspaceReady .seaMode .seaRiskOverlay{left:8px;max-width:calc(100% - 70px);font-size:11px;padding:4px 7px;bottom:calc(var(--attribution-height,30px) + 8px)}
.workspaceReady .seaLevelYearSteps button,.workspaceReady .seaLevelTicks button{font-size:12px}
.workspaceReady .side select,.workspaceReady .side input{font-size:14px;min-height:44px}
.workspaceReady .side .filters label,.workspaceReady .monthlyFilters button{font-size:12px}
@media(orientation:landscape) and (max-height:600px){
 .workspaceReady{--workspace-nav:48px;--workspace-dock:320px}
 .workspaceReady header{display:none}.workspaceReady .quickNav{height:48px;min-height:48px;padding:2px max(8px,env(safe-area-inset-right)) 2px max(8px,env(safe-area-inset-left));gap:4px}
 .workspaceReady .quickNav>a,.workspaceReady .quickNav>button{padding:4px 12px}
 .workspaceReady .mapDetailHead{padding:2px 8px}.workspaceReady .mapDetailHead h2{font-size:13px}
 .workspaceReady .layout .mapCanvas .placeSearch{right:204px}
 .workspaceReady .mapActions .layerMenu>summary{padding:8px}.workspaceReady .mapDetailToggle{padding:8px}
}
@media(orientation:portrait){
 .workspaceReady{--workspace-nav:98px}.workspaceReady header .source{max-width:48%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 .workspaceReady .quickNav{padding:4px 8px;gap:4px}.workspaceReady .quickNav>a,.workspaceReady .quickNav>button{padding:4px 8px;font-size:12px}
 .workspaceReady .layout .mapSection{flex-direction:column}
 .workspaceReady .layout .mapSection .mapCanvas{width:100%;height:0;min-height:0}
 .workspaceReady .mapDetailPanel{flex:0 0 48%;width:100%;height:48%;border-left:0;border-top:1px solid #355368}
 .workspaceReady .layout .mapCanvas .placeSearch{top:60px;left:8px;right:8px;max-width:none}
 .workspaceReady .mapCanvas .mapActions{left:8px;justify-content:space-between}
 .workspaceReady .mapCanvas .leaflet-control-zoom{margin-top:114px!important}
 .workspaceReady .mapCanvas .mapActions .mapTools{width:min(330px,calc(100vw - 16px));max-height:calc(100dvh - 174px)}
 .workspaceReady .mapCanvas.menuOpen .placeSearch{visibility:hidden}
 .workspaceReady .seaLevelGrid{grid-template-columns:1fr}
}
@media(orientation:landscape) and (max-width:740px){.workspaceReady{--workspace-dock:280px}.workspaceReady .layout.detailsOpen .placeSearch{display:none}.workspaceReady .mapDetailToggle{max-width:146px;overflow:hidden;text-overflow:ellipsis}}
@media(orientation:portrait){
 html.workspaceReady.tabletLandscapeLocked .app{height:var(--tablet-landscape-height,100dvw)}
 html.workspaceReady.tabletLandscapeLocked .layout{display:block;height:calc(var(--tablet-landscape-height,100dvw) - 98px)}
 html.workspaceReady.tabletLandscapeLocked header{height:46px;min-height:46px}
 html.workspaceReady.tabletLandscapeLocked .layout .mapSection{flex-direction:row}
 html.workspaceReady.tabletLandscapeLocked .layout .mapCanvas{width:0;height:100%}
 html.workspaceReady.tabletLandscapeLocked .mapDetailPanel{flex:0 0 340px;width:340px;height:100%;border-top:0;border-left:1px solid #355368}
 html.workspaceReady.tabletLandscapeLocked .mapCanvas .mapActions{left:auto;right:8px;top:8px}
 html.workspaceReady.tabletLandscapeLocked .layout .mapCanvas .placeSearch{top:8px;right:230px;max-width:340px}
 html.workspaceReady.tabletLandscapeLocked .mapCanvas .leaflet-control-zoom{margin-top:68px!important}
 html.workspaceReady.tabletLandscapeLocked .mapCanvas .mapTools{max-height:calc(var(--tablet-landscape-height,100dvw) - 170px)}
}
`;

export function mountMapWorkspace(document, window) {
  const section = document.querySelector('.mapSection');
  const side = document.querySelector('.side');
  const sea = document.getElementById('seaLevelPanel');
  const layout = document.querySelector('.layout');
  const menu = document.querySelector('.layerMenu');
  const panel = document.createElement('section');
  panel.id = 'mapDetailPanel'; panel.className = 'mapDetailPanel'; panel.hidden = true;
  panel.setAttribute('aria-labelledby', 'mapDetailTitle');
  panel.innerHTML = '<div class="mapDetailHead"><h2 id="mapDetailTitle">지진 설정·목록</h2><button type="button" aria-label="레이어 패널 접기">×</button></div><div class="mapDetailBody"></div>';
  const body = panel.querySelector('.mapDetailBody');
  body.append(side, sea); section.append(panel);
  side.prepend(document.querySelector('.timeline'), document.getElementById('latestQuakeButton'));
  const quakeOptions=menu.querySelector('[data-map-for="earthquake"]');
  const floodOptions=menu.querySelector('[data-map-for="flood"]');
  if(quakeOptions) side.querySelector('.controlsCard').append(quakeOptions);
  if(floodOptions) document.getElementById('mapModeCard').append(floodOptions);
  document.querySelector('.quickNav').append(document.getElementById('mapHelpButton'));
  const toggle = document.createElement('button');
  toggle.type = 'button'; toggle.id = 'mapDetailToggle'; toggle.className = 'mapDetailToggle';
  toggle.setAttribute('aria-controls', panel.id); toggle.setAttribute('aria-expanded', 'false');
  document.querySelector('.mapActions').append(toggle);
  let current = null;
  const labels = {earthquake:'지진 설정·목록',month:'1개월 재난 필터',flood:'홍수 목록',wildfire:'산불 목록',typhoon:'태풍 정보',volcano:'화산 검색·필터',sea:'해수면 설정',issue:'새 재난 소식',compound:'취약지 정보',none:'지도만'};
  function setOpen(open, focus) {
    open = !!open && current !== 'none';
    panel.hidden = !open; layout.classList.toggle('detailsOpen', open);
    toggle.setAttribute('aria-expanded', String(open));
    if (open) { menu.open = false; if (focus) panel.querySelector('button').focus({preventScroll:true}); }
    else if (panel.contains(document.activeElement)) (current==='none' ? menu.querySelector('summary') : toggle).focus({preventScroll:true});
    // Existing map ResizeObserver preserves the center and zoom when the dock resizes it.
  }
  toggle.addEventListener('click', () => setOpen(panel.hidden, true));
  let lastPanelCloseAt = 0;
  const closePanel = event => {
    // Touch browsers can suppress a synthetic click after a map drag. Closing on
    // pointerup keeps the panel's X reliable without waiting for that click.
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const now = Date.now();
    if (now - lastPanelCloseAt < 300) return;
    lastPanelCloseAt = now;
    setOpen(false);
  };
  const closeButton = panel.querySelector('.mapDetailHead button');
  closeButton.addEventListener('pointerdown', event => event.stopPropagation());
  closeButton.addEventListener('pointerup', closePanel);
  closeButton.addEventListener('click', closePanel);
  panel.addEventListener('keydown', event => {if(event.key==='Escape'){event.stopPropagation();setOpen(false)}});
  menu.addEventListener('toggle', () => {if(menu.open) setOpen(false)});
  // Preserve all source text while keeping optional analysis out of the main flow.
  function fold(node, title) {
    if (!node) return;
    const detail = document.createElement('details'); detail.className = 'layerExplanation';
    const summary = document.createElement('summary'); summary.textContent = title;
    node.before(detail); detail.append(summary, node);
  }
  fold(document.getElementById('mapModeDescription'), '자료 범위·출처');
  for (const selector of ['.activityCard','.outlookCard','.surgeCard','.comparisonCard','.statusDeck']) {
    const card = side.querySelector(selector); if (!card) continue;
    const title = card.querySelector('h2');
    const detail = document.createElement('details'); detail.className='layerExplanation';
    const summary = document.createElement('summary'); summary.textContent=title ? title.textContent : '공식 자료 상태';
    const children=Array.from(card.childNodes); detail.append(summary,...children); card.append(detail);
    if(title) title.hidden=true;
  }
  document.documentElement.classList.add('workspaceReady');
  return {
    open: () => setOpen(true),
    setMode(kind) {
      const changed=current!==kind; current=kind;
      layout.dataset.mapMode=kind;
      toggle.textContent=labels[kind]+' ☷'; toggle.hidden=kind==='none';
      document.getElementById('mapDetailTitle').textContent=labels[kind];
      if(changed){body.scrollTop=0;setOpen(kind==='sea');menu.open=false;}
      if(kind==='none')setOpen(false);
    }
  };
}
