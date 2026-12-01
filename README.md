# Arn0+

A quieter home screen for Samsung Tizen TVs: clock, your apps, your consoles — plus live photos,
weather, curated radio, and optional Navidrome music.

Fork of [NelsonEU/arn0-tv](https://github.com/NelsonEU/arn0-tv). On the TV the label is **Arn0+**;
the app id stays `Arn0Lnchr0.Launcher` so Home / Vetro setup matches upstream.

![Home](docs/preview.png)

| Settings | Live backgrounds | Screen saver |
| --- | --- | --- |
| ![Settings](docs/preview-settings.png) | ![Live backgrounds](docs/preview-live.png) | ![Screen saver](docs/preview-screensaver.png) |

**Use at your own risk.** Making this the TV Home button changes undocumented settings. See
[docs/setup-tv.md](docs/setup-tv.md).

## Install on a TV

### Apps2Samsung catalog (recommended)

1. Install [Apps2Samsung](https://apps2samsung.com/) on your phone or computer
   ([GitHub](https://github.com/Apps2Samsung/Apps2Samsung))
2. Put the TV in **Developer Mode** and connect on the same network
3. In Apps2Samsung, open the catalog and install **Arn0+**
   (also listed in the [community packages](https://github.com/Apps2Samsung/tizen-community-packages) bundle)

Open **Arn0+** from the Samsung app list. No manual `.wgt` download needed for normal installs.

Optional: use [Vetro](https://github.com/andrearicci93/vetro) so the Home button opens this launcher.
Full Home / recovery notes: [docs/setup-tv.md](docs/setup-tv.md).

### Manual `.wgt` (updates / offline)

1. Download the latest **[release `.wgt`](https://github.com/dx616b/arn0-tv/releases/latest)**
2. Apps2Samsung → **Custom WGT** (signs on install)

## Features

- **Home** — clock, apps, and a lower shelf for HDMI consoles or customizable Quick picks; normal remote
- **Live backgrounds** — Bing, NASA APOD, Wikimedia, Wallhaven (SFW), Unsplash, Immich shared album, or **Mix**
  (Mix Mode Off = one source; On = multi-select roster)
- **Photo shelf** — pin Live stills, temporary “Use now”, hide bundled wallpapers
- **Weather** — current + week (Open-Meteo); auto-detect or search a city
- **Music** — curated online **Radio** (no server), or Navidrome / Subsonic (random / playlist)
- **Screen saver** — pan / portrait zoom, captions, weather, music; remote legend for source / photo / track

## Configure on the TV

Almost everything is in **Settings** (gear on Home):

| Area | What to set |
| --- | --- |
| **Atmosphere → Background** | Off / Photo / Rotate / Live; wallpaper dimming; Mix Mode; sources; Wallhaven category; Unsplash key; Immich share link |
| **Weather** | Place (auto / search) and °C / °F |
| **Music** | Radio station or Subsonic server; play / next / volume |
| **Screen saver** | Delay, photo interval, go-dark |
| **Home** | Show / hide the Apps row and shelf labels; choose Consoles, Quick picks, or hide the lower shelf |
| **Appearance** | Show / hide the clock (Home and screen saver), Home clock size / position, clock style, date, font, app name labels, and the Home header plate |
| **Appearance → Icon background** | Off / Subtle / Solid — makes every tile's own colored backdrop more opaque, so it doesn't wash out on a bright or busy wallpaper (off by default) |
| **Appearance → Clock → Time zone** | A list page (Daylight saving toggle, Automatic, UTC−12 … UTC+14) to override the Weather place's detected time zone, in case auto-detection doesn't fit |
| **Appearance → Clock → Sync with internet** | Corrects the TV's own clock against an internet time source (off by default) — fixes *when* the clock thinks it is; the zone/offset above still decides how it's shown |
| **Appearance → System stats** | Live CPU load, memory pressure, and storage used, as a single plain text line in the top-right corner of Home (off by default) |

When **Quick picks** is selected, use **Add shortcut** to pin an app, a configured console (HDMI input), built-in or custom radio stream, your whole custom stream list (Next steps through it), SomaFM station, Navidrome playlist, local-photo action, live-photo provider, a direct shortcut to the screen saver, or a shortcut to Samsung Home. Shortcuts scroll horizontally, same as Apps and Consoles, with up to 23 saved. Hold **OK** on a shortcut to move it; while moving, press **▼** to remove it, or **▲** for its Options menu if it's a console.

**Settings → Home → Consoles** manages every console the same way no matter which shelf is active: add one, tap OK on one for its full Options (HDMI port, logo, color, opens behaviour, rename, remove), or hold OK to reorder.

A short in-app guide lives at **Settings → Help → How Arn0+ works**, covering Home, Quick picks,
Consoles, Live backgrounds, Music & Radio, Screen saver, and Appearance & Weather.

Optional build-time seed: copy `src/js/config.local.example.js` → `src/js/config.local.js`
(not committed). Most users can ignore this and use Settings on the TV.

## Develop

Needs Node.js 20+.

```sh
git clone https://github.com/dx616b/arn0-tv.git
cd arn0-tv
npm run preview        # http://localhost:8080
npm run build          # release .wgt (no local config / no devLogUrl)
npm run build:local    # sideload .wgt with config.local.js + Lab → PC logs
npm run devlog         # receive those logs on this machine (:8099)
npm install            # once: dev tools (ESLint)
npm run check          # lint + unit tests (same as CI)
```

`build:local` sets `devLogUrl` to the Windows LAN IP when built from WSL. Run
`npm run devlog` on **Windows** (firewall allow Node on :8099). Override with
`DEV_LOG_HOST` if needed. Arrow keys + Enter; Esc = Back.

Every push to `main` rebuilds a rolling prerelease; tag `v*` publishes a versioned `.wgt`.

## Thanks

- [NelsonEU](https://github.com/NelsonEU) — original Arn0 launcher
- [PatrickSt1991](https://github.com/PatrickSt1991) / [Apps2Samsung](https://apps2samsung.com/) — install & catalog
- [andrearicci93](https://github.com/andrearicci93) / [Vetro](https://github.com/andrearicci93/vetro) — Home remapping
- [SomaFM](https://somafm.com/) — listener radio streams (credited in-app)

MIT — see [LICENSE](LICENSE). Not affiliated with Samsung, Immich, Navidrome, SomaFM, Apps2Samsung, or Vetro.
