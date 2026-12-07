// film.js: render a film from Wikidata's own JSON. One small module, no dependencies.
//
//   import { loadFilm, renderFilm } from './film.js'
//   const data = await loadFilm('Q104123')          // { id, entity, labels }: Wikidata's JSON as it comes
//   document.body.append(renderFilm(data))           // hero, facts, cast, critics and links (styles: the <style> in index.html)
//
// loadFilm makes two requests to Wikidata: the entity (Special:EntityData/<id>.json) and one batched call for the
// English labels of the linked items it shows (people, genres, countries, reviewers). Data: Wikidata, CC0.
//
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Melvin Carvalho

export const P = {
  title: 'P1476', date: 'P577', director: 'P57', cast: 'P161', genre: 'P136', duration: 'P2047', country: 'P495',
  score: 'P444', reviewer: 'P447', site: 'P856', subreddit: 'P3984', poster: 'P3383', basedOn: 'P144', series: 'P179',
  composer: 'P86', writer: 'P58', language: 'P364'
}
// review aggregators and sites this project leaves out
const SKIP_REVIEWERS = new Set(['Q37312'])
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const qid = s => (String(s || '').match(/Q\d+/) || [])[0] || null
const vals = (ent, p) => (ent.claims?.[p] || [])
  .filter(c => c.rank !== 'deprecated' && c.mainsnak?.datavalue)
  .sort((a, b) => (b.rank === 'preferred') - (a.rank === 'preferred'))
const ids = (ent, p) => vals(ent, p).map(c => c.mainsnak.datavalue.value.id).filter(Boolean)
const reviewerOf = c => c.qualifiers?.[P.reviewer]?.[0]?.datavalue?.value?.id
// one of ten cover tones (.tone-N in index.html), the same for a film every time
export const tone = id => (+String(id).replace(/\D/g, '') || 0) % 10
// the film's English name: its label (en, then mul, the label shared by all languages), else its title
export const filmName = (ent, id = ent.id) => ent.labels?.en?.value || ent.labels?.mul?.value || vals(ent, P.title)[0]?.mainsnak.datavalue.value.text || id

export async function loadFilm (input, { fetch: f = fetch } = {}) {
  const id = qid(input)
  if (!id) throw new Error('not a Wikidata id: ' + input)
  const entity = (await (await f(`https://www.wikidata.org/wiki/Special:EntityData/${id}.json`)).json()).entities[id]
  // the linked items we show, most important first, at most 50 (one call)
  const linked = [...new Set([
    ...vals(entity, P.score).map(reviewerOf),
    ...[P.director, P.country, P.series, P.basedOn, P.language].flatMap(p => ids(entity, p)),
    ...ids(entity, P.writer).slice(0, 3), ...ids(entity, P.composer).slice(0, 2),
    ...ids(entity, P.genre).slice(0, 4), ...ids(entity, P.cast).slice(0, 8)
  ].filter(Boolean))].slice(0, 50)
  const labels = {}
  if (linked.length) {
    const r = await (await f(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${linked.join('|')}&props=labels&languages=en&languagefallback=1&format=json&origin=*`)).json()
    for (const [k, v] of Object.entries(r.entities || {})) labels[k] = v.labels?.en?.value || k
  }
  return { id, entity, labels }
}

export function renderFilm ({ id, entity: ent, labels: L }, doc = document) {
  const el = (tag, attrs = {}, ...kids) => {
    const e = doc.createElement(tag)
    for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v)
    for (const k of kids.flat()) if (k != null && k !== '' && k !== false) e.append(k)
    return e
  }
  const names = (p, n) => ids(ent, p).slice(0, n).map(i => L[i] || i)
  const name = filmName(ent, id)
  const dates = vals(ent, P.date).map(c => c.mainsnak.datavalue.value).sort((a, b) => a.time < b.time ? -1 : 1)
  const first = dates[0]
  const year = (first?.time || '').slice(1, 5)
  const released = first && first.precision >= 11
    ? `${+first.time.slice(9, 11)} ${MONTHS[+first.time.slice(6, 8) - 1]} ${year}` : ''
  const mins = Math.round(+vals(ent, P.duration)[0]?.mainsnak.datavalue.value.amount || 0)
  const runtime = mins ? (mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`) : ''
  const scores = vals(ent, P.score).filter(c => !SKIP_REVIEWERS.has(reviewerOf(c)))
    .map(c => ({ value: c.mainsnak.datavalue.value, by: L[reviewerOf(c)] || reviewerOf(c) || 'unknown' }))
    .filter((s, i, a) => a.findIndex(x => x.by === s.by) === i) // one per critic, the preferred one first
  const directors = names(P.director), countries = names(P.country), genres = names(P.genre, 4)
  const desc = ent.descriptions?.en?.value

  // cover: a real poster when Wikidata has one on Commons (P3383, mostly older films), else a typographic one-sheet
  const poster = vals(ent, P.poster)[0]?.mainsnak.datavalue.value
  // one bold shape per genre, Saul Bass style (CSS only, see .wf-m-* in index.html)
  const motif = g => { const t = g.join(' ').toLowerCase(); return /science|fantasy|space/.test(t) ? 'moon' : /horror|supernatural/.test(t) ? 'eye' : /crime|thriller|action|war|heist/.test(t) ? 'slash' : /comedy|romance|animat|family|musical/.test(t) ? 'dots' : 'sun' }
  const longest = Math.max(6, ...name.split(/\s+/).map(w => w.length))
  const cover = poster
    ? el('figure', { class: 'wf-poster wf-poster-photo' },
      el('img', { src: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(poster)}?width=440`, alt: 'Poster: ' + name, loading: 'lazy' }))
    : el('div', { class: 'wf-poster wf-poster-type', role: 'img', 'aria-label': `${name}${year ? ', ' + year : ''}${directors[0] ? ', directed by ' + directors[0] : ''}` },
      el('span', { class: 'wf-p-motif wf-m-' + motif(genres), 'aria-hidden': 'true' }),
      el('span', { class: 'wf-p-kicker', 'aria-hidden': 'true' }, ['Film', year].filter(Boolean).join(' · ')),
      el('span', { class: 'wf-p-title', style: `--tl:${longest}`, 'aria-hidden': 'true' }, name),
      el('span', { class: 'wf-p-foot', 'aria-hidden': 'true' }, directors[0] || 'Wikidata ' + id))

  const link = (href, text, title) => el('a', { class: 'wf-pill', href, title }, text, el('span', { class: 'wf-ext', 'aria-hidden': 'true' }, '↗'))
  const enwiki = ent.sitelinks?.enwiki?.title
  const sub = vals(ent, P.subreddit)[0]?.mainsnak.datavalue.value
  const site = vals(ent, P.site)[0]?.mainsnak.datavalue.value
  const stat = (k, v, small) => v ? el('div', {}, el('dt', {}, k), el('dd', {}, v, small ? el('small', {}, small) : null)) : null
  const person = (k, v) => v && v.length ? el('div', {}, el('dt', {}, k), el('dd', {}, v.join(', '))) : null
  const cast = names(P.cast, 8)

  return el('article', { class: `wf-film tone-${tone(id)}`, 'data-wikidata': id },
    el('section', { class: 'wf-hero' }, el('div', { class: 'wf-wrap wf-hero-inner' }, cover,
      el('div', { class: 'wf-hero-text' },
        el('p', { class: 'wf-eyebrow' }, ['Film', year, countries.slice(0, 2).join(', ') + (countries.length > 2 ? ' +' + (countries.length - 2) : '')].filter(Boolean).join(' · ')),
        el('h1', { class: name.length > 16 ? 'is-long' : null }, name),
        directors.length ? el('p', { class: 'wf-by' }, el('span', { class: 'wf-k' }, 'Directed by '), el('b', {}, directors.join(', '))) : null,
        // Wikidata's short description, unless it only repeats the year and director shown above it
        desc && !directors.some(d => desc.includes(d)) ? el('p', { class: 'wf-line' }, desc[0].toUpperCase() + desc.slice(1)) : null,
        cast.length ? el('p', { class: 'wf-starring' }, el('span', { class: 'wf-k' }, 'Starring '),
          cast.length > 3 ? cast.slice(0, 3).join(', ') + ' and others' : cast.join(', ')) : null,
        scores.length || genres.length ? el('div', { class: 'wf-hero-meta' },
          scores.length ? el('ul', { class: 'wf-scores', 'aria-label': 'Critics' }, scores.map(s =>
            el('li', { class: 'wf-score' }, el('b', {}, s.value), el('span', {}, s.by)))) : null,
          genres.length ? el('ul', { class: 'wf-chips', 'aria-label': 'Genre' }, genres.map(g => el('li', { class: 'wf-chip' }, g))) : null) : null,
        el('p', { class: 'wf-links' },
          link('https://www.wikidata.org/wiki/' + id, 'Wikidata'),
          enwiki ? link('https://en.wikipedia.org/wiki/' + encodeURIComponent(enwiki.replace(/ /g, '_')), 'Wikipedia') : null,
          site ? link(site, 'Official site') : null,
          sub ? link('https://www.reddit.com/r/' + sub + '/', 'r/' + sub, 'Fan discussion: may contain spoilers') : null)))),
    el('div', { class: 'wf-wrap wf-body' },
      el('dl', { class: 'wf-stats' },
        stat('Year', year), stat('Runtime', runtime), stat('Released', released, dates.length > 1 ? 'first release' : ''),
        stat('Language', names(P.language).join(', ')), stat('Country', countries[0], countries.length > 1 ? 'and ' + countries.slice(1).join(', ') : '')),
      el('dl', { class: 'wf-people' },
        person('Directed by', directors), person('Written by', names(P.writer, 3)), person('Music by', names(P.composer, 2)),
        person('Based on', names(P.basedOn)), person('Series', names(P.series))),
      cast.length ? el('section', { class: 'wf-block' }, el('h2', {}, 'Cast'),
        el('ul', { class: 'wf-cast' }, cast.map(c => el('li', {},
          el('span', { class: 'wf-ini', 'aria-hidden': 'true' }, c.split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join('')), el('span', {}, c)))),
        el('p', { class: 'wf-note' }, 'In Wikidata’s order, not billing order.')) : null,
      el('p', { class: 'wf-foot' }, 'Data from Wikidata (CC0), item ', el('a', { href: 'https://www.wikidata.org/wiki/' + id }, id), '.')))
}
