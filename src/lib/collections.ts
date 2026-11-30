import additionalThemes from "../content/themes.json";
import additionalTopics from "../content/topics.json";
import { shuffle } from "./segments";

export const collectionLanguages = [
  "it",
  "en",
  "fr",
  "de",
  "es",
  "pt",
] as const;
export type CollectionLanguage = (typeof collectionLanguages)[number];
export const themes = [
  { id: "weather", name: "Meteorologia" },
  { id: "colors", name: "Colori e forme" },
  { id: "home", name: "Casa" },
  { id: "calendar", name: "Tempo e calendario" },
  ...additionalThemes,
  { id: "orthography", name: "Ortografia e grammatica" },
] as const;
export type Theme = (typeof themes)[number]["id"];
export type CollectionId = Theme;
export const vocabularyLevels = [
  {
    id: "easy",
    name: "Base",
    count: 10,
    description: "10 parole comuni per cominciare.",
  },
  {
    id: "medium",
    name: "Intermedio",
    count: 20,
    description: "20 parole: aggiungiamo termini più lunghi e specifici.",
  },
  {
    id: "hard",
    name: "Avanzato",
    count: 30,
    description: "30 parole: anche termini meno comuni e più complessi.",
  },
] as const;
export type VocabularyLevel = (typeof vocabularyLevels)[number]["id"];

// Levels are cumulative. Calendar keeps all twelve months together.
// These are not CEFR certifications
// or statistical frequency rankings. Spelling variants are intentional.
const catalog: Record<
  CollectionLanguage,
  Record<
    "weather" | "colors" | "home" | "calendar",
    readonly [string, string, string]
  >
> = {
  it: {
    calendar: [
      "lunedì,martedì,mercoledì,giovedì,venerdì,sabato,domenica,ieri,oggi,domani",
      "gennaio,febbraio,marzo,aprile,maggio,giugno,luglio,agosto,settembre,ottobre,novembre,dicembre",
      "mattina,mezzogiorno,pomeriggio,sera,notte,alba,tramonto,mezzanotte",
    ],
    weather: [
      "sole,luna,cielo,vento,neve,pioggia,caldo,freddo,nube,mare",
      "nuvola,temporale,grandine,nebbia,autunno,primavera,inverno,estate,fulmine,arcobaleno",
      "precipitazione,acquazzone,rovescio,brina,gelata,afa,siccità,umidità,crepuscolo,perturbazione",
    ],
    colors: [
      "rosso,blu,giallo,verde,nero,bianco,rosa,viola,grigio,marrone",
      "arancione,azzurro,turchese,porpora,dorato,argento,beige,fucsia,celeste,lavanda",
      "cremisi,vermiglio,ocra,indaco,amaranto,scarlatto,antracite,ceruleo,malva,zafferano",
    ],
    home: [
      "letto,tavolo,sedia,porta,vaso,piatto,tazza,divano,chiave,libro",
      "armadio,finestra,cuscino,coperta,bicchiere,forchetta,cucchiaio,specchio,tappeto,lampada",
      "cassettiera,credenza,scaffalatura,paralume,stendibiancheria,scolapasta,grattugia,mestolo,cavatappi,copritermosifone",
    ],
  },
  en: {
    calendar: [
      "Monday,Tuesday,Wednesday,Thursday,Friday,Saturday,Sunday,yesterday,today,tomorrow",
      "January,February,March,April,May,June,July,August,September,October,November,December",
      "morning,noon,afternoon,evening,night,dawn,sunset,midnight",
    ],
    weather: [
      "sun,moon,sky,wind,snow,rain,heat,cold,cloud,sea",
      "thunder,lightning,rainbow,weather,winter,summer,spring,autumn,drizzle,storm",
      "precipitation,downpour,overcast,sleet,frost,drought,humidity,thunderstorm,blizzard,atmosphere",
    ],
    colors: [
      "red,blue,yellow,green,black,white,pink,purple,grey,brown",
      "orange,turquoise,violet,silver,golden,beige,scarlet,lavender,navy,magenta",
      "crimson,vermillion,ochre,indigo,maroon,charcoal,cerulean,mauve,burgundy,aquamarine",
    ],
    home: [
      "bed,table,chair,door,vase,plate,cup,sofa,key,book",
      "wardrobe,window,cushion,blanket,glass,spoon,mirror,carpet,pillow,lamp",
      "sideboard,bookshelf,lampshade,colander,corkscrew,upholstery,cutlery,duvet,footstool,mantelpiece",
    ],
  },
  fr: {
    calendar: [
      "lundi,mardi,mercredi,jeudi,vendredi,samedi,dimanche,hier,aujourd'hui,demain",
      "janvier,février,mars,avril,mai,juin,juillet,août,septembre,octobre,novembre,décembre",
      "matin,midi,après-midi,soir,nuit,aube,coucher du soleil,minuit",
    ],
    weather: [
      "soleil,lune,ciel,vent,neige,pluie,chaud,froid,nuage,mer",
      "orage,tonnerre,éclair,brouillard,automne,printemps,hiver,été,grêle,tempête",
      "précipitation,averse,bruine,givre,gelée,sécheresse,humidité,crépuscule,canicule,bourrasque",
    ],
    colors: [
      "rouge,bleu,jaune,vert,noir,blanc,rose,violet,gris,marron",
      "orange,turquoise,pourpre,doré,argenté,beige,fuchsia,lavande,écarlate,cyan",
      "cramoisi,vermillon,ocre,indigo,amarante,anthracite,céruléen,mauve,bordeaux,aigue-marine",
    ],
    home: [
      "lit,table,chaise,porte,vase,assiette,tasse,canapé,clé,livre",
      "armoire,fenêtre,coussin,couverture,verre,fourchette,cuillère,miroir,tapis,lampe",
      "commode,buffet,étagère,abat-jour,étendoir,passoire,râpe,louche,tire-bouchon,édredon",
    ],
  },
  de: {
    calendar: [
      "Montag,Dienstag,Mittwoch,Donnerstag,Freitag,Samstag,Sonntag,gestern,heute,morgen",
      "Januar,Februar,März,April,Mai,Juni,Juli,August,September,Oktober,November,Dezember",
      "Morgen,Mittag,Nachmittag,Abend,Nacht,Morgendämmerung,Sonnenuntergang,Mitternacht",
    ],
    weather: [
      "Sonne,Mond,Himmel,Wind,Schnee,Regen,Hitze,Kälte,Wolke,Meer",
      "Gewitter,Donner,Blitz,Nebel,Herbst,Frühling,Winter,Sommer,Hagel,Regenbogen",
      "Niederschlag,Wolkenbruch,Nieselregen,Raureif,Glatteis,Trockenheit,Luftfeuchtigkeit,Dämmerung,Hitzewelle,Schneesturm",
    ],
    colors: [
      "rot,blau,gelb,grün,schwarz,weiß,rosa,lila,grau,braun",
      "orange,türkis,violett,golden,silbern,beige,purpur,lavendelfarben,scharlachrot,azurblau",
      "karminrot,zinnoberrot,ocker,indigoblau,weinrot,anthrazit,malvenfarben,smaragdgrün,aquamarin,elfenbeinfarben",
    ],
    home: [
      "Bett,Tisch,Stuhl,Tür,Vase,Teller,Tasse,Sofa,Schlüssel,Buch",
      "Schrank,Fenster,Kissen,Decke,Glas,Gabel,Löffel,Spiegel,Teppich,Lampe",
      "Kommode,Anrichte,Bücherregal,Lampenschirm,Wäscheständer,Küchensieb,Reibe,Schöpfkelle,Korkenzieher,Heizkörperverkleidung",
    ],
  },
  es: {
    calendar: [
      "lunes,martes,miércoles,jueves,viernes,sábado,domingo,ayer,hoy,mañana",
      "enero,febrero,marzo,abril,mayo,junio,julio,agosto,septiembre,octubre,noviembre,diciembre",
      "por la mañana,mediodía,tarde,atardecer,noche,amanecer,puesta de sol,medianoche",
    ],
    weather: [
      "sol,luna,cielo,viento,nieve,lluvia,calor,frío,nube,mar",
      "tormenta,trueno,relámpago,niebla,otoño,primavera,invierno,verano,granizo,arcoíris",
      "precipitación,aguacero,llovizna,escarcha,helada,sequía,humedad,crepúsculo,bochorno,vendaval",
    ],
    colors: [
      "rojo,azul,amarillo,verde,negro,blanco,rosa,violeta,gris,marrón",
      "naranja,turquesa,púrpura,dorado,plateado,beis,fucsia,celeste,lavanda,escarlata",
      "carmesí,bermellón,ocre,índigo,amaranto,antracita,cerúleo,malva,granate,aguamarina",
    ],
    home: [
      "cama,mesa,silla,puerta,jarrón,plato,taza,sofá,llave,libro",
      "armario,ventana,cojín,manta,vaso,tenedor,cuchara,espejo,alfombra,lámpara",
      "cómoda,aparador,estantería,pantalla,tendedero,colador,rallador,cucharón,sacacorchos,edredón",
    ],
  },
  pt: {
    calendar: [
      "segunda-feira,terça-feira,quarta-feira,quinta-feira,sexta-feira,sábado,domingo,ontem,hoje,amanhã",
      "janeiro,fevereiro,março,abril,maio,junho,julho,agosto,setembro,outubro,novembro,dezembro",
      "manhã,meio-dia,tarde,noite,madrugada,amanhecer,pôr do sol,meia-noite",
    ],
    weather: [
      "sol,lua,céu,vento,neve,chuva,calor,frio,nuvem,mar",
      "tempestade,trovão,relâmpago,nevoeiro,outono,primavera,inverno,verão,granizo,arco-íris",
      "precipitação,aguaceiro,chuvisco,geada,congelação,seca,humidade,crepúsculo,abafamento,vendaval",
    ],
    colors: [
      "vermelho,azul,amarelo,verde,preto,branco,rosa,roxo,cinzento,castanho",
      "laranja,turquesa,púrpura,dourado,prateado,bege,fúcsia,celeste,lavanda,escarlate",
      "carmesim,vermelhão,ocre,índigo,amaranto,antracite,cerúleo,malva,bordô,água-marinha",
    ],
    home: [
      "cama,mesa,cadeira,porta,vaso,prato,chávena,sofá,chave,livro",
      "armário,janela,almofada,manta,copo,garfo,colher,espelho,tapete,candeeiro",
      "cómoda,aparador,estante,abajur,estendal,escorredor,ralador,concha,saca-rolhas,edredão",
    ],
  },
};

export function collectionWords(
  language: CollectionLanguage,
  theme: Theme,
  level: VocabularyLevel,
): string[] {
  const tiers = level === "easy" ? 1 : level === "medium" ? 2 : 3;
  if (!["weather", "colors", "home", "calendar"].includes(theme)) {
    const key = language as "en" | "fr" | "es" | "de";
    return additionalTopics
      .filter((t) => t.theme === theme)
      .flatMap((t) => t.words[key] ?? [])
      .slice(0, tiers * 10);
  }
  return catalog[language][theme as "weather" | "colors" | "home" | "calendar"]
    .slice(0, tiers)
    .flatMap((tier) => tier.split(","));
}

export function effectiveWordCount(total: number, requested: number): number {
  return requested === 0
    ? total
    : Math.min(total, Math.max(1, Math.floor(requested)));
}

export function collectionLevels(theme: CollectionId) {
  if (theme !== "calendar") return vocabularyLevels;
  const descriptions = [
    "I sette giorni della settimana, ieri, oggi e domani.",
    "Aggiungiamo tutti i dodici mesi dell’anno.",
    "Aggiungiamo i momenti della giornata, dall’alba alla mezzanotte.",
  ];
  return vocabularyLevels.map((level, index) => ({
    ...level,
    count: [10, 22, 30][index],
    description: descriptions[index],
  }));
}

/** Order the full pool once, then take the requested number, without replacement. */
export function selectDictationWords(
  words: readonly string[],
  count: number,
): string[] {
  const ordered = shuffle(words);
  return ordered.slice(0, effectiveWordCount(words.length, count));
}
