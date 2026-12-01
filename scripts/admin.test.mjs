// @vitest-environment node
import {expect,it} from 'vitest';
import {readFile,mkdtemp,cp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {paths,parseFiles,validate,proposal,serialize} from '../admin/model.mjs';
import {prepareProposal,applyProposal} from './import-admin.mjs';
const snapshot=async()=>{const files=Object.fromEntries(await Promise.all(Object.values(paths).map(async p=>[p,await readFile(p,'utf8')])));return {revision:'a'.repeat(40),files,hashes:Object.fromEntries(Object.entries(files).map(([p,c])=>[p,createHash('sha256').update(c).digest('hex')]))};};
it('preserves authored Unicode and rejects incomplete editorial drafts and misaligned groups',async()=>{
  const data=parseFiles((await snapshot()).files);expect(validate(data)).toEqual([]);
  data.topics[0].words.fr=['École','école',"l’école",'salle de bains'];expect(validate(data)).toEqual([]);
  data.library[0].selectionReview.continuousProse=false;expect(validate(data).join()).toContain('revisione editoriale');
  data.library[0].units[0]='Changed';expect(validate(data).join()).toContain('non allineati');
});
it('rejects proposals that restore an independent reading speed',async()=>{
  const data=parseFiles((await snapshot()).files);
  data.settings.readingOffset=0.1;
  expect(validate(data).join()).toContain('sempre la stessa velocità');
});
it('blocks lost updates, path injection and unconfirmed synthesis changes before writes',async()=>{
  const base=await snapshot(),data=parseFiles(base.files);data.settings.stagePause=3;
  const bundle=proposal(base,data);expect((await prepareProposal(bundle)).changes).toEqual([paths.settings]);
  bundle.baseHashes[paths.settings]='0'.repeat(64);await expect(prepareProposal(bundle)).rejects.toThrow('Conflitto');
  const malicious=proposal(base,data);malicious.changes.push({path:'../private',content:'{}'});await expect(prepareProposal(malicious)).rejects.toThrow('vietato');
  data.profiles[Object.keys(data.profiles)[0]].slow=.61;await expect(prepareProposal(proposal(base,data))).rejects.toThrow('Conferma');
});
it('imports a proposal only after whole-catalog validation and accepts slots for new lists',async()=>{
  const root=await mkdtemp(join(tmpdir(),'dettati-admin-test-'));
  try{
    await cp('src',join(root,'src'),{recursive:true});await cp('shared',join(root,'shared'),{recursive:true});await cp('public/art',join(root,'public/art'),{recursive:true});
    const base=await snapshot(),data=parseFiles(base.files);data.themes.push({id:'new-theme',name:'Nuovo tema'});data.thumbnails['new-theme']=structuredClone(data.thumbnails.words);data.settings.stagePause=2.5;
    const bundle=proposal(base,data);await applyProposal(bundle,root);
    expect(JSON.parse(await readFile(join(root,paths.settings),'utf8')).stagePause).toBe(2.5);
    expect(JSON.parse(await readFile(join(root,paths.themes),'utf8')).at(-1).id).toBe('new-theme');
    await expect(applyProposal(bundle,root)).rejects.toThrow('Conflitto');
  }finally{await rm(root,{recursive:true,force:true});}
});
