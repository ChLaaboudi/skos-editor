/* Classifications published in Cellar, through the web routes of classif-mcp (/skos/schemes, /skos/scheme).
   A web page cannot query Cellar itself: it does not allow calls from other sites (CORS). */
window.CELLAR=(()=>{
const KEY='skos-editor-cellar';
let cfg={server:'',langs:'en'},cat=null;
try{cfg={...cfg,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(cfg))}catch(e){}};
function setServer(v){v=v.trim();if(v&&!/^[a-z]+:\/\//i.test(v))v='https://'+v;if(v!==cfg.server){cfg.server=v;cat=null;save()}}
function setLangs(v){
  const l=[...new Set(v.toLowerCase().split(/[\s,;]+/).filter(Boolean))];
  if(!l.length)l.push('en');
  if(l.length>5||!l.every(x=>/^[a-z]{2,3}$/.test(x)))throw new Error('the languages must be 1 to 5 codes, such as en fr');
  cfg.langs=l.join(' ');save()}
// the address of the connector (https://host/mcp?key=...) gives the host and the key
function call(route,params){
  let u;try{u=new URL(cfg.server)}catch(e){throw new Error('the address of classif-mcp is not a web address')}
  if(u.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(u.hostname))throw new Error('the address of classif-mcp must start with https://');
  const key=u.searchParams.get('key'),to=new URL(u.pathname.replace(/\/+$/,'').replace(/\/mcp$/,'')+'/skos/'+route,u.origin);
  for(const [k,v] of Object.entries(params||{}))to.searchParams.set(k,v);
  return fetch(to,{credentials:'omit',headers:key?{'X-API-Key':key}:{}}).catch(()=>{throw new Error('classif-mcp could not be reached, or this version does not have the /skos routes. Check its address')})
    .then(async r=>{if(r.ok)return r;
      if(r.status===401)throw new Error('classif-mcp asks for a key. Add ?key=… to its address');
      let t='';try{t=(await r.json()).error}catch(e){}
      throw new Error(t||(r.status===404?'this version of classif-mcp does not have the /skos routes':'classif-mcp answered with an error (HTTP '+r.status+')'))});
}
// http://data.europa.eu/ux2/nace2.1/nace2.1 -> nace2.1 ; .../nuts/scheme/2024 -> nuts-2024 ; .../6p8/low2015/scheme -> low2015
function short(uri){const p=uri.replace(/^https?:\/\/[^/]+\//,'').split('/').filter(x=>x!=='scheme'),l=p[p.length-1]||'classification';
  return (/^(\d+|sr\d*)$/.test(l)&&p.length>1?p[p.length-2]+'-'+l:l).replace(/[^\w.-]/g,'_')}
async function search(q){
  if(!cat)cat=(await (await call('schemes')).json()).schemes.map(c=>({id:c.uri,short:short(c.uri),label:c.label||c.uri,concepts:c.concepts}));
  const flat=x=>x.toLowerCase(),w=flat(q).split(/\s+/).filter(Boolean);
  return cat.filter(c=>{const h=flat([c.id,c.short,c.label].join(' '));return w.every(x=>h.includes(x))})
    .sort((a,b)=>a.short.localeCompare(b.short,undefined,{numeric:true}));
}
async function fetchScheme(uri,progress){
  const r=await call('scheme',{uri,lang:cfg.langs.replace(/ /g,',')}),rd=r.body.getReader(),td=new TextDecoder(),parts=[];let n=0,last=0;
  try{for(;;){const {done,value}=await rd.read();if(done)break;parts.push(td.decode(value,{stream:true}));n+=value.length;const mb=Math.floor(n/1e6);if(mb>last){last=mb;progress?.(mb)}}}
  catch(e){throw new Error('the answer was interrupted. Try again')}
  const ttl=parts.join('')+td.decode();
  if(!/\n# complete: \d+ triples\n$/.test(ttl.slice(-80)))throw new Error('the answer of Cellar is incomplete. Try again'); // the server writes this line last
  return ttl;
}
return {search,fetchScheme,short,setServer,setLangs,server:()=>cfg.server,langs:()=>cfg.langs};
})();
