/**
 * The recordings behind the world's sounds: where each came from, and which parts of it are used.
 * `scripts/bake-sounds.mjs` reads this, and the credits beside the baked files are written from it.
 *
 * Only CC0 and public domain here (CC BY would be fine too, with its author). Nobody has listened to these: each was
 * chosen by looking at its spectrum and waveform, so a new one must be looked at the same way before it goes in.
 */

const BSB = { author: 'Joseph Sardin (BigSoundBank.com)', licence: 'CC0' }
const bsb = (id, slug, title) => ({ ...BSB, title, page: `https://bigsoundbank.com/${slug}-s${id}.html`, url: `https://bigsoundbank.com/UPLOAD/flac/${id}.flac`, file: `bsb${id}.flac` })
/** Older ones have no .flac */
const bsbWav = (id, slug, title) => ({ ...bsb(id, slug, title), url: `https://bigsoundbank.com/UPLOAD/bwf-en/${id}.wav`, file: `bsb${id}.wav` })

const YELL = 'https://www.nps.gov/nps-audiovideo/legacy/mp3/imr/avElement'
const yell = (name, page, title, author) => ({
  title,
  author,
  licence: 'Public domain',
  page: `https://www.nps.gov/yell/learn/photosmultimedia/sounds-${page}.htm`,
  url: `${YELL}/yell-${name}.mp3`,
  file: `nps_yell-${name}.mp3`,
})

export const SOURCES = {
  steps: bsb('2890', 'footstep-in-the-snow-2', 'Footstep in the Snow #2'),
  windBed: yell('040201LowerGeyserBasinWindInTreesBinaural01011', 'soundscapes', 'Soundscape - Lower Geyser Basin (Strong Wind)', 'NPS / Peter Comley'),
  windGust: bsbWav('0154', 'strong-wind-4', 'Strong wind #4'),
  sea: bsbWav('0265', 'beach-small-waves', 'Beach: small waves'),
  fire: bsb('0987', 'big-branching-fire-1', 'Big Branching Fire #1'),
  snort1: bsbWav('0285', 'breath-of-a-horse-1', 'Breath of a horse #1'),
  snort2: bsbWav('0286', 'breath-of-a-horse-2', 'Breath of a horse #2'),
  snort3: bsbWav('0287', 'breath-horse-3', 'Breath horse #3'),
  neighA: bsb('0863', 'horse-neighing-3', 'Horse neighing #3'),
  neighB: bsbWav('0511', 'horse-neighbors', 'Horse neighs'),
  chew: bsbWav('0497', 'horse-chewing-hay', 'Horse chewing hay'),
  sheep1: bsb('2343', 'sheep-1', 'Sheep #1'),
  sheep2: bsb('2344', 'sheep-2', 'Sheep #2'),
  sheep3: bsb('2345', 'sheep-3', 'Sheep #3'),
  sheep5: bsb('2347', 'sheep-5', 'Sheep #5'),
  sheep6: bsb('2348', 'sheep-6', 'Sheep #6'),
  sheep7: bsb('2349', 'sheep-7', 'Sheep #7'),
  fox: yell('YELLMJ23200837redfox', 'redfox', 'Red Fox', 'NPS / Shan Burson'),
  whale: {
    title: 'Humpback whale song (Meno_song_NOAA_PAGroup_13)',
    author: 'NOAA Northeast Fisheries Science Center, Passive Acoustics Branch',
    licence: 'Public domain',
    page: 'https://www.fisheries.noaa.gov/national/science-data/sounds-ocean-mammals',
    url: 'https://www.fisheries.noaa.gov/s3/2023-04/Meno-song-NOAA-PAGroup-13-humpback-clip.mp3',
    file: 'noaa_humpback_song.mp3',
  },
  seal: {
    title: 'Harbor seal roar (Phvi_roar_NOAA_PAGroup_01)',
    author: 'NOAA Northeast Fisheries Science Center, Passive Acoustics Branch',
    licence: 'Public domain',
    page: 'https://www.fisheries.noaa.gov/national/science-data/sounds-ocean-mammals',
    url: 'https://www.fisheries.noaa.gov/s3/2023-06/Phvi-roar-NOAA-PAGroup-01-harbor-seal-clip.wav',
    file: 'noaa_harbor_seal.wav',
  },
  gull: {
    title: 'Western Gull',
    author: 'NPS (Golden Gate National Recreation Area)',
    licence: 'Public domain',
    page: 'https://www.nps.gov/subjects/sound/sounds-western-gull.htm',
    url: 'https://www.nps.gov/nps-audiovideo/audiovideo/588a7add-3839-4eb9-86f1-66cfd867224a.mp3',
    file: 'nps_western_gull.mp3',
  },
  raven: yell('RavenBlackSandBasin', 'raven', 'Common Raven', 'NPS / David Restivo'),
  owlA: bsb('3459', 'tawny-owl-3', 'Tawny Owl #3'),
  owlB: bsb('3460', 'tawny-owl-4', 'Tawny Owl #4'),
  owlC: bsb('1764', 'tawny-owl-2', 'Tawny Owl #2'),
  spring: yell('EarSpring', 'earspring', 'Ear Spring', 'NPS / Jennifer Jerrett'),
  drops: bsb('1384', 'drops-of-water-1', 'Drops of water #1'),
  ice1: bsb('2205', 'cracking-ice-1', 'Cracking ice #1'),
  ice2: bsb('2206', 'cracking-ice-2', 'Cracking ice #2'),
  ice3: bsb('2207', 'cracking-ice-3', 'Cracking ice #3'),
  ice4: bsb('2208', 'cracking-ice-4', 'Cracking ice #4'),
  dog: bsb('2954', 'barking-dog-2', 'Barking dog #2 (sled dog)'),
}

/** `[source, from, seconds]`, plus a tail fade in seconds when the cut would otherwise be heard */
const cut = (src, from, seconds, fade = 0.04) => ({ src, from, seconds, fade })

/**
 * One file per sound. `takes` are short and played one at a time; `loop` is one stretch whose end is folded into
 * its beginning. `clean` is an ffmpeg filter that takes off rumble or hiss. `rate`/`kbps` shrink what needs less.
 */
export const SOUNDS = {
  // Feet in snow: six steps from one walk, so no two in a row are the same
  step: { takes: [[0.27, 0.5], [1.41, 0.6], [5.01, 0.55], [7.35, 0.58], [11.09, 0.55], [12.28, 0.56]].map(([a, s]) => cut('steps', a, s, 0.12)), clean: 'highpass=f=120' },
  // The air over open ground, steady; the code swells and fades it
  wind: { loop: cut('windBed', 20, 14), clean: 'highpass=f=45,lowpass=f=5000' },
  // The hiss a gust adds on top
  gust: { loop: cut('windGust', 0.5, 10), clean: 'highpass=f=150' },
  sea: { loop: cut('sea', 3, 16), clean: 'highpass=f=60' },
  fire: { loop: cut('fire', 18, 12), clean: 'highpass=f=90' },
  snort: { takes: [cut('snort1', 0.06, 0.45, 0.08), cut('snort2', 0.16, 0.42, 0.08), cut('snort3', 0.02, 0.46, 0.08)], clean: 'highpass=f=70' },
  neigh: { takes: [cut('neighA', 0.12, 1.5, 0.2), cut('neighB', 0.18, 1.9, 0.2), cut('neighB', 4.94, 1.6, 0.2)], clean: 'highpass=f=120' },
  chew: { takes: [cut('chew', 0.55, 0.75, 0.1), cut('chew', 5.5, 0.95, 0.1), cut('chew', 7.5, 0.95, 0.1)], clean: 'highpass=f=100' },
  baa: { takes: ['sheep1', 'sheep2', 'sheep3', 'sheep5', 'sheep6', 'sheep7'].map((s) => cut(s, 0.04, 0.8, 0.1)), clean: 'highpass=f=120' },
  // Each bark with the echo that came back off the valley
  foxBark: { takes: [cut('fox', 0.66, 1.2, 0.5), cut('fox', 4.24, 1.1, 0.5), cut('fox', 7.63, 1.0, 0.4)], clean: 'highpass=f=250,lowpass=f=7000' },
  // Recorded at 8 kHz: nothing above 4 kHz to keep
  whaleSong: { takes: [cut('whale', 30.7, 10.2, 0.6), cut('whale', 43.5, 9.9, 0.6), cut('whale', 6.4, 4.5, 0.5)], clean: 'highpass=f=60', rate: 16000, kbps: 32, fadeIn: 0.3 },
  sealRoar: { takes: [cut('seal', 2.45, 0.8, 0.15), cut('seal', 4.86, 1.0, 0.15)], clean: 'highpass=f=90,lowpass=f=1800', fadeIn: 0.05 },
  gullCry: { takes: [cut('gull', 0.1, 4.4, 0.15), cut('gull', 0.1, 1.42, 0.08)], clean: 'highpass=f=400', fadeIn: 0.03 },
  ravenCroak: { takes: [[3.9, 0.36], [4.97, 0.36], [6.58, 0.36], [8.48, 0.36]].map(([a, s]) => cut('raven', a, s, 0.14)), clean: 'highpass=f=350,lowpass=f=8000' },
  owlHoot: { takes: [cut('owlA', 0.18, 1.1, 0.2), cut('owlB', 0.55, 0.85, 0.2), cut('owlC', 5.2, 1.6, 0.3)], clean: 'highpass=f=300,lowpass=f=6000' },
  // A hot spring that never stops fizzing: played a second at a time, from anywhere in it
  simmer: { loop: cut('spring', 1.5, 9), clean: 'highpass=f=120' },
  drip: { takes: [0.14, 1.57, 3.0, 4.43, 5.86, 7.29].map((a) => cut('drops', a, 0.4, 0.15)), clean: 'highpass=f=300' },
  iceCrack: { takes: [cut('ice1', 0.39, 0.4, 0.1), cut('ice2', 0.14, 1.05, 0.2), cut('ice3', 0.05, 0.75, 0.2), cut('ice4', 0.04, 0.85, 0.2)], clean: 'highpass=f=200' },
  // Single woofs of a sled dog, each with the little that rings on after it
  dogBark: { takes: [cut('dog', 0.04, 0.34, 0.08), cut('dog', 0.385, 0.38, 0.15), cut('dog', 2.43, 0.38, 0.12), cut('dog', 5.04, 0.4, 0.2)], clean: 'highpass=f=150' },
}
