// wikidata-schema.js: turn a Wikidata film entity into a schema.org Movie (JSON-LD). No dependencies.
//
//   import { toMovie } from './wikidata-schema.js'
//   const movie = toMovie(entity, labels)   // entity: Special:EntityData/<id>.json's entities[id]; labels: { Qid: 'English label' }
//
// The mapping is one table (MAP) so any app can read it, extend it, or use it for an RDF adapter. People, places and
// genres keep their Wikidata URI as @id, so apps that key everything by Wikidata ids (starstr, Media Kraken, Solid pods)
// can join on them. Data: Wikidata, CC0.
//
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Melvin Carvalho

export const WD = 'http://www.wikidata.org/entity/'

// Wikidata property → schema.org property, and how to read the value
export const MAP = {
  P57: { to: 'director', as: 'Person' },
  P58: { to: 'author', as: 'Person', max: 3 }, // screenwriter
  P161: { to: 'actor', as: 'Person', max: 8 }, // cast member, in Wikidata's order (not billing order)
  P86: { to: 'musicBy', as: 'Person', max: 2 }, // composer
  P136: { to: 'genre', as: 'text', max: 4 },
  P495: { to: 'countryOfOrigin', as: 'Country' },
  P364: { to: 'inLanguage', as: 'text' }, // original language
  P144: { to: 'isBasedOn', as: 'CreativeWork' },
  P179: { to: 'isPartOf', as: 'CreativeWorkSeries' },
  P577: { to: 'datePublished', as: 'date', first: true }, // earliest publication date
  P2047: { to: 'duration', as: 'minutes' },
  P856: { to: 'url', as: 'url' }, // official website
  P3383: { to: 'image', as: 'commons' }, // film poster on Commons (free files only; mostly older films)
  P444: { to: 'review', as: 'score' }, // review score, with the reviewer (P447) as a qualifier
  P3984: { to: 'sameAs', as: 'subreddit' }
}
// reviewers this project leaves out
export const SKIP_REVIEWERS = new Set(['Q37312'])

const vals = (ent, p) => (ent.claims?.[p] || [])
  .filter(c => c.rank !== 'deprecated' && c.mainsnak?.datavalue)
  .sort((a, b) => (b.rank === 'preferred') - (a.rank === 'preferred'))
const reviewerOf = c => c.qualifiers?.P447?.[0]?.datavalue?.value?.id
// a Wikidata time value as an ISO date, as precise as Wikidata says (year 9, month 10, day 11)
export const isoDate = v => { const t = v.time.slice(1); return v.precision >= 11 ? t.slice(0, 10) : v.precision === 10 ? t.slice(0, 7) : t.slice(0, 4) }

// the ids of the linked items toMovie names, most important first (for one batched label request)
export function linkedIds (ent, limit = 50) {
  const ids = []
  for (const c of vals(ent, 'P444')) ids.push(reviewerOf(c))
  for (const [p, m] of Object.entries(MAP)) if (['Person', 'text', 'Country', 'CreativeWork', 'CreativeWorkSeries'].includes(m.as))
    ids.push(...vals(ent, p).slice(0, m.max || 10).map(c => c.mainsnak.datavalue.value.id))
  return [...new Set(ids.filter(Boolean))].slice(0, limit)
}

export function toMovie (ent, labels = {}) {
  const id = ent.id
  const label = q => labels[q] || q
  const name = ent.labels?.en?.value || ent.labels?.mul?.value || vals(ent, 'P1476')[0]?.mainsnak.datavalue.value.text || id
  const movie = { '@context': 'https://schema.org', '@type': 'Movie', '@id': WD + id, identifier: id, name }
  const desc = ent.descriptions?.en?.value
  if (desc) movie.description = desc
  const sameAs = [WD + id]
  for (const [p, m] of Object.entries(MAP)) {
    let cs = vals(ent, p)
    if (!cs.length) continue
    if (m.max) cs = cs.slice(0, m.max)
    const v = c => c.mainsnak.datavalue.value
    switch (m.as) {
      case 'Person': case 'Country': case 'CreativeWork': case 'CreativeWorkSeries':
        movie[m.to] = cs.map(c => ({ '@type': m.as, '@id': WD + v(c).id, name: label(v(c).id) })); break
      case 'text': movie[m.to] = cs.map(c => label(v(c).id)); break
      case 'date': movie[m.to] = cs.map(c => v(c)).sort((a, b) => a.time < b.time ? -1 : 1).map(isoDate)[0]; break
      case 'minutes': { const n = Math.round(+v(cs[0]).amount); if (n) movie[m.to] = `PT${n}M`; break }
      case 'url': movie[m.to] = v(cs[0]); break
      case 'commons': movie[m.to] = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(v(cs[0]))}`; break
      case 'subreddit': sameAs.push(`https://www.reddit.com/r/${v(cs[0])}/`); break
      case 'score': {
        const seen = new Set()
        const reviews = cs.filter(c => !SKIP_REVIEWERS.has(reviewerOf(c))).filter(c => { const r = reviewerOf(c) || '?'; if (seen.has(r)) return false; seen.add(r); return true })
          .map(c => ({ '@type': 'Review', author: { '@type': 'Organization', ...(reviewerOf(c) ? { '@id': WD + reviewerOf(c) } : {}), name: label(reviewerOf(c)) || 'unknown' }, reviewRating: { '@type': 'Rating', ratingValue: v(c) } }))
        if (reviews.length) movie[m.to] = reviews
        break
      }
    }
  }
  const enwiki = ent.sitelinks?.enwiki?.title
  if (enwiki) sameAs.push('https://en.wikipedia.org/wiki/' + encodeURIComponent(enwiki.replace(/ /g, '_')))
  movie.sameAs = sameAs
  return movie
}
