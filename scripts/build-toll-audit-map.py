import base64
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TMP = ROOT / "tmp"
MODULES = ROOT / "node_modules"


def rows(name):
    with (TMP / name).open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def read_data():
    elements = json.loads((TMP / "osm-tol-raw.json").read_text(encoding="utf8"))["elements"]
    nodes = {e["id"]: e for e in elements if e["type"] == "node"}
    ways = {f"way/{e['id']}": e for e in elements if e["type"] == "way"}

    def geometry(way):
        return [[nodes[n]["lat"], nodes[n]["lon"]] for n in way["nodes"]]

    audit = rows("toll-access-audit.csv")
    mainline = {r["osm_ref"] for r in audit if r["reason"] == "mainline_booth"}
    ramps, restricted = [], []
    for row in audit:
        if row["reason"] not in {"unresolved_link", "restricted_way"}:
            continue
        ref = row["osm_ref"]
        way = ways[ref]
        tags = way["tags"]
        if not tags["highway"].endswith("_link"):
            continue
        target = ramps if row["reason"] == "unresolved_link" else restricted
        target.append(dict(osm_ref=ref, name=tags.get("name"), road_class=tags["highway"],
                           osm_hint=tags, line=geometry(way), service_role=row["service_role"],
                           service=row["touches_service"] == "True",
                           reason="Belum terklasifikasi" if target is ramps else "access=" + tags["access"]))

    attached = {}
    for way in ways.values():
        for n in way["nodes"]:
            attached.setdefault(n, []).append(way["tags"])

    points = {}
    for path in (ROOT / "public/data/toll-gates.geojson", TMP / "toll-access-candidate.geojson"):
        for feature in json.loads(path.read_text(encoding="utf8"))["features"]:
            p = feature["properties"]
            p["xy"] = feature["geometry"]["coordinates"][::-1]
            if "access_type" not in p:
                ref = p["id"]
                node = nodes.get(int(ref.split("/")[1]), {}) if ref.startswith("node/") else {}
                p.update(osm_ref=ref, access_type="gardu lama", osm_hint=node.get("tags", {}))
                roads = attached.get(node.get("id"), [])
                p["road_class"] = " / ".join(sorted({t["highway"] for t in roads if "highway" in t}))
                limits = sorted({t["access"] for t in roads if t.get("access") in ("no", "private")})
                if limits:
                    p["reason"] = "Ruas terhubung memiliki access=" + ", ".join(limits)
                elif node and not roads:
                    p["reason"] = "Tidak tersambung ke way di berkas Overpass"
                elif ref in mainline:
                    p["reason"] = "Gardu di jalur utama tol"
                p["name"] = p["name"] or p["osm_hint"].get("name")
            points[p["id"]] = p

    deltas = []
    for r in rows("toll-shadow-compare.csv"):
        if abs(int(r["delta"])) < 10:
            continue
        d = {k: int(r[k]) for k in ("delta", "old_score", "new_score", "old_meters", "new_meters")}
        d.update(xy=[float(r["lat"]), float(r["lon"])], old=r["old_id"], new=r["new_id"])
        if points[d["new"]]["access_type"] not in ("entry", "both"):
            raise ValueError(d)
        for side in ("old", "new"):
            points[d[side]].setdefault("cases", []).append([len(deltas) + 1, d[side + "_meters"]])
        deltas.append(d)

    old = [p for p in points.values() if p["access_type"] == "gardu lama"]
    entry = [p for p in points.values() if p["access_type"] in ("entry", "both")]
    exits = [p for p in points.values() if p["access_type"] == "exit"]
    layers = [old, entry, exits, ramps, restricted, deltas]
    counts = [len(group) for group in layers] + [sum(r["service"] for r in ramps)]
    if counts != [187, 278, 275, 346, 61, 22, 48]:
        raise ValueError(f"Jumlah fitur berbeda dari snapshot Tahap D: {counts}")
    print("Old, entry/both, exit, unresolved, restricted, delta, service:", counts)
    roads = [geometry(w) for w in ways.values() if w["tags"].get("highway") in ("motorway", "motorway_link")]
    return dict(layers=layers, roads=roads)


def main():
    leaflet = MODULES / "leaflet"
    font = MODULES / "@fontsource-variable/dm-sans"
    css = (leaflet / "dist/leaflet.css").read_text(encoding="utf8")
    for image in ("layers.png", "layers-2x.png", "marker-icon.png"):
        data = base64.b64encode((leaflet / "dist/images" / image).read_bytes()).decode()
        css = css.replace("images/" + image, "data:image/png;base64," + data)
    js = (leaflet / "dist/leaflet.js").read_text(encoding="utf8").split("//# sourceMappingURL")[0]
    licenses = "\n".join((p / "LICENSE").read_text(encoding="utf8") for p in (leaflet, font))
    woff = (font / "files/dm-sans-latin-wght-normal.woff2").read_bytes()
    payload = json.dumps(read_data(), ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    page = (HTML.replace("@CSS@", css).replace("@FONT@", base64.b64encode(woff).decode())
            .replace("@LEAFLET@", js).replace("@LICENSE@", licenses)
            .replace("@DATA@", payload.replace("<", r"\u003c")))
    path = TMP / "toll-audit-map.html"
    path.write_text(page, encoding="utf8")
    print(path, path.stat().st_size, "bytes")


HTML = r"""<!doctype html>
<html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<link rel="icon" href="data:,"><title>Audit akses tol Jabodetabek · Jangkau</title>
<!-- @LICENSE@ -->
<style>
@CSS@
@font-face{font-family:DM;src:url(data:font/woff2;base64,@FONT@);font-weight:100 1000}
*{box-sizing:border-box}
body{margin:0;display:flex;height:100dvh;color:#142137;font:14px/1.4 DM,sans-serif;font-variant-numeric:tabular-nums}
aside{width:332px;overflow:auto;padding:20px;background:white;z-index:1100;box-shadow:2px 0 12px #1421371c}
main{flex:1;position:relative;min-width:0}
#map{height:100%;background:#eff3f6;font-family:inherit}
button,select,label{color:inherit;font:inherit;cursor:pointer;min-height:44px}
button,select{background:white;border:1px solid #8390a3;border-radius:8px;padding:0 10px;font-weight:600}
button:hover,select:hover,label:hover{background:#f1f5fb}
button[aria-pressed=true],button:active{background:#334eac;color:white;border-color:#334eac}
:focus-visible{outline:3px solid #334eac;outline-offset:2px}
h1,h2,h3{margin:0;line-height:1.2}h1{font-size:24px;letter-spacing:-.8px}
h2{font-size:16px;margin:20px 0 6px}h3{font-size:17px;padding-right:12px}
small,.note{color:#526177;font-size:13px}header{display:flex;align-items:center;justify-content:space-between}
#filters{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:16px}
#filters button{font-size:13px;padding:0 3px}
label,.case{display:flex;gap:10px;align-items:center;width:100%;border:0;border-bottom:1px solid #e4e9f0;border-radius:0;text-align:left;padding:0 2px}
label b,.case b{margin-left:auto}
input{accent-color:#334eac;width:17px;height:17px;margin:0}
i{width:12px;height:12px;border-radius:50%;background:var(--c);flex-shrink:0}
.line{height:4px;border-radius:1px;width:16px}
.case span{width:26px;color:#526177;font-weight:500}
.case[aria-current=true]{background:#eaf0ff}
.note{margin:8px 0}
.tools{position:absolute;top:12px;left:12px;z-index:1000;display:flex;gap:8px}
.tools>*{box-shadow:0 2px 6px #13223b20}
#notice{position:absolute;z-index:900;bottom:30px;left:12px;background:white;padding:6px;max-width:75%;font-size:12px}
.leaflet-popup-content{font:13px/1.45 DM,sans-serif;margin:14px 18px;overflow-wrap:anywhere}
.leaflet-popup-content a{display:inline-flex;align-items:center;min-height:44px;margin-right:10px;color:#264698;font-weight:700}
.leaflet-popup-content button{display:block;width:100%;margin-top:6px;text-align:left}
.leaflet-popup-content summary{cursor:pointer;padding:8px 0;color:#264698}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}
.leaflet-bar a{min-width:44px;min-height:44px;display:grid;place-items:center}
.overview .leaflet-popup-tip-container{display:none}
.rank{background:white;border:2px solid currentColor;border-radius:6px;text-align:center;font:800 13px/22px DM,sans-serif;box-shadow:0 1px 4px #14213755}
#toggle{display:none}
@media(max-width:950px){aside{width:296px;padding:16px}}
@media(max-width:700px){
body{flex-direction:column-reverse}
aside{width:100%;max-height:55dvh;padding:10px 16px calc(10px + env(safe-area-inset-bottom))}
header{position:sticky;top:-10px;background:white;z-index:1;padding:4px 0}
h1{font-size:20px}#toggle{display:block}
aside.closed section{display:none}
.tools{top:8px;left:8px;font-size:13px}main{min-height:0}
}
</style></head><body>
<aside class="closed"><header><div><h1>Audit akses tol</h1><small>Jabodetabek · v7.8.0 · Tahap D</small></div>
<button id="toggle" aria-expanded="false" aria-controls="panel">Filter &amp; kasus</button></header>
<section id="panel"><div id="filters"></div>
<h2>Layer peta</h2><div id="layers"></div>
<div class="note">Lingkaran kosong menandai kandidat tanpa nama. Garis ungu menandai 48 ramp yang bersentuhan dengan jalan service.</div>
<h2>Kasus prioritas</h2><div id="cases"></div>
<details><summary style="cursor:pointer;padding:14px 0">Sampel lainnya</summary><div id="rest"></div></details>
<div class="note">Garis putus-putus menunjukkan jarak lurus ke gardu lama (abu-abu) dan akses baru (hijau jika skor naik, merah jika turun).</div>
</section></aside>
<main><div id="map" aria-label="Peta audit akses tol Jabodetabek"></div>
<div class="tools"><select id="base" aria-label="Peta dasar"><option>OpenStreetMap</option><option>Esri Satelit</option><option>Jaringan lokal</option></select>
<button id="reset">Lihat semua</button></div>
<div id="notice" role="status" hidden></div></main>
<script>@LEAFLET@</script>
<script>
'use strict';
const data=@DATA@;
const $=id=>document.getElementById(id);
const map=L.map('map',{preferCanvas:true,fadeAnimation:false,zoomControl:false,maxZoom:20,minZoom:5,zoomAnimation:false});
L.control.zoom({position:'bottomright'}).addTo(map);
map.attributionControl.setPrefix('Leaflet').addAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors');
const local=L.polyline(data.roads,{interactive:false,color:'#8293a8',weight:2,opacity:.65});
const bases=[
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxNativeZoom:19,maxZoom:20}),
 L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
 {maxNativeZoom:18,maxZoom:20,attribution:'Imagery © Esri, Maxar, Earthstar Geographics, GIS User Community'}),
 local
];
function base(index,failed=false){
 bases.forEach(b=>map.removeLayer(b));
 $('base').selectedIndex=index;
 bases[index].addTo(map);if(index===2)local.bringToBack();
 $('notice').hidden=!failed;
 if(failed)setTimeout(()=>$('notice').hidden=true,5000);
 $('notice').textContent=failed?'Peta dasar gagal dimuat. Coba sumber lain dari menu peta.':'';
}
bases.slice(0,2).forEach((b,i)=>{
 let loaded=0,errors=0;
 b.on('loading',()=>{loaded=errors=0});
 b.on('tileload',()=>loaded++);
 b.on('tileerror',()=>errors++);
 b.on('load',()=>{setTimeout(()=>{if(errors&&!loaded&&map.hasLayer(b))base(2,true)},0)});
});
$('base').onchange=e=>base(e.target.selectedIndex);
const [old,entry,exits,ramps,restricted,deltas]=data.layers;
const points=new Map([...old,...entry,...exits].map(p=>[p.id,p]));
const colors=['#566172','#008554','#1862cf','#dc6100','#bc1236','#334eac'];
const titles=['Gardu lama','Masuk / dua arah','Keluar','Ramp belum terklasifikasi','Ramp terbatas','Sampel |Δ| ≥ 10'];
const serviceColor='#8537b5';
const signed=n=>n>0?'+'+n:String(n);
const esc=s=>String(s??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const title=p=>p.name||'Nama belum tersedia';
const mobile=matchMedia('(max-width:700px)');
function panel(open){
 document.querySelector('aside').classList.toggle('closed',!open);
 $('toggle').ariaExpanded=String(open);
 $('toggle').textContent=open?'Tutup':'Filter & kasus';
 map.invalidateSize({pan:false});
}
$('toggle').onclick=()=>panel($('toggle').ariaExpanded!=='true');
new ResizeObserver(()=>map.invalidateSize({pan:false})).observe($('map'));
function links(xy,ref){
 const pos=xy.join(',');
 const osm=/^(node|way|relation)\/[0-9]+$/.test(ref)?ref:'#map=18/'+xy.join('/');
 return '<a target="_blank" rel="noopener" href="https://www.google.com/maps/@?api=1&amp;map_action=map&amp;center='+pos+'&amp;zoom=19&amp;basemap=satellite">Google Maps Satelit</a>'+
 '<a target="_blank" rel="noopener" href="https://www.openstreetmap.org/'+osm+'">OpenStreetMap</a>';
}
function popup(xy,html,overview=false){
 const box=L.popup({className:overview?'overview':'',autoPan:!overview,maxWidth:Math.min(315,map.getSize().x-68),maxHeight:Math.max(95,overview?Math.min(205,map.getSize().y*.63-100):map.getSize().y-155),
 autoPanPaddingTopLeft:[12,64],autoPanPaddingBottomRight:[12,32]});
 const size=map.getSize();
 const anchor=overview?map.containerPointToLatLng([size.x/2,Math.min(304,size.y*.63)]):xy;
 box.setLatLng(anchor).setContent(html).openOn(map);
 const details=box.getElement().querySelector('details');
 if(details)details.ontoggle=()=>{if(map.hasLayer(box))box.update()};
 return box.getElement();
}
function inspect(p,xy=p.xy){
 const cases=(p.cases||[]).map(([n,m])=>'#'+n+' · '+m+' m').join(' / ');
 popup(xy,'<h3>'+esc(title(p))+'</h3><div>'+esc(p.osm_ref)+'</div>'+
 '<b>access_type</b> '+esc(p.access_type||'ramp')+'<br><b>road_class</b> '+esc(p.road_class||'—')+
 '<br><b>cluster_id</b> '+esc(p.cluster_id)+
 (p.gate_names?.length?'<br><b>gate_names</b> '+p.gate_names.map(esc).join(' · '):'')+
 (p.reason?'<br>'+esc(p.reason):'')+(p.service?'<br>touches_service · '+esc(p.service_role):'')+
 (cases?'<br>Jarak sampel '+cases:'')+
 '<details><summary>osm_hint</summary><pre>'+esc(JSON.stringify(p.osm_hint,null,2))+'</pre></details>'+
 xy.join(', ')+'<br>'+links(xy,p.osm_ref));
}
function showDelta(d,overview=false){
 const n=deltas.indexOf(d)+1;
 const content=popup(d.xy,'<h3>Sampel #'+n+' · Δ '+signed(d.delta)+'</h3>'+
 'Skor '+d.old_score+' → '+d.new_score+' · '+signed(d.new_meters-d.old_meters)+' m'+
 ['old','new'].map((k,i)=>'<button data-side="'+k+'">'+(i?'Akses baru':'Gardu lama')+' · '+d[k+'_meters']+
 ' m<br>'+esc(points.get(d[k]).name||points.get(d[k]).osm_ref)+'</button>').join('')+links(d.xy),overview);
 content.querySelectorAll('[data-side]').forEach(btn=>btn.onclick=()=>focusPoint(points.get(d[btn.dataset.side])));
}
function shape(p,i,n){
 const color=colors[i];
 if(i<3){
  const hollow=i!==0&&!p.name;
  return L.circleMarker(p.xy,{radius:i?6:5,color:hollow?color:'#fff',weight:hollow?2.5:1.5,
   fillColor:hollow?'#fff':color,fillOpacity:1}).on('click',()=>inspect(p));
 }
 if(i<5){
  return L.polyline(p.line,{color:p.service?serviceColor:color,weight:p.service||i===4?6:4,
   opacity:.94,smoothFactor:0}).on('click',e=>inspect(p,[e.latlng.lat,e.latlng.lng]));
 }
 const change=p.delta>0?'#007447':'#ba1638';
 const parts=['old','new'].map((side,j)=>L.polyline([p.xy,points.get(p[side]).xy],
  {color:j?change:colors[0],weight:3,dashArray:j?'7 6':'4 5',interactive:false}));
 const icon=L.divIcon({className:'rank',iconSize:[38,26],html:'<span style="color:'+change+'">'+signed(p.delta)+'</span>'});
 parts.push(L.marker(p.xy,{icon,title:'Sampel #'+(n+1)}).on('click',()=>showDelta(p)));
 return L.layerGroup(parts);
}
const shapes=data.layers.map((group,i)=>group.map((p,n)=>shape(p,i,n)));
const checks=titles.map((text,i)=>{
 const label=document.createElement('label');
 label.innerHTML='<input type="checkbox" checked><i class="'+([3,4].includes(i)?'line':'')+
 '" style="--c:'+colors[i]+'"></i>'+text+'<b></b>';
 $('layers').append(label);
 const input=label.firstChild;
 input.onchange=()=>render(false);
 return input;
});
let mode=0;
const filters=['Semua','name: null','touches_service','|Δ| ≥ 10'].map((name,i)=>{
 const button=document.createElement('button');
 button.textContent=name;
 button.onclick=()=>select(i);
 $('filters').append(button);
 return button;
});
function matches(p,i){
 if(mode===1)return (i===1||i===2)&&!p.name;
 if(mode===2)return i===3&&p.service;
 if(mode===3)return i===5||Boolean(p.cases);
 return true;
}
function fit(coords,comparison=false){
 if(coords.length)map.fitBounds(coords,{paddingTopLeft:[comparison?54:32,comparison?Math.min(310,map.getSize().y*.63):78],paddingBottomRight:[comparison?72:48,52],maxZoom:17,animate:false});
}
function render(zoom){
 map.closePopup();
 const coords=[];
 shapes.flat().forEach(s=>map.removeLayer(s));
 for(const i of [3,4,5,0,2,1]){
  let count=0;
  data.layers[i].forEach((p,n)=>{
   if(!matches(p,i))return;
   count++;
   if(!checks[i].checked)return;
   shapes[i][n].addTo(map);
   if(p.line)coords.push(...p.line);
   else coords.push(p.xy);
  });
  checks[i].disabled=!count;
  checks[i].parentElement.lastChild.textContent=count;
 }
 if(zoom)fit(coords);
}
function select(i,zoom=true){
 mode=i;
 filters.forEach((b,n)=>b.setAttribute('aria-pressed',String(i===n)));
 checks.forEach((box,n)=>box.checked=data.layers[n].some(p=>matches(p,n)));
 document.querySelectorAll('.case').forEach(b=>b.removeAttribute('aria-current'));
 render(zoom);
}
function focusPoint(p){
 map.setView(p.xy,17,{animate:false});
 inspect(p);
}
function jump(label,n,d,point){
 const b=document.createElement('button');
 b.className='case';
 b.innerHTML='<span>'+(d?'#'+n:'')+'</span>'+esc(label)+(d?'<b style="color:'+
 (d.delta>0?'#007447':'#ba1638')+'">'+signed(d.delta)+'</b>':'');
 b.onclick=()=>{
  if(mobile.matches)panel(false);
  map.stop();
  $('notice').hidden=true;
  select(0,false);
  b.setAttribute('aria-current','true');
  if(point)return focusPoint(point);
  fit([d.xy,points.get(d.old).xy,points.get(d.new).xy],true);
  shapes[5][n-1].getLayers()[2].setZIndexOffset(1000);
  showDelta(d,true);
 };
 $(d&&!priority.has(d.xy.join(','))?'rest':'cases').append(b);
}
const priority=new Map([
 ['-6.55,106.802','Lingkar Luar Bogor'],['-6.11,106.954','node/13617975185'],
 ['-6.35,106.612','Gerbang Tol Industri'],['-6.31,106.688','Serpong / BSD'],
 ['-6.63,106.84','GT Ciawi'],['-6.27,106.878','Cililitan 2'],
 ['-6.59,106.802','GT Bogor'],['-6.55,106.764','Kayu Manis 1']
]);
jump('Kayu Manis 2 · entry',0,null,points.get('toll-access-7689987604'));
deltas.forEach((d,i)=>jump(priority.get(d.xy.join(','))||points.get(d.old).name||d.old,i+1,d));
jump('Cakung 1 · living_street',0,null,points.get('toll-access-13882124461'));
$('reset').onclick=()=>{if(mobile.matches)panel(false);select(0)};
select(0);
base(0);
</script></body></html>"""


if __name__ == "__main__":
    main()
