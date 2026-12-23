/* Eurostat (ESTAT) code lists: search the catalogue, convert one list from SDMx to SKOS/XKOS Turtle.
   Source: Eurostat SDMx 2.1 dissemination API, which allows calls from other sites (CORS).
   Same mapping, and same output, as scripts/estat_codelist.py of the skill estat-codelist-to-skos. */
window.ESTAT=(()=>{
const API='https://ec.europa.eu/eurostat/api/dissemination/sdmx/2.1/codelist/ESTAT/';
const BASE='http://classif-mcp.local/estat/'; // local placeholder, not an official namespace
const AGENCY='http://publications.europa.eu/resource/authority/corporate-body/ESTAT';
const GENERIC_LEVEL='http://data.europa.eu/8ls/levels/generic_level',MAX_GENERIC=6; // EU Vocabularies, "Classification levels"
const PREFIXES=`@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
@prefix xkos: <http://rdf-vocabulary.ddialliance.org/xkos#> .
@prefix dct: <http://purl.org/dc/terms/> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
@prefix adms: <http://www.w3.org/ns/adms#> .
@prefix dt: <http://data.europa.eu/5rv/authoritative_domains/datatype/> .
`;
// annotations that are converted, or left out on purpose
const KNOWN=new Set(['LAST_UPDATED','IS_STANDARD_CODE_LIST','IS_STANDARD_CODE','EXPLAN_LABEL','LEVEL','EC_CORPORATE_CODE','ARTEFACT_SOURCE','DERIVED']);

const kids=(e,n)=>[...e.children].filter(x=>x.localName===n);
const text=(e,n)=>(kids(e,n)[0]?.textContent||'').trim();
const texts=(e,n)=>kids(e,n).map(x=>[x.textContent.trim(),x.getAttribute('xml:lang')]).filter(x=>x[0]);
const lit=s=>'"'+s.replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/\n/g,'\\n').replace(/\r/g,'\\r').replace(/\t/g,'\\t')+'"';
const uniq=a=>[...new Set(a)];
const tagged=ts=>uniq(ts.map(([t,l])=>lit(t)+(l?'@'+l:''))).join(', ');
const quote=s=>encodeURIComponent(s).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
function annotations(e){const m=new Map(); // type -> [{title,texts,url}]
  kids(e,'Annotations').flatMap(x=>kids(x,'Annotation')).forEach(a=>{const k=text(a,'AnnotationType');if(!m.has(k))m.set(k,[]);m.get(k).push({title:text(a,'AnnotationTitle'),texts:texts(a,'AnnotationText'),url:text(a,'AnnotationURL')})});return m}
const annTexts=(m,k)=>(m.get(k)||[]).flatMap(a=>a.texts);

function read(xml){
  const d=new DOMParser().parseFromString(xml,'application/xml');
  if(d.getElementsByTagName('parsererror').length)throw new Error('the answer of Eurostat is not valid XML');
  return [...d.getElementsByTagNameNS('*','Codelist')];
}

function convert(xml,source,base){
  const cl=read(xml)[0];if(!cl)throw new Error('there is no code list in the answer of Eurostat');
  const id=cl.getAttribute('id')||'',version=cl.getAttribute('version')||'';base=base||BASE+id+'/';
  const codes=kids(cl,'Code').map(e=>({e,id:e.getAttribute('id'),ann:annotations(e)})),ids=new Set(codes.map(c=>c.id));
  if(!codes.length)throw new Error('the code list has no codes');
  if(ids.has('scheme'))throw new Error('a code is named "scheme", the local name of the concept scheme');
  const parent=new Map();
  for(const c of codes){const p=kids(c.e,'Parent')[0],r=p&&kids(p,'Ref')[0]?.getAttribute('id');if(r&&ids.has(r))parent.set(c.id,r)}

  // Levels: the LEVEL annotation when it is a plain 1..n scale (AGG = aggregate, in no level);
  // otherwise one level with every code, as in the published GEO code list.
  let depth=1,level=new Map(codes.filter(c=>c.ann.has('LEVEL')).map(c=>[c.id,c.ann.get('LEVEL')[0].title]));
  const values=new Set([...level.values()].filter(v=>v!=='AGG'));
  if(level.size===codes.length&&values.size&&[...Array(values.size)].every((_,i)=>values.has(String(i+1))))depth=values.size;
  else level=new Map(codes.map(c=>[c.id,'1']));

  // prefixed name when it is safe, full URI otherwise
  const nm=l=>/^[A-Za-z0-9_]([A-Za-z0-9_-]*[A-Za-z0-9_])?$/.test(l)?':'+l:`<${base}${quote(l)}>`;
  const lname=n=>nm(ids.has('level'+n)?'classification-level'+n:'level'+n);
  const ident=e=>e.getAttribute('urn')?[`adms:identifier [ a adms:Identifier ; skos:notation ${lit(e.getAttribute('urn'))}^^dt:SDMX_URN ; adms:schemaAgency "Eurostat" ]`]:[];
  const block=(s,p)=>s+' '+p.join(' ;\n  ')+' .\n';
  const steps=[...Array(depth)].map((_,i)=>i+1);

  const ann=annotations(cl),names=texts(cl,'Name'),desc=texts(cl,'Description');
  let p=['a skos:ConceptScheme','skos:notation '+lit(id)];
  if(names.length)p.push('skos:prefLabel '+tagged(names));
  if(version)p.push('owl:versionInfo '+lit(version));
  if(desc.length)p.push('dct:description '+tagged(desc));
  const extra=annTexts(ann,'EXPLAN_LABEL').filter(([t,l])=>!desc.some(d=>d[0]===t&&d[1]===l));
  if(extra.length)p.push('skos:scopeNote '+tagged(extra));
  const updated=(ann.get('LAST_UPDATED')?.[0].title||'').replace(/([+-]\d\d)(\d\d)$/,'$1:$2');
  if(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)?$/.test(updated))p.push(`dct:modified ${lit(updated)}^^xsd:dateTime`);
  if(annTexts(ann,'IS_STANDARD_CODE_LIST').length)p.push('skos:editorialNote '+tagged(annTexts(ann,'IS_STANDARD_CODE_LIST')));
  p.push(`dct:creator <${AGENCY}>`,`dct:source <${source}>`,...ident(cl),`xkos:numberOfLevels "${depth}"^^xsd:positiveInteger`,`xkos:levels ( ${steps.map(lname).join(' ')} )`);
  // the API gives no parents today: codes below level 1 are then not called top concepts
  const tops=new Set(codes.filter(c=>!parent.has(c.id)&&['1','AGG'].includes(level.get(c.id))).map(c=>c.id));
  if(tops.size)p.push('skos:hasTopConcept '+[...tops].map(nm).join(', '));
  const out=[`@prefix : <${base}> .\n${PREFIXES}`,block(':scheme',p)];

  for(const n of steps){
    p=['a skos:Collection, xkos:ClassificationLevel',`skos:notation "LEVEL ${n}"`,`skos:prefLabel ${lit(`${id} - Level ${n}`)}@en`,`xkos:depth "${n}"^^xsd:positiveInteger`];
    if(n<=MAX_GENERIC)p.push(`xkos:organizedBy <${GENERIC_LEVEL}${n}>`);
    p.push('skos:member '+codes.filter(c=>level.get(c.id)===String(n)).map(c=>nm(c.id)).join(', '));
    out.push(block(lname(n),p));
  }
  for(const c of codes){
    p=['a skos:Concept','skos:inScheme :scheme','skos:notation '+lit(c.id)];
    const add=(k,ts)=>{if(ts.length)p.push(k+' '+tagged(ts))};
    add('skos:prefLabel',texts(c.e,'Name'));
    if(parent.has(c.id))p.push('skos:broader '+nm(parent.get(c.id)));else if(tops.has(c.id))p.push('skos:topConceptOf :scheme');
    add('skos:definition',texts(c.e,'Description'));
    add('skos:scopeNote',annTexts(c.ann,'EXPLAN_LABEL'));
    const urls=uniq((c.ann.get('EC_CORPORATE_CODE')||[]).map(a=>a.url).filter(u=>/^https?:\/\/[^\s<>"{}|\\^`]+$/.test(u)));
    if(urls.length)p.push('skos:closeMatch '+urls.map(u=>`<${u}>`).join(', '));
    add('skos:editorialNote',annTexts(c.ann,'IS_STANDARD_CODE'));
    out.push(block(nm(c.id),p.concat(ident(c.e))));
  }
  return {ttl:out.join('\n'),id,version,base,placeholder:base.startsWith(BASE),codes:codes.length,levels:depth,parents:parent.size,
    label:(names.find(x=>x[1]==='en')||names[0]||[''])[0],
    languages:uniq(codes.flatMap(c=>texts(c.e,'Name').map(x=>x[1]).filter(Boolean))).sort(),
    notConverted:uniq([...ann.keys(),...codes.flatMap(c=>[...c.ann.keys()])]).filter(k=>!KNOWN.has(k)).sort()};
}

async function get(url){
  let r;try{r=await fetch(url,{credentials:'omit'})}catch(e){throw new Error('Eurostat could not be reached. Check the connection, then try again')}
  if(r.status===404)throw new Error('Eurostat disseminates no code list with this identifier');
  if(!r.ok)throw new Error('Eurostat answered with an error (HTTP '+r.status+')');
  return r.text();
}
const goodId=s=>/^[A-Z0-9_@$-]+$/.test(s);
const goodBase=s=>/^https?:\/\/[^\s<>"{}|\\^`]+[/#]$/.test(s);
async function fetchList(id,base){
  id=id.trim().toUpperCase();if(!goodId(id))throw new Error('this is not a code list identifier');
  const url=`${API}${id}/latest?detail=full`;return convert(await get(url),url,base);
}
let cat=null; // the catalogue is loaded once, at the first search
async function search(q){
  if(!cat)cat=read(await get(API+'all?detail=allstubs')).map(e=>{const n=texts(e,'Name'),id=e.getAttribute('id')||'';
    return {id,version:e.getAttribute('version')||'',label:(n.find(x=>x[1]==='en')||n[0]||[''])[0],hay:[id,...n.map(x=>x[0])].join(' ').toLowerCase()}});
  const w=q.toLowerCase().split(/\s+/).filter(Boolean);
  return cat.filter(c=>w.every(x=>c.hay.includes(x))).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
}
return {search,fetchList,convert,goodBase,BASE};
})();
