// film.js: render a film from Wikidata's own JSON. One small module, no dependencies.
//
//   import { loadFilm, renderFilm } from './film.js'
//   const data = await loadFilm('Q104123')          // { id, entity, labels }: Wikidata's JSON as it comes
//   document.body.append(renderFilm(data))           // a light, simple card
//
// loadFilm makes two requests to Wikidata: the entity (Special:EntityData/<id>.json) and one batched call for the
// English labels of the linked items it shows (people, genres, countries, reviewers). Data: Wikidata, CC0.
// MIT License, Copyright (c) 2026 Melvin Carvalho

export const P = {
  title: 'P1476', date: 'P577', director: 'P57', cast: 'P161', genre: 'P136', duration: 'P2047', country: 'P495',
  score: 'P444', reviewer: 'P447', site: 'P856', subreddit: 'P3984', poster: 'P3383', basedOn: 'P144', series: 'P179',
  composer: 'P86', writer: 'P58', language: 'P364'
}
// review aggregators and sites this project leaves out
const SKIP_REVIEWERS = new Set(['Q37312'])

export const qid = s => (String(s || '').match(/Q\d+/) || [])[0] || null
const vals = (ent, p) => (ent.claims?.[p] || [])
  .filter(c => c.rank !== 'deprecated' && c.mainsnak?.datavalue)
  .sort((a, b) => (b.rank === 'preferred') - (a.rank === 'preferred'))
const ids = (ent, p) => vals(ent, p).map(c => c.mainsnak.datavalue.value.id).filter(Boolean)
const reviewerOf = c => c.qualifiers?.[P.reviewer]?.[0]?.datavalue?.value?.id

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
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
    for (const k of kids.flat()) if (k != null && k !== '') e.append(k)
    return e
  }
  const names = (p, n) => ids(ent, p).slice(0, n).map(i => L[i] || i)
  const name = ent.labels?.en?.value || vals(ent, P.title)[0]?.mainsnak.datavalue.value.text || id
  const year = (vals(ent, P.date).map(c => c.mainsnak.datavalue.value.time).sort()[0] || '').slice(1, 5)
  const mins = vals(ent, P.duration)[0]?.mainsnak.datavalue.value.amount
  const scores = vals(ent, P.score).filter(c => !SKIP_REVIEWERS.has(reviewerOf(c)))
    .map(c => `${c.mainsnak.datavalue.value} (${L[reviewerOf(c)] || reviewerOf(c) || '?'})`)
  const poster = vals(ent, P.poster)[0]?.mainsnak.datavalue.value // only a real poster on Commons (mostly old films)
  const pic = poster
    ? el('img', { class: 'wf-pic', src: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(poster)}?width=320`, alt: name, loading: 'lazy' })
    : el('div', { class: 'wf-pic wf-noimg' }, el('span', {}, name))
  const row = (k, v) => v && v.length ? [el('dt', {}, k), el('dd', {}, Array.isArray(v) ? v.join(', ') : v)] : null
  const enwiki = ent.sitelinks?.enwiki?.title
  const sub = vals(ent, P.subreddit)[0]?.mainsnak.datavalue.value
  const site = vals(ent, P.site)[0]?.mainsnak.datavalue.value
  const link = (href, text, title) => el('a', title ? { href, title } : { href }, text)
  return el('article', { class: 'wf-card', 'data-wikidata': id }, pic, el('div', { class: 'wf-body' },
    el('h1', {}, name),
    el('p', { class: 'wf-sub' }, [year, ent.descriptions?.en?.value].filter(Boolean).join(' · ')),
    el('dl', {},
      row('Director', names(P.director)), row('Writers', names(P.writer, 3)), row('Cast', names(P.cast, 8)),
      row('Genre', names(P.genre, 4)), row('Runtime', mins ? `${Math.round(+mins)} min` : ''),
      row('Country', names(P.country)), row('Language', names(P.language)), row('Music', names(P.composer, 2)),
      row('Based on', names(P.basedOn)), row('Series', names(P.series)), row('Critics', scores)),
    el('p', { class: 'wf-links' },
      link('https://www.wikidata.org/wiki/' + id, 'Wikidata ↗'),
      enwiki ? link('https://en.wikipedia.org/wiki/' + encodeURIComponent(enwiki.replace(/ /g, '_')), 'Wikipedia ↗') : null,
      site ? link(site, 'Official site ↗') : null,
      sub ? link('https://www.reddit.com/r/' + sub + '/', 'r/' + sub + ' ↗', 'Fan discussion: may contain spoilers') : null),
    el('p', { class: 'wf-foot' }, 'Data from Wikidata (CC0). Cast in Wikidata’s order, not billing order.')))
}
