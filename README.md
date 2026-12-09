# anilist-character-picker

> [!WARNING]
> **Disclaimer:** Diese App wurde vollständig von einer KI erstellt („Vibe-Code“). Der Code wurde
> nicht von Hand geprüft. Ich übernehme keine Garantie oder Haftung für die Sicherheit, Korrektheit
> oder Funktion der App. Die Nutzung erfolgt auf eigene Verantwortung.
>
> **Disclaimer (English):** This app was created entirely by an AI ("vibe code"). The code has not
> been reviewed by hand. I provide no guarantee and accept no liability for the security, correctness
> or functionality of the app. Use at your own risk.

**Live:** https://saibaa.github.io/anilist-character-picker/

Minimalistischer **AniList Charakter-Picker**: AniList-Namen eingeben, alle Anime mit Status
*Watching*, *Rewatching* oder *Completed* werden mit ihren Haupt- und Nebenfiguren angezeigt.
Charaktere lassen sich per Klick markieren und erscheinen gesammelt im Tab **Auswahl**.

- Läuft komplett im Browser, kein Backend. Daten kommen direkt von der
  [AniList GraphQL API](https://docs.anilist.co).
- Die Auswahl wird pro AniList-Benutzer im `localStorage` gespeichert.
- Nur öffentliche Listen (kein Login).

## Entwicklung

Voraussetzung: Node.js 22.12+ (siehe `.nvmrc`).

```sh
npm install
npm run dev      # Dev-Server auf http://localhost:5173
npm run check    # Typecheck (svelte-check)
npm run build    # Produktionsbuild nach dist/
npm run preview  # Build lokal ansehen
```

## Aufbau

```
src/
  lib/anilist.ts            GraphQL-Queries, Batching, Retry bei Rate-Limit (429)
  lib/selection.svelte.ts   Auswahl-Store (Svelte 5 Runes) mit localStorage
  components/
    AnimeBlock.svelte       Ein Anime mit seinen Charakteren
    CharacterCard.svelte    Klickbare Charakterkarte
    SelectionView.svelte    Tab „Auswahl“
  App.svelte                Formular, Tabs, Ladeablauf
```

Ablauf: Eine Anfrage lädt die Watchlist (`MediaListCollection`), danach werden die Charaktere
in Paketen von 50 Anime pro Anfrage geladen (`Page.media(id_in: …)`), je bis zu 25 Haupt- und
25 Nebenfiguren. AniList erlaubt derzeit ca. 30 Anfragen pro Minute; bei `429` wartet der Client
bis `X-RateLimit-Reset` und versucht es erneut.

## Deployment

`.github/workflows/deploy.yml` baut bei jedem Push auf `main` und veröffentlicht auf GitHub Pages.
Einmalig im Repo unter **Settings → Pages → Build and deployment → Source** „GitHub Actions“
auswählen. Dank `base: './'` in `vite.config.ts` funktioniert der Build unter jedem Pfad.
