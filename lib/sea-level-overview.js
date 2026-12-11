import {createOverviewReader, overviewTilePoints, overviewLevels, overviewColor} from '../public/sea-level/overview.mjs';

export function mountSeaLevelOverview(map, L, onStatus = () => {}) {
  const read = createOverviewReader(), records = new Set(), summaries = new Map();
  let state, index, loading = false, error = false, active = false;
  const status = () => ({loading,error,detailRegions:summaries.size});
  function draw(record) {
    const ctx = record.canvas.getContext('2d');ctx.clearRect(0,0,256,256);
    if (!active || (!state?.data && !state?.options?.longTermLevels)) return;
    const {coords} = record, n=2**coords.z, pixels=new Uint8ClampedArray(256*256*4);
    const detail=[...summaries.values()].filter(s=>{
      const scale=2**s.coords.z;
      return (s.coords.x+1)/scale>coords.x/n && s.coords.x/scale<(coords.x+1)/n && (s.coords.y+1)/scale>coords.y/n && s.coords.y/scale<(coords.y+1)/n;
    }).map(s=>({...s,scale:2**s.coords.z,levels:overviewLevels(s.data,state.options)}));
    const put=(u,v,height,levels)=>{
      const color=overviewColor(height,levels);if(!color)return;
      const x=Math.floor((u*n-coords.x)*256),y=Math.floor((v*n-coords.y)*256);
      // Minimum visible location symbol. Never interpreted as an area polygon.
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        if(Math.abs(dx)+Math.abs(dy)>1)continue;
        const px=x+dx,py=y+dy;if(px<0||py<0||px>=256||py>=256)continue;
        pixels.set([color[0],color[1],color[2],235],(py*256+px)*4);
      }
    };
    if(index){
      const visible=overviewTilePoints(index,coords),levels=overviewLevels(state.data,state.options);
      for(const part of visible.parts)for(let i=0;i<part.length;i+=3){
        const u=(part[i]+.5)/16384,v=(part[i+1]+.5)/16384;
        if(u<visible.left||u>=visible.right||v<visible.top||v>=visible.bottom)continue;
        // More detailed visited terrain replaces the coarse samples locally,
        // including a detailed tile that contained no eligible candidates.
        if(detail.some(s=>u>=s.coords.x/s.scale&&u<(s.coords.x+1)/s.scale&&v>=s.coords.y/s.scale&&v<(s.coords.y+1)/s.scale))continue;
        put(u,v,(part[i+2]-32768)/100,levels);
      }
    }
    for(const s of detail)for(let i=0;i<s.points.length;i+=3){
      const u=(s.coords.x+(s.points[i]+.5)/256)/s.scale,v=(s.coords.y+(s.points[i+1]+.5)/256)/s.scale;
      if(detail.some(finer=>finer.scale>s.scale && u>=finer.coords.x/finer.scale && u<(finer.coords.x+1)/finer.scale && v>=finer.coords.y/finer.scale && v<(finer.coords.y+1)/finer.scale))continue;
      put(u,v,s.points[i+2],s.levels);
    }
    ctx.putImageData(new ImageData(pixels,256,256),0,0);
  }
  function redraw(){if(active)for(const record of records)draw(record);onStatus(status());}
  const Grid=L.GridLayer.extend({createTile(coords,done){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256;canvas.setAttribute('aria-hidden','true');
    const record={canvas,coords};canvas.seaOverviewRecord=record;records.add(record);draw(record);
    setTimeout(()=>done(null,canvas),0);return canvas;
  }});
  const layer=new Grid({pane:'seaLevelPane',tileSize:256,minZoom:1,maxZoom:9.5,updateWhenIdle:true,updateWhenZooming:false,keepBuffer:0,className:'seaOverviewTiles',attribution:'해안 저지대 위치 개요 · Mapzen / Natural Earth'});
  layer.on('tileunload',event=>records.delete(event.tile.seaOverviewRecord));
  function setState(next){
    state=next;active=Boolean(next.enabled&&Math.round(map.getZoom())<10);
    if(!active){if(map.hasLayer(layer))map.removeLayer(layer);records.clear();return;}
    if(!map.hasLayer(layer))map.addLayer(layer);
    redraw();
    if(!index&&!loading&&!error){loading=true;onStatus(status());read().then(value=>{index=value;error=false;}).catch(()=>{error=true;}).finally(()=>{loading=false;redraw();});}
  }
  return {
    setState,status,
    retry(){error=false;setState(state);},
    remember(coords,points,data,partial){
      if(!data || partial || !(points instanceof Float32Array) || points.length%3) return;
      const key=`${coords.z}/${coords.x}/${coords.y}`;summaries.delete(key);summaries.set(key,{coords:{...coords},points,data});
      while(summaries.size>128)summaries.delete(summaries.keys().next().value);
    }
  };
}
