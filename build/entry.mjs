import rdf from '@zazuko/env/web.js';
import SHACLValidator from 'rdf-validate-shacl';
import { Parser, Writer, Store, DataFactory } from 'n3';
const parse = (ttl) => { const ds = rdf.dataset(); ds.addAll(new Parser().parse(ttl)); return ds; };
async function validate(shapesTtl, dataTtl) {
  const v = new SHACLValidator(parse(shapesTtl), { factory: rdf });
  const r = await v.validate(parse(dataTtl));
  return { conforms: r.conforms, results: r.results.map(x => ({
    severity: (x.severity?.value || '').split('#').pop(),
    focus: x.focusNode?.value || '', path: x.path?.value || '',
    value: x.value?.value ?? '', message: x.message.map(m => m.value).join(' '),
    constraint: (x.sourceConstraintComponent?.value || '').split('#').pop() })) };
}
globalThis.SKOSKIT = { validate, N3: { Parser, Writer, Store, DataFactory } };
