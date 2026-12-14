const aliases = {
  q007: ['Dido and Aeneas'], q009: ['Christmas Concerto'], q010: ['Une barque sur l’océan'],
  q014: ['Ondine'], q020: ['Dance of the Goat'], q024: ['Poissons d’or'],
  q034: ['Summer', 'L’estate'], q046: ['Dance of the Blessed Spirits'],
  q047: ['Nelson Mass'], q058: ['The Shepherd on the Rock'], q060: ['Hebrides Overture'],
  q067: ['Fünf Stücke im Volkston'], q072: ['Au bord d’une source'], q078: ['Šárka'],
  q081: ['Song of Destiny'], q093: ['Song of India', 'Chant Hindou'], q096: ['El Albaicín'],
  q090: ['Cello Concerto', 'Cello Concerto in B minor', 'Concerto for Cello in B minor'],
  q091: ['American Quartet', 'American String Quartet'],
  q097: ['Urlicht', 'Resurrection Symphony'], q099: ['Minstrel’s Song'], q100: ['Arabesca'],
  q104: ['Lamentations I'], q106: ['Jupiter', 'The Planets'],
  q107: ['Requiem aeternum'], q108: ['First Suite in E-flat for Military Band'],
  q109: ['New World', 'New World Symphony', 'The New World Symphony', 'Symphony No. 9 From the New World',
    'Symphony No. 9 New World', 'Symphony No. 9 in E minor', 'Ninth Symphony', 'Symphony IX', 'B. 178']
};

function normalize(text) {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/\b(opus)\b/g, 'op')
    .replace(/#\s*(?=\d)/g, ' ')
    .replace(/\b(\d+)(?:st|nd|rd|th)\s+symphony\b/g, 'symphony $1')
    .replace(/[’']/g, '').replace(/&/g, ' and ').replace(/♯|#/g, ' sharp ').replace(/♭/g, ' flat ')
    .replace(/\b(?:number|no)\.?\s*(?=\d)/g, ' ')
    .match(/[a-z]+|[0-9]+/g)?.join(' ') || '';
}

export function matchesPieceTitle(piece, answer) {
  const title = piece.title;
  const work = title.split(/\s*\(|\s+—\s+|,\s*(?=(?:op\.|[a-z]{1,5}\.?\s*\d|hob\.))/i)[0];
  const candidates = [title, work, title.split(/\s*\(|\s+—\s+/)[0], ...(aliases[piece.id] || [])];
  for (const quoted of title.matchAll(/"([^"]+)"/g)) candidates.push(quoted[1]);
  const catalogues = title.matchAll(/\b(?:Op\.\s*\d+(?:\s+No\.\s*\d+)?|(?:BWV|BuxWV|RV|HWV|TWV|WWV|WAB|TrV|WoO|Wq\.|K\.|S\.|D\.|Z\.|G\.|H\.)\s*\d+[a-z]?(?:[/:][a-z]?\d+)?|Hob\.\s*[IVXLCDM]+[a-z]*:\d+)/gi);
  for (const catalogue of catalogues) candidates.push(catalogue[0]);
  const numbered = title.match(/^(.+?\bNo\.\s*\d+[a-z]?)\b/i);
  if (numbered) candidates.push(numbered[1]);
  let guess = normalize(answer);
  const composer = globalThis.CadenzaCatalog?.COMPOSER_MAP[piece.composerId];
  if (composer) {
    const full = normalize(composer.name);
    for (const name of [full, full.split(' ').at(-1)]) {
      for (const prefix of [name + ' ', name + 's ']) {
        if (guess.startsWith(prefix)) guess = guess.slice(prefix.length);
      }
      if (guess.endsWith(' by ' + name)) guess = guess.slice(0, -name.length - 4);
    }
  }
  return guess.length > 0 && candidates.some(candidate => normalize(candidate) === guess);
}
