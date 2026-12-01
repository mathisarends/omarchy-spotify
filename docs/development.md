# Development

Use Node.js 24 or later. From the repository root, run:

```sh
npm ci
npm run build
npm run check
```

`npm run build` compiles the TypeScript in `src/` and generates [lib/spotify.js](../lib/spotify.js), the library QML loads. Commit the generated file with changes to its source. `npm run check` checks types, lints TypeScript and QML, runs the tests and verifies that the committed bundle matches its source.

## Run on Omarchy

Add your checkout as a local plugin, using the path to your copy.

```sh
omarchy plugin add ~/code/omarchy-spotify --enable
```

Connect your account and select a playback device as described in [Installation and Spotify setup](install.md).

## How the panel works

| Component | Responsibility |
| --- | --- |
| [Panel.qml](../Panel.qml) | Bar icon, settings, panel state and shared actions |
| [PanelContent.qml](../ui/PanelContent.qml) | Keyboard navigation, library and fixed player layout |
| [SpotifyClient.qml](../ui/SpotifyClient.qml) | Playback state, catalog searches, devices, playlists and command queue |
| [src/](../src/) | spoti command arguments, response parsing, filtering and key bindings |
| [i18n/](../i18n/) | English and German strings |

The playlist tab filters a local cache of up to 1,000 playlists. The song tab queries `spoti catalog search --type track` after a 300 ms typing pause and discards results for a superseded query. Selecting a result sends its track URI to the player. **Liked songs** plays up to the 50 most recently saved tracks.

Playback commands run in order with a 120 ms gap. The panel updates play state, shuffle and volume immediately, then reads the player state again. Polling normally runs every two seconds with the panel open and every 15–30 seconds in the background. On multi-monitor setups one bar handles background polling and shares snapshots with the others.
