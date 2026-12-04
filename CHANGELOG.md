# Changelog

## Unreleased

### Home
- The Apps row and Consoles row can each hold apps and consoles; hold OK on a tile, then press ▲ → Move to the other row
- The Consoles row's + tile can add an app as well as a console
- Quick picks include a movable All apps tile, so any app can be opened without pinning a shortcut

## 0.9.6

### Home
- Console tiles now match app tile sizing: five across in the standard layout and six across in Compact mode

### Music
- Music control icons stay in place while track titles and artist names scroll
- Highlighted controls keep the marquee moving; text that already finished restarts from the beginning

## 0.9.5

### Home
- Top Home layout lets you reorder Clock, Weather, and Music and enable or disable each item; disabled items stop their related feature

### Settings
- Settings hub rows now include a short description directly beneath each choice

### Background & Screen saver
- Live photos can be excluded from Background or the screen-saver menu, then restored from Settings → Excluded Live photos using thumbnails

## 0.9.4

### Home
- Apps row can be hidden while leaving its space open; shelf headings can be hidden without shifting rows
- Quick picks can add TV Settings with its gear icon, so the shortcut can be restored even if the built-in Home tile is removed
- Duplicate Live TV app IDs appear once in the Quick pick app selector, preferring the default Home app

### Settings
- Reorganized the Settings hub into Home & Appearance, Background & Screen saver, Music & Radio, System, and Advanced sections
- Clock can be hidden on Home and the screen saver; Home clock size and position are adjustable, and the header plate can be hidden
- Wallpaper dimming adds Off / Light / Medium / Strong options without dimming menus or tiles
- Reworked the in-app Help guide to match the Settings layout and new customizations

### Music
- Music controls and track text resize as one centered group; long text scrolls only when it exceeds the available space
- Highlighting music controls preserves the current marquee position

### Fixed
- Home Apps-row and shelf-label visibility preferences now restore correctly after relaunch

## 0.9.3

### Fixed
- Music and Weather "Off" now actually hide their Home bar/widget and stop any playback-from-Home controls, instead of only changing the Settings summary text — root cause was a CSS rule-order bug (`.hidden` was defined before a later same-specificity rule that always won)
- When Music and/or Weather are off, the Clock and whichever of the two remains re-center into the freed space instead of sitting pinned to the left of an empty gap
- Settings → Appearance → Icon background now actually has an effect — it was being silently overridden by an inline style set on every tile; fixed at the source so Off/Subtle/Solid genuinely changes how opaque each tile's own color backdrop is
- Settings → Appearance → Clock → Sync with internet now actually works — it was reading a `Date` response header that browsers block on cross-origin requests unless a server explicitly exposes it (almost none do); switched to reading the time from the response body instead, with a second provider as a fallback

### Home
- Quick picks: Background → Off now shows a crossed-out picture icon with a short "Off" label instead of a plain text tile

### Settings
- New Settings → Appearance → Clock → Time zone: a dedicated list page to override the Weather place's time zone with a fixed UTC offset (UTC−12 … UTC+14) and a Daylight saving toggle, for when automatic detection doesn't match where the TV actually is
- New Settings → Appearance → Clock → Sync with internet: corrects the TV's own clock if it has drifted or is wrong, independent of time zone
- New Settings → Appearance → Icon background: Off / Subtle / Solid, makes every tile's own colored backdrop more opaque so it doesn't wash out against a bright or busy wallpaper

## 0.9.2

### Home
- Weather forecast: more spacing between days plus a thin divider between each, auto-shrinking temperature text for wide values (e.g. Fahrenheit's "104°"), and the format is now "max/min°" instead of "max° min°" to save space; fixed two bugs where the degree sign could silently vanish — one from clipping a value that was still just too wide even at the smallest size, another from failing to re-measure correctly after returning from a hidden Settings screen
- Weather forecast row reclaims its zone's side padding, giving each day a bit more room
- Clock now top-aligns with the weather block instead of being vertically centered against it (music keeps its previous centered position)
- System stats line is smaller and more muted, matching the rest of Home's secondary text instead of standing out

## 0.9.1

### Home
- New optional **System stats** line (Settings → Appearance): CPU load, memory status, and storage used, shown as a single plain-text line above the clock plate, right-aligned to it — off by default
- Storage turns yellow at 500 MB free and red at 100 MB free (absolute free space, not percentage used — a TV's system partition alone can already use most of its small flash storage, so a percentage threshold turned yellow on healthy TVs out of the box)
- Clock/weather/music/gear background plate is more transparent, letting the wallpaper read through more clearly
- Quick picks tile badges (RADIO RECORD, SOMAFM, …) use a lighter backing with a text shadow instead of a heavy solid-black box

### Settings
- Removed the standalone Settings → Advanced → System page — the same data is now shown on Home via the Appearance toggle, with a dedicated Lab probe for raw diagnostics instead
- Regrouped the Settings hub: merged the sparse "Samsung" section into "Home", split the old catch-all "Advanced" into "Preferences" (Clock, Weather, Appearance, Navigation sound) and a leaner "Advanced" (diagnostics only), and gave Help its own prominent entry instead of a lonely one-item section

### Lab
- New "System info probe: CPU / Memory / Storage" action — logs the raw tizen.systeminfo result or error for each aspect, so real-device support can be confirmed directly

## 0.9.0

### Home
- New **Quick picks** lower shelf — pin apps, consoles, radio stations, playlists, background modes, or a specific live-photo provider as compact shortcuts alongside Apps; default shelf stays Consoles
- Settings → Home → Lower shelf chooses Consoles, Quick picks, or hidden
- Settings → Home → Quick picks is a full manager: add, reorder (hold OK), and remove shortcuts without touching Home
- Settings → Home → Consoles lists every console the same way no matter which shelf is active, with the same hold-OK-to-move and a full Options menu (HDMI port, logo, color, opens behaviour, rename, remove)
- Console Quick pick shortcuts get their own Options menu (hold OK, then ▲) that stays in sync with the real console
- One-tap Quick picks for jumping straight into the screen saver or opening Samsung Home, no setup needed
- "Your list · all streams" Quick pick steps through every custom radio URL with Next; individual custom streams and SomaFM channels can be pinned too
- Distinct icon/color/badge per shortcut type; live-photo and background thumbnails self-update once a photo is cached

### Help
- New in-app **Settings → Help** guide covering Home, Quick picks, Consoles, Live backgrounds, Music & Radio, Screen saver, and Appearance & Weather

### Fixes
- Live photos Quick pick showing no thumbnail when the saved provider was "Photos" (your own pinned pool), not a network source
- Settings → Home → Quick picks and Help no longer clip top/bottom or fail to scroll on longer lists
- Radio Record / SomaFM Quick pick menus could be re-triggered while still loading, racing two requests and leaving the wrong menu on screen
- Centered Quick pick labels no longer shift left when the name is long enough to truncate

### Performance
- A Quick pick thumbnail finishing in the background now repaints only that row instead of rebuilding the whole Home screen
- Console name auto-shrink estimates the right size in one step instead of re-measuring on every pixel
- Focus changes no longer scan the whole page to clear the previous focus ring

## 0.8.1

### Screen saver
- Clock uses independent speed and position within a 24px boundary, sharing only the photo's direction; showing or hiding text does not reset its motion
- Avoid redundant clock resets and layout reads; skip clock updates behind the black screen
- Restart scrolling now-playing text when waking from black, even if the song or station is unchanged
- Separate arrow badges and emphasize hold-enabled directions and menu labels in the remote legend

## 0.8.0

### Home
- Seven-day weather forecast uses the full weather panel width with clearer spacing and larger labels
- App shelves show a Browse hint when more tiles are available; Samsung-reported HDMI device names are used when available
- Installed-app catalog refreshes automatically while the background-enabled launcher stays warm
- All apps defers native icon decoding and processing until nearby rows are focused

### Background / Live wallpapers
- Provider-specific settings appear inline only for selected providers; removed the extra More options and Queue size controls
- Timing controls use three presets plus a custom duration with selectable seconds, minutes, or hours; Never and Home-open behavior remain available
- Wallhaven supports multi-select topic presets and saved custom queries, rotating results between selected topics
- Portrait setting labels now describe the action (Skip / Allow)

### Screen saver
- Immich captions show available location, date, and camera metadata on a second line
- Portrait side fill uses one blurred underlay per photo layer instead of duplicated left/right blur surfaces
- Returning to a Live provider resumes after its last shown photo

## 0.7.6

### Home
- Two app rows on Compact (Appearance → Home rows); consoles sit lower with a modest size tweak
- Console tiles: large logo left, name + HDMI right; soft focus scale so edges do not clip
- Console rename capped at 16 characters; name font shrinks to fit one line; logo follows matching names
- Extra console marks (HDMI, Steam, Steam Deck, NVIDIA, Chromecast, Raspberry Pi, …)
- Shelf ▶ when more apps/consoles scroll, aligned with the gear; half-tiles clipped
- Clock plate more transparent; weather text matches clock strength
- Bottom legend centred like the screensaver; clearer key pills
- ▲ Settings only from gear/music; Hold OK shows Options on apps and consoles

### Consoles / Settings
- Console options as Settings-style rows (port, logo, colour, opens, rename, hide, remove)
- Wallpaper provider photos: stronger focus ring; ◀/▶ snakes through every thumb (last ↔ first); gallery no longer jumps the page

## 0.7.5

### Music
- Settings pickers use Settings-style lists (stations, playlists, favourites) instead of overlay menus
- Playlists: OK play/pause in place; short ▶ next track; hold ▶ favourite; exit keeps the last played playlist
- Favourites can include playlists; Next goes through is shared for Radio and Navidrome
- Playlist Shuffle / Repeat (global); Favourites Next no longer steals in-playlist track advance
- Source chips only switch the settings panel — playback stays until you pick Random, a playlist, a station, or Play
- Success toasts removed when starting playback (errors still toast)

### Screen saver / Home
- Idle screensaver starts from any screen (not only Home); still skips HDMI / backgrounded
- Focus wrap on Settings lists, Home apps/consoles, menus, and related screens (scroll jumps with wrap)
- Gear focus matches music play/next (invert + ring); lighter home plate under the clock

## 0.7.4

### Home
- Header uses one plate with equal clock / weather / music zones across three consoles
- Gear focus: white icon with outer ring (no scale); five apps span the same width as three consoles
- Music title/artist keep scrolling while play/next stay focused (no restart when moving between them)

### Screen saver
- Chrome stays in its corner/edge slots; caption and music lines centre under each other without drifting from the edge inset
- Top weather line wider so longer place names are less often clipped
- Quick menu Music source matches Settings (Radio lists, Navidrome Random / Playlist); picking a radio list switches off Navidrome
- Picture source: Photos is the local pool (ex–Saved photos); Rotate defaults Off; Right toggles Rotate On/Off

### Live wallpaper / Settings
- Provider label “Photos”; rotate defaults Off (On advances the local pool)

## 0.7.3

### Live wallpaper / Screen saver
- Immich: descriptions/captions come from search EXIF and are polished while the photo is still queued (not after it appears)
- Long captions from every Live provider scroll (marquee) instead of being cut with an ellipsis
- Screensaver caption/music slots sized so scrolling text stays clear of the clock, weather and shortcuts
- Screensaver peeks only the picture description on each change (and Immich polish); clock/music/chrome stay hidden
- Portrait drift: visible mild zoom (~1.22–1.55, short of full-bleed) on a slower leg (~1.6× landscape)
- Home portraits use cover crop (no side blur) so leaving the screensaver keeps the same picture

## 0.7.2

### Screen saver
- Left/Right move photos; Up/Down change radio station; OK pauses picture and music
- Hold OK opens a quick menu; hold Right opens picture sources; hold Up opens music sources
- Quick menu: Picture source, Keep this picture, Music source, Favorite station (closes after 20 s idle)
- Layout: top-right shortcuts, top-left music, top weather line, shorter caption; colour keys removed
- Landscape drift overscan eased (~1.17× → ~1.10×) so pan crops less and stays sharper
- Drift no longer animates scale (portrait uses a fixed mild crop + pan); fewer scan-line artifacts on TV

### Live wallpaper / Home
- Saved photos: Live provider using kept pictures and bundled stills; Rotate on/off under Saved photos
- Background → Portrait photos (Yes/No, default No): when Off, Home / Live / Rotate / Use now skip portraits; under-1280×720 still rejected
- Settings: Saved photos shows read-only thumbnails; source chips on one row

### Music
- Radio: Radio Record, SomaFM, Your list and Favourites lists; Next/Previous stay in the chosen list
- Navidrome previous track; resume the last station on start
- Settings radio list choice is shared with the screensaver

### Settings
- Flat Settings hub with section headers (Home screen, Atmosphere, Samsung, Advanced); OK / ▶ opens, ◀ goes back
- Hub rows show the current value (Background mode, Music, Weather, counts, …)
- Detail pages: clearer panels and focus, Left-at-edge goes back, scroll clearance above the hints bar
- Background Live: Shuffle and Queue size tucked under More options; shorter helper text
- Clear saved pins / Reset / Remove save: Cancel-first confirms with a two-line prompt
- Apps on Home and Consoles match the same row styling
- Appearance → Focus (Both / Scale / Ring) is Home-only; Settings / chips / pop-up menus use a fixed simple highlight

### Tooling
- Desktop preview stamps a fresh `?v=` on css/js every HTML load so Refresh always picks up edits

## 0.7.1

### Live wallpaper
- Wallhaven: changing category no longer shows photos from the previous category
- Unsplash: photos come in order from the collection (or popular photos), not one per calendar day; the place is kept across restarts
- Unsplash: a collection shorter than the place it is at starts again from its first page (previously it showed nothing)
- Unsplash: each page's photo count and any error are written to the Lab log
- Immich: the album position (page and place in it) is kept across restarts, so photos are not shown again from the start of a page
- Live wallpaper: every queued photo is kept across restarts, not only part of the queue

## 0.7.0

### Music
- Music settings on one page: On/Off, then Navidrome or Radio, with that source's settings shown below
- Navidrome fields show only whether each is set (no server or user preview)
- Radio stations are SomaFM, Radio Record and Your list
- SomaFM channels come from SomaFM's channel feed, browsed by genre, then channel (cached for a day, built-in fallback)
- Radio Record stations come from Radio Record's station list, browsed by genre, then station (cached for a day, built-in six used only while no list is cached)
- Your list: add a stream by its https address; it is named from the address; Left removes it
- Favourites from any station, SomaFM channel or Your list entry; shown as "Favourites (n)" on the Radio page
- Next goes through: All channels (Radio Record, SomaFM, then Your list), Favourites, or Your list
- Menus: moving onto an entry plays it; OK plays or pauses it and keeps the list open; each row shows ☆ or ★; Right toggles a favourite; Left removes the entry from the list you are in; a tick marks the station only while it plays
- Back from a channel list returns to its genre list
- Next skips stations that do not play ("Not possible to play <name>"), one pass at most; a chosen station that fails stops with the same message
- A stream that has not started after 5 seconds counts as failed
- Radio failover tries each stream mirror in turn; a mirror no longer cancels the next one
- The bar shows "Not possible to play <name>" after a failure; a long title no longer restarts its scroll on every redraw

### Home
- Home no longer falls back to the small preview image (Wallhaven's is 300px) when a full-size photo fails to load
- Portrait photos show whole, with a blurred copy filling the sides (follows the Blur fill setting)

### Screen saver
- Exit freezes mid-pan and syncs the key onto Home; the same photo resumes drift from that pose
- When a photo will not load, the next photo is shown instead of a black screen (after five failures in a row it stops)

### Live wallpaper
- Photos that will not load are remembered for the session and not queued or shown again, for every provider
- Wallhaven: concurrent fills share one search request; after a failed detail request, detail requests pause for ten minutes
- Immich display prefers fullsize→preview (not multi-MP /original) so Home and the screensaver stay responsive on TV

### Lab
- Radio checks: Radio Record and SomaFM lists, the Next list, Your list, favourites
- Navidrome checks: show server (no password), test connection
- Photo checks: list addresses that will not load, forget them and try again

### Code structure
- Radio decisions (Next order, skip budget, what a failed stream does next) in radio-plan.js
- Radio Record and SomaFM feeds in their own modules (radiorecord.js, somafm.js)
- Settings split into one file per page (`src/js/settings-*.js`) with shared helpers in `settings-core.js`
- Live wallpaper split into focused modules; shared helpers `http.js`, `photo-util.js`, `live-core.js`, `live-parsers.js`, `pan-math.js`
- Lab probes are excluded from release builds

### Tooling
- ESLint flat config, `npm run lint` and `npm run check`; CI runs lint and tests
- Tests for radio decisions, SomaFM and Radio Record feeds, Your list and favourites preferences, Navidrome, photo providers and the photo fallback order, live parsers, HTTP helpers and pan maths
- `.nvmrc`, `.editorconfig`, `engines.node >= 20`; `package.json` and `config.xml` versions match

### Fixes
- Consoles page could reference undefined logo and launch-method lists

## 0.6.20

### Music
- Radio stall watchdog: if playback should be on but audio pauses or stops advancing, soft-restart → mirrors → next station; retry after all stations fail
- Kick recovery when waking from screensaver dark

### UI
- Toasts are text-only (no panel background)
- After Use now / Save from Live, mode chip shows Photo (Live picker stays open)
- Screen saver settings: keep block titles visible when focusing On/Off chips; legend wraps

### Live wallpaper
- Remote photos target 1920×1080 (Bing HD; Unsplash w/h fit=max; Wallhaven exact 1920×1080); Unsplash skips portraits
- Wallhaven provider (SFW, category chips; Mix defaults off); selecting it applies Home wallpaper like other sources
- Wallhaven captions: tags + uploader (no resolution); detail polish fills search rows
- Wallhaven category flags forced as 3-char strings + client filter (General no longer admits Anime)
- Mix no longer warms every source to the full Queue size in parallel (shallow ahead/plan; warm next 1–2 only)

## 0.6.19

### Screen saver
- Caption / clock / music / legend fade after idle; next key only shows them again
- Hide text after: 10 s / 20 s / 30 s / 1 min / Never (Settings; default 20 s)
- Go dark options include 5 / 10 / 15 min; default 15 min (was 1 hour)
- Wake from dark restarts the go-dark timer (was blacking out again on the next tick)

### Live wallpaper
- Stop Bing/NASA recycle spin when the upcoming plan already holds the tiny unique pool
- Bing HP archive: one network fetch per calendar day (cached); queue fills reuse that window
- Solo Bing: queue 8 stays selectable; 20/40 visible but locked
- Fix Immich caption polish (was calling /assets with `immich:`-prefixed key, so place/title never enriched)

### Develop
- `npm run build:local` injects Lab → PC `devLogUrl`; `npm run build` (release/CI) keeps it off
- Lab action list and log panel scroll; Right focuses the log
- Reset all settings also clears the weather reading cache

## 0.6.18

### Music
- Curated online Radio (no server): SomaFM + Radio Record house/dance/hip-hop/DnB and more
- Station picker menu; custom HTTPS stream URL; Next switches station
- Dead stream auto-fix (ice mirrors / aac, then next station); remember last good host
- Home bar and screensaver work with Radio alone (same pause/resume as Navidrome)

### Live wallpaper / performance
- Faster photo changes: debounce Live cache writes, skip extra EXIF decode for Bing/NASA/etc., defer plan fill and preload

### Screen saver
- While blacked out: any key (including Back) wakes the picture first; Back again exits
- Freeze photo drift under the black layer to reduce music glitches

## 0.6.17

### Live wallpaper / Mix
- Mix Mode Off = one source (radio); On = multi-select roster for Mix
- NASA APOD restored to science.nasa.gov image-article + media (working TV path)
- Seen-ring recycle so tiny Bing/NASA pools do not lock empty on a new install
- Leaner cold start: defer Live warm, pin hydrate, and weather fetch until after first paint
- Mix boots one ahead per source, sequential warm, then grows the queue

### Screen saver
- Caption and music marquees scroll at most 3 times (no minute replay)
- Weather temperature centered in the clock corner block

## 0.6.16

### Live wallpaper / Mix
- Multi-select Live sources in Settings; one chip alone or several as Mix
- Screen saver ↑↓ focuses a source without rewriting Settings chips
- Mix Shuffle permutes provider order, then plays round-robin (photos stay in fetch order)
- Solo Immich/Bing no longer absorb Mix leftovers (strict source tags + cache scrub)
- NASA APOD via apod-basic / assets.science.nasa.gov; leaner queues and soft Settings refresh

### Screen saver
- ↑↓ Live source, → next photo, ← next track, OK play/pause; on-screen legend
- Side blur pillars for portraits; softer fill; fixed clock/weather corner
- Caption/music marquee advances in place (no paging scroll)

### Photo shelf
- Save up to 20 Live pins; show count and on-device size
- Use now (temporary) or Save permanently from the Live picker
- Remove individual pins; hide unwanted shipped stills (Atmosphere → Restore)
- Clear pins refreshes the size label immediately

### Music / CI
- Start playback sooner; preload next track in the background
- Unit tests for Live multi-select / Mix behavior in CI

## 0.6.15

### Atmosphere / Live wallpaper
- Persist per-source ahead queues, plan, history, and seen keys (metadata only — not image bytes)
- Refill queues from the server; do not drop a slot without a replacement
- Mix picks across sources; Shuffle randomizes within the list
- Preload the next few wallpapers; provider switches keep picker thumbs warm
- Bing archive no longer spam-refetches when the pool is exhausted

### Saved pins
- Save up to 5 Live photos locally (image bytes in IndexedDB)
- Saving applies the photo on Home while the Live picker stays open for more saves
- Clear saved pins from Settings → Atmosphere
- Photo mode lists saved pins plus bundled wallpapers

### Settings / Home
- Settings hub: Home screen, Atmosphere, Samsung, Advanced
- TV Settings tile opens Samsung’s settings via ApplicationControl
- Busy spinner for slow launches and saves
- Fix left-column thumb clipping; drop the redundant Wallpaper heading

## 0.6.14

### Weather
- Auto-detect approximate location (IP geolocation) when enabling weather
- Search any city via Open-Meteo geocoding
- Remove the fixed preset city list from Settings

### Music
- Choose a Navidrome / Subsonic playlist as the playback source (or keep random)
- Fix password entry on Samsung IME (password field no longer saves empty)
- Compact Music settings: on/off, server, source, then icon transport / volume controls

### UI
- Long pop-up menus (playlists, search results) show 10 rows and scroll with Up / Down
