import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,mkdtemp,rename,rm,cp} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {paths,parseFiles,validate,serialize} from '../admin/model.mjs';
import {validateBundle} from './import-thumbnails.mjs';
const digest=content=>createHash('sha256').update(content).digest('hex');
export async function prepareProposal(bundle,root=resolve('.')) {
  assert(bundle?.version===1 && bundle.repository==='rickymusu-bit/dettati' && /^[a-f0-9]{40}$/.test(bundle.baseRevision),'Proposta o repository non valido.');
  assert(Array.isArray(bundle.changes) && bundle.changes.length>0 && bundle.changes.length<=Object.keys(paths).length,'Nessuna modifica o troppe modifiche.');
  const files=Object.fromEntries(await Promise.all(Object.values(paths).map(async p=>[p,await readFile(resolve(root,p),'utf8')])));
  for(const [path,content]of Object.entries(files)) assert(bundle.baseHashes?.[path]===digest(content),`Conflitto: ${path} è cambiato dopo l’apertura della bozza. Ricrea la proposta sul catalogo aggiornato.`);
  const seen=new Set();
  for(const change of bundle.changes){
    assert(Object.values(paths).includes(change.path) && !seen.has(change.path),'Percorso vietato o duplicato.');seen.add(change.path);
    assert(typeof change.content==='string' && change.content.length<5000000,'Contenuto troppo grande.');
    files[change.path]=serialize(JSON.parse(change.content));
  }
  const data=parseFiles(files), errors=validate(data);assert(!errors.length,errors.join('\n'));
  const expectedSlots=new Set(Object.keys(JSON.parse(await readFile(resolve(root,paths.thumbnails),'utf8'))));
  for(const t of data.themes)expectedSlots.add(t.id);
  const oldLibrary=JSON.parse(await readFile(resolve(root,paths.library),'utf8'));
  for(const t of oldLibrary)if(!data.library.some(v=>v.id===t.id))expectedSlots.delete(`text:${t.id}`);
  for(const t of data.library)expectedSlots.add(`text:${t.id}`);
  const assets=await validateBundle({version:1,art:data.art,thumbnails:data.thumbnails,assets:bundle.assets??{}},root,[...expectedSlots]);
  // All synthesis changes must carry the exact administrator's explicit choice.
  const changedRates=files[paths.profiles]!==serialize(JSON.parse(await readFile(resolve(root,paths.profiles),'utf8'))) || data.settings.readingOffset!==JSON.parse(await readFile(resolve(root,paths.settings),'utf8')).readingOffset;
  if(changedRates)for(const [voice,p]of Object.entries(data.profiles)) {
    const r=p.review;assert(r?.reviewer?.trim() && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.report===paths.approval && r.readingOffset===data.settings.readingOffset && [...['slow','moderate','brisk','natural']].every(k=>r[k]===p[k]),`Conferma delle velocità mancante: ${voice}.`);
    assert(data.approval?.reviewer===r.reviewer && data.approval?.date===r.date && data.approval?.readingOffset===r.readingOffset && serialize(data.approval.voices?.[voice])===serialize(p),'Registro della conferma incoerente.');
  }
  return {files,assets,changes:[...seen]};
}
export async function applyProposal(bundle,root=resolve('.')) {
  const prepared=await prepareProposal(bundle,root);
  // Stage every byte before changing the checkout. Roll back touched files if a rename fails.
  const staging=await mkdtemp(join(root,'.admin-import-'));
  const writes=[...prepared.changes.map(p=>[p,prepared.files[p]]),...Array.from(prepared.assets,([p,v])=>['public/'+p,v.bytes])];
  const applied=[];
  try{
    for(let i=0;i<writes.length;i++)await writeFile(join(staging,String(i)),writes[i][1]);
    for(let i=0;i<writes.length;i++){
      const path=resolve(root,writes[i][0]);let previous;try{previous=await readFile(path);}catch(e){if(e.code!=='ENOENT')throw e;}
      applied.push({path,previous});await mkdir(dirname(path),{recursive:true});await rename(join(staging,String(i)),path);
    }
  }catch(error){for(const {path,previous}of applied.reverse())if(previous)await writeFile(path,previous);else await rm(path,{force:true});throw error;}
  finally{await rm(staging,{recursive:true,force:true});}
  return prepared.changes;
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  assert(process.argv[2],'Uso: npm run admin:import -- dettati-proposta.json [--check]');
  const input=await readFile(process.argv[2],'utf8');assert(Buffer.byteLength(input)<=30*1024*1024,'Proposta oltre 30 MiB.');
  const bundle=JSON.parse(input);
  const result=process.argv.includes('--check')?(await prepareProposal(bundle)).changes:await applyProposal(bundle);
  console.log(`${process.argv.includes('--check')?'Validati':'Importati'} ${result.length} file. Esegui content:check, test, piano audio e build prima di aprire la PR.`);
}
