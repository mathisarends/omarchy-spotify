# Installation and Spotify setup

Run the [installer](../README.md#install) from a terminal on Omarchy. It installs the pinned spoti v0.3.0 binary in `~/.local/bin`, verifies its release checksum, adds the widget to the bar and starts sign-in. Run it again to update the plugin.

## Connect your account

1. Choose **Create app** in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard).
2. Add `http://127.0.0.1:8888/callback` as a redirect URI, select **Web API** and save.
3. Paste the app's **Client ID** into the installer and complete sign-in in your browser.

spoti uses OAuth with PKCE and refreshes the access token automatically. To resume setup later, open the panel and choose **Connect Spotify**.

## Manual install

From a checkout of this repository, run:

```sh
bash install.sh --spoti-only
omarchy plugin add https://github.com/mathisarends/omarchy-spotify --enable
bash install.sh --connect
```

If you build spoti yourself, use `go install github.com/mathisarends/spoti@v0.3.0`. To sign in directly with spoti, replace `YOUR_CLIENT_ID` with the ID from the dashboard.

```sh
spoti auth setup --client-id YOUR_CLIENT_ID --redirect-uri http://127.0.0.1:8888/callback
spoti auth login
```

## Choose a playback device

Open Spotify on a phone, computer or Spotify Connect speaker signed in to your account. In the panel, choose **Choose device** or press `d` to transfer playback.

To use the Omarchy computer itself as a speaker, open the device list when it is empty and activate the offered setup action. From a checkout you can also run:

```sh
bash install.sh --speaker
```

This installs [spotifyd](https://github.com/Spotifyd/spotifyd) if needed. On first setup it writes `~/.config/spotifyd/spotifyd.conf` with the computer's hostname, PulseAudio output and a bitrate of 320 kbps. Sign in with the same Spotify account. The installer starts the user service and enables it for future sessions.

Select the computer under **Choose device**. To start playback there when nothing is active, set its name as your [preferred device](configuration.md#settings).
