// list.js: the films of a year, in our order, with their facts live from Wikidata, as a schema.org ItemList of Movies.
//
//   import { yearIds, loadFilms, toItemList, renderItems } from './list.js'
//   const ids = await yearIds(2026)              // our chart order: Wikidata ids from years/2026.json
//   const items = await loadFilms(ids, 0, 20)     // schema.org ListItems (positions 1–20), each a Movie with its Wikidata URI as @id
//   grid.append(...renderItems(items))            // small covers linking to index.html?uri=<Wikidata URI> (styles: year.html)
//   toItemList(items, 2026)                       // the schema.org ItemList (JSON-LD)
//
// The films and their order come from years/<YYYY>.json (Wikidata ids only). Their facts come from Wikidata, a batch
// at a time: two small requests per batch (the films, then the names of their directors and genres). Data: Wikidata, CC0.
//
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Melvin Carvalho

import { toMovie } from './wikidata-schema.js'
import { tone, motif } from './film.js'

const API = 'https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&languages=en|mul'
const label = e => e?.labels?.en?.value || e?.labels?.mul?.value

// the year's films in our order (Wikidata ids)
export async function yearIds (year, { fetch: f = fetch, base = 'years/' } = {}) {
  const file = await f(`${base}${year}.json`).catch(() => null)
  if (!file?.ok) throw new Error(`no list for ${year}`)
  return ((await file.json()).films || []).filter(id => /^Q\d+$/.test(id))
}

// ids[start … start+count] from Wikidata as ListItems numbered from start+1; each request given up after 'timeout' ms
// and never retried here (Wikidata's limits are shared by everyone)
export async function loadFilms (ids, start = 0, count = 20, { fetch: f = fetch, timeout = 15000 } = {}) {
  const get = async url => {
    let r
    try { r = await f(url, { signal: AbortSignal.timeout(timeout) }) } catch (e) { throw new Error(e.name === 'TimeoutError' ? `no answer within ${timeout / 1000} s` : 'no connection') }
    if (!r.ok) throw new Error(r.status === 429 ? 'Wikidata is busy (too many requests); try again in a minute' : `Wikidata answered ${r.status}`)
    return r.json()
  }
  const batch = ids.slice(start, start + Math.min(count, 50))
  if (!batch.length) return []
  const films = (await get(`${API}&props=labels|claims&ids=${batch.join('|')}`)).entities || {}
  // one batched call for the names shown: directors (P57) and each film's first genre (P136), at most 50 ids
  const first = (e, p, n) => (e.claims?.[p] || []).filter(c => c.rank !== 'deprecated').map(c => c.mainsnak?.datavalue?.value?.id).filter(Boolean).slice(0, n)
  const linked = [...new Set(batch.flatMap(id => films[id]?.claims ? [...first(films[id], 'P57', 3), ...first(films[id], 'P136', 1)] : []))].slice(0, 50)
  const names = {}
  if (linked.length) for (const [k, e] of Object.entries((await get(`${API}&props=labels&ids=${linked.join('|')}`)).entities || {})) if (label(e)) names[k] = label(e)
  // a film Wikidata no longer has keeps its number, so the numbers always match our chart
  return batch.map((id, i) => films[id]?.claims ? { '@type': 'ListItem', position: start + i + 1, item: toItem(films[id], names) } : null).filter(Boolean)
}

// a Wikidata film → a schema.org Movie built with wikidata-schema.js, kept to what the grid shows
function toItem (e, names) {
  const m = toMovie(e, names)
  if (!m.name || m.name === e.id) m.name = label(e) || e.id
  const keep = { '@type': 'Movie', '@id': m['@id'], identifier: m.identifier, name: m.name }
  for (const k of ['datePublished', 'duration', 'image']) if (m[k]) keep[k] = m[k]
  const dirs = (m.director || []).slice(0, 3).filter(p => names[p['@id'].split('/').pop()])
  if (dirs.length) keep.director = dirs
  if (m.genre) keep.genre = m.genre.slice(0, 1)
  keep.sameAs = [m['@id']]
  return keep
}

// the ListItems shown so far → a schema.org ItemList (JSON-LD)
export function toItemList (items, year) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `Films of ${year}`,
    description: `Our pick of the films of ${year}, in our chart order. Facts from Wikidata.`,
    itemListOrder: 'https://schema.org/ItemListOrderAscending',
    numberOfItems: items.length,
    itemListElement: items
  }
}

// ListItems → <li> covers, numbered by their position, to append to an <ol class="wf-grid">
export function renderItems (items, doc = document) {
  const el = (tag, attrs = {}, ...kids) => {
    const e = doc.createElement(tag)
    for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v)
    for (const k of kids.flat()) if (k != null && k !== '' && k !== false) e.append(k)
    return e
  }
  return items.map(({ position, item: m }) => {
    const id = m.identifier
    const year = (m.datePublished || '').slice(0, 4)
    const dirs = (m.director || []).map(d => d.name)
    const longest = Math.max(6, ...m.name.split(/\s+/).map(w => w.length))
    const img = typeof m.image === 'string' ? m.image : null
    // a real poster when Wikidata has a free one on Commons, else the typographic cover of the film card
    const cover = img
      ? el('span', { class: 'wf-poster wf-poster-photo' }, el('img', { src: img + '?width=300', alt: '', loading: 'lazy' }))
      : el('span', { class: 'wf-poster wf-poster-type', 'aria-hidden': 'true' },
        el('span', { class: 'wf-p-motif wf-m-' + motif(m.genre || []) }),
        el('span', { class: 'wf-p-kicker' }, ['Film', year].filter(Boolean).join(' · ')),
        el('span', { class: 'wf-p-title', style: `--tl:${longest}` }, m.name),
        el('span', { class: 'wf-p-foot' }, dirs[0] || id))
    return el('li', {}, el('a', { class: `wf-tile tone-${tone(id)}`, href: 'index.html?uri=' + m['@id'] },
      cover,
      el('span', { class: 'wf-tile-name' }, el('span', { class: 'wf-tile-n' }, position + '.'), ' ', m.name),
      el('span', { class: 'wf-tile-meta' }, [year, dirs.slice(0, 2).join(', ')].filter(Boolean).join(' · '))))
  })
}
