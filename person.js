// person.js: a person from Wikidata (a director, an actor) as a schema.org Person, with their photo and films.
//
//   const films = loadFilmsOf('Q25191')                        // started at once, beside the person
//   const { person, photo } = await loadPerson('Q25191')     // person: schema.org JSON-LD
//   main.append(renderPerson(person, photo)); grid.append(...renderFilms(await films, person.name))
//
// Requests: the entity; then, side by side, the names of the places and occupations and one Commons call for the photo
// (P18), shown only under a free licence (CC0, public domain, CC BY, CC BY-SA) with its credit; the films are one small
// SPARQL query (director P57 or cast P161, newest first, 24 at most). Data: Wikidata, CC0; the photo keeps its licence.
//
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Melvin Carvalho

import { WD, qid, label, claims, isoDate, day, get, tone, maker, typeCover } from './film.js'

const FREE = /^(cc0|pd\b|pd-|public domain|cc[- ]by(?:[- ]sa)?[- ]\d)/i
export const FILMS = 24
const vals = (ent, p) => claims(ent, p).map(c => c.mainsnak.datavalue.value)
const name = e => label(e) || Object.values(e?.labels || {})[0]?.value

export async function loadPerson (input) {
  const id = qid(input)
  if (!id) throw new Error('not a Wikidata id: ' + input)
  const entity = (await get(`https://www.wikidata.org/wiki/Special:EntityData/${id}.json`)).entities[id]
  const ids = [...new Set([vals(entity, 'P19')[0]?.id, vals(entity, 'P20')[0]?.id, ...vals(entity, 'P106').slice(0, 3).map(v => v.id)].filter(Boolean))]
  const file = vals(entity, 'P18')[0]
  const [labels, photo] = await Promise.all([
    ids.length ? get(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join('|')}&props=labels&languages=en&languagefallback=1&format=json&origin=*`)
      .then(r => Object.fromEntries(Object.entries(r.entities || {}).map(([k, e]) => [k, name(e) || k]))).catch(() => ({})) : {},
    file ? loadPhoto(file).catch(() => null) : null
  ])
  return { id, entity, photo, person: toPerson(entity, labels, photo) }
}

// the Commons file's thumbnail (400 px), page, author and licence; null when the licence is not free
async function loadPhoto (file) {
  const r = await get(`https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent('File:' + file)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=400&format=json&origin=*`)
  const ii = Object.values(r.query?.pages || {})[0]?.imageinfo?.[0]
  const meta = k => ii?.extmetadata?.[k]?.value || ''
  if (!ii || !(FREE.test(meta('LicenseShortName')) || FREE.test(meta('License')))) return null
  // the author comes as HTML: read its text without running it
  const author = new DOMParser().parseFromString(meta('Artist'), 'text/html').body.textContent.replace(/\s+/g, ' ').trim()
  return { src: ii.thumburl || ii.url, page: ii.descriptionurl, author: author.length > 80 ? author.slice(0, 78) + '…' : author || 'unknown', licence: meta('LicenseShortName'), licenceUrl: meta('LicenseUrl') }
}

// a Wikidata person → a schema.org Person (JSON-LD)
export function toPerson (ent, labels = {}, photo = null) {
  const id = ent.id
  const ref = (type, q) => q && { '@type': type, '@id': WD + q, name: labels[q] || q }
  const p = { '@context': 'https://schema.org', '@type': 'Person', '@id': WD + id, identifier: id, name: name(ent) || id }
  if (ent.descriptions?.en?.value) p.description = ent.descriptions.en.value
  const born = vals(ent, 'P569')[0], died = vals(ent, 'P570')[0]
  if (born) p.birthDate = isoDate(born)
  if (vals(ent, 'P19')[0]) p.birthPlace = ref('Place', vals(ent, 'P19')[0].id)
  if (died) p.deathDate = isoDate(died)
  if (vals(ent, 'P20')[0]) p.deathPlace = ref('Place', vals(ent, 'P20')[0].id)
  const jobs = vals(ent, 'P106').slice(0, 3).map(v => ref('Occupation', v.id))
  if (jobs.length) p.hasOccupation = jobs
  if (photo) p.image = { '@type': 'ImageObject', contentUrl: photo.src, url: photo.page, creditText: photo.author, ...(photo.licenceUrl ? { license: photo.licenceUrl } : {}) }
  const enwiki = ent.sitelinks?.enwiki?.title
  p.sameAs = [WD + id, ...(enwiki ? ['https://en.wikipedia.org/wiki/' + encodeURIComponent(enwiki.replace(/ /g, '_'))] : [])]
  return p
}

// their films, newest first: one small SPARQL query (the reverse lookup on one person is cheap)
export async function loadFilmsOf (input) {
  const id = qid(input)
  // in the order written (hint): the person's films first, then their type and date, so it stays a small lookup
  const q = `SELECT ?film ?filmLabel (GROUP_CONCAT(DISTINCT ?r; separator=", ") AS ?roles) (MIN(?d) AS ?date) WHERE {
  hint:Query hint:optimizer "None" .
  { ?film wdt:P57 wd:${id} . BIND("Directed" AS ?r) } UNION { ?film wdt:P161 wd:${id} . BIND("Acted" AS ?r) }
  ?film wdt:P31 ?type . FILTER(?type IN (wd:Q11424, wd:Q24869, wd:Q29168811, wd:Q202866, wd:Q93204, wd:Q24862, wd:Q506240))
  OPTIONAL { ?film wdt:P577 ?d }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
} GROUP BY ?film ?filmLabel ORDER BY DESC(?date) LIMIT ${FILMS}`
  const r = await get('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), { accept: 'application/sparql-results+json' })
  // a film with no English (or mul) name comes back named by its id: left out
  return r.results.bindings.filter(b => b.filmLabel?.value !== qid(b.film.value)).map(b => ({ '@id': b.film.value, identifier: qid(b.film.value), name: b.filmLabel?.value || qid(b.film.value), year: (b.date?.value || '').slice(0, 4), roles: b.roles?.value || '' }))
}

// the hero: photo with its credit (or initials), name, description, born, died, occupations, links
export function renderPerson (p, photo, doc = document) {
  const h = maker(doc)
  const jobs = (p.hasOccupation || []).map(o => o.name)
  const when = (d, place) => [day(d), place?.name].filter(Boolean).join(', ')
  const stat = (k, v) => v ? h('div', {}, h('dt', {}, k), h('dd', {}, v)) : null
  const pill = (href, text) => h('a', { class: 'wf-pill', href }, text, h('span', { class: 'wf-ext', 'aria-hidden': 'true' }, '↗'))
  const enwiki = (p.sameAs || []).find(u => /wikipedia\.org\/wiki\//.test(u))
  const initials = () => h('div', { class: 'wf-photo wf-photo-none', 'aria-hidden': 'true' }, h('div', { class: 'wf-photo-frame' }, h('span', {}, p.name.split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join(''))))
  const img = photo && h('img', { src: photo.src, alt: p.name, loading: 'eager' })
  const figure = photo
    ? h('figure', { class: 'wf-photo' }, h('div', { class: 'wf-photo-frame' }, img),
      h('figcaption', {}, 'Photo: ', h('a', { href: photo.page }, photo.author), ', ', photo.licence, ', via Wikimedia Commons'))
    : initials()
  // a photo that fails to load gives way to the initials
  if (img) img.addEventListener('error', () => figure.replaceWith(initials()))
  return h('section', { class: `wf-hero wf-person tone-${tone(p.identifier)}` }, h('div', { class: 'wf-wrap wf-hero-inner' }, figure,
    h('div', { class: 'wf-hero-text' },
      h('p', { class: 'wf-eyebrow' }, ['Person', jobs[0]].filter(Boolean).join(' · ')),
      h('h1', { class: p.name.length > 18 ? 'is-long' : null }, p.name),
      p.description ? h('p', { class: 'wf-line' }, p.description[0].toUpperCase() + p.description.slice(1)) : null,
      h('dl', { class: 'wf-facts' }, stat('Born', when(p.birthDate, p.birthPlace)), stat('Died', when(p.deathDate, p.deathPlace)), stat(jobs.length > 1 ? 'Occupations' : 'Occupation', jobs.join(', '))),
      h('p', { class: 'wf-links' }, pill(p['@id'].replace(WD, 'https://www.wikidata.org/wiki/'), 'Wikidata'), enwiki ? pill(enwiki, 'Wikipedia') : null))))
}

// the films as the year page's typographic tiles, each linking to its card
export function renderFilms (films, who, doc = document) {
  const h = maker(doc)
  return films.map(f => h('li', {}, h('a', { class: `wf-tile tone-${tone(f.identifier)}`, href: 'index.html?uri=' + f['@id'] },
    h('span', { class: 'wf-poster wf-poster-type', 'aria-hidden': 'true' }, typeCover(h, f.name, f.year, /Directed/.test(f.roles) ? who : f.roles)),
    h('span', { class: 'wf-tile-name' }, f.name),
    h('span', { class: 'wf-tile-meta' }, [f.year, f.roles].filter(Boolean).join(' · ')))))
}
