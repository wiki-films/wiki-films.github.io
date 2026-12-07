# wiki-films

Any film from [Wikidata](https://www.wikidata.org/), rendered simply from its own data. No build step, no dependencies.

**Try it:** https://wiki-films.github.io/ opens on The Odyssey, with the 2026 top 10 to pick from. Any film by its full Wikidata URI: `?uri=http://www.wikidata.org/entity/Q104123` (Pulp Fiction).

## Files

- [`film.js`](film.js): the one module. `loadFilm(id)` fetches a film from Wikidata (the entity, then one batched call for the labels) and returns `{ movie, entity }`; `toMovie(entity, labels)` maps it to a [schema.org Movie](https://schema.org/Movie) with one table (`MAP`: P57 → director, P161 → actor, …), keeping Wikidata URIs as `@id`; `renderFilm(movie)` draws the card from **any** schema.org Movie. Its default export is the SolidOS pane (below).

  ```js
  import { loadFilm, renderFilm } from 'https://wiki-films.github.io/film.js'
  const { movie } = await loadFilm('Q104123')
  document.body.append(renderFilm(movie))
  ```

- [`style.css`](style.css): the one stylesheet, for every page and for the pane.
- [`index.html`](index.html): the film card, with the schema.org JSON-LD and Wikidata's original JSON below it.
- [`year.html`](year.html) + [`list.js`](list.js): our pick of a year's films in our chart order (`years/2026.json`, Wikidata ids only), facts from Wikidata 20 at a time (two requests per batch), "Show more" for the next 20. The list is embedded as a schema.org `ItemList`.
- [`person.html`](person.html) + [`person.js`](person.js): a director or actor, e.g. [`person.html?uri=http://www.wikidata.org/entity/Q25191`](https://wiki-films.github.io/person.html?uri=http://www.wikidata.org/entity/Q25191): name, dates, occupations, a Commons photo only under a free licence (credited under it, else initials), and their films (one SPARQL query, director P57 or cast P161, newest first, 24 at most). Names on the film card link here.
- `wikidata-schema.js` and `film-pane.js`: one-line re-exports of `film.js`, kept so links already shared keep working.

Nothing is retried on its own; if Wikidata is busy the page says so and offers Retry.

## As a SolidOS pane

`film.js` is also a SolidOS pane (`name`, `icon`, `label`, `render`). It opens on a Wikidata film's data file (`https://www.wikidata.org/wiki/Special:EntityData/Q….ttl`, the form SolidOS can load) or on anything typed `schema:Movie` in the store, and loads `style.css` from beside itself.

    https://solidos.org/docs/browser/?pane=https://wiki-films.github.io/film.js&uri=https://www.wikidata.org/wiki/Special:EntityData/Q131547207.ttl

## Not affiliated with Wikimedia

wiki-films is an independent project. It is not affiliated with, endorsed by or run by the Wikimedia Foundation or Wikidata. It uses Wikidata's public data and API as they are intended to be used.

## Licences

- Data: from Wikidata, [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
- Code: [GNU AGPL-3.0-or-later](LICENSE), Copyright (c) 2026 Melvin Carvalho.
- Fonts: [Fraunces](fonts/OFL-Fraunces.txt) and [Inter](fonts/OFL-Inter.txt), served from this repo, SIL Open Font License 1.1.
