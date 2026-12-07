// film.js: load a film from Wikidata and render it from a plain schema.org Movie. One small module.
//
//   import { loadFilm, renderFilm } from './film.js'
//   const { movie, entity } = await loadFilm('Q104123')   // movie: schema.org JSON-LD; entity: Wikidata's JSON as it comes
//   document.body.append(renderFilm(movie))               // hero, facts, cast, critics and links (styles: index.html)
//
// renderFilm only reads schema.org, so it can draw a Movie from any source (a Solid pod, Media Kraken, starstr), not
// just Wikidata. The Wikidata → schema.org mapping lives in wikidata-schema.js.
// loadFilm makes two requests to Wikidata: the entity (Special:EntityData/<id>.json) and one batched call for the
// English labels of the linked items (people, genres, countries, reviewers). Data: Wikidata, CC0.
//
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Melvin Carvalho

import { toMovie, linkedIds } from './wikidata-schema.js'
export { toMovie }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const qid = s => (String(s || '').match(/Q\d+/) || [])[0] || null
// one of ten cover tones (.tone-N in index.html), the same for a film every time
export const tone = id => (+String(id).replace(/\D/g, '') || 0) % 10
// the genre shape on a typographic cover (.wf-m-* in index.html)
export const motif = g => { const t = g.join(' ').toLowerCase(); return /science|fantasy|space/.test(t) ? 'moon' : /horror|supernatural/.test(t) ? 'eye' : /crime|thriller|action|war|heist/.test(t) ? 'slash' : /comedy|romance|animat|family|musical/.test(t) ? 'dots' : 'sun' }
const arr = v => v == null ? [] : Array.isArray(v) ? v : [v]
const names = v => arr(v).map(x => typeof x === 'string' ? x : x?.name).filter(Boolean)
const people = v => arr(v).map(x => typeof x === 'string' ? { name: x } : x).filter(p => p?.name)
// a person's page: person.html?uri=<Wikidata URI>, next to this module (same site: a plain path); the pane build puts
// the site's absolute URL here, since the pane runs on other sites
const PERSON = new URL('person.html', import.meta.url)
export const personHref = uri => (PERSON.origin === globalThis.location?.origin ? PERSON.pathname : PERSON.href) + '?uri=' + uri

export async function loadFilm (input, { fetch: f = fetch } = {}) {
  const id = qid(input)
  if (!id) throw new Error('not a Wikidata id: ' + input)
  const entity = (await (await f(`https://www.wikidata.org/wiki/Special:EntityData/${id}.json`)).json()).entities[id]
  const ids = linkedIds(entity)
  const labels = {}
  if (ids.length) {
    const r = await (await f(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join('|')}&props=labels&languages=en&languagefallback=1&format=json&origin=*`)).json()
    for (const [k, v] of Object.entries(r.entities || {})) labels[k] = v.labels?.en?.value || k
  }
  return { id, entity, labels, movie: toMovie(entity, labels) }
}

export function renderFilm (movie, doc = document) {
  const el = (tag, attrs = {}, ...kids) => {
    const e = doc.createElement(tag)
    for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v)
    for (const k of kids.flat()) if (k != null && k !== '' && k !== false) e.append(k)
    return e
  }
  const id = movie.identifier || qid(movie['@id']) || ''
  const name = movie.name || id
  const date = movie.datePublished || ''
  const year = date.slice(0, 4)
  const released = date.length === 10 ? `${+date.slice(8, 10)} ${MONTHS[+date.slice(5, 7) - 1]} ${year}` : ''
  const mins = +(String(movie.duration || '').match(/PT(\d+)M/) || [])[1] || 0
  const runtime = mins ? (mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`) : ''
  const scores = arr(movie.review).map(r => ({ value: r.reviewRating?.ratingValue, by: r.author?.name || 'unknown' })).filter(s => s.value != null)
  const directors = names(movie.director), dirPeople = people(movie.director), countries = names(movie.countryOfOrigin), genres = names(movie.genre)
  const cast = names(movie.actor)
  const desc = movie.description
  const same = arr(movie.sameAs)
  const enwiki = same.find(u => /wikipedia\.org\/wiki\//.test(u))
  const reddit = same.find(u => /reddit\.com\/r\//.test(u))
  const sub = reddit ? reddit.replace(/^.*\/r\/([^/]+).*$/, '$1') : null

  // cover: a real poster when the Movie has one (Wikidata: a free Commons file), else a typographic one-sheet
  const longest = Math.max(6, ...name.split(/\s+/).map(w => w.length))
  const image = arr(movie.image)[0]
  const imgUrl = typeof image === 'string' ? image : image?.url || image?.contentUrl
  const cover = imgUrl
    ? el('figure', { class: 'wf-poster wf-poster-photo' },
      el('img', { src: /commons\.wikimedia\.org/.test(imgUrl) && !/width=/.test(imgUrl) ? imgUrl + '?width=440' : imgUrl, alt: 'Poster: ' + name, loading: 'lazy' }))
    : el('div', { class: 'wf-poster wf-poster-type', role: 'img', 'aria-label': `${name}${year ? ', ' + year : ''}${directors[0] ? ', directed by ' + directors[0] : ''}` },
      el('span', { class: 'wf-p-motif wf-m-' + motif(genres), 'aria-hidden': 'true' }),
      el('span', { class: 'wf-p-kicker', 'aria-hidden': 'true' }, ['Film', year].filter(Boolean).join(' · ')),
      el('span', { class: 'wf-p-title', style: `--tl:${longest}`, 'aria-hidden': 'true' }, name),
      el('span', { class: 'wf-p-foot', 'aria-hidden': 'true' }, directors[0] || id))

  const link = (href, text, title) => el('a', { class: 'wf-pill', href, title }, text, el('span', { class: 'wf-ext', 'aria-hidden': 'true' }, '↗'))
  const stat = (k, v, small) => v ? el('div', {}, el('dt', {}, k), el('dd', {}, v, small ? el('small', {}, small) : null)) : null
  // a name, linked to its person page when it carries a Wikidata URI
  const who = p => /wikidata\.org\/entity\/Q\d+$/.test(p['@id'] || '') ? el('a', { href: personHref(p['@id']) }, p.name) : p.name
  const whos = list => list.flatMap((p, i) => i ? [', ', who(p)] : [who(p)])
  const person = (k, v) => v && v.length ? el('div', {}, el('dt', {}, k), el('dd', {}, whos(v))) : null
  const wd = same.find(u => /wikidata\.org\/entity\//.test(u)) || movie['@id']

  return el('article', { class: `wf-film tone-${tone(id)}`, 'data-wikidata': id || null },
    el('section', { class: 'wf-hero' }, el('div', { class: 'wf-wrap wf-hero-inner' }, cover,
      el('div', { class: 'wf-hero-text' },
        el('p', { class: 'wf-eyebrow' }, ['Film', year, countries.slice(0, 2).join(', ') + (countries.length > 2 ? ' +' + (countries.length - 2) : '')].filter(Boolean).join(' · ')),
        el('h1', { class: name.length > 16 ? 'is-long' : null }, name),
        directors.length ? el('p', { class: 'wf-by' }, el('span', { class: 'wf-k' }, 'Directed by '), el('b', {}, whos(dirPeople))) : null,
        // the short description, unless it only repeats the year and director shown above it
        desc && !directors.some(d => desc.includes(d)) ? el('p', { class: 'wf-line' }, desc[0].toUpperCase() + desc.slice(1)) : null,
        cast.length ? el('p', { class: 'wf-starring' }, el('span', { class: 'wf-k' }, 'Starring '),
          cast.length > 3 ? cast.slice(0, 3).join(', ') + ' and others' : cast.join(', ')) : null,
        scores.length || genres.length ? el('div', { class: 'wf-hero-meta' },
          scores.length ? el('ul', { class: 'wf-scores', 'aria-label': 'Critics' }, scores.map(s =>
            el('li', { class: 'wf-score' }, el('b', {}, s.value), el('span', {}, s.by)))) : null,
          genres.length ? el('ul', { class: 'wf-chips', 'aria-label': 'Genre' }, genres.map(g => el('li', { class: 'wf-chip' }, g))) : null) : null,
        el('p', { class: 'wf-links' },
          wd ? link(wd.replace('http://www.wikidata.org/entity/', 'https://www.wikidata.org/wiki/'), 'Wikidata') : null,
          enwiki ? link(enwiki, 'Wikipedia') : null,
          movie.url ? link(movie.url, 'Official site') : null,
          sub ? link(reddit, 'r/' + sub, 'Fan discussion: may contain spoilers') : null)))),
    el('div', { class: 'wf-wrap wf-body' },
      el('dl', { class: 'wf-stats' },
        stat('Year', year), stat('Runtime', runtime), stat('Released', released, released ? 'first release' : ''),
        stat('Language', names(movie.inLanguage).join(', ')), stat('Country', countries[0], countries.length > 1 ? 'and ' + countries.slice(1).join(', ') : '')),
      el('dl', { class: 'wf-people' },
        person('Directed by', dirPeople), person('Written by', people(movie.author)), person('Music by', people(movie.musicBy)),
        person('Based on', people(movie.isBasedOn).map(p => ({ name: p.name }))), person('Series', people(movie.isPartOf).map(p => ({ name: p.name })))),
      cast.length ? el('section', { class: 'wf-block' }, el('h2', {}, 'Cast'),
        el('ul', { class: 'wf-cast' }, people(movie.actor).map(c => el('li', {},
          el('span', { class: 'wf-ini', 'aria-hidden': 'true' }, c.name.split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join('')), el('span', {}, who(c))))),
        el('p', { class: 'wf-note' }, 'In Wikidata’s order, not billing order.')) : null,
      el('p', { class: 'wf-foot' }, 'Data from Wikidata (CC0)', id ? [', item ', el('a', { href: 'https://www.wikidata.org/wiki/' + id }, id)] : null, '.')))
}
