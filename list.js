// list.js: the films of a year, in our order (years/<YYYY>.json, Wikidata ids only), facts live from Wikidata, as a
// schema.org ItemList of Movies. Two small requests per batch: the films, then the names of their directors and genres.
//
//   const ids = await yearIds(2026); const items = await loadFilms(ids, 0, 20)   // ListItems, positions 1–20
//   grid.append(...renderItems(items)); toItemList(items, 2026)                  // covers; the ItemList (JSON-LD)
//
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Melvin Carvalho

import { toMovie, label, get, tone, maker, typeCover } from './film.js'

const API = 'https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&languages=en|mul'

// the year's films in our order (Wikidata ids)
export async function yearIds (year) {
  const file = await fetch(`years/${year}.json`).catch(() => null)
  if (!file?.ok) throw new Error(`no list for ${year}`)
  return ((await file.json()).films || []).filter(id => /^Q\d+$/.test(id))
}

// ids[start … start+count] from Wikidata as ListItems numbered from start+1
export async function loadFilms (ids, start = 0, count = 20) {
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

// a Wikidata film → a schema.org Movie, kept to what the grid shows
function toItem (e, names) {
  const m = toMovie(e, names)
  const keep = { '@type': 'Movie', '@id': m['@id'], identifier: m.identifier, name: m.name }
  for (const k of ['datePublished', 'duration', 'image']) if (m[k]) keep[k] = m[k]
  const dirs = (m.director || []).slice(0, 3).filter(p => names[p['@id'].split('/').pop()])
  if (dirs.length) keep.director = dirs
  if (m.genre) keep.genre = m.genre.slice(0, 1)
  keep.sameAs = [m['@id']]
  return keep
}

export const toItemList = (items, year) => ({
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  name: `Films of ${year}`,
  description: `Our pick of the films of ${year}, in our chart order. Facts from Wikidata.`,
  itemListOrder: 'https://schema.org/ItemListOrderAscending',
  numberOfItems: items.length,
  itemListElement: items
})

// ListItems → <li> covers, numbered by their position: a free Commons poster, else the card's typographic cover
export function renderItems (items, doc = document) {
  const el = maker(doc)
  return items.map(({ position, item: m }) => {
    const year = (m.datePublished || '').slice(0, 4)
    const dirs = (m.director || []).map(d => d.name)
    const cover = typeof m.image === 'string'
      ? el('span', { class: 'wf-poster wf-poster-photo' }, el('img', { src: m.image + '?width=300', alt: '', loading: 'lazy' }))
      : el('span', { class: 'wf-poster wf-poster-type', 'aria-hidden': 'true' }, typeCover(el, m.name, year, dirs[0] || m.identifier, m.genre))
    return el('li', {}, el('a', { class: `wf-tile tone-${tone(m.identifier)}`, href: 'index.html?uri=' + m['@id'] }, cover,
      el('span', { class: 'wf-tile-name' }, el('span', { class: 'wf-tile-n' }, position + '.'), ' ', m.name),
      el('span', { class: 'wf-tile-meta' }, [year, dirs.slice(0, 2).join(', ')].filter(Boolean).join(' · '))))
  })
}
