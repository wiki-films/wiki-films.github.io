# wiki-films

Any film from [Wikidata](https://www.wikidata.org/), rendered simply from its own data.

**Try it:** `https://wiki-films.github.io/` opens on The Odyssey, with the 2026 top 10 to pick from, or give any Wikidata film URI or Q-id: `?uri=Q104123` (Pulp Fiction).

- **The data stays in its original form.** The page fetches the film's entity straight from Wikidata (`Special:EntityData/<id>.json`), shows it as it comes, and renders a page from it: a hero with the title, year, director and cast, the facts, critics' scores and links. When Wikidata has a poster on Commons (P3383) it is shown; otherwise a typographic cover is drawn from the title, year and director. Nothing is copied or reshaped into a database of ours.
- **Two small modules, schema.org in the middle.**
  - [`wikidata-schema.js`](wikidata-schema.js): the adapter. `toMovie(entity, labels)` turns a Wikidata film entity into a plain [schema.org Movie](https://schema.org/Movie) in JSON-LD. The mapping is one table (`MAP`: P57 → director, P161 → actor, P136 → genre, P577 → datePublished, P2047 → duration, P444 → review, …). People, places and genres keep their Wikidata URI as `@id`, so apps keyed by Wikidata ids can join on them.
  - [`film.js`](film.js): `loadFilm(id)` fetches from Wikidata and returns `{ movie, entity }`; `renderFilm(movie)` draws a card from **any** schema.org Movie, from Wikidata or anywhere else (a Solid pod, another app).

  ```js
  import { loadFilm, renderFilm } from 'https://wiki-films.github.io/film.js'
  const { movie } = await loadFilm('Q104123')
  document.body.append(renderFilm(movie))
  ```

- **See both forms on the page:** the schema.org JSON-LD (also embedded in the page for search engines) and Wikidata's original JSON, as it comes.
- **Two requests per film:** the entity, then one batched call for the English labels of the people, genres and places it shows.
- **Light and static:** one HTML file (styles inline), one script and two fonts on GitHub Pages. No CDN, no tracking.

## Films by year

[`year.html?year=2026`](https://wiki-films.github.io/year.html) shows our pick of a year's films (2026 for now), in our chart order, as small covers in the film card's style; click one for its card.

- **The list is ours, the facts are Wikidata's.** `years/<YYYY>.json` holds only Wikidata ids, in order. The page shows the first 20, then 20 more per "Show more", numbered in that order.
- **Small requests:** each batch of 20 is two Wikidata calls (the films, then the names of their directors and genres). Nothing is retried on its own; if Wikidata is busy the page says so and offers Retry.
- [`list.js`](list.js): `yearIds(year)` reads the list, `loadFilms(ids, start, 20)` fetches a batch as schema.org `ListItem`s of `Movie`s (built with `wikidata-schema.js`, Wikidata URI as `@id`), `toItemList` makes the `ItemList` embedded in the page as JSON-LD, `renderItems` draws the covers.

Part of a small family of independent projects built on Wikidata: wiki-films, wiki-tv, wiki-music, wiki-books.

## Not affiliated with Wikimedia

wiki-films is an independent project. It is not affiliated with, endorsed by or run by the Wikimedia Foundation or Wikidata. It uses Wikidata's public data and API as they are intended to be used.

## Licences

- Data: from Wikidata, [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
- Code: [GNU AGPL-3.0-or-later](LICENSE), Copyright (c) 2026 Melvin Carvalho.
- Fonts: [Fraunces](fonts/OFL-Fraunces.txt) and [Inter](fonts/OFL-Inter.txt), served from this repo, SIL Open Font License 1.1.

## As a SolidOS pane

[`film-pane.js`](film-pane.js) is the same card as a SolidOS pane (`name`, `icon`, `label`, `render`), in one file with no imports. It opens on a Wikidata film's data file (`https://www.wikidata.org/wiki/Special:EntityData/Q….ttl`, the form SolidOS can load; the entity URI itself redirects, which browsers refuse) or on anything typed `schema:Movie` in the store.

    https://solidos.org/docs/browser/?pane=https://wiki-films.github.io/film-pane.js&uri=https://www.wikidata.org/wiki/Special:EntityData/Q131547207.ttl

It is generated from `wikidata-schema.js`, `film.js` and the page's CSS by `node tools/build-pane.mjs`; edit those, then rebuild.
