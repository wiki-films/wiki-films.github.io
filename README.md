# wiki-films

Any film from [Wikidata](https://www.wikidata.org/), rendered simply from its own data.

**Try it:** `https://wiki-films.github.io/` opens on The Odyssey, with the 2026 top 10 to pick from, or give any Wikidata film URI or Q-id: `?uri=Q104123` (Pulp Fiction).

- **The data stays in its original form.** The page fetches the film's entity straight from Wikidata (`Special:EntityData/<id>.json`), shows it as it comes, and renders a page from it: a hero with the title, year, director and cast, the facts, critics' scores and links. When Wikidata has a poster on Commons (P3383) it is shown; otherwise a typographic cover is drawn from the title, year and director. Nothing is copied or reshaped into a database of ours.
- **One small module.** [`film.js`](film.js) has two functions, `loadFilm(id)` and `renderFilm(data)`. No framework, no build step, no dependencies. Use it in any page (the look is the `<style>` block in index.html):

  ```js
  import { loadFilm, renderFilm } from 'https://wiki-films.github.io/film.js'
  document.body.append(renderFilm(await loadFilm('Q104123')))
  ```

- **Two requests per film:** the entity, then one batched call for the English labels of the people, genres and places it shows.
- **Light and static:** one HTML file (styles inline), one script and two fonts on GitHub Pages. No CDN, no tracking.

Part of a small family of independent projects built on Wikidata: wiki-films, wiki-tv, wiki-music, wiki-books.

## Not affiliated with Wikimedia

wiki-films is an independent project. It is not affiliated with, endorsed by or run by the Wikimedia Foundation or Wikidata. It uses Wikidata's public data and API as they are intended to be used.

## Licences

- Data: from Wikidata, [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
- Code: [GNU AGPL-3.0-or-later](LICENSE), Copyright (c) 2026 Melvin Carvalho.
- Fonts: [Fraunces](fonts/OFL-Fraunces.txt) and [Inter](fonts/OFL-Inter.txt), served from this repo, SIL Open Font License 1.1.
