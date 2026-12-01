# Spotify for Omarchy

Click the Spotify icon in your Omarchy bar to play a playlist, find a song by title or artist, or switch speakers. The player stays below the list as you browse. The widget controls Spotify Connect through [spoti](https://github.com/mathisarends/spoti).

<p align="center">
  <img src="docs/spotify-panel.png" width="448" alt="Spotify panel with Deep Focus selected, a laptop as the playback device, and A Walk by Tycho above the player controls.">
  <br>
  <em>Native Qt panel with example playlists in Tokyo Night colors.</em>
</p>

## Install

Run this in a terminal on Omarchy. Playback control requires **Spotify Premium**.

```sh
curl -fsSL https://raw.githubusercontent.com/mathisarends/omarchy-spotify/main/install.sh | bash
```

The installer adds the widget and spoti, then guides you through connecting your account. Open Spotify on the device you want to hear. [Account setup, manual install and local speakers](docs/install.md)

## Using the panel

| Action | Mouse | Keyboard |
| --- | --- | --- |
| Play a playlist | Click a playlist or **Liked songs** | Press `/` to filter, then `Enter` to play |
| Find a song | Click **Search songs**, type a title or artist, then click a result | Select **Search songs** with the arrows and `Enter`, type, then press `Enter` |
| Switch speakers | Click **Choose device**, then a device | Press `d`, select a device with ↓ and press `Enter` |
| Control playback | Use the player buttons and volume slider | `Space` plays or pauses, `n` / `p` skip, `+` / `-` change volume |

From the bar, right-click the Spotify icon to play or pause, middle-click to skip, or scroll to change the volume.

[Settings, shortcuts and IPC](docs/configuration.md) · [Development](docs/development.md) · [MIT license](LICENSE)
