export const paths = {
  settings: 'shared/dictation-settings.json', profiles: 'shared/rhythm-voices.json',
  themes: 'src/content/themes.json', topics: 'src/content/topics.json',
  cefr: 'src/content/topic-cefr.json', library: 'src/content/library.json',
  groups: 'src/content/rhythm-groups.json', art: 'src/content/art.json',
  thumbnails: 'src/content/thumbnails.json',
  approval: 'shared/rhythm-admin-review.json',
};
export const levels = ['beginner', 'intermediate', 'advanced'];
export const pronunciations = ['slow', 'moderate', 'brisk'];
export const languages = [{id:'en-GB',key:'en',name:'Inglese'}, {id:'fr',key:'fr',name:'Francese'}, {id:'de-DE',key:'de',name:'Tedesco'}];
export const serialize = value => JSON.stringify(value, null, 2) + '\n';
export const parseFiles = files => Object.fromEntries(Object.entries(paths).map(([key,path]) => [key,JSON.parse(files[path])]));
export const fileChanges = (base, data) => Object.entries(paths).map(([key,path]) => ({path,content:serialize(data[key])})).filter(({path,content}) => serialize(JSON.parse(base[path])) !== content);
const id = value => typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 100;
const filled = value => typeof value === 'string' && value.trim().length > 0;
const https = value => { try { return new URL(value).protocol === 'https:'; } catch { return false; } };
const number = (value,min,max,step) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max && (!step || Math.abs(value/step-Math.round(value/step)) < 1e-8);
export function aligned(text, units, groups) {
  if (!Array.isArray(units) || !units.length || !units.every(filled) || units.join(' ') !== text || !Array.isArray(groups) || !groups.length) return false;
  let at=0;
  for(const group of groups) {
    let consumed='';
    while(at<units.length && consumed.length < group.length) consumed += (consumed?' ':'') + units[at++];
    if(consumed !== group) return false;
  }
  return at === units.length;
}
export function validate(data) {
  const errors=[];
  const require = (condition,message) => {if(!condition) errors.push(message);};
  const s=data.settings;
  require(s?.version===1,'Versione impostazioni non valida.');
  for(const level of levels) {
    require(number(s?.presets?.[level]?.writePause,1,8,.5),`${level}: pausa di scrittura fra 1 e 8 secondi, a passi di 0,5.`);
    require(['short','medium','long'].includes(s?.presets?.[level]?.grouping),`${level}: gruppi non validi.`);
  }
  require(number(s?.readingOffset,0,.4,.01),'Incremento letture: da 0 a 40 punti percentuali.');
  for(const key of ['initialReading','finalReading','spokenPunctuation','signals']) require(typeof s?.[key]==='boolean',`${key}: scegliere sì o no.`);
  require(number(s?.repetitions,1,3,1),'Ripetizioni: da 1 a 3.');
  require(number(s?.maximumMinutes,1,20,1),'Durata massima: da 1 a 20 minuti.');
  for(const key of ['repeatPause','stagePause','listReadingPause','punctuationPause']) require(number(s?.[key],0,10,.05),`${key}: pausa fra 0 e 10 secondi, a passi di 0,05.`);
  require(s?.initialReading || s?.finalReading || s?.signals,'Mantenere almeno le letture o i segnali di fase.');
  for(const [voice,p] of Object.entries(data.profiles ?? {})) {
    require(pronunciations.every(key=>number(p[key],.5,.95,.01)) && p.slow < p.moderate && p.moderate < p.brisk,`${voice}: velocità crescenti fra 50 e 95%.`);
    require(p.brisk+s.readingOffset<=1.5,`${voice}: lettura oltre il limite di 150%.`);
    require(p.natural===1,`${voice}: velocità naturale fissa al 100%.`);
  }
  const themes = new Set();
  for(const theme of data.themes ?? []) {
    require(id(theme.id) && !themes.has(theme.id) && filled(theme.name),'Tema: identificativo o nome mancante/duplicato.'); themes.add(theme.id);
  }
  const topics = new Set();
  for(const topic of data.topics ?? []) {
    const key=`${topic.theme}.${topic.id}`;
    require(themes.has(topic.theme) && id(topic.id) && !topics.has(key) && filled(topic.name),`Lista ${key}: identificativo, tema o nome non valido.`); topics.add(key);
    for(const lang of languages) {
      const words=topic.words?.[lang.key], range=data.cefr?.[lang.id]?.[key];
      require(Array.isArray(words) && words.length<=1000 && words.every(w=>filled(w) && w.length<=500 && !/[\r\n]/.test(w)),`${key}, ${lang.name}: inserire al massimo 1000 parole o espressioni, una per riga.`);
      require(Array.isArray(words) && new Set(words).size===words.length,`${key}, ${lang.name}: parole duplicate.`);
      const scale=['A1','A2','B1','B2','C1','C2'];
      if(words?.length) require(Array.isArray(range) && range.length===2 && range.every(v=>scale.includes(v)) && scale.indexOf(range[0])<=scale.indexOf(range[1]),`${key}, ${lang.name}: intervallo QCER mancante o invertito.`);
    }
    require(Object.values(topic.words??{}).some(words=>words.length>0),`${key}: inserire parole in almeno una lingua.`);
  }
  const texts = new Set();
  for(const text of data.library ?? []) {
    const prefix=`Testo ${text.title || text.id}`;
    require(id(text.id) && !texts.has(text.id),`${prefix}: identificativo non valido o duplicato.`); texts.add(text.id);
    require(['en-GB','fr-FR','de-DE'].includes(text.language),`${prefix}: lingua non valida.`);
    for(const key of ['title','work','author','edition','location','text','description','genre','epoch','origin','form','license','attribution','rights','normalization','yearNote']) require(filled(text[key]),`${prefix}: ${key} mancante.`);
    require(https(text.source) && https(text.history) && https(text.licenseUrl),`${prefix}: fonte, cronologia e licenza devono essere HTTPS.`);
    require(/^[a-f0-9]{64}$/.test(text.sourceSha256 ?? '') && /^\d{4}-\d{2}-\d{2}$/.test(text.reviewedOn ?? ''),`${prefix}: hash della fonte o data di revisione mancanti.`);
    require(text.year===null || number(text.year,1,2100,1),`${prefix}: anno non valido.`);
    for(const key of ['audience','tags','goals']) require(Array.isArray(text[key]) && text[key].length && text[key].every(filled),`${prefix}: ${key} mancante.`);
    require(number(text.difficulty,1,5,1) && /^[ABC][12]$/.test(text.cefr ?? ''),`${prefix}: difficoltà o QCER mancante.`);
    require(text.wordCount===String(text.text ?? '').trim().split(/\s+/u).filter(w=>/[\p{L}\p{N}]/u.test(w)).length,`${prefix}: conteggio parole incoerente.`);
    const r=text.selectionReview;
    require(!/poesi|teatr|versi|dramma|copione/iu.test(`${text.genre} ${text.form}`) && r?.continuousProse===true && r?.contemporaryLanguage===true && r?.unusualProperNames===false && ['none','brief-simple'].includes(r?.directSpeech) && filled(r?.notes),`${prefix}: completare la revisione editoriale della fonte autentica.`);
    for(const key of [...levels,'expert']) require(aligned(text.text,text.units,text.groups?.[key]),`${prefix}: gruppi ${key} non allineati alle unità.`);
    for(const key of ['short','medium','long']) require(aligned(text.text,text.units,data.groups?.[text.id]?.[key]),`${prefix}: gruppi ${key} non allineati alle unità.`);
    require(data.art?.some(a=>a.id===text.art),`${prefix}: opera non disponibile.`);
  }
  for(const key of Object.keys(data.thumbnails ?? {})) require(data.art?.some(a=>a.id===data.thumbnails[key].artId),`Miniatura ${key}: opera mancante.`);
  return errors;
}
export function proposal(snapshot,data,assets={}) {
  const errors=validate(data);
  if(errors.length) throw new Error(errors.join('\n'));
  return {version:1,repository:'rickymusu-bit/dettati',baseRevision:snapshot.revision,baseHashes:structuredClone(snapshot.hashes),changes:fileChanges(snapshot.files,data),assets};
}
