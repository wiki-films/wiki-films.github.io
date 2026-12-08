// film.js: a Wikidata film as a schema.org Movie, drawn as a card. One file, no imports; it is also the SolidOS pane.
//
//   import { loadFilm, renderFilm } from 'https://wiki-films.github.io/film.js'
//   const { movie, entity } = await loadFilm('Q104123')   // movie: schema.org JSON-LD; entity: Wikidata's JSON as it comes
//   document.body.append(renderFilm(movie))               // styles: style.css
//
// toMovie maps Wikidata → schema.org with one table (MAP); renderFilm reads only schema.org, so it draws a Movie from
// any source. As a pane (export default), see README.md. Data: Wikidata, CC0.
//
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Melvin Carvalho

export const WD = 'http://www.wikidata.org/entity/'
// this file's folder: the site (person pages, style.css), absolute when the card runs on another site
const SITE = new URL('./', import.meta.url)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// ---------- adapter: Wikidata → schema.org ----------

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
  P3984: { to: 'sameAs', as: 'subreddit' },
  P1651: { to: 'trailer', as: 'youtube' }, // YouTube video id; a trailer when its role qualifier (P3831) says so
  P155: { to: 'wd:P155', as: 'Movie' }, // follows (the film before)
  P156: { to: 'wd:P156', as: 'Movie' }, // followed by (the film after)
  P166: { to: 'award', as: 'Award', max: 8 }, // award received, with the year (P585) when given
  P1411: { to: 'wd:P1411', as: 'Award', max: 8 }, // nominated for
  P272: { to: 'productionCompany', as: 'Organization', max: 3 },
  P750: { to: 'wd:P750', as: 'Organization', max: 2 }, // distributed by
  P915: { to: 'wd:P915', as: 'Place', max: 3 }, // filming location
  P2130: { to: 'wd:P2130', as: 'money' }, // cost (budget)
  P2142: { to: 'wd:P2142', as: 'money' } // box office
}
const SKIP_REVIEWERS = new Set(['Q37312']) // reviewers this project leaves out
const LINKED = ['Person', 'text', 'Country', 'CreativeWork', 'CreativeWorkSeries', 'Movie', 'Award', 'Organization', 'Place']
// a money amount with its currency, when Wikidata gives one of the common ones
const CURRENCY = { Q4917: '$', Q25224: '£', Q4916: '€', Q8146: '¥', Q41044: '₹' }

export const qid = s => (String(s || '').match(/Q\d+/) || [])[0] || null
export const label = e => e?.labels?.en?.value || e?.labels?.mul?.value
// a property's statements, preferred first, deprecated left out
export const claims = (ent, p) => (ent.claims?.[p] || [])
  .filter(c => c.rank !== 'deprecated' && c.mainsnak?.datavalue)
  .sort((a, b) => (b.rank === 'preferred') - (a.rank === 'preferred'))
const reviewerOf = c => c.qualifiers?.P447?.[0]?.datavalue?.value?.id
// a Wikidata time value as an ISO date, as precise as Wikidata says (year 9, month 10, day 11)
export const isoDate = v => { const t = v.time.slice(1); return v.precision >= 11 ? t.slice(0, 10) : v.precision === 10 ? t.slice(0, 7) : t.slice(0, 4) }
// an ISO date as text: 30 Jul 1970, Jul 1970 or 1970
export const day = d => d ? (d.length === 10 ? `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : d.length === 7 ? `${MONTHS[+d.slice(5) - 1]} ${d.slice(0, 4)}` : d.slice(0, 4)) : ''

// the ids of the linked items toMovie names, most important first (for one batched label request)
export function linkedIds (ent, limit = 50) {
  const ids = claims(ent, 'P444').map(reviewerOf)
  for (const [p, m] of Object.entries(MAP)) if (LINKED.includes(m.as)) ids.push(...claims(ent, p).slice(0, m.max || 10).map(c => c.mainsnak.datavalue.value.id))
  return [...new Set(ids.filter(Boolean))].slice(0, limit)
}

export function toMovie (ent, labels = {}) {
  const id = ent.id
  const name = label(ent) || claims(ent, 'P1476')[0]?.mainsnak.datavalue.value.text || id
  const movie = { '@context': ['https://schema.org', { wd: 'http://www.wikidata.org/prop/direct/' }], '@type': 'Movie', '@id': WD + id, identifier: id, name }
  if (ent.descriptions?.en?.value) movie.description = ent.descriptions.en.value
  const sameAs = [WD + id]
  for (const [p, m] of Object.entries(MAP)) {
    const cs = claims(ent, p).slice(0, m.max)
    if (!cs.length) continue
    const v = c => c.mainsnak.datavalue.value
    if (m.as === 'Award') movie[m.to] = cs.map(c => ({ '@id': WD + v(c).id, name: labels[v(c).id] || v(c).id, year: (c.qualifiers?.P585?.[0]?.datavalue?.value?.time || '').slice(1, 5) }))
    else if (LINKED.includes(m.as)) movie[m.to] = cs.map(c => m.as === 'text' ? labels[v(c).id] || v(c).id : { '@type': m.as, '@id': WD + v(c).id, name: labels[v(c).id] || v(c).id })
    else if (m.as === 'date') movie[m.to] = cs.map(v).sort((a, b) => a.time < b.time ? -1 : 1).map(isoDate)[0]
    else if (m.as === 'minutes') { const n = Math.round(+v(cs[0]).amount); if (n) movie[m.to] = `PT${n}M` }
    else if (m.as === 'url') movie[m.to] = v(cs[0])
    else if (m.as === 'commons') movie[m.to] = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(v(cs[0]))}`
    else if (m.as === 'subreddit') sameAs.push(`https://www.reddit.com/r/${v(cs[0])}/`)
    else if (m.as === 'money') {
      // the largest figure (box office often has several: domestic, worldwide)
      const best = cs.map(v).filter(x => x.amount).sort((a, b) => +b.amount - +a.amount)[0]
      const cur = best && CURRENCY[qid(best.unit)]
      if (best && cur) movie[m.to] = { '@type': 'MonetaryAmount', value: Math.round(+best.amount), currency: cur }
    }
    else if (m.as === 'youtube') {
      const t = cs.find(c => c.qualifiers?.P3831?.some(q => q.datavalue?.value?.id === 'Q622550')) // role: trailer
      const c = t || cs[0]
      movie[m.to] = { '@type': 'VideoObject', name: (t ? 'Trailer: ' : 'Video: ') + name, embedUrl: `https://www.youtube-nocookie.com/embed/${v(c)}`, url: `https://www.youtube.com/watch?v=${v(c)}` }
    }
    else if (m.as === 'score') {
      const seen = new Set()
      const reviews = cs.filter(c => { const r = reviewerOf(c) || '?'; if (SKIP_REVIEWERS.has(r) || seen.has(r)) return false; seen.add(r); return true })
        .map(c => ({ '@type': 'Review', author: { '@type': 'Organization', ...(reviewerOf(c) ? { '@id': WD + reviewerOf(c) } : {}), name: labels[reviewerOf(c)] || reviewerOf(c) || 'unknown' }, reviewRating: { '@type': 'Rating', ratingValue: v(c) } }))
      if (reviews.length) movie[m.to] = reviews
    }
  }
  const enwiki = ent.sitelinks?.enwiki?.title
  if (enwiki) sameAs.push('https://en.wikipedia.org/wiki/' + encodeURIComponent(enwiki.replace(/ /g, '_')))
  movie.sameAs = sameAs
  return movie
}

// two requests: the entity, then one batched call for the English labels of the linked items
export async function loadFilm (input) {
  const id = qid(input)
  if (!id) throw new Error('not a Wikidata id: ' + input)
  const entity = (await (await fetch(`https://www.wikidata.org/wiki/Special:EntityData/${id}.json`)).json()).entities[id]
  const ids = linkedIds(entity)
  const labels = {}
  if (ids.length) {
    const r = await (await fetch(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join('|')}&props=labels&languages=en&languagefallback=1&format=json&origin=*`)).json()
    for (const [k, v] of Object.entries(r.entities || {})) labels[k] = v.labels?.en?.value || k
  }
  return { id, entity, labels, movie: toMovie(entity, labels) }
}

// one request (year and person pages), given up after 15 s and never retried here: Wikidata's limits are shared
export async function get (url, headers) {
  let r
  try { r = await fetch(url, { signal: AbortSignal.timeout(15000), headers }) } catch (e) { throw new Error(e.name === 'TimeoutError' ? 'no answer within 15 s' : 'no connection') }
  if (!r.ok) throw new Error(r.status === 429 ? 'Wikidata is busy (too many requests); try again in a minute' : `Wikidata answered ${r.status}`)
  return r.json()
}

// ---------- photos ----------

export const FREE = /^(CC0|Public domain|PD|CC BY(-SA)? \d|CC BY(-SA)?$)/i
// up to 50 Wikidata people → { Qid: { src, page, author, licence } } for those with a free Commons photo (two requests)
export async function loadFaces (qids, width = 96) {
  if (!qids.length) return {}
  const e = await get(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qids.slice(0, 50).join('|')}&props=claims&format=json&origin=*`)
  const fileOf = {}
  for (const [q, ent] of Object.entries(e.entities || {})) { const f = claims(ent, 'P18')[0]?.mainsnak.datavalue.value; if (f) fileOf[q] = f }
  const files = [...new Set(Object.values(fileOf))]
  if (!files.length) return {}
  const c = await get(`https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(files.map(f => 'File:' + f).join('|'))}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=${width}&format=json&origin=*`)
  const norm = t => t.replace(/_/g, ' ').replace(/^File:/, '').toLowerCase()
  const byFile = {}
  for (const p of Object.values(c.query?.pages || {})) {
    const ii = p.imageinfo?.[0]; if (!ii) continue
    const meta = k => ii.extmetadata?.[k]?.value || ''
    if (!(FREE.test(meta('LicenseShortName')) || FREE.test(meta('License')))) continue
    const author = meta('Artist').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
    byFile[norm(p.title)] = { src: ii.thumburl || ii.url, page: ii.descriptionurl, author: author.length > 60 ? author.slice(0, 58) + '…' : author || 'unknown', licence: meta('LicenseShortName') }
  }
  return Object.fromEntries(Object.entries(fileOf).map(([q, f]) => [q, byFile[norm(f)]]).filter(([, v]) => v))
}

// ---------- drawing ----------

// one of ten cover tones (.tone-N), the same for a film every time
export const tone = id => (+String(id).replace(/\D/g, '') || 0) % 10
// the genre shape on a typographic cover (.wf-m-*)
export const motif = g => { const t = g.join(' ').toLowerCase(); return /science|fantasy|space/.test(t) ? 'moon' : /horror|supernatural/.test(t) ? 'eye' : /crime|thriller|action|war|heist/.test(t) ? 'slash' : /comedy|romance|animat|family|musical/.test(t) ? 'dots' : 'sun' }
// el(tag, attrs, ...children) in a given document
export const maker = doc => (tag, attrs = {}, ...kids) => {
  const e = doc.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v)
  for (const k of kids.flat()) if (k != null && k !== '' && k !== false) e.append(k)
  return e
}
// the inside of a typographic cover: genre shape, kicker, title sized to its longest word, foot
export const typeCover = (el, name, year, foot, genres = []) => [
  el('span', { class: 'wf-p-motif wf-m-' + motif(genres) }),
  el('span', { class: 'wf-p-kicker' }, ['Film', year].filter(Boolean).join(' · ')),
  el('span', { class: 'wf-p-title', style: `--tl:${Math.max(6, ...name.split(/\s+/).map(w => w.length))}` }, name),
  el('span', { class: 'wf-p-foot' }, foot)]
export const filmHref = uri => (SITE.origin === globalThis.location?.origin ? SITE.pathname : SITE.href) + 'index.html?uri=' + uri
export const seriesHref = uri => (SITE.origin === globalThis.location?.origin ? SITE.pathname : SITE.href) + 'series.html?uri=' + uri
export const personHref = uri => (SITE.origin === globalThis.location?.origin ? SITE.pathname : SITE.href) + 'person.html?uri=' + uri
const arr = v => v == null ? [] : Array.isArray(v) ? v : [v]
const names = v => arr(v).map(x => typeof x === 'string' ? x : x?.name).filter(Boolean)
const people = v => arr(v).map(x => typeof x === 'string' ? { name: x } : x).filter(p => p?.name)

// wins and nominations, each with its year when Wikidata gives one
function awardsBlock (el, movie) {
  const wins = arr(movie.award), noms = arr(movie['wd:P1411']).filter(n => !wins.some(w => w['@id'] === n['@id']))
  if (!wins.length && !noms.length) return null
  const item = a => el('li', {}, a.name, a.year ? el('small', {}, ' ' + a.year) : null)
  return el('section', { class: 'wf-block' }, el('h2', {}, 'Awards'),
    wins.length ? [el('p', { class: 'wf-k' }, 'Won'), el('ul', { class: 'wf-awards is-won' }, wins.map(item))] : null,
    noms.length ? [el('p', { class: 'wf-k' }, 'Nominated'), el('ul', { class: 'wf-awards' }, noms.map(item))] : null,
    el('p', { class: 'wf-note' }, 'From Wikidata; up to eight of each.'))
}

export function renderFilm (movie, doc = document) {
  const el = maker(doc)
  const id = movie.identifier || qid(movie['@id']) || ''
  const name = movie.name || id
  const date = movie.datePublished || ''
  const year = date.slice(0, 4)
  const released = date.length === 10 ? day(date) : ''
  const mins = +(String(movie.duration || '').match(/PT(\d+)M/) || [])[1] || 0
  const runtime = mins ? (mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`) : ''
  const scores = arr(movie.review).map(r => ({ value: r.reviewRating?.ratingValue, by: r.author?.name || 'unknown' })).filter(s => s.value != null)
  const directors = names(movie.director), dirPeople = people(movie.director), countries = names(movie.countryOfOrigin), genres = names(movie.genre)
  const cast = names(movie.actor), desc = movie.description, same = arr(movie.sameAs)
  const enwiki = same.find(u => /wikipedia\.org\/wiki\//.test(u))
  const reddit = same.find(u => /reddit\.com\/r\//.test(u))
  const wd = same.find(u => /wikidata\.org\/entity\//.test(u)) || movie['@id']

  // cover: a real poster when the Movie has one (Wikidata: a free Commons file), else a typographic one-sheet
  const image = arr(movie.image)[0]
  const imgUrl = typeof image === 'string' ? image : image?.url || image?.contentUrl
  const cover = imgUrl
    ? el('figure', { class: 'wf-poster wf-poster-photo' },
      el('img', { src: /commons\.wikimedia\.org/.test(imgUrl) && !/width=/.test(imgUrl) ? imgUrl + '?width=440' : imgUrl, alt: 'Poster: ' + name, loading: 'lazy' }))
    : el('div', { class: 'wf-poster wf-poster-type', role: 'img', 'aria-label': `${name}${year ? ', ' + year : ''}${directors[0] ? ', directed by ' + directors[0] : ''}` },
      typeCover(el, name, year, directors[0] || id, genres))

  const link = (href, text, title) => el('a', { class: 'wf-pill', href, title }, text, el('span', { class: 'wf-ext', 'aria-hidden': 'true' }, '↗'))
  const stat = (k, v, small) => v ? el('div', {}, el('dt', {}, k), el('dd', {}, v, small ? el('small', {}, small) : null)) : null
  // a name, linked to its person page when it carries a Wikidata URI
  const who = p => /wikidata\.org\/entity\/Q\d+$/.test(p['@id'] || '') ? el('a', { href: personHref(p['@id']) }, p.name) : p.name
  const whos = list => list.flatMap((p, i) => i ? [', ', who(p)] : [who(p)])
  const person = (k, v) => v && v.length ? el('div', {}, el('dt', {}, k), el('dd', {}, whos(v))) : null
  const plain = v => people(v).map(p => ({ name: p.name }))
  const seriesLine = v => v && arr(v).length ? el('div', {}, el('dt', {}, 'Series'), el('dd', {}, arr(v).flatMap((s, i) => [i ? ', ' : null, /wikidata\.org\/entity\/Q\d+$/.test(s['@id'] || '') ? el('a', { href: seriesHref(s['@id']) }, s.name) : s.name]))) : null
  // $250 million, £1.2 billion, $900,000
  const money = m => { if (!m?.value) return ''; const n = m.value; return m.currency + (n >= 1e9 ? (n / 1e9).toFixed(n % 1e9 ? 2 : 0).replace(/\.?0+$/, '') + ' billion' : n >= 1e6 ? (n / 1e6).toFixed(n % 1e6 ? 1 : 0).replace(/\.0$/, '') + ' million' : n.toLocaleString('en')) }
  const film = (k, v) => v && v.length ? el('div', {}, el('dt', {}, k), el('dd', {}, arr(v).flatMap((f, i) => [i ? ', ' : null, el('a', { href: filmHref(f['@id']) }, f.name)]))) : null
  const tr = movie.trailer
  const trailerBox = tr ? el('div', { class: 'wf-trailer', hidden: '' }) : null
  const play = tr ? el('button', { class: 'wf-pill wf-play', type: 'button' }, '▶ ' + (/^Trailer/.test(tr.name) ? 'Trailer' : 'Video')) : null
  if (play) play.addEventListener('click', () => {
    if (!trailerBox.firstChild) trailerBox.append(el('iframe', { src: tr.embedUrl + '?autoplay=1', title: tr.name, allow: 'autoplay; encrypted-media; picture-in-picture', allowfullscreen: '', loading: 'lazy' }))
    trailerBox.hidden = false; trailerBox.scrollIntoView({ behavior: 'smooth', block: 'center' })
  })

  const article = el('article', { class: `wf-film tone-${tone(id)}`, 'data-wikidata': id || null },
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
          play,
          wd ? link(wd.replace(WD, 'https://www.wikidata.org/wiki/'), 'Wikidata') : null,
          enwiki ? link(enwiki, 'Wikipedia') : null,
          movie.url ? link(movie.url, 'Official site') : null,
          reddit ? link(reddit, 'r/' + reddit.replace(/^.*\/r\/([^/]+).*$/, '$1'), 'Fan discussion: may contain spoilers') : null)))),
    el('div', { class: 'wf-wrap wf-body' },
      trailerBox,
      el('dl', { class: 'wf-stats' },
        stat('Year', year), stat('Runtime', runtime), stat('Released', released, released ? 'first release' : ''),
        stat('Language', names(movie.inLanguage).join(', ')), stat('Country', countries[0], countries.length > 1 ? 'and ' + countries.slice(1).join(', ') : '')),
      el('dl', { class: 'wf-people' },
        person('Directed by', dirPeople), person('Written by', people(movie.author)), person('Music by', people(movie.musicBy)),
        person('Based on', plain(movie.isBasedOn)), seriesLine(movie.isPartOf),
        film('Follows', movie['wd:P155']), film('Followed by', movie['wd:P156'])),
      el('dl', { class: 'wf-people' },
        person('Studio', plain(movie.productionCompany)), person('Distributor', plain(movie['wd:P750'])),
        person('Filmed in', plain(movie['wd:P915'])), stat('Budget', money(movie['wd:P2130'])), stat('Box office', money(movie['wd:P2142']))),
      awardsBlock(el, movie),
      cast.length ? el('section', { class: 'wf-block' }, el('h2', {}, 'Cast'),
        el('ul', { class: 'wf-cast' }, people(movie.actor).map(c => el('li', { 'data-q': qid(c['@id']) },
          el('span', { class: 'wf-ini', 'aria-hidden': 'true' }, c.name.split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join('')), el('span', {}, who(c))))),
        el('p', { class: 'wf-note' }, 'In Wikidata’s order, not billing order.'), el('p', { class: 'wf-note wf-credits', hidden: '' })) : null,
      missingNote(el, movie, id),
      el('p', { class: 'wf-foot' }, 'Data from Wikidata (CC0)', id ? [', item ', el('a', { href: 'https://www.wikidata.org/wiki/' + id }, id)] : null, '.')))
  propLinks(article, el)
  addFaces(article, el)
  return article
}

// each fact names the Wikidata property it comes from: a hover title, and a link to the property page
const PROPS = { 'Directed by': 'P57', 'Written by': 'P58', 'Music by': 'P86', 'Based on': 'P144', Series: 'P179', Follows: 'P155', 'Followed by': 'P156', Studio: 'P272', Distributor: 'P750', 'Filmed in': 'P915', Budget: 'P2130', 'Box office': 'P2142', Country: 'P495', Language: 'P364', Released: 'P577', Year: 'P577', Runtime: 'P2047', Cast: 'P161', Awards: 'P166' }
function propLinks (article, el) {
  for (const t of article.querySelectorAll('dt, .wf-block > h2')) {
    const p = PROPS[t.textContent.trim()]; if (!p) continue
    t.title = 'From Wikidata property ' + p
    t.append(' ', el('a', { class: 'wf-prop', href: 'https://www.wikidata.org/wiki/Property:' + p }, p))
  }
}

// facts Wikidata doesn't have yet for this film, with a link to add them there (anyone can edit Wikidata)
function missingNote (el, movie, id) {
  const has = v => Array.isArray(v) ? v.length > 0 : v != null && v !== ''
  const gaps = [['cast', movie.actor], ['director', movie.director], ['release date', movie.datePublished], ['runtime', movie.duration],
    ['awards', has(movie.award) || has(movie['wd:P1411']) ? 1 : null], ['budget', movie['wd:P2130']], ['box office', movie['wd:P2142']], ['trailer', movie.trailer]]
    .filter(([, v]) => !has(v)).map(([k]) => k)
  if (!id || !gaps.length) return null
  return el('p', { class: 'wf-missing' }, 'Missing here: ' + gaps.join(', ') + '. ',
    el('a', { href: 'https://www.wikidata.org/wiki/' + id }, gaps.length > 1 ? 'Add them on Wikidata' : 'Add it on Wikidata'), gaps.length > 1 ? ' and they appear here.' : ' and it appears here.')
}

// free Commons portraits on the cast cards, credited; the initials stay when there is no free photo or a request fails
function addFaces (article, el) {
  const items = [...article.querySelectorAll('.wf-cast li[data-q]')]
  const qids = items.map(li => li.dataset.q).filter(Boolean)
  if (!qids.length || typeof fetch !== 'function') return
  loadFaces(qids).then(faces => {
    const credits = []
    for (const li of items) {
      const f = faces[li.dataset.q]; if (!f) continue
      const ini = li.querySelector('.wf-ini'); if (!ini) continue
      const img = el('img', { class: 'wf-face', src: f.src, alt: '', loading: 'lazy', title: `Photo: ${f.author}, ${f.licence}` })
      img.addEventListener('error', () => img.replaceWith(ini))
      ini.replaceWith(img)
      credits.push(el('a', { href: f.page }, `${li.textContent.trim()}: ${f.author}, ${f.licence}`))
    }
    const line = article.querySelector('.wf-credits')
    if (line && credits.length) { line.append('Photos via Wikimedia Commons: ', ...credits.flatMap((a, i) => i ? ['; ', a] : [a])); line.hidden = false }
  }).catch(() => {})
}

// ---------- the SolidOS pane ----------

const ICON = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#0b6e5f" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/></svg>')
// a Wikidata item: its entity URI, its page, or its data file (Special:EntityData/Q….ttl, the form SolidOS can load)
const isWikidata = uri => /^https?:\/\/www\.wikidata\.org\/(entity\/|wiki\/|wiki\/Special:EntityData\/)Q\d+(\.(ttl|json|rdf|nt|jsonld))?(#.*)?$/.test(uri || '')
const local = t => String(t?.uri || t?.value || '').replace(/^.*[/#]/, '')
const isMovie = (store, s) => !!store?.each && store.each(s, store.sym('http://www.w3.org/1999/02/22-rdf-syntax-ns#type')).some(t => local(t) === 'Movie')

// a schema.org Movie read from the store (terms matched by local name), in the shape renderFilm takes
function movieFromStore (store, s) {
  const props = {}
  for (const st of store.statementsMatching(s, null, null)) (props[local(st.predicate)] ||= []).push(st.object)
  const text = k => props[k]?.[0]?.value
  const named = k => (props[k] || []).map(o => o.termType === 'Literal' ? o.value : (store.any(o, null, null) && (store.statementsMatching(o, null, null).find(x => local(x.predicate) === 'name')?.object.value)) || local(o)).filter(Boolean)
  return { '@type': 'Movie', '@id': s.uri, identifier: qid(s.uri) || '', name: text('name') || local(s), description: text('description'),
    datePublished: text('datePublished'), duration: text('duration'), genre: named('genre'), director: named('director'), actor: named('actor'),
    author: named('author'), musicBy: named('musicBy'), countryOfOrigin: named('countryOfOrigin'), inLanguage: named('inLanguage'),
    image: props.image?.[0]?.value, url: props.url?.[0]?.value, sameAs: (props.sameAs || []).map(o => o.value) }
}

// the site's style.css, scoped to the pane: @font-face stays global (absolute font URLs), the rest nests under .wf-pane
async function paneCss () {
  const css = await (await fetch(new URL('style.css', SITE))).text()
  const fonts = (css.match(/@font-face\s*\{[^}]*\}/g) || []).map(f => f.replace(/url\(fonts\//g, `url(${SITE}fonts/`)).join('\n')
  return `${fonts}\n.wf-pane {\n${css.replace(/@font-face\s*\{[^}]*\}/g, '').replace(/:root/g, '&')}\n}\n.wf-pane.wf-pane { max-width: 100%; margin: 0; background: var(--bg, #f7f6f3); color: var(--ink, #1d1d1f); font-family: Inter, system-ui, sans-serif; }`
}

const pane = {
  name: 'wiki-films',
  icon: ICON,
  label (subject, context) { return isWikidata(subject?.uri) || isMovie(context?.session?.store, subject) ? 'Film' : null },
  // open first, ahead of the built-in panes, for a Wikidata film or a schema:Movie
  shouldGetFocus (subject, context) { return !!pane.label(subject, context || {}) },
  render (subject, context) {
    const dom = context.dom
    const root = dom.createElement('div')
    root.className = 'wf-pane'
    const style = dom.createElement('style')
    const msg = dom.createElement('p'); msg.className = 'wf-wait'; msg.style.padding = '16px'
    root.append(style, msg)
    ;(async () => {
      try {
        const css = paneCss().then(t => { style.textContent = t })
        let movie
        if (isWikidata(subject.uri)) { msg.textContent = 'Loading from Wikidata…'; movie = (await loadFilm(subject.uri)).movie }
        else movie = movieFromStore(context.session.store, subject)
        await css
        msg.remove(); root.append(renderFilm(movie, dom))
      } catch (e) { msg.textContent = 'Could not load this film: ' + e.message }
    })()
    return root
  }
}
export default pane
