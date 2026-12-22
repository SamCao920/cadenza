(function () {
  'use strict';

  const MAX_GUESSES = 6;
  const COMPOSERS = [
    { id: 'tallis', name: 'Thomas Tallis', birth: 1505, death: 1585, period: 'Renaissance', periodIdx: 0, nationality: 'English', region: 'British Isles' },
    { id: 'palestrina', name: 'Giovanni Pierluigi da Palestrina', birth: 1525, death: 1594, period: 'Renaissance', periodIdx: 0, nationality: 'Italian', region: 'Southern Europe' },
    { id: 'byrd', name: 'William Byrd', birth: 1540, death: 1623, period: 'Renaissance', periodIdx: 0, nationality: 'English', region: 'British Isles' },
    { id: 'monteverdi', name: 'Claudio Monteverdi', birth: 1567, death: 1643, period: 'Renaissance', periodIdx: 0, nationality: 'Italian', region: 'Southern Europe' },
    { id: 'buxtehude', name: 'Dieterich Buxtehude', birth: 1637, death: 1707, period: 'Baroque', periodIdx: 1, nationality: 'German-Danish', region: 'Central Europe' },
    { id: 'pachelbel', name: 'Johann Pachelbel', birth: 1653, death: 1706, period: 'Baroque', periodIdx: 1, nationality: 'German', region: 'Central Europe' },
    { id: 'corelli', name: 'Arcangelo Corelli', birth: 1653, death: 1713, period: 'Baroque', periodIdx: 1, nationality: 'Italian', region: 'Southern Europe' },
    { id: 'purcell', name: 'Henry Purcell', birth: 1659, death: 1695, period: 'Baroque', periodIdx: 1, nationality: 'English', region: 'British Isles' },
    { id: 'couperin', name: 'François Couperin', birth: 1668, death: 1733, period: 'Baroque', periodIdx: 1, nationality: 'French', region: 'Western Europe' },
    { id: 'vivaldi', name: 'Antonio Vivaldi', birth: 1678, death: 1741, period: 'Baroque', periodIdx: 1, nationality: 'Italian', region: 'Southern Europe' },
    { id: 'telemann', name: 'Georg Philipp Telemann', birth: 1681, death: 1767, period: 'Baroque', periodIdx: 1, nationality: 'German', region: 'Central Europe' },
    { id: 'rameau', name: 'Jean-Philippe Rameau', birth: 1683, death: 1764, period: 'Baroque', periodIdx: 1, nationality: 'French', region: 'Western Europe' },
    { id: 'bach', name: 'Johann Sebastian Bach', birth: 1685, death: 1750, period: 'Baroque', periodIdx: 1, nationality: 'German', region: 'Central Europe' },
    { id: 'handel', name: 'George Frideric Handel', birth: 1685, death: 1759, period: 'Baroque', periodIdx: 1, nationality: 'German-British', region: 'Central Europe' },
    { id: 'scarlatti', name: 'Domenico Scarlatti', birth: 1685, death: 1757, period: 'Baroque', periodIdx: 1, nationality: 'Italian', region: 'Southern Europe' },
    { id: 'cpebach', name: 'Carl Philipp Emanuel Bach', birth: 1714, death: 1788, period: 'Classical', periodIdx: 2, nationality: 'German', region: 'Central Europe' },
    { id: 'gluck', name: 'Christoph Willibald Gluck', birth: 1714, death: 1787, period: 'Classical', periodIdx: 2, nationality: 'German', region: 'Central Europe' },
    { id: 'haydn', name: 'Joseph Haydn', birth: 1732, death: 1809, period: 'Classical', periodIdx: 2, nationality: 'Austrian', region: 'Central Europe' },
    { id: 'boccherini', name: 'Luigi Boccherini', birth: 1743, death: 1805, period: 'Classical', periodIdx: 2, nationality: 'Italian', region: 'Southern Europe' },
    { id: 'mozart', name: 'Wolfgang Amadeus Mozart', birth: 1756, death: 1791, period: 'Classical', periodIdx: 2, nationality: 'Austrian', region: 'Central Europe' },
    { id: 'beethoven', name: 'Ludwig van Beethoven', birth: 1770, death: 1827, period: 'Classical', periodIdx: 2, nationality: 'German', region: 'Central Europe' },
    { id: 'paganini', name: 'Niccolò Paganini', birth: 1782, death: 1840, period: 'Early Romantic', periodIdx: 3, nationality: 'Italian', region: 'Southern Europe' },
    { id: 'schubert', name: 'Franz Schubert', birth: 1797, death: 1828, period: 'Early Romantic', periodIdx: 3, nationality: 'Austrian', region: 'Central Europe' },
    { id: 'berlioz', name: 'Hector Berlioz', birth: 1803, death: 1869, period: 'Early Romantic', periodIdx: 3, nationality: 'French', region: 'Western Europe' },
    { id: 'glinka', name: 'Mikhail Glinka', birth: 1804, death: 1857, period: 'Early Romantic', periodIdx: 3, nationality: 'Russian', region: 'Eastern Europe' },
    { id: 'mendelssohn', name: 'Felix Mendelssohn', birth: 1809, death: 1847, period: 'Early Romantic', periodIdx: 3, nationality: 'German', region: 'Central Europe' },
    { id: 'chopin', name: 'Frédéric Chopin', birth: 1810, death: 1849, period: 'Early Romantic', periodIdx: 3, nationality: 'Polish', region: 'Eastern Europe' },
    { id: 'schumann', name: 'Robert Schumann', birth: 1810, death: 1856, period: 'Early Romantic', periodIdx: 3, nationality: 'German', region: 'Central Europe' },
    { id: 'liszt', name: 'Franz Liszt', birth: 1811, death: 1886, period: 'Early Romantic', periodIdx: 3, nationality: 'Hungarian', region: 'Central Europe' },
    { id: 'wagner', name: 'Richard Wagner', birth: 1813, death: 1883, period: 'Late Romantic', periodIdx: 4, nationality: 'German', region: 'Central Europe' },
    { id: 'bruckner', name: 'Anton Bruckner', birth: 1824, death: 1896, period: 'Late Romantic', periodIdx: 4, nationality: 'Austrian', region: 'Central Europe' },
    { id: 'smetana', name: 'Bedřich Smetana', birth: 1824, death: 1884, period: 'Late Romantic', periodIdx: 4, nationality: 'Czech', region: 'Central Europe' },
    { id: 'brahms', name: 'Johannes Brahms', birth: 1833, death: 1897, period: 'Late Romantic', periodIdx: 4, nationality: 'German', region: 'Central Europe' },
    { id: 'borodin', name: 'Alexander Borodin', birth: 1833, death: 1887, period: 'Late Romantic', periodIdx: 4, nationality: 'Russian', region: 'Eastern Europe' },
    { id: 'saintsaens', name: 'Camille Saint-Saëns', birth: 1835, death: 1921, period: 'Late Romantic', periodIdx: 4, nationality: 'French', region: 'Western Europe' },
    { id: 'bizet', name: 'Georges Bizet', birth: 1838, death: 1875, period: 'Late Romantic', periodIdx: 4, nationality: 'French', region: 'Western Europe' },
    { id: 'mussorgsky', name: 'Modest Mussorgsky', birth: 1839, death: 1881, period: 'Late Romantic', periodIdx: 4, nationality: 'Russian', region: 'Eastern Europe' },
    { id: 'tchaikovsky', name: 'Pyotr Ilyich Tchaikovsky', birth: 1840, death: 1893, period: 'Late Romantic', periodIdx: 4, nationality: 'Russian', region: 'Eastern Europe' },
    { id: 'dvorak', name: 'Antonín Dvořák', birth: 1841, death: 1904, period: 'Late Romantic', periodIdx: 4, nationality: 'Czech', region: 'Central Europe' },
    { id: 'massenet', name: 'Jules Massenet', birth: 1842, death: 1912, period: 'Late Romantic', periodIdx: 4, nationality: 'French', region: 'Western Europe' },
    { id: 'grieg', name: 'Edvard Grieg', birth: 1843, death: 1907, period: 'Late Romantic', periodIdx: 4, nationality: 'Norwegian', region: 'Nordic' },
    { id: 'rimsky', name: 'Nikolai Rimsky-Korsakov', birth: 1844, death: 1908, period: 'Late Romantic', periodIdx: 4, nationality: 'Russian', region: 'Eastern Europe' },
    { id: 'faure', name: 'Gabriel Fauré', birth: 1845, death: 1924, period: 'Late Romantic', periodIdx: 4, nationality: 'French', region: 'Western Europe' },
    { id: 'elgar', name: 'Edward Elgar', birth: 1857, death: 1934, period: 'Late Romantic', periodIdx: 4, nationality: 'English', region: 'British Isles' },
    { id: 'albeniz', name: 'Isaac Albéniz', birth: 1860, death: 1909, period: 'Late Romantic', periodIdx: 4, nationality: 'Spanish', region: 'Southern Europe' },
    { id: 'mahler', name: 'Gustav Mahler', birth: 1860, death: 1911, period: 'Late Romantic', periodIdx: 4, nationality: 'Austrian', region: 'Central Europe' },
    { id: 'debussy', name: 'Claude Debussy', birth: 1862, death: 1918, period: 'Late Romantic', periodIdx: 4, nationality: 'French', region: 'Western Europe' },
    { id: 'rstrauss', name: 'Richard Strauss', birth: 1864, death: 1949, period: 'Late Romantic', periodIdx: 4, nationality: 'German', region: 'Central Europe' },
    { id: 'glazunov', name: 'Alexander Glazunov', birth: 1865, death: 1936, period: 'Late Romantic', periodIdx: 4, nationality: 'Russian', region: 'Eastern Europe' },
    { id: 'satie', name: 'Erik Satie', birth: 1866, death: 1925, period: '20th Century', periodIdx: 5, nationality: 'French', region: 'Western Europe' },
    { id: 'granados', name: 'Enrique Granados', birth: 1867, death: 1916, period: 'Late Romantic', periodIdx: 4, nationality: 'Spanish', region: 'Southern Europe' },
    { id: 'scriabin', name: 'Alexander Scriabin', birth: 1872, death: 1915, period: 'Late Romantic', periodIdx: 4, nationality: 'Russian', region: 'Eastern Europe' },
    { id: 'rachmaninoff', name: 'Sergei Rachmaninoff', birth: 1873, death: 1943, period: 'Late Romantic', periodIdx: 4, nationality: 'Russian', region: 'Eastern Europe' },
    { id: 'holst', name: 'Gustav Holst', birth: 1874, death: 1934, period: '20th Century', periodIdx: 5, nationality: 'English', region: 'British Isles' },
    { id: 'ravel', name: 'Maurice Ravel', birth: 1875, death: 1937, period: '20th Century', periodIdx: 5, nationality: 'French', region: 'Western Europe' },
    { id: 'pizzetti', name: 'Ildebrando Pizzetti', birth: 1880, death: 1968, period: '20th Century', periodIdx: 5, nationality: 'Italian', region: 'Southern Europe' },
    { id: 'enescu', name: 'George Enescu', birth: 1881, death: 1955, period: '20th Century', periodIdx: 5, nationality: 'Romanian', region: 'Eastern Europe' },
    { id: 'bartok', name: 'Béla Bartók', birth: 1881, death: 1945, period: '20th Century', periodIdx: 5, nationality: 'Hungarian', region: 'Central Europe' },
    { id: 'prokofiev', name: 'Sergei Prokofiev', birth: 1891, death: 1953, period: '20th Century', periodIdx: 5, nationality: 'Russian', region: 'Eastern Europe' },
    { id: 'honegger', name: 'Arthur Honegger', birth: 1892, death: 1955, period: '20th Century', periodIdx: 5, nationality: 'Swiss-French', region: 'Western Europe' }
  ];

  const COMPOSER_MAP = Object.fromEntries(COMPOSERS.map(c => [c.id, c]));

  // =========================================================================
  // 2. CONSERVATOIRE (HARD) REPERTOIRE — CURATED WIKIMEDIA COMMONS RECORDINGS
  // =========================================================================
  const RAW_PIECES = [
    // [id, composerId, title, year, key, instrumentation, performer, note, commonsFile]
    ['q001', 'scarlatti', 'Keyboard Sonata in D minor (Allegretto)', 'c. 1738', 'D minor', 'Keyboard', 'Wikimedia Commons Recording', 'One of 555 single-movement sonatas written at the Portuguese and Spanish courts.', 'File:Domenico Scarlatti - Allegretto - D minor.ogg'],
    ['q002', 'scarlatti', 'Keyboard Sonata in E major (Presto)', 'c. 1742', 'E major', 'Keyboard', 'Wikimedia Commons Recording', 'Sparkling Iberian rhythmic snap and hand-crossing brilliance in binary form.', 'File:Domenico Scarlatti - Presto - E Major.ogg'],
    ['q003', 'scarlatti', 'Sonata in C minor, K. 11', '1738', 'C minor', 'Piano', 'Myra Hess (1957)', 'A poignant, darkly lyrical Baroque sonata captured in a classic 1957 recital.', 'File:Domenico Scarlatti - Sonate en do mineur Kk.11 (Myra Hess, 1957).flac'],
    ['q004', 'scarlatti', 'Sonata in C-sharp minor, K. 247', 'c. 1752', 'C-sharp minor', 'Piano', 'Kathleen Long (1943)', 'An unusually introspective late sonata exploring chromatic shadows.', 'File:Domenico Scarlatti - Sonate en do dièse mineur Kk.247 (Kathleen Long, 1943).flac'],
    ['q005', 'scarlatti', 'Sonata in F major, K. 17', '1738', 'F major', 'Piano', 'Marcelle Meyer (1954)', 'From the published Essercizi per gravicembalo, full of brisk contrapuntal wit.', 'File:Domenico Scarlatti - Sonate en fa majeur Kk.17 (Marcelle Meyer, 1954).flac'],
    ['q006', 'purcell', 'Toccata in A major', 'c. 1690', 'A major', 'Harpsichord / Organ', 'Wikimedia Commons Recording', 'An exuberant English Baroque keyboard showcase blending Italianate flourishes.', 'File:Henry Purcell - Toccata Amajor.ogg'],
    ['q007', 'purcell', 'Dido and Aeneas, Z. 626 (Air & Chorus)', '1689', 'C minor', 'Voice, Choir & Strings', 'Live Premiere Recording (2014)', 'From England’s landmark Baroque chamber opera, composed for a Chelsea girls’ school.', 'File:Dido&Aeneas-ukr-03(air&choir).ogg'],
    ['q008', 'purcell', 'Dido and Aeneas, Z. 626 (Act II Air & Chorus)', '1689', 'G minor', 'Voice, Choir & Strings', 'Live Premiere Recording (2014)', 'Dramatic English Baroque theatrical writing fusing French overture rhythm with Italian aria.', 'File:Dido&Aeneas-ukr-20(air&choir).ogg'],
    ['q009', 'corelli', 'Concerto Grosso in G minor, Op. 6 No. 8 ("Christmas Concerto", Pt. 1)', '1714 (pub.)', 'G minor', 'Baroque Strings', 'Wikimedia Commons Orchestra', 'Inscribed "fatto per la notte di Natale", setting the benchmark for Italian string writing.', 'File:Corelli - Concerto Grosso in G minor - Christmas Concerto - part 1.ogg'],
    ['q010', 'corelli', 'Concerto Grosso in G minor, Op. 6 No. 8 ("Christmas Concerto", Pt. 2)', '1714 (pub.)', 'G major', 'Baroque Strings', 'Wikimedia Commons Orchestra', 'Contains the serene Pastorale finale evoking Roman shepherds’ pipes.', 'File:Corelli - Concerto Grosso in G minor - Christmas Concerto - part 2.ogg'],
    ['q011', 'buxtehude', 'Toccata in F major, BuxWV 161', 'c. 1680', 'F major', 'Pipe Organ', 'Wikimedia Commons Organist', 'North German stylus phantasticus by the Lübeck master a young J.S. Bach walked 200 miles to hear.', 'File:Buxtehude - Toccata in F-Dur BuxWV 161.ogg'],
    ['q012', 'couperin', 'Les Barricades Mystérieuses (Pièces de clavecin, Book 2)', '1717', 'B-flat major', 'Harpsichord', 'Wikimedia Commons Recording', 'Hypnotic luthé broken-chord style from the Sixth Ordre of French Baroque keyboard suites.', 'File:François Couperin - Les baricades-mistérieuses.ogg'],
    ['q013', 'couperin', 'Prélude, La Tromba & Air de Diable', 'c. 1716', 'D major', 'Harpsichord / Chamber', 'Wikimedia Commons Recording', 'French Baroque court elegance paired with lively theatrical character writing.', 'File:Couperin - Prelude, La tromba, Air de diable.oga'],
    ['q014', 'couperin', 'Cinquième Prélude (L’Art de toucher le clavecin)', '1716', 'A major', 'Harpsichord', 'Wikimedia Commons Recording', 'From his famous 1716 keyboard treatise, demonstrating unequal-temperament color.', 'File:Couperin Cinquieme Prelude Ordinaire.ogg'],
    ['q015', 'rameau', 'Tambourin (from Pièces de clavecin, Suite in E minor)', '1724', 'E minor', 'Harpsichord', 'Wikimedia Commons Recording', 'Imitates the drone of a Provençal drum and pipe in a crisp, propulsive Baroque dance.', 'File:Rameau - Tambourin de la Suite en Mi.ogg'],
    ['q016', 'rameau', 'Gavotte and Six Doubles (Theme)', '1728', 'A minor', 'Harpsichord', 'Wikimedia Commons Recording', 'A noble French Baroque theme serving as the foundation for six increasingly virtuosic variations.', 'File:Jean-Philippe Rameau - Gavotte and Variations (1).ogg'],
    ['q017', 'rameau', 'Gavotte and Six Doubles (Double I)', '1728', 'A minor', 'Harpsichord', 'Wikimedia Commons Recording', 'The first variation weaves agile running eighth-note figuration around the A-minor theme.', 'File:Jean-Philippe Rameau - Gavotte and Variations (2).ogg'],
    ['q018', 'byrd', 'Ave Verum Corpus (Gradualia, Book I)', '1605', 'G minor', 'Choir (SATB)', 'Stile Antico', 'A luminous, deeply expressive Tudor polyphonic motet written for clandestine Catholic services.', 'File:Byrd - Ave Verum Corpus (Stile Antico).ogg'],
    ['q019', 'byrd', 'Mass for Four Voices — Kyrie', 'c. 1592', 'G Dorian', 'Choir (SATB)', 'Wikimedia Commons Choir', 'Intimate Elizabethan sacred polyphony balancing austere modal tension with tender cadences.', 'File:Byrd 4-Part Mass - Kyrie.ogg'],
    ['q020', 'byrd', 'Mass for Four Voices — Agnus Dei', 'c. 1592', 'G Dorian', 'Choir (SATB)', 'Wikimedia Commons Choir', 'Culminates in one of the most poignant "dona nobis pacem" pleas of the Renaissance.', 'File:Byrd 4-Part Mass - Agnus Dei.ogg'],
    ['q021', 'byrd', 'Alman (Fitzwilliam Virginal Book)', 'c. 1600', 'G major', 'Virginal / Harpsichord', 'Metzner (2008)', 'A sparkling English Renaissance keyboard dance preserved in the Fitzwilliam Virginal Book.', 'File:Alman Byrd Fitzw Metzner2008.ogg'],
    ['q022', 'monteverdi', 'Lamento della Ninfa (Eighth Book of Madrigals)', '1638', 'A minor', 'Voices & Continuo', 'Wikimedia Commons Ensemble', 'Built over a hypnotic descending tetrachord ostinato, pioneering operatic lamentation.', 'File:Monteverdi - Lamento della Ninfa.ogg'],
    ['q023', 'monteverdi', 'Il combattimento di Tancredi e Clorinda (Battle Music)', '1624', 'D minor', 'Strings & Continuo', 'Wikimedia Commons Ensemble', 'Introduced string tremolo and pizzicato to depict clashing swords in stile concitato.', 'File:Monteverdi - Combattimento - Battle music.ogg'],
    ['q024', 'monteverdi', 'Cruda Amarilli (Fifth Book of Madrigals)', '1605', 'G Mixolydian', 'Vocal Ensemble', 'Wikimedia Commons Ensemble', 'Famous for its unprepared dissonances that sparked the Artusi–Monteverdi seconda pratica debate.', 'File:Monteverdi - cruda amarilli.ogg'],
    ['q025', 'monteverdi', 'L’Orfeo — Toccata', '1607', 'C major', 'Brass & Baroque Ensemble', 'Wikimedia Commons Ensemble', 'The blazing brass fanfare opening the earliest opera still regularly performed today.', 'File:Orfeo - Toccata.ogg'],
    ['q026', 'telemann', 'Canonic Sonata No. 4', '1728', 'D minor', 'Two Melodic Instruments', 'Wikimedia Commons Duo', 'Two equal voices chase each other in strict canon, showcasing effortless galant counterpoint.', 'File:Telemann Canonic Sonata -4.ogg'],
    ['q027', 'telemann', 'Concerto No. 2 in D major, TWV 43:D1', 'c. 1733', 'D major', 'Baroque Chamber Ensemble', 'Wikimedia Commons Ensemble', 'Cosmopolitan German Baroque chamber writing blending French elegance and Italian drive.', 'File:Georg Philipp Telemann (1681-1767) - Concerto No.2 in D-Major, TWV 43D1.ogg'],
    ['q028', 'telemann', 'Concerto for Recorder and Viola da Gamba in A minor, TWV 52:a1', 'c. 1725', 'A minor', 'Recorder, Gamba & Strings', 'Wikimedia Commons Ensemble', 'Pairs two intimate Baroque soloists with Polish folk-inflected rhythms in the finale.', 'File:Georg Philipp Telemann (1681-1767) - Concerto for Recorder and Viola da Gamba, TWV 52a1.ogg'],
    ['q029', 'pachelbel', 'Toccata in E minor', 'c. 1690', 'E minor', 'Pipe Organ', 'Wikimedia Commons Organist', 'Far removed from his famous Canon, this brooding organ toccata showcases South German pedal writing.', 'File:Johann Pachelbel Toccata e-Moll.ogg'],
    ['q030', 'pachelbel', 'Toccata in F major', 'c. 1690', 'F major', 'Pipe Organ', 'Wikimedia Commons Organist', 'Brilliant cascading manual figuration suspended over sustained pedal points.', 'File:Johann Pachelbel Toccata F-Dur.ogg'],
    ['q031', 'vivaldi', 'Flute Concerto in F major "La tempesta di mare", RV 433', '1728', 'F major', 'Flute & Strings', 'Wikimedia Commons Ensemble', 'A vivid programmatic sea-storm concerto published in Vivaldi’s Opus 10.', 'File:Antonio Vivaldi - La tempesta di mare - 1.ogg'],
    ['q032', 'vivaldi', 'Flute Concerto in G minor "La notte", RV 439 (I. Largo)', '1728', 'G minor', 'Flute & Strings', 'Wikimedia Commons Ensemble', 'Eerie nocturnal harmonies portraying phantoms and restless sleep.', 'File:Antonio Vivaldi - La Notte - 1.ogg'],
    ['q033', 'vivaldi', 'Mandolin Concerto in C major, RV 425', '1725', 'C major', 'Mandolin & Strings', 'Musopen Chamber Recording', 'Crisp plucked Venetian virtuosity written for the Ospedale della Pietà.', 'File:Antonio Vivaldi, Mandolin Concerto in C major, RV 425.ogg'],
    ['q034', 'vivaldi', 'The Four Seasons: "Summer", RV 315 (I. Allegro non molto)', '1725', 'G minor', 'Solo Violin & Strings', 'John Harrison, violin', 'Opens with languid heat before erupting into violent summer storms.', 'File:Vivaldi - Four Seasons 2 Summer mvt 1 Allegro non molto - John Harrison violin.oga'],
    ['q035', 'bach', 'Passacaglia and Fugue in C minor, BWV 582', 'c. 1706', 'C minor', 'Organ / Piano', 'Awadagin Pratt (2009)', 'Twenty continuous variations over an eight-bar ostinato bass culminating in a double fugue.', "File:20091104 Awadagin Pratt - Bach's Passacaglia and Fugue in C minor, BWV 582.ogg"],
    ['q036', 'bach', 'Toccata, Adagio and Fugue in C major, BWV 564 (I. Toccata)', 'c. 1712', 'C major', 'Pipe Organ', 'Wikimedia Commons Organist', 'Features one of the most athletic extended pedal solos in the Baroque organ repertoire.', 'File:J. S. Bach - Toccata, Adagio und Fuge in C-Dur - Toccata (BWV 564).ogg'],
    ['q037', 'bach', 'Prelude and Fugue in F-sharp major, BWV 858 (WTC Book I)', '1722', 'F-sharp major', 'Piano / Keyboard', 'Wikimedia Commons Pianist', 'A radiant, singing 12/16 prelude and three-voice fugue in a rarely used six-sharp key.', 'File:JSBachPrelude and Fugue F-sharp Major - WTC book 1.ogg'],
    ['q038', 'bach', 'Goldberg Variations, BWV 988 — Aria', '1741', 'G major', 'Keyboard', 'Musopen Recording', 'A richly ornamented sarabande whose 32-note bass line anchors thirty monumental variations.', 'File:Bach, Goldberg Variations, Aria (Musopen version).ogg'],
    ['q039', 'handel', 'Fantasias Nos. 8, 12 and Carillon', 'c. 1735', 'C major', 'Keyboard / Organ', 'Wikimedia Commons Recording', 'Contrasts brisk Baroque contrapuntal invention with bell-like carillon figuration.', 'File:George Frideric Handel - Fantasias 8,12 and Carillon.ogg'],
    ['q040', 'handel', 'Fitzwilliam Sonata No. 1 in B-flat major, HWV 377', 'c. 1724', 'B-flat major', 'Recorder & Continuo', 'Wikimedia Commons Ensemble', 'A graceful chamber sonata preserved among Handel’s autograph manuscripts in Cambridge.', 'File:Handel - Fitzwilliam Sonata 1.ogg'],
    ['q041', 'handel', 'Concerto Grosso in B-flat major, Op. 3 No. 1, HWV 312', '1734', 'B-flat major', 'Baroque Orchestra', 'Wikimedia Commons Orchestra', 'Combines oboes, flutes, bassoons, and strings in exuberant London theatre style.', 'File:Concerto Grosso in B-flat major HWV 312.mp3'],
    ['q042', 'handel', 'Concerto Grosso in D minor, Op. 3 No. 5, HWV 316', '1734', 'D minor', 'Baroque Orchestra', 'Wikimedia Commons Orchestra', 'Opens with a stately French overture before launching into a vigorous fugue.', 'File:Concerto Grosso in D minor HWV 316.mp3'],
    ['q043', 'cpebach', 'Solfeggietto in C minor, Wq. 117/2', '1766', 'C minor', 'Keyboard', 'Wikimedia Commons Pianist', 'A breathless perpetual-motion miniature in Empfindsamer Stil (sensitive style).', 'File:Carl Philipp Emanuel Bach - Solfeggietto.ogg'],
    ['q044', 'cpebach', 'Freie Fantasie in F-sharp minor, Wq. 67', '1787', 'F-sharp minor', 'Keyboard', 'Wikimedia Commons Pianist', 'Subtitled "C.P.E. Bach’s Feelings", an unbarred improvisatory masterpiece anticipating Romanticism.', 'File:Carl Phillipe Emanuel Bach - Freie Fantasie, F Sharp minor.ogg'],
    ['q045', 'cpebach', 'Flute Concerto in G major, Wq. 169 (I. Allegro)', '1755', 'G major', 'Flute & Strings', 'Wikimedia Commons Orchestra', 'Written at Frederick the Great’s Berlin court, brimming with volatile Sturm und Drang energy.', 'File:Carl Philipp Emanuel Bach- Flute Concerto Gmaj - 1. Allegro.ogg'],
    ['q046', 'gluck', 'Orfeo ed Euridice — Dance of the Blessed Spirits', '1762', 'F major', 'Flute & Orchestra', 'NBC Symphony Orchestra, Arturo Toscanini', 'A sublime Classical flute elegy portraying Elysian serenity in reform opera.', 'File:PDP-CH - NBC Symphony Orchestra - Arturo Toscanini - Orfeo ed Euridice, Act 2 - Dance of the Spirits - Christoph Willibald Gluck - Rcavictor-dm1172-119904b-119903b.flac'],
    ['q047', 'haydn', 'Missa in Angustiis ("Nelson Mass"), Hob. XXII:11 — Kyrie', '1798', 'D minor', 'Choir & Orchestra', 'Wikimedia Commons Ensemble', 'Composed amid Napoleonic turmoil, opening with stark trumpets, timpani, and urgent minor chords.', 'File:01Haydn NelsonMass-Kyrie.ogg'],
    ['q048', 'haydn', 'Cello Concerto No. 2 in D major, Hob. VIIb:2 (I. Allegro moderato)', '1783', 'D major', 'Solo Cello & Orchestra', 'John Michel, cello', 'Composed for Esterházy principal cellist Antonín Kraft, balancing poise with high-register virtuosity.', 'File:CELLO LIVE PERFORMANCES JOHN MICHEL-HAYDN CELLO CONCERTO in D 1 recapcad.ogg'],
    ['q049', 'haydn', 'Abendlied zu Gott, Hob. XXVc:9', '1796', 'E major', 'Vocal Quartet & Piano', 'ESMUC Chamber Singers', 'One of Haydn’s rarely heard late part-songs, glowing with warm Classical vocal harmony.', 'File:Haydn AbendliedzuGott HobXXVc9 Esmuc.ogg'],
    ['q050', 'boccherini', 'Sonata for Two Cellos in C major, G. 74 (I. Allegro moderato)', 'c. 1770', 'C major', 'Two Cellos', 'Alisa Weilerstein & Sujari Britt (2009)', 'Showcases the Italian cellist-composer’s singing cantabile and fleet thumb-position writing.', "File:20091104 Alisa Weilerstein and Sujari Britt - Boccherini's Sonata for Two Cellos in C Major, 1st movement Allegro moderato.ogg"],
    ['q051', 'boccherini', 'String Quintet in E major, Op. 11 No. 5, G. 275 (III. Minuetto)', '1771', 'A major', 'String Quintet', 'Wikimedia Commons Ensemble', 'Scored for two violins, viola, and two cellos, showcasing galant Madrid court grace.', 'File:Boccerini Op11 n°5 G275 Satz3 Minuett.ogg'],
    ['q052', 'mozart', 'Sinfonia Concertante in E-flat major, K. 297b (III. Andantino)', '1778', 'E-flat major', 'Wind Quartet & Orchestra', 'Wikimedia Commons Orchestra', 'A charming theme-and-variations showcase for solo oboe, clarinet, horn, and bassoon.', 'File:Wolfgang Amadeus Mozart - Sinfonia Concertante for Oboe, Clarinet, Horn, Bassoon and Orchestra - 3. Andantino con variozioni.ogg'],
    ['q053', 'beethoven', '32 Variations in C minor, WoO 80', '1806', 'C minor', 'Solo Piano', 'Wikimedia Commons Pianist', 'A terse, ferocious Baroque-inspired chaconne that Beethoven reportedly later forgot he had written.', 'File:Beethoven - 32 Variations in C Minor, WoO 80.ogg'],
    ['q054', 'beethoven', 'Wind Sextet in E-flat major, Op. 71 (II. Adagio)', '1796', 'B-flat major', 'Wind Sextet', 'Musopen Chamber Ensemble', 'An early Viennese chamber gem pairing pairs of clarinets, horns, and bassoons.', 'File:Ludwig van Beethoven - wind sextet in e flat, op. 71 - ii. adagio.ogg'],
    ['q055', 'beethoven', 'Piano Concerto No. 3 in C minor, Op. 37 (II. Largo)', '1800', 'E major', 'Piano & Orchestra', 'Wikimedia Commons Recording', 'Opens in the distant, luminous key of E major with an intimate hymn-like solo piano meditation.', 'File:Beethoven piano concerto 3 - 2nd mvt.ogg'],
    ['q056', 'schubert', 'Fantasia in F minor for Piano Four Hands, D. 940', '1828', 'F minor', 'Piano Four Hands', 'Awadagin Pratt & Lucy Hattemer (2009)', 'Written in Schubert’s final year, opening with a haunting, bittersweet sighing melody.', 'File:20091104 Awadagin Pratt and student pianist Lucy Hattemer - Franz Schubert Fantasia in F minor, 1st and 4th movements.ogg'],
    ['q057', 'schubert', 'String Quartet No. 14 in D minor "Death and the Maiden", D. 810', '1824', 'D minor', 'String Quartet', 'Wikimedia Commons Quartet', 'Ferocious opening triplet chords launch one of the darkest chamber works of the 19th century.', 'File:Death and the Maiden mvt 1 opening.ogg'],
    ['q058', 'schubert', 'Der Hirt auf dem Felsen (The Shepherd on the Rock), D. 965', '1828', 'B-flat major', 'Soprano, Clarinet & Piano', 'Wikimedia Commons Trio', 'Schubert’s radiant penultimate song, weaving echoing mountain calls between voice and clarinet.', 'File:Franz Schubert - Der Hirt auf dem Felsen.ogg'],
    ['q059', 'glinka', 'Barcarolle in G major (from Four Musical Essays)', '1847', 'G major', 'Solo Piano', 'Wikimedia Commons Featured Sound', 'By the "father of Russian classical music", pairing Italianate grace with Slavic color.', "File:Mikhail Glinka's Barcarole in G major, from Four Musical Essays (1847).ogg"],
    ['q060', 'mendelssohn', 'The Hebrides Overture ("Fingal’s Cave"), Op. 26', '1830', 'B minor', 'Symphony Orchestra', 'Musopen Symphony Orchestra', 'Rolling lower-string motifs evoke the Atlantic swells surging into a Scottish sea cave.', "File:Mendelssohn - Hebrides Overture Fingal's Cave.ogg"],
    ['q061', 'mendelssohn', 'Cello Sonata No. 2 in D major, Op. 58 (I. Allegro assai vivace)', '1843', 'D major', 'Cello & Piano', 'John Michel, cello', 'Bursts out with exuberant 6/8 sweeping arpeggios and sunlit Romantic optimism.', 'File:CELLO LIVE PERFORMANCES JOHN MICHEL-Mendelssohn Cello Sonata 2 in D 1st.ogg'],
    ['q062', 'chopin', 'Nocturne in F-sharp major, Op. 15 No. 2', '1832', 'F-sharp major', 'Solo Piano', 'Wikimedia Commons Pianist', 'Delicate, jeweled fioritura abruptly interrupted by a restless double-time middle section.', 'File:Chopin - Nocturne Op. 15 no. 2 in F sharp major.ogg'],
    ['q063', 'chopin', 'Prelude in F-sharp major, Op. 28 No. 13', '1839', 'F-sharp major', 'Solo Piano', 'Ivan Ilić, piano', 'One of the longest and most serene preludes of the Mallorca cycle.', 'File:Ivan Ilić-Chopin - Prelude no. 13 F sharp major.ogg'],
    ['q064', 'chopin', 'Prelude in E minor, Op. 28 No. 4', '1839', 'E minor', 'Solo Piano', 'Ivan Ilić, piano', 'Slowly sinking chromatic chords support a stark melody; played at Chopin’s own funeral.', 'File:Ivan Ilić-Chopin Prelude Opus 28 n.4.ogg'],
    ['q065', 'schumann', 'Davidsbündlertänze, Op. 6 (Book I)', '1837', 'G major', 'Solo Piano', 'Wikimedia Commons Pianist', 'Eighteen poetic miniatures signed by Schumann’s twin alter egos, passionate Florestan and dreamy Eusebius.', 'File:Davidsbundlertanze-book1.ogg'],
    ['q066', 'schumann', 'Fantasie in C major, Op. 17 (I. Durchaus fantastisch)', '1836', 'C major', 'Solo Piano', 'Wikimedia Commons Pianist', 'A passionate love letter to Clara Wieck, opening over a surging dominant-ninth sea of sound.', 'File:Robert Schumann - Fantasie - Sempre Fantasticamente ed Appassionatamente.ogg'],
    ['q067', 'schumann', 'Five Pieces in Folk Style (Fünf Stücke im Volkston), Op. 102 No. 1', '1849', 'A minor', 'Cello & Piano', 'John Michel, cello', 'Marked "Vanitas vanitatum", balancing rustic humor with understated Romantic melancholy.', 'File:CELLO LIVE PERFORMANCES JOHN MICHEL-Schumann Folk Pieces Op 102 1st mvt.ogg'],
    ['q068', 'schumann', 'Three Romances, Op. 28 No. 2 in F-sharp major', '1839', 'F-sharp major', 'Solo Piano', 'Ivan Ilić, piano', 'Schumann’s personal favorite of the set, with a warm duet melody sung by both thumbs.', 'File:Ivan Ilić-schumann 28.2.ogg'],
    ['q069', 'liszt', 'Three Concert Études, S. 144 No. 3 ("Un sospiro")', '1848', 'D-flat major', 'Solo Piano', 'Wikimedia Commons Pianist', 'A tender sighing melody passed between crossing hands amid cascading harp-like arpeggios.', 'File:Franz Liszt - Un Sospiro Etude, Db Major.ogg'],
    ['q070', 'liszt', 'Consolation No. 3 in D-flat major, S. 172', '1850', 'D-flat major', 'Solo Piano', 'Wikimedia Commons Pianist', 'Chopin-inflected nocturnal serenity revealing Liszt’s most intimate, lyrical side.', 'File:Franz Liszt - Consolation 3.ogg'],
    ['q071', 'liszt', 'Romance in E minor, S. 169 ("O pourquoi donc")', '1848', 'E minor', 'Solo Piano', 'Wikimedia Commons Pianist', 'A rarely performed, understated gem written during Liszt’s early Weimar years.', 'File:Franz Liszt, Romance S.169.ogg'],
    ['q072', 'liszt', 'Années de pèlerinage: Au bord d’une source, S. 160/4', '1855', 'A-flat major', 'Solo Piano', 'Wikimedia Commons Pianist', 'Shimmering high-register figuration paints sunlight dancing across a Swiss alpine spring.', 'File:Liszt- au bord d une.ogg'],
    ['q073', 'wagner', 'Wesendonck Lieder, No. 5: "Träume"', '1857', 'A-flat major', 'Voice & Orchestra', 'Ernestine Schumann-Heink (1911)', 'Subtitled a "study for Tristan und Isolde", prefiguring the Act II love duet’s chromatic yearning.', 'File:Wagner - Schumann-Heink - Träume (Wesendonck Lieder n°5) (1911).ogg'],
    ['q074', 'wagner', 'Das Liebesmahl der Apostel, WWV 69', '1843', 'C major', 'Male Choir & Orchestra', 'Wikimedia Commons Recording', 'A rarely heard biblical scene written for 1,200 singers in Dresden’s Frauenkirche.', 'File:Richard Wagner, Das Liebesmahl der Apostel (abridged).ogg'],
    ['q075', 'bruckner', 'Locus iste, WAB 23', '1869', 'C major', 'A Cappella Choir', 'dwsChorale', 'A jewel of austere 19th-century sacred polyphony composed for the Linz Cathedral.', 'File:Bruckner Locus iste Sung by the dwsChorale.ogg'],
    ['q076', 'bruckner', 'Symphony No. 7 in E major (I. Allegro moderato)', '1883', 'E major', 'Symphony Orchestra', 'HSO Concert Recording', 'Opens with a vast, luminous cello theme rising over shimmering string tremolos.', 'File:HSO Bruckner-7 01.mp3'],
    ['q077', 'bruckner', 'Symphony No. 3 in D minor (III. Scherzo excerpt)', '1873', 'D minor', 'Symphony Orchestra', 'Wikimedia Commons Orchestra', 'Dedicated to Wagner, driving forward with rugged Austrian Ländler rhythms.', 'File:Anton Bruckner Symphony no. 3 3rd movement excerpt.mp3'],
    ['q078', 'smetana', 'Má vlast: III. Šárka', '1875', 'A minor', 'Symphony Orchestra', 'Wikimedia Commons Orchestra', 'Depicts the legendary Bohemian warrior maiden in a turbulent, dramatic symphonic poem.', 'File:Bedrich Smetana - ma vlast - iii. sarka.ogg'],
    ['q079', 'smetana', 'Polka in A minor (Salon Polka, Op. 12)', 'c. 1859', 'A minor', 'Solo Piano', 'Wikimedia Commons Pianist', 'Elevates the Bohemian folk polka into a poetic, Chopin-inspired concert miniature.', 'File:Smetana - polka a minor op 12.ogg'],
    ['q080', 'brahms', 'Tragic Overture, Op. 81', '1880', 'D minor', 'Symphony Orchestra', 'Wikimedia Commons Orchestra', 'Two stark hammer-blow chords launch Brahms’s brooding companion to the Academic Festival Overture.', 'File:Brahms, Tragic Overture.ogg'],
    ['q081', 'brahms', 'Schicksalslied (Song of Destiny), Op. 54', '1871', 'E-flat major', 'Choir & Orchestra', 'Wikimedia Commons Recording', 'Sets Friedrich Hölderlin’s poem contrasting blissful celestials with storm-tossed mortals.', 'File:Brahms - schicksalslied.ogg'],
    ['q082', 'borodin', 'In the Steppes of Central Asia', '1880', 'A minor / Major', 'Symphony Orchestra', 'Musopen Symphony Orchestra', 'Intertwines a Russian folk melody with a shimmering Eastern caravan theme in counterpoint.', 'File:Alexander Borodin - In The Steppes Of Central Asia.ogg'],
    ['q083', 'borodin', 'Prince Igor — Aria of Prince Galitsky', '1890 (prem.)', 'D major', 'Bass & Orchestra', 'Wikimedia Commons Recording', 'A swaggering, carousing Russian operatic aria completed after the composer’s death.', 'File:Aria of Galitsky from Prince Igor.ogg'],
    ['q084', 'saintsaens', 'Sonata for Bassoon and Piano in G major, Op. 168', '1921', 'G major', 'Bassoon & Piano', 'Wikimedia Commons Duo', 'Composed in the 86-year-old French master’s final year, full of Classical poise and wit.', 'File:Camille Saint-Saens - Sonata for bassoon with piano accompaniment (opus 168).ogg'],
    ['q085', 'saintsaens', 'Caprice on Danish and Russian Airs, Op. 79', '1887', 'B-flat major', 'Flute, Oboe, Clarinet & Piano', 'Wikimedia Commons Ensemble', 'A sparkling Belle Époque chamber divertimento written for a concert tour in St. Petersburg.', 'File:Caprice on Danish and Russian Airs, Op.79 (Saint-Saëns, Camille).mp3'],
    ['q086', 'bizet', 'L’Arlésienne Suite No. 1 (I. Prélude excerpt)', '1872', 'C minor', 'Symphony Orchestra', 'Wikimedia Commons Orchestra', 'Opens with a bold Provençal Christmas march ("March of the Kings") in unison strings.', "File:Georges Bizet L'Arlésienne Suite no. 1 1st movement excerpt.mp3"],
    ['q087', 'mussorgsky', 'Pictures at an Exhibition — Cum mortuis in lingua mortua', '1874', 'B minor', 'Solo Piano', 'Wikimedia Commons Pianist', 'Transforms the Promenade theme into a ghostly, shimmering lament among the Paris catacombs.', 'File:Modest Mussorgsky - pictures at an exhibition - cum mortuis in lingua mortua - andante non troppo, con lamento.ogg'],
    ['q088', 'mussorgsky', 'Boris Godunov — Coronation / Monologue of Boris', '1874', 'E-flat minor', 'Bass & Orchestra', 'Wikimedia Commons Recording', 'Raw, speech-inflected Russian operatic tragedy portraying a guilt-haunted Tsar.', 'File:Moussorgski Monologue Boris Godounov.ogg'],
    ['q089', 'tchaikovsky', 'Twelve Pieces of Moderate Difficulty, Op. 40 (Extract)', '1878', 'G minor', 'Solo Piano', 'Wikimedia Commons Pianist', 'Intimate, melancholy Russian salon miniatures written alongside the Violin Concerto.', 'File:Tchaikovsky, Pyotr Ilyich - Twelve Pieces for piano, Opus 40 (extract).ogg'],
    ['q090', 'dvorak', 'Cello Concerto in B minor, Op. 104 (I. Allegro)', '1895', 'B minor', 'Cello & Orchestra', 'John Michel, cello', 'Composed in New York, pairing Brahmsian symphonic scale with Bohemian longing.', 'File:JOHN MICHEL CELLO-DVORAK CELLO CONCERTO IN B MINOR 1st.ogg'],
    ['q091', 'dvorak', 'String Quartet No. 12 in F major "American", Op. 96 (I. Allegro ma non troppo)', '1893', 'F major', 'String Quartet', 'Seraphina Quartet', 'Sketched in just three days in Spillville, Iowa, brimming with pentatonic vitality.', 'File:Dvorak American Quartet 1st Movement Seraphina.ogg'],
    ['q092', 'massenet', 'Le Cid — "Pleurez, pleurez, mes yeux"', '1885', 'F minor', 'Soprano & Orchestra', 'Wikimedia Commons Featured Sound', 'A searing French grand-opera aria of grief and duty from Massenet’s Spanish tragedy.', 'File:Massenet - Le Cid - Pleurez, pleurez, mes yeux.ogg'],
    ['q093', 'rimsky', 'Sadko — Song of India (Chant Hindou, arr. violin)', '1896', 'G major', 'Violin & Piano', 'Váša Příhoda (1929)', 'Exotic chromaticism and languid lyricism from the opera Sadko, played by a 1920s violin legend.', 'File:Rimsky-Korsakov - Vasa Prihoda (1929) Chant Hindou.ogg'],
    ['q094', 'faure', 'Violin Sonata No. 1 in A major, Op. 13 (I. Allegro molto)', '1875', 'A major', 'Violin & Piano', 'Wikimedia Commons Duo', 'Sweeping, ardent French chamber music that established a new post-1870 Parisian voice.', 'File:Fauré - Violin Sonata No. 1 - I. Allegro molto.ogg'],
    ['q095', 'faure', 'Élégie in C minor, Op. 24', '1880', 'C minor', 'Cello & Piano', 'Wikimedia Commons Duo', 'Originally planned as a sonata slow movement, rising from hushed grief to a stormy climax.', 'File:Faure - Elegie.ogg'],
    ['q096', 'albeniz', 'Iberia, Book III: El Albaicín', '1907', 'B-flat minor', 'Solo Piano', 'ESMUC Concert Recording', 'Evokes Granada’s hillside gypsy quarter with strummed guitar effects and flamenco cante jondo.', 'File:Albaicín Albéniz Esmuc.ogg'],
    ['q097', 'mahler', 'Symphony No. 2 "Resurrection" (IV. Urlicht)', '1894', 'D-flat major', 'Alto & Orchestra', 'Wikimedia Commons Recording', 'A hushed, hymn-like Wunderhorn song breaking the symphony’s silence with brass chorales.', 'File:Mahler Symphony 2 Movement 4 Urlicht.ogg'],
    ['q098', 'rstrauss', 'Burleske in D minor for Piano and Orchestra, TrV 145', '1886', 'D minor', 'Piano & Orchestra', 'Neal O’Doan, piano', 'Written at age 21, opening with a cheeky solo timpani motif that drives a witty concerto-scherzo.', "File:Richard Strauss - Neal O'Doan - Burleske.ogg"],
    ['q099', 'glazunov', 'Chant du ménestrel (Minstrel’s Song), Op. 71', '1900', 'F-sharp minor', 'Cello & Orchestra', 'Musopen Recording', 'A lush, nostalgic late-Romantic Russian miniature for cello and strings.', 'File:Alexander Glazunov - chant du menestrel, op. 71.ogg'],
    ['q100', 'granados', 'Danzas españolas, Op. 37 No. 12: Arabesca', '1890', 'A minor', 'Solo Piano', 'Wikimedia Commons Pianist', 'The closing Spanish Dance, blending Moorish ornamentation with Chopin-like pianistic poetry.', 'File:Enrique Granados - danza espanola, op. 37, h. 142 - xii. arabesca.ogg'],
    ["q101", "tallis", "If ye love me", "16th century", "Anthem", "Unaccompanied Choir", "Coro Santa Pazienza", "The four voices begin together before they start to echo one another.", "File:Tallis - If ye love me.ogg"],
    ["q102", "byrd", "Civitas sancti tui", "1589", "Motet", "Unaccompanied Choir", "The Tudor Consort", "The text mourns the loss of Jerusalem. Listen for the voices lingering over the word “Jerusalem.”", "File:The Tudor Consort - 02 - William Byrd - Civitas Sancti Tui.ogg"],
    ["q103", "palestrina", "Sicut lilium inter spinas", "16th century", "Motet", "Unaccompanied Choir", "The Tudor Consort", "The Latin text compares a beloved to a lily among thorns.", "File:The Tudor Consort - 01 - Palestrina - Sicut lilium inter spinas.ogg"],
    ["q104", "tallis", "Lamentations of Jeremiah (Part I)", "16th century", "Lamentation", "Unaccompanied Choir", "The Tudor Consort", "The choir sings the Hebrew letter names as well as the Latin verses they introduce.", "File:The Tudor Consort - 07 - Thomas Tallis - Lamentations I.ogg"],
    ["q105", "bartok", "Romanian Folk Dances (Nos. 2, 5 and 6)", "1917 arrangement", "Dance Suite", "String Orchestra", "Advent Chamber Orchestra", "This performance opens with the sash dance, the second dance in the suite.", "File:Bartok - Romanian Folk Dances.ogg"],
    ["q106", "holst", "Jupiter, the Bringer of Jollity (The Planets)", "1914–16", "Orchestral Suite", "Concert Band", "US Air Force Heritage of America Band", "This band transcription gives the opening string figures to the winds.", "File:Holst The Planets Jupiter.ogg"],
    ["q107", "pizzetti", "Messa di Requiem (Requiem aeternum)", "1922", "Requiem", "Unaccompanied Choir", "The Tudor Consort", "The opening prayer for eternal rest is scored for voices alone.", "File:The Tudor Consort - 07 - Pizzetti - Requiem aeternum - Messa di Requiem.ogg"],
    ["q108", "holst", "First Suite in E-flat (III. March)", "1909", "E-flat major", "Military Band", "United States Marine Band", "The finale sets a brass march against a more flowing tune, then brings the two together.", "File:Holst First Suite March.ogg"],
    ["q109", "dvorak", 'Symphony No. 9 in E minor "From the New World", Op. 95 (II. Largo)', "1893", "E minor", "Orchestra", "Musopen", "A brass chorale introduces the English horn melody of the slow movement.", "File:Antonin Dvorak - symphony no. 9 in e minor 'from the new world', op. 95 - ii. largo.ogg"]
  ];

  // Note: Additional composers (Scriabin, Rachmaninoff, Ravel, Enescu, Prokofiev, Honegger, Debussy, Satie)
  // are in COMPOSERS roster for realistic deduction; let's also swap 8 duplicate-composer slots above
  // so those 20th-century / late-Romantic masters are directly represented in the curated questions!
  const EXTRA_SWAPS = {
    q004: ['q004', 'scriabin', 'Étude in C-sharp minor, Op. 2 No. 1', '1887', 'C-sharp minor', 'Solo Piano', 'Wikimedia Commons Pianist', 'Written at age 15, overflowing with brooding Russian Romantic harmonic yearning.', 'File:Skriabin Etude cis-Moll op.2 No.1.ogg'],
    q005: ['q005', 'scriabin', 'Prelude in C-sharp minor, Op. 11 No. 10', '1894', 'C-sharp minor', 'Solo Piano', 'Wikimedia Commons Pianist', 'An intense, tightly wound miniature from Scriabin’s 24-key Chopin-inspired prelude cycle.', 'File:Skrjabin Prélude Opus 11 Nr 10 cis-Moll Andante.ogg'],
    q008: ['q008', 'rachmaninoff', 'Six Moments Musicaux, Op. 16 No. 3 in B minor', '1896', 'B minor', 'Solo Piano', 'Wikimedia Commons Pianist', 'A stark, funereal Russian elegy unfolding over tolling left-hand bass octaves.', 'File:Sergei Rachmaninoff - Six Moments Musicaux - No 3, B minor.ogg'],
    q010: ['q010', 'ravel', 'Miroirs: III. Une barque sur l’océan', '1905', 'F-sharp minor', 'Solo Piano', 'Wikimedia Commons Pianist', 'Sweeping arpeggios paint a small boat riding vast ocean swells in Impressionist color.', "File:Maurice Ravel - Miroirs - 3. Une barque sur l'océan.flac"],
    q014: ['q014', 'ravel', 'Gaspard de la nuit: I. Ondine', '1908', 'C-sharp major', 'Solo Piano', 'Wikimedia Commons Pianist', 'Shimmering pianissimo chords conjure a water nymph whispering at a window.', 'File:Maurice Ravel - Gaspard de la nuit - 1. Ondine.flac'],
    q017: ['q017', 'enescu', 'Cantabile et Presto for Flute and Piano', '1904', 'B minor / D major', 'Flute & Piano', 'Murray (Wikimedia Commons)', 'A conservatory competition masterpiece by Romania’s foremost 20th-century composer.', 'File:Enescu - Cantibile and Presto - Murray.ogg'],
    q020: ['q020', 'honegger', 'Danse de la Chèvre (Dance of the Goat), H. 39', '1921', 'Modal', 'Solo Flute', 'Wikimedia Commons Flutist', 'A mercurial unaccompanied 20th-century flute solo jumping from languid trills to leaping dances.', 'File:Arthur Honegger - Danse de la Chèvre.ogg'],
    q021: ['q021', 'prokofiev', 'Toccata in D minor, Op. 11', '1912', 'D minor', 'Solo Piano', 'Martha Argerich (1962)', 'A ferocious, percussive modernist motoric showpiece driven by relentless repeated notes.', 'File:Serge Prokofiev - Toccata, op. 11 (Martha Argerich, 1962).flac'],
    q024: ['q024', 'debussy', 'Images, Book II: III. Poissons d’or', '1907', 'F-sharp major', 'Solo Piano', 'Marcelle Meyer (1957)', 'Inspired by a Japanese lacquer panel, darting with iridescent tremolos and pentatonic flashes.', "File:Claude Debussy, Images - 06 Poissons d'or (Marcelle Meyer, 1957).flac"],
    q025: ['q025', 'satie', 'Gnossienne No. 1', '1890', 'F minor / Modal', 'Solo Piano', 'Wikimedia Commons Pianist', 'Written without bar lines or time signatures, using an exotic raised-fourth modal scale.', 'File:Satie - Gnossienne 1.ogg']
  };

  const CURATED_PIECES = RAW_PIECES.map(row => {
    const r = EXTRA_SWAPS[row[0]] || row;
    return {
      id: r[0],
      composerId: r[1],
      title: r[2],
      year: r[3],
      key: r[4],
      instrumentation: r[5],
      performer: r[6],
      note: r[7],
      commonsFile: r[8],
      excerptStart: 0,
      excerptDuration: 25
    };
  });

  // Give Baroque at most one of the six periods' share. Keep the relative
  // frequency of the other periods, including those with very few recordings.
  function pickPiece(pool, random = Math.random, history = []) {
    const baroque = [];
    const other = [];
    for (const piece of pool) {
      (COMPOSER_MAP[piece.composerId].period === 'Baroque' ? baroque : other).push(piece);
    }
    const share = Math.min(1 / 6, baroque.length / pool.length);
    // History is newest first. Archive IDs change as Commons batches arrive.
    const age = new Map(history.map((file, i) => [file, i]));
    const recent = new Set(history.slice(0, 60));
    const lastFew = new Set(history.slice(0, 4));
    const composers = new Set(pool.filter(p => lastFew.has(p.commonsFile)).map(p => p.composerId));
    const fresh = piece => !recent.has(piece.commonsFile);
    const preferBaroque = !other.length || random() < share;
    let group = (preferBaroque ? baroque : other).filter(fresh);
    if (!group.length) group = (preferBaroque ? other : baroque).filter(fresh);
    // Tiny pools can fit entirely inside the cooldown.
    if (!group.length) return pool.reduce((a, b) => age.get(a.commonsFile) > age.get(b.commonsFile) ? a : b);

    let choices = group.filter(p => !age.has(p.commonsFile));
    if (!choices.length) {
      group.sort((a, b) => age.get(b.commonsFile) - age.get(a.commonsFile));
      choices = group.slice(0, Math.ceil(group.length / 4));
    }
    const different = choices.filter(p => !composers.has(p.composerId));
    if (different.length) choices = different;
    return choices[Math.floor(random() * choices.length)];
  }

  globalThis.CadenzaCatalog = { COMPOSERS, COMPOSER_MAP, CURATED_PIECES, MAX_GUESSES, pickPiece };
})();
