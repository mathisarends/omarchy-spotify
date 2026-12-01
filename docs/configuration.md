# Settings and shortcuts

## Settings

Set these in the widget's entry in `~/.config/omarchy/shell.json`, or in the
bar settings UI.

| Setting | Default | Effect |
| --- | --- | --- |
| `device` | `""` | Device to start playback on when none is active (name or id), for example your spotifyd speaker |
| `step` | `5` | Volume step for the scroll wheel, `+`/`-` and IPC, in % |
| `showLiked` | `true` | Liked songs as the first row of the list |
| `showTrack` | `false` | Title and artist next to the bar icon |
| `trackLength` | `32` | Longest bar text before it is cut |
| `showHints` | `false` | The key hint line in the panel |
| `spoti` | `"spoti"` | Name or full path of the spoti binary |
| `keys` | `{}` | See [Changing keys](#changing-keys) |

## Keys

These shortcuts apply while the panel is open.

| Key | Action |
| --- | --- |
| `Space` | play / pause |
| `n` / `p` | next / previous track |
| `+` / `-` | volume up / down (`Left`/`Right` on the volume slider too) |
| `s` | shuffle on / off |
| `/` | focus the search in the current tab |
| `j` / `k`, arrows | move |
| `Enter` | play the selected playlist or song, open a tab, run a button, or choose a device |
| `d` | open the device list |
| `r` | reload playlists and devices |
| `q`, `Esc` | close |

While typing in the search field

| Key | Action |
| --- | --- |
| arrows | move through the results |
| `Enter` | play |
| `Esc` | leave the search and clear it |
| `Tab` | leave the search but keep the filter |
| `Backspace` | on an empty line, leave the search |

### Changing keys

Add a `keys` object to the widget's settings. You only need to list the actions
you want to change. Other actions keep their defaults. Each value is a list of
keys separated by spaces.

```jsonc
// ~/.config/omarchy/shell.json, in bar.layout
{
  "id": "mathisarends.spotify",
  "keys": {
    "playPause": "Space ctrl+p",
    "search": "/ ctrl+f"
  }
}
```

| Action | Default |
| --- | --- |
| `down` | `j Down` |
| `up` | `k Up` |
| `left` | `h Left` |
| `right` | `l Right` |
| `first` | `g Home` |
| `last` | `G End` |
| `activate` | `Return Enter` |
| `playPause` | `Space` |
| `next` | `n` |
| `previous` | `p` |
| `volumeUp` | `+ =` |
| `volumeDown` | `-` |
| `shuffle` | `s` |
| `search` | `/` |
| `devices` | `d` |
| `refresh` | `r` |
| `close` | `q` |

Supported keys include

- Any single character.
- `Return`, `Enter`, `Space`, `Backspace`, `Delete`, `Insert`, `Home`, `End`, `PageUp`, `PageDown`, the arrows `Up` `Down` `Left` `Right`, and `F1` to `F12`.
- Modifiers: `ctrl+`, `alt+`, `super+` and `shift+`.

Uppercase letters mean Shift. Set an action to `""` to turn it off. Outside the search field, Escape closes the panel and Tab switches panels. Set `"showHints": true` to show
your current keys at the bottom of the panel.

## Global shortcuts

The IPC target is `mathisarends.spotify`. Add bindings like these to `~/.config/hypr/bindings.lua` to control Spotify while the panel is closed.

```lua
o.bind("SUPER + ALT + S", "Spotify", "omarchy-shell mathisarends.spotify toggle")
o.bind("SUPER + ALT + SLASH", "Spotify search", "omarchy-shell mathisarends.spotify search")
o.bind("SUPER + ALT + SPACE", "Play/pause", "omarchy-shell mathisarends.spotify playPause")
o.bind("SUPER + ALT + RIGHT", "Next track", "omarchy-shell mathisarends.spotify next")
o.bind("SUPER + ALT + LEFT", "Previous track", "omarchy-shell mathisarends.spotify previous")
o.bind("SUPER + ALT + UP", "Louder", "omarchy-shell mathisarends.spotify volumeUp 10")
o.bind("SUPER + ALT + DOWN", "Quieter", "omarchy-shell mathisarends.spotify volumeDown 10")
o.bind("SUPER + ALT + F", "Focus music", "omarchy-shell mathisarends.spotify playlist 'Deep Focus'")
```

| Method | What it does |
| --- | --- |
| `toggle`, `open`, `close` | the panel (`show` and `hide` work too) |
| `search` | open the panel and focus the search field |
| `playPause`, `play`, `pause` | playback |
| `next`, `previous`, `shuffle` | skip, toggle shuffle |
| `volumeUp <n>`, `volumeDown <n>` | change the volume by n % (default: `step`) |
| `volume <n>` | set the volume |
| `playlist <name\|uri\|link>` | play one of your playlists by name, or any Spotify URI or link |
| `liked` | play your liked songs |
| `device <name>` | move playback to a device (id, name, or a unique part of it) |
| `refresh` | read everything from Spotify again |
| `nowPlaying` | `Title — Artist`, for scripts |
| `state` | the playback state as JSON, for scripts |

Use the plain command form shown above. The `{ ipc = "…" }` shorthand splits at
the first dot, which doesn't fit this plugin's id.
