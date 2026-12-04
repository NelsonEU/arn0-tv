/*
 * User settings, stored on the TV (localStorage). js/config.js only provides the defaults.
 * They survive restarts and in-place updates, but not an uninstall.
 */
(function () {
    'use strict';

    var KEY = 'arn0.prefs.v1';
    var LEGACY_WALLPAPER_KEY = 'arn0.wallpaper';

    function defaults() {
        var cfg = window.LAUNCHER_CONFIG || {};
        var theme = cfg.theme || {};
        // Optional first-run seeds from config.local.js (wallpaper / music blocks).
        var wallSeed = cfg.wallpaper && typeof cfg.wallpaper === 'object' ? cfg.wallpaper : {};
        var musicSeed = cfg.music && typeof cfg.music === 'object' ? cfg.music : {};
        return {
            sound: {
                enabled: cfg.sound ? cfg.sound.enabled !== false : true,
                preset: cfg.sound && cfg.sound.preset || 'soft',
                volume: 'normal'        // 'quiet' | 'normal' | 'loud' (Style Soft is timbre, not level)
            },
            wallpaper: {
                // Fresh install: Live Bing + shuffle (no API key). Seeds from config.local override.
                mode: wallSeed.mode || 'live',   // 'off' | 'photo' | 'rotate' | 'live'
                rotateOn: false,                 // Photos: Off = hold current; On = timer / Left-Right advance
                photo: wallSeed.photo || theme.wallpaper || 'forest',
                liveProvider: wallSeed.liveProvider || 'bing',   // 'bing' | 'nasa' | 'wikimedia' | 'wallhaven' | 'unsplash' | 'immich' | 'mix'
                liveKey: '',            // current entry in the live pool (date key)
                // Multi-select Live sources (missing key uses default). Wallhaven starts off.
                mixEnabled: {
                    bing: true,
                    nasa: true,
                    wikimedia: true,
                    wallhaven: false,
                    unsplash: true,
                    immich: true
                },
                liveMultiSelect: false, // set true after one-shot chip map migration
                // Saved favorites (metadata in prefs; image bytes in IndexedDB — see Wallpaper).
                pins: [],               // up to Wallpaper.PIN_MAX × { key, file, thumb, bytes, … }
                pinned: null,           // legacy single pin; migrated into pins[] on load
                // One Live photo in use as Photo without saving to the pin shelf (URL only).
                tempPhoto: null,        // { key, title, file, thumb, … } | null
                // Shipped stills the user hid from Photo / Rotate (files stay in the app).
                hiddenBundled: [],
                // Live photos the user excluded from future rotations.
                excludedLive: [],
                interval: wallSeed.interval || '15m',        // preset key, 'open', or custom:<milliseconds>
                random: wallSeed.random != null ? !!wallSeed.random : true, // Shuffle: Mix provider order / Rotate photos
                // How many remote entries to buffer per source / in the upcoming plan.
                livePool: wallSeed.livePool || 'small', // 'small' | 'normal' | 'large' (default 8)
                // When false, Live/Use-now skip new portraits (oh > ow) when size is known.
                // An already-showing tall shot can stay; Home cover-crops it.
                allowPortrait: wallSeed.allowPortrait != null ? !!wallSeed.allowPortrait : false,
                dim: 0,                  // Home wallpaper dimming alpha: 0 | 0.12 | 0.24 | 0.36
                lastChange: 0
            },
            screensaver: {
                enabled: true,
                delay: '5m',            // see Screensaver.DELAYS
                photoEvery: '75s',      // see Screensaver.PHOTO_EVERY
                dark: '15m',            // see Screensaver.DARK_AFTER
                chromeHide: '20s',      // see Screensaver.CHROME_HIDE (caption/music/legend fade; clock stays)
                pan: true,              // Ken Burns drift / portrait zoom
                panSpeed: 'normal',     // 'slow' | 'normal' | 'fast' (amount is auto from image vs stage)
                blur: true              // letterbox blur fill (portrait contain)
            },
            // Seeded from config.js weather; Settings → Weather edits these.
            weather: {
                place: 'auto',          // 'off' | 'auto' (IP detect) | 'custom'
                latitude: null,
                longitude: null,
                label: null,            // display name when place === 'custom' / after auto detect
                timezone: null,         // IANA tz from place (Open-Meteo / geocode); clock follows when set
                unit: 'celsius'         // 'celsius' | 'fahrenheit'
            },
            // Ambient player: curated Radio and/or Subsonic (creds in Subsonic store).
            music: {
                enabled: musicSeed.enabled != null ? !!musicSeed.enabled : false,
                playing: false,
                volume: musicSeed.volume || 'med',          // Music.VOLUMES key: low | med | high
                source: musicSeed.source || 'random',       // 'radio' | 'random' | 'playlist'
                radioId: musicSeed.radioId || 'rrdeep', // Music.STATIONS id, 'custom:<id>' (Your list) or 'somafm:<id>'
                radioCustomUrl: musicSeed.radioCustomUrl || '',
                // Last ice host that played (e.g. https://ice2.somafm.com/) — tried first next time.
                radioGoodHost: musicSeed.radioGoodHost || '',
                // Chosen SomaFM channel { id, title, genre, urls } and saved favourites (see settings-music-pickers).
                somaSelected: null,
                customList: [],    // Your list: [{ id, title, url }]
                radioNav: 'all',   // Next steps through: 'all' channels | 'favourites'
                favourites: [],
                songHistory: [],   // Navidrome tracks played, oldest first (Down steps back through them)
                playlistId: musicSeed.playlistId || null,
                playlistName: musicSeed.playlistName || null,
                // Playlist playback (Navidrome). Defaults match the old always-shuffle / always-loop behaviour.
                playlistShuffle: musicSeed.playlistShuffle != null ? !!musicSeed.playlistShuffle : true,
                playlistRepeat: musicSeed.playlistRepeat != null ? !!musicSeed.playlistRepeat : true
            },
            homeHeader: {
                clock: { position: 2, visible: true },
                weather: { position: 1, visible: true },
                music: { position: 3, visible: true }
            },
            appearance: {
                clock: '24h',           // '24h' | '12h' (default 24-hour)
                showClock: true,        // Legacy visibility preference copied into homeHeader on migration
                showDate: true,
                clockSize: 'normal',    // Home clock: 'small' | 'normal' | 'large'
                clockPosition: 'center', // Legacy Home layout seed; migrated into homeHeader
                homePlate: true,        // Soft transparent plate behind the Home header and Settings gear
                locale: cfg.locale || 'en-GB',
                font: 'manrope',        // see Appearance.FONTS
                names: 'always',        // app names under tiles: 'always' | 'focused' | 'never'
                // Curated presets: scale+ring, scale only, or ring only.
                focus: 'both',          // 'both' | 'scale' | 'ring'
                tiles: 'comfortable',   // 'comfortable' | 'compact'
                homeRows: 1,            // 1 = one row; 2 = two rows (Compact tiles only)
                showSystem: false,      // Home: CPU/RAM/storage line, top-right (opt-in)
                timezone: null,         // Fixed UTC offset in whole hours (-12..14) to override
                                        // Weather's place; null = automatic
                timezoneDst: false,     // Adds 1h on top of `timezone` (fixed offsets have no DST)
                netClock: false,        // Corrects the TV's own clock against internet time
                iconBg: 'off'           // Plate behind app/console icons: 'off' | 'subtle' | 'solid'
            },
            home: null,                 // [{ id, label, brand }] once edited; null = config.js apps
            inputs: null,               // [{ hdmi, label, brand, color, method, hidden }] once edited; null = TV HDMI list
            appsVisible: true,          // Home: show the Apps row
            shelfLabelsVisible: true,   // Home: show Apps / lower-shelf headings
            shelfMode: 'consoles',      // 'consoles' | 'quick' | 'hidden'; existing installs keep Consoles
            quickRows: 1,                // legacy; rows are no longer forced, kept for old saves
            quickPicks: [],              // app / radio / playlist / background shortcut definitions
            quickAllAppsPosition: null   // Quick picks: null means after the last shortcut
        };
    }

    function merge(target, saved) {
        if (!saved) return;
        Object.keys(target).forEach(function (k) {
            if (saved[k] !== undefined) target[k] = saved[k];
        });
    }

    function load() {
        var prefs = defaults();
        if (window.Weather && Weather.seedFromConfig) Weather.seedFromConfig(prefs.weather);
        try {
            var saved = JSON.parse(localStorage.getItem(KEY));
            if (saved) {
                merge(prefs.sound, saved.sound);
                merge(prefs.wallpaper, saved.wallpaper);
                // Old Rotate mode → Photos Live provider with rotate on.
                if (prefs.wallpaper.mode === 'rotate') {
                    prefs.wallpaper.mode = 'live';
                    prefs.wallpaper.liveProvider = 'photos';
                    prefs.wallpaper.rotateOn = true;
                }
                // mixEnabled is a map; fill any keys missing from older saves (keep def for new keys).
                (function () {
                    var def = {
                        bing: true, nasa: true, wikimedia: true,
                        wallhaven: false, unsplash: true, immich: true
                    };
                    var cur = prefs.wallpaper.mixEnabled;
                    if (!cur || typeof cur !== 'object') {
                        prefs.wallpaper.mixEnabled = def;
                        return;
                    }
                    Object.keys(def).forEach(function (k) {
                        if (cur[k] === undefined) return;
                        def[k] = cur[k] !== false;
                    });
                    prefs.wallpaper.mixEnabled = def;
                })();
                merge(prefs.screensaver, saved.screensaver);
                merge(prefs.weather, saved.weather);
                merge(prefs.music, saved.music);
                merge(prefs.appearance, saved.appearance);
                // Migrate the old single clock alignment into three independently positioned slots.
                var oldOrder = prefs.appearance.clockPosition === 'left'
                    ? { clock: 1, weather: 2, music: 3 }
                    : (prefs.appearance.clockPosition === 'right'
                        ? { weather: 1, music: 2, clock: 3 }
                        : { weather: 1, clock: 2, music: 3 });
                var header = saved.homeHeader;
                if (!header || typeof header !== 'object') {
                    prefs.homeHeader = {
                        clock: { position: oldOrder.clock, visible: prefs.appearance.showClock !== false },
                        weather: { position: oldOrder.weather, visible: true },
                        music: { position: oldOrder.music, visible: true }
                    };
                } else {
                    var validHeader = true;
                    var seenPositions = {};
                    ['clock', 'weather', 'music'].forEach(function (name) {
                        var item = header[name] || {};
                        var position = Number(item.position);
                        if (position < 1 || position > 3 || Math.floor(position) !== position || seenPositions[position]) {
                            validHeader = false;
                            return;
                        }
                        seenPositions[position] = true;
                        prefs.homeHeader[name] = {
                            position: position,
                            visible: item.visible !== false
                        };
                    });
                    if (!validHeader) {
                        prefs.homeHeader = {
                            clock: { position: 2, visible: true },
                            weather: { position: 1, visible: true },
                            music: { position: 3, visible: true }
                        };
                    }
                }
                // Batch 1+2 briefly split Motion × Focus; fold into one curated focus preset.
                if (saved.appearance) {
                    var m = saved.appearance.motion;
                    var f = prefs.appearance.focus;
                    if (m === 'off' || m === 'reduced' || f === 'off') {
                        if (f === 'both' || f === 'scale' || f === 'off' || !f) prefs.appearance.focus = 'ring';
                    }
                    if (prefs.appearance.focus !== 'both' && prefs.appearance.focus !== 'scale' &&
                            prefs.appearance.focus !== 'ring') {
                        prefs.appearance.focus = 'both';
                    }
                }
                if (Array.isArray(saved.home) && saved.home.length) prefs.home = saved.home;
                if (Array.isArray(saved.inputs)) prefs.inputs = saved.inputs;
                if (typeof saved.appsVisible === 'boolean') prefs.appsVisible = saved.appsVisible;
                if (typeof saved.shelfLabelsVisible === 'boolean') {
                    prefs.shelfLabelsVisible = saved.shelfLabelsVisible;
                }
                if (saved.shelfMode === 'consoles' || saved.shelfMode === 'quick' || saved.shelfMode === 'hidden') {
                    prefs.shelfMode = saved.shelfMode;
                }
                if (saved.quickRows === 2) prefs.quickRows = 2;
                if (Array.isArray(saved.quickPicks)) {
                    prefs.quickPicks = saved.quickPicks.filter(function (item) {
                        return item && ['app', 'radio', 'radio-list', 'soma', 'playlist', 'background', 'live-provider', 'console', 'screensaver', 'samsung-home', 'tvsettings'].indexOf(item.type) >= 0;
                    }).slice(0, 23);
                }
                if (typeof saved.quickAllAppsPosition === 'number' && saved.quickAllAppsPosition >= 0) {
                    prefs.quickAllAppsPosition = Math.floor(saved.quickAllAppsPosition);
                }
            } else {
                var legacy = localStorage.getItem(LEGACY_WALLPAPER_KEY);
                if (legacy) prefs.wallpaper.photo = legacy;
            }
        } catch (e) {
            // Unreadable storage: run with defaults.
        }
        // "Midnight" used to be a photo; it is now what Off shows.
        if (prefs.wallpaper.photo === 'midnight') {
            if (prefs.wallpaper.mode === 'photo') prefs.wallpaper.mode = 'off';
            prefs.wallpaper.photo = 'forest';
        }
        // One legacy `pinned` object → pins[] (bytes are re-fetched on next pin if missing).
        if (!Array.isArray(prefs.wallpaper.pins)) prefs.wallpaper.pins = [];
        if (prefs.wallpaper.pinned && prefs.wallpaper.pinned.key) {
            var oldPin = prefs.wallpaper.pinned;
            if (!prefs.wallpaper.pins.some(function (x) { return x.key === oldPin.key; })) {
                prefs.wallpaper.pins.unshift(oldPin);
            }
            prefs.wallpaper.pinned = null;
        }
        // Cap matches Wallpaper.PIN_MAX (20). Do not trim harder here — that would
        // silently drop favorites after a limit raise.
        if (prefs.wallpaper.pins.length > 20) {
            prefs.wallpaper.pins = prefs.wallpaper.pins.slice(0, 20);
        }
        if (!Array.isArray(prefs.wallpaper.hiddenBundled)) {
            prefs.wallpaper.hiddenBundled = [];
        }
        if (!Array.isArray(prefs.wallpaper.excludedLive)) {
            prefs.wallpaper.excludedLive = [];
        } else {
            prefs.wallpaper.excludedLive = prefs.wallpaper.excludedLive.filter(function (entry) {
                return entry && (entry.key || entry.file);
            }).map(function (entry) {
                return {
                    key: entry.key ? String(entry.key) : '',
                    file: entry.file ? String(entry.file) : '',
                    title: entry.title ? String(entry.title) : '',
                    source: entry.source ? String(entry.source) : ''
                };
            }).slice(-500);
        }
        if (prefs.wallpaper.tempPhoto && !prefs.wallpaper.tempPhoto.key) {
            prefs.wallpaper.tempPhoto = null;
        }
        return prefs;
    }

    var prefs = load();

    function save() {
        try {
            localStorage.setItem(KEY, JSON.stringify(prefs));
            return true;
        } catch (e) {
            DevLog.log('Could not save settings: ' + DevLog.errorText(e));
            return false;
        }
    }

    function reset() {
        try {
            localStorage.removeItem(KEY);
            localStorage.removeItem(LEGACY_WALLPAPER_KEY);
        } catch (e) {
            // Nothing stored, nothing to clear.
        }
        if (window.LiveWallpaper) {
            LiveWallpaper.clearCache();
            if (LiveWallpaper.clearUnsplashKey) LiveWallpaper.clearUnsplashKey();
            if (LiveWallpaper.clearWallhavenSettings) LiveWallpaper.clearWallhavenSettings();
            if (LiveWallpaper.clearImmichLink) LiveWallpaper.clearImmichLink();
        }
        if (window.Wallpaper && Wallpaper.clearPins) Wallpaper.clearPins();
        if (window.Subsonic) Subsonic.clearCreds();
        if (window.Weather && Weather.clearReading) Weather.clearReading();
        prefs = defaults();
    }

    window.Prefs = {
        get: function () { return prefs; },
        save: save,
        reset: reset
    };
})();
