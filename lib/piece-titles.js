const aliases = {
  q007: ['Dido and Aeneas'], q009: ['Christmas Concerto'], q010: ['Une barque sur l’océan'],
  q014: ['Ondine'], q020: ['Dance of the Goat'], q024: ['Poissons d’or'],
  q034: ['Summer', 'L’estate'], q046: ['Dance of the Blessed Spirits'],
  q047: ['Nelson Mass'], q058: ['The Shepherd on the Rock'], q060: ['Hebrides Overture'],
  q067: ['Fünf Stücke im Volkston'], q072: ['Au bord d’une source'], q078: ['Šárka'],
  q081: ['Song of Destiny'], q093: ['Song of India', 'Chant Hindou'], q096: ['El Albaicín'],
  q097: ['Urlicht', 'Resurrection Symphony'], q099: ['Minstrel’s Song'], q100: ['Arabesca'],
  q104: ['Lamentations I'], q106: ['Jupiter', 'The Planets'],
  q107: ['Requiem aeternum'], q108: ['First Suite in E-flat for Military Band']
};

function normalize(text) {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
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
  const guess = normalize(answer);
  return guess.length > 0 && candidates.some(candidate => normalize(candidate) === guess);
}
