/* Home, All apps and Lab screens; app list loading, launching and HDMI inputs. */
(function () {
    'use strict';

    var CACHE_KEY = 'arn0.apps.v1';
    var REFRESH_AFTER_MS = 5 * 60 * 1000;
    var GRID_COLS = 5;
    var QUICK_MAX = 23;
    var QUICK_ALL_APPS_TYPE = 'all-apps';

    var cfg = window.LAUNCHER_CONFIG;
    var log = DevLog.log;
    var $ = UI.$;
    var el = UI.el;
    var KEY = UI.KEY;

    var state = {
        apps: [],              // launchable apps from the TV (or the cache)
        appsSig: null,
        lastFetch: 0,
        loadingApps: false,
        pendingApps: null,
        showEverything: false, // All apps: bypass the consumer filter
        tvMode: false,         // HDMI shown inside the launcher
        hdmi: {},              // last known { port: connected }
        discoveredInputs: null // TV HDMI ports when prefs.inputs is still null
    };

    // Per-provider "warming" flag so quickPickTile does not fire a fetch every render.
    var quickProviderWarming = {};

    // Guards the Quick picks "fetch then open a menu" steps (Radio genres, Navidrome
    // playlists) against being triggered twice — the source menu stays interactive while
    // its own refresh() is in flight, so a second press before anything visibly changes used
    // to fire a second overlapping request; whichever one resolved last would then pop its
    // menu open on top of wherever the user had already navigated to, which could leave Back
    // pointing at the wrong place.
    var quickMenuBusy = false;
    function quickAsyncStep(promise, onDone) {
        if (quickMenuBusy) return;
        quickMenuBusy = true;
        UI.busy(promise).then(function (value) {
            quickMenuBusy = false;
            onDone(value, false);
        }, function () {
            quickMenuBusy = false;
            onDone(null, true);
        });
    }

    // Hold OK on an app / console / quick pick to rearrange on Home (no Settings).
    var HOLD_MS = 600;
    var holdTimer = null;
    var holdEl = null;
    var holdFired = false;
    var holdDone = false;
    var rearrange = {
        active: false,
        kind: null,   // 'app' | 'input' | 'quick'
        index: -1,    // apps / quick: row index; inputs: index in full list (incl. hidden)
        items: null,  // working copy until OK / Back
        armed: false  // false until the hold-OK key is released
    };

    // ---------- Tiles

    // Pre-coloured by scripts/build-marks.mjs.
    // opts.pad: apply brands.js inset (app tiles). Console marks are sized in CSS (left column).
    function markEl(brand, opts) {
        var m = new Image();
        m.className = 'mark';
        m.src = 'img/tiles/' + brand.key + '.svg';
        if (brand.pad && opts && opts.pad) {
            m.style.top = brand.pad[0] + '%';
            m.style.height = (100 - 2 * brand.pad[0]) + '%';
            m.style.left = brand.pad[1] + '%';
            m.style.width = (100 - 2 * brand.pad[1]) + '%';
        }
        return m;
    }

    function initials(label) {
        var words = label.replace(/[^\w\s+]/g, ' ').trim().split(/\s+/);
        return (words[0] ? words[0][0] : '?') + (words[1] ? words[1][0] : '');
    }

    function hue(text) {
        var h = 0;
        for (var i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
        return h;
    }

    // Brand fills as glass: keep hue, let the wallpaper show through.
    function hexToRgba(hex, alpha) {
        var h = String(hex).replace('#', '');
        if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
        if (h.length !== 6) return 'rgba(255,255,255,' + alpha + ')';
        var n = parseInt(h, 16);
        return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
    }

    // Settings → Appearance → Icon background: every tile's own colored backdrop (brand color,
    // or a generated hue when an app has none) is a translucent "glass" panel by default, which
    // can let a bright/busy wallpaper wash it out. This boosts that same panel's opacity instead
    // of layering a second, separate background behind it — a second layer would have no effect,
    // since the tile's background is always set as an inline style (below) which wins over any
    // CSS rule regardless of specificity.
    function iconBgBoost() {
        var v = Prefs.get().appearance.iconBg;
        return v === 'solid' ? 0.4 : (v === 'subtle' ? 0.2 : 0);
    }

    function glassBg(bg, alpha) {
        alpha = alpha == null ? 0.46 : alpha;
        alpha = Math.min(0.95, alpha + iconBgBoost());
        if (!bg) return 'rgba(255,255,255,0.12)';
        return String(bg)
            .replace(/#([0-9a-fA-F]{3,6})\b/g, function (_, h) { return hexToRgba(h, alpha); })
            .replace(/hsl\(([^)]+)\)/g, function (_, body) { return 'hsla(' + body + ',' + alpha + ')'; });
    }

    // Shared "no background" glyph for the Background → Off Quick pick (Home tile and the
    // Add-shortcut menu's mini preview) — a crossed-out picture frame reads as "no wallpaper
    // image", which is what Off actually means here (not the TV/screen itself turning off).
    var BG_OFF_ICON = '<svg class="quick-off-icon" viewBox="0 0 24 24" fill="none">' +
        '<rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" stroke-width="1.8"/>' +
        '<circle cx="8.5" cy="9.5" r="1.4" fill="currentColor"/>' +
        '<path d="M4 16l4.5-5 3.5 4 2.5-2.8 3.8 4.6" stroke="currentColor" stroke-width="1.8" ' +
            'stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M2.5 2.5l19 19" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
        '</svg>';


    var ICON_PX = 192;

    /*
     * Many Tizen icons ship with empty transparent margins. Crop to opaque pixels so the
     * artwork fills the tile without a per-app pad. Box icons (a solid rectangle with partly
     * transparent edges) have their background cleared, so the tile shows through.
     */
    // Clears the background colour of a box icon, starting from the edges so the logo stays.
    function clearBackground(canvas, bgR, bgG, bgB) {
        var w = canvas.width;
        var h = canvas.height;
        var out = document.createElement('canvas');
        out.width = w;
        out.height = h;
        var octx = out.getContext('2d');
        octx.drawImage(canvas, 0, 0);
        var clearData = octx.getImageData(0, 0, w, h);
        var cd = clearData.data;
        var visited = new Uint8Array(w * h);
        var stack = [];
        var seed = function (q) {
            if (!visited[q] && cd[q * 4 + 3] > 0) {
                visited[q] = 1;
                stack.push(q);
            }
        };
        var bx;
        var by;
        for (bx = 0; bx < w; bx++) {
            seed(bx);
            seed((h - 1) * w + bx);
        }
        for (by = 0; by < h; by++) {
            seed(by * w);
            seed(by * w + w - 1);
        }
        while (stack.length) {
            var q = stack.pop();
            var o = q * 4;
            if (Math.abs(cd[o] - bgR) >= 60 || Math.abs(cd[o + 1] - bgG) >= 60 || Math.abs(cd[o + 2] - bgB) >= 60) continue;
            cd[o + 3] = 0;
            var qx = q % w;
            if (qx > 0) seed(q - 1);
            if (qx < w - 1) seed(q + 1);
            if (q >= w) seed(q - w);
            if (q < w * (h - 1)) seed(q + w);
        }
        octx.putImageData(clearData, 0, 0);
        try {
            return out.toDataURL('image/png');
        } catch (e) {
            return null;
        }
    }

    function trimIconPadding(img, done) {
        var sw = img.naturalWidth;
        var sh = img.naturalHeight;
        if (!sw || !sh) { done(null); return; }
        // Tiles are small, so work on a copy at most ICON_PX wide: much cheaper to process.
        var scale = Math.min(1, ICON_PX / Math.max(sw, sh));
        var w = Math.max(1, Math.round(sw * scale));
        var h = Math.max(1, Math.round(sh * scale));
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext('2d');
        if (!ctx) { done(null); return; }
        try {
            ctx.drawImage(img, 0, 0, w, h);
            var data = ctx.getImageData(0, 0, w, h).data;
        } catch (e) {
            done(null);
            return;
        }
        var minX = w;
        var minY = h;
        var maxX = -1;
        var maxY = -1;
        var i;
        for (i = 3; i < data.length; i += 4) {
            if (data[i] < 12) continue;
            var p = (i - 3) / 4;
            var x = p % w;
            var y = (p - x) / w;
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
        }
        if (maxX < 0) { done(null); return; }
        // Box icon: all four corners are partly visible.
        var isBox = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].every(function (c) {
            return data[(c[1] * w + c[0]) * 4 + 3] >= 40;
        });
        // Solid area bounds, and the artwork's background colour sampled just inside its edges.
        var sx0 = w;
        var sy0 = h;
        var sx1 = -1;
        var sy1 = -1;
        for (i = 3; i < data.length; i += 4) {
            if (data[i] < 200) continue;
            var q = (i - 3) / 4;
            var qx = q % w;
            var qy = (q - qx) / w;
            if (qx < sx0) sx0 = qx;
            if (qy < sy0) sy0 = qy;
            if (qx > sx1) sx1 = qx;
            if (qy > sy1) sy1 = qy;
        }
        var sum = [0, 0, 0];
        var n = 0;
        if (sx1 >= 0) {
            var bw = sx1 - sx0 + 1;
            var bh = sy1 - sy0 + 1;
            for (i = 3; i < data.length; i += 4) {
                if (data[i] < 200) continue;
                var p2 = (i - 3) / 4;
                var px2 = p2 % w;
                var py2 = (p2 - px2) / w;
                var edge = px2 < sx0 + bw * 0.08 || px2 > sx1 - bw * 0.08 ||
                    py2 < sy0 + bh * 0.08 || py2 > sy1 - bh * 0.08;
                if (!edge) continue;
                sum[0] += data[i - 3];
                sum[1] += data[i - 2];
                sum[2] += data[i - 1];
                n++;
            }
        }
        if (isBox && n) {
            done(clearBackground(canvas, sum[0] / n, sum[1] / n, sum[2] / n));
            return;
        }
        var margin = Math.max(1, Math.round(Math.max(w, h) * 0.02));
        minX = Math.max(0, minX - margin);
        minY = Math.max(0, minY - margin);
        maxX = Math.min(w - 1, maxX + margin);
        maxY = Math.min(h - 1, maxY + margin);
        var cw = maxX - minX + 1;
        var ch = maxY - minY + 1;
        if (cw / w > 0.9 && ch / h > 0.9) { done(null); return; }
        var out = document.createElement('canvas');
        out.width = cw;
        out.height = ch;
        out.getContext('2d').drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch);
        try {
            done(out.toDataURL('image/png'));
        } catch (e2) {
            done(null);
        }
    }

    // Processed icons are kept for the session, so each one is only drawn to a canvas once.
    var iconCache = {};

    // Installed apps report a native path; it may or may not be readable from a web app.
    // pad: optional [vertical, horizontal] inset % override after auto-trim.
    function tryIcon(tile, mono, path, pad) {
        var img = new Image();
        img.className = 'icon';
        if (iconCache[path]) img._ready = true;
        if (pad) {
            img.style.top = pad[0] + '%';
            img.style.height = (100 - 2 * pad[0]) + '%';
            img.style.left = pad[1] + '%';
            img.style.width = (100 - 2 * pad[1]) + '%';
        }
        img.onload = function () {
            if (img._ready) {
                mono.style.display = 'none';
                if (!img.parentNode) tile.appendChild(img);
                return;
            }
            trimIconPadding(img, function (url) {
                img._ready = true;
                iconCache[path] = url || img.src;
                if (url) img.src = url;
                else {
                    mono.style.display = 'none';
                    tile.appendChild(img);
                }
            });
        };
        img.src = iconCache[path] || (path.charAt(0) === '/' ? 'file://' + path : path);
    }

    function tileFace(item, deferIcon) {
        var tile = el('div', 'tile');
        if (item.brand) {
            tile.style.background = glassBg(item.brand.bg);
            if (item.brand.text) {
                var word = el('div', 'wordmark', item.brand.text);
                word.style.color = item.brand.fg;
                tile.appendChild(word);
            } else {
                tile.appendChild(markEl(item.brand, { pad: true }));
            }
        } else {
            tile.style.background = glassBg('hsl(' + hue(item.label) + ',32%,28%)');
            var mono = el('div', 'mono', initials(item.label).toUpperCase());
            tile.appendChild(mono);
            if (item.iconPath) {
                if (deferIcon) {
                    tile._loadIcon = function () { tryIcon(tile, mono, item.iconPath, item.iconPad); };
                } else {
                    tryIcon(tile, mono, item.iconPath, item.iconPad);
                }
            }
        }
        return tile;
    }

    function appTile(item, deferIcon) {
        var wrap = el('div', 'app');
        var face = tileFace(item, deferIcon);
        wrap.appendChild(face);
        if (face._loadIcon) {
            wrap._loadIcon = face._loadIcon;
            face._loadIcon = null;
        }
        wrap.appendChild(el('div', 'label', item.label));
        wrap._item = item;
        return wrap;
    }

    function liveProviderShortName(key) {
        return {
            bing: 'Bing', nasa: 'NASA', wikimedia: 'Wiki', wallhaven: 'Wallhaven',
            unsplash: 'Unsplash', immich: 'Immich', photos: 'Photos', mix: 'Mix'
        }[key] || String(key || 'Live');
    }

    function quickPickLabel(item) {
        if (item.type === 'background') {
            return { photo: 'Photo', live: 'Live', off: 'Off' }[item.mode] || item.label || 'Background';
        }
        if (item.type === 'live-provider') return liveProviderShortName(item.provider);
        if (item.type === 'console') return item.label || ('HDMI ' + item.hdmi);
        if (item.type === 'screensaver') return 'Screen Saver';
        if (item.type === 'samsung-home') return 'Samsung';
        if (item.type === 'tvsettings') return 'TV Settings';
        return item.label || 'Shortcut';
    }

    // Fuller description used in the Settings management list (the Home tile label is one word).
    function quickPickFullLabel(item) {
        if (item.type === 'app') return 'App · ' + (item.label || 'App');
        if (item.type === 'radio') {
            return (isCustomRadio(item) ? 'Your list · ' : 'Radio Record · ') + (item.label || 'Station');
        }
        if (item.type === 'radio-list') return 'Your list · all streams';
        if (item.type === 'soma') return 'SomaFM · ' + (item.label || 'Station');
        if (item.type === 'playlist') return 'Playlist · ' + (item.label || 'Playlist');
        if (item.type === 'live-provider') return 'Live photos · ' + liveProviderShortName(item.provider);
        if (item.type === 'console') return 'Console · ' + (item.label || 'HDMI ' + item.hdmi);
        if (item.type === 'background') {
            return 'Background · ' + ({ photo: 'Photo', live: 'Live', off: 'Off' }[item.mode] || item.label || '');
        }
        if (item.type === 'screensaver') return 'Screen Saver';
        if (item.type === 'samsung-home') return 'Samsung Home';
        if (item.type === 'tvsettings') return 'TV Settings';
        return item.label || 'Shortcut';
    }

    function quickPickBadge(item) {
        if (item.type === 'app') return 'APP';
        if (item.type === 'radio') return isCustomRadio(item) ? 'URL' : 'RADIO RECORD';
        if (item.type === 'radio-list') return 'LIST';
        if (item.type === 'soma') return 'SOMAFM';
        if (item.type === 'playlist') return 'MUSIC';
        if (item.type === 'live-provider') return 'LIVE';
        if (item.type === 'console') return 'HDMI ' + item.hdmi;
        if (item.type === 'background') {
            // Off shows only the crossed-out screen icon — no corner tag needed either.
            if (item.mode === 'off') return '';
            return { photo: 'LOCAL', live: 'LIVE' }[item.mode] || 'BG';
        }
        if (item.type === 'screensaver') return '';
        if (item.type === 'samsung-home') return '';
        if (item.type === 'tvsettings') return '';
        return 'SHORTCUT';
    }

    function isCustomRadio(item) {
        return item.type === 'radio' && String(item.id || '').indexOf('custom:') === 0;
    }

    function quickPickColor(item) {
        if (item.type === 'radio') return isCustomRadio(item) ? '#2d6f73' : '#3d4f87';
        if (item.type === 'radio-list') return '#1f6e52';
        if (item.type === 'soma') return '#7a3d8f';
        if (item.type === 'playlist') return '#80532d';
        if (item.type === 'live-provider') return '#28667c';
        if (item.type === 'background') {
            return { photo: '#326956', live: '#2c6077', off: '#454951' }[item.mode] || '#454951';
        }
        if (item.type === 'screensaver') return '#463a7a';
        if (item.type === 'samsung-home') return '#1f4e8c';
        if (item.type === 'tvsettings') return '#334155';
        return 'hsl(' + hue(item.label || item.type) + ',32%,28%)';
    }

    function warmQuickProviderPreview(key) {
        if (!key || quickProviderWarming[key]) return;
        if (!window.LiveWallpaper || !LiveWallpaper.warmProviderPreview) return;
        quickProviderWarming[key] = true;
        LiveWallpaper.warmProviderPreview(key).then(function (preview) {
            quickProviderWarming[key] = false;
            // A thumbnail landing only needs to repaint the Quick picks row, not the whole
            // Home screen (apps row, console artwork, etc.) — avoids rebuilding dozens of
            // unrelated tiles for a single cached photo.
            if (preview && shelfMode() === 'quick' && UI.isVisible('home')) renderQuickRow();
        }, function () { quickProviderWarming[key] = false; });
    }

    function quickPickTile(item, index) {
        var wrap = el('div', 'quick-item');
        var face;
        if (item.type === 'app') {
            var app = state.apps.find(function (a) { return a.id === item.id; });
            var appItem = {
                kind: 'app',
                id: item.id,
                label: item.label || (app && app.name) || 'App',
                brand: app ? findBrand(app) : findBrand(item.brand || ''),
                iconPath: app && app.iconPath || ''
            };
            face = tileFace(appItem);
        } else if (item.type === 'console') {
            var brand = findBrand(item.brand || '') || { bg: '#2a2f3a', fg: '#fff', mark: null };
            face = el('div', 'tile quick-tile quick-tile-console');
            face.style.background = glassBg(consoleTileBg(item, brand.bg), 0.62);
            if (brand.mark) face.appendChild(markEl(brand, { pad: true }));
            else if (brand.text) {
                var consoleWord = el('div', 'wordmark', brand.text);
                consoleWord.style.color = brand.fg || '#fff';
                face.appendChild(consoleWord);
            }
        } else if (item.type === 'tvsettings') {
            var settingsBrand = findBrand('tvsettings');
            face = el('div', 'tile quick-tile quick-tile-tvsettings');
            face.style.background = glassBg(settingsBrand.bg, 0.62);
            face.appendChild(markEl(settingsBrand, { pad: true }));
        } else {
            face = el('div', 'tile quick-tile quick-tile-' + item.type);
            var somaIcon = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 13a1 1 0 0 1 1-1c6.1 0 11 4.9 11 11a1 1 0 1 1-2 0c0-5-4-9-9-9a1 1 0 0 1-1-1z"/><path d="M3 8a1 1 0 0 1 1-1c8.8 0 16 7.2 16 16a1 1 0 1 1-2 0C18 15.6 11.4 9 3 9H3a1 1 0 0 1 0-1z"/><circle cx="4" cy="20" r="2"/></svg>';
            var icons = {
                radio: somaIcon,
                'radio-list': somaIcon,
                soma: somaIcon,
                playlist: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 5h9v1.8H3zm0 4h9v1.8H3zm0 4h7v1.8H3zm13-7.5 5-1v8.2a1.6 1.6 0 1 1-1.4-1.6V7l-2 .4v5.3a1.6 1.6 0 1 1-1.4-1.6V5.5z"/></svg>',
                background: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 19V5H3v14h18zM5 7h14v10H5zm2 8 3.2-4 2.4 3 1.8-2 2.6 3z"/><circle cx="9" cy="10" r="1.2"/></svg>',
                'live-provider': '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 19V5H3v14h18zM5 7h14v10H5zm2 8 3.2-4 2.4 3 1.8-2 2.6 3z"/><circle cx="9" cy="10" r="1.2"/><path d="M17.5 3.5a3 3 0 0 0-2.9 2.4A2.2 2.2 0 0 0 15.2 10h4.5a1.8 1.8 0 0 0 .1-3.6 2.5 2.5 0 0 0-2.3-2.9z"/></svg>',
                screensaver: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13.2 3.1a9 9 0 1 0 7.7 13.6A7.4 7.4 0 0 1 13.2 3.1z"/></svg>',
                'samsung-home': '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.5 3 10v10.5h6v-6h6v6h6V10z"/></svg>'
            };
            var graphic = icons[item.type] || icons.background;
            if (item.type === 'background' && item.mode === 'live') {
                graphic = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 18h12a4 4 0 0 0 .4-8A6.5 6.5 0 0 0 6 9a4.5 4.5 0 0 0 0 9z"/><path d="M10 12v4l3-2z"/></svg>';
            } else if (item.type === 'background' && item.mode === 'off') {
                graphic = BG_OFF_ICON;
            }
            face.style.background = glassBg(quickPickColor(item));
            face.innerHTML = graphic;
            var image = '';
            if (item.type === 'background' && (item.mode === 'photo' || item.mode === 'live')) {
                var preview = item.mode === 'live' ? liveBackgroundPreview() : localBackgroundPreview();
                image = preview && (preview.thumb || preview.file);
                if (item.mode === 'live' && !image) {
                    var liveProv = (Prefs.get().wallpaper.liveProvider) || 'mix';
                    var validProv = liveProv !== 'mix' && window.LiveRoster && LiveRoster.sourceConfigured &&
                        LiveRoster.sourceConfigured(liveProv);
                    if (!validProv) {
                        var enabled = (window.LiveRoster && LiveRoster.enabledSourceKeys
                            ? LiveRoster.enabledSourceKeys() : []) || [];
                        liveProv = enabled[0] || 'bing';
                    }
                    warmQuickProviderPreview(liveProv);
                }
            } else if (item.type === 'live-provider') {
                var livePreview = window.LiveWallpaper && LiveWallpaper.providerPreview
                    ? LiveWallpaper.providerPreview(item.provider) : null;
                image = (livePreview && (livePreview.thumb || livePreview.file)) || item.preview || '';
                if (String(image).indexOf('blob:') === 0) image = '';
                if (!image) warmQuickProviderPreview(item.provider);
            }
            if (image) {
                var img = el('img', 'quick-home-thumb');
                img.alt = '';
                img.src = image;
                img.onerror = function () { img.classList.add('hidden'); };
                face.appendChild(img);
            }
        }
        face.classList.add('quick-tile');
        var badgeText = quickPickBadge(item);
        if (badgeText) face.appendChild(el('span', 'quick-home-badge', badgeText));
        wrap.appendChild(face);
        var labelText = quickPickLabel(item);
        if (labelText) {
            var labelWrap = el('div', 'label');
            labelWrap.appendChild(el('span', 'label-text', labelText));
            wrap.appendChild(labelWrap);
        }
        wrap._item = { kind: 'quick-pick', pick: item, index: index };
        return wrap;
    }

    // Movable system tile: open All apps without pinning a shortcut.
    function quickAllAppsTile(index) {
        var wrap = el('div', 'quick-item quick-all');
        var face = el('div', 'tile quick-tile all-tile');
        face.innerHTML = '<svg viewBox="0 0 24 24" fill="#fff"><rect x="3" y="3" width="7.5" height="7.5" rx="2"/>' +
            '<rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/>' +
            '<rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/></svg>';
        wrap.appendChild(face);
        wrap.appendChild(el('div', 'label', 'All apps'));
        wrap._item = { kind: 'quick-all-apps', index: index };
        return wrap;
    }

    function addQuickPickTile() {
        var wrap = el('div', 'quick-item quick-add');
        var face = el('div', 'tile quick-tile add-tile');
        face.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>';
        wrap.appendChild(face);
        wrap.appendChild(el('div', 'label', 'Add shortcut'));
        wrap._item = { kind: 'quick-pick-add' };
        return wrap;
    }

    // Small tile used in Settings lists.
    function miniTile(item) {
        var wrap = el('div', 'mini');
        wrap.appendChild(tileFace(item));
        return wrap;
    }

    function allAppsTile() {
        var wrap = el('div', 'app');
        var tile = el('div', 'tile all-tile');
        tile.innerHTML = '<svg viewBox="0 0 24 24" fill="#fff"><rect x="3" y="3" width="7.5" height="7.5" rx="2"/>' +
            '<rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/>' +
            '<rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/></svg>';
        wrap.appendChild(tile);
        wrap.appendChild(el('div', 'label', 'All apps'));
        wrap._item = { kind: 'all' };
        return wrap;
    }

    // asApp: apps-row size when Consoles shelf is hidden (empty); else console-row tile.
    function addConsoleTile(asApp) {
        var plus = '<svg viewBox="0 0 24 24" fill="#fff"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>';
        if (asApp) {
            var app = el('div', 'app');
            var face = el('div', 'tile all-tile add-tile');
            face.innerHTML = plus;
            app.appendChild(face);
            app.appendChild(el('div', 'label', 'Add console'));
            app._item = { kind: 'add-console' };
            return app;
        }
        var wrap = el('div', 'input add-console');
        var tile = el('div', 'tile add-tile');
        tile.innerHTML = plus;
        wrap.appendChild(tile);
        wrap._item = { kind: 'add-console' };
        return wrap;
    }

    function inputTile(input) {
        var brand = findBrand(input.brand || '') || { bg: '#2a2f3a', fg: '#fff', mark: null };
        var wrap = el('div', 'input');
        var tile = el('div', 'tile');
        // Stronger brand glass than before (0.38) so consoles sit closer to solid app tiles.
        tile.style.background = glassBg(consoleTileBg(input, brand.bg), 0.62);
        // Logo-led: large mark above, thin name / HDMI strip below.
        var logo = el('div', 'input-logo');
        if (brand.mark) logo.appendChild(markEl(brand));
        else if (brand.text) {
            var word = el('div', 'wordmark', brand.text);
            word.style.color = brand.fg || '#fff';
            logo.appendChild(word);
        }
        tile.appendChild(logo);
        var meta = el('div', 'meta');
        var name = el('div', 'name', input.label || '');
        meta.appendChild(name);
        var port = el('div', 'port');
        var dot = el('span', 'dot');
        var portLabel = document.createTextNode('HDMI ' + input.hdmi);
        port.appendChild(dot);
        port.appendChild(portLabel);
        meta.appendChild(port);
        tile.appendChild(meta);
        wrap.appendChild(tile);
        wrap._item = { kind: 'input', hdmi: input.hdmi, label: input.label, method: input.method };
        wrap._dot = dot;
        wrap._portLabel = portLabel;
        wrap._name = name;
        return wrap;
    }

    // Shrink console name font until it fits one line (floor at 18px). Estimates the new size
    // from the overflow ratio in one shot instead of stepping down 1px at a time — each step
    // forces a synchronous layout (read scrollWidth → write fontSize → read again), so a tile
    // that needs the floor size could force a dozen reflows; this needs at most two.
    function fitConsoleName(el) {
        if (!el) return;
        el.style.fontSize = '';
        var size = parseFloat(getComputedStyle(el).fontSize) || 30;
        var min = 18;
        var over = el.scrollWidth - el.clientWidth;
        if (over <= 1 || size <= min) return;
        var ratio = el.clientWidth / el.scrollWidth;
        size = Math.max(min, Math.floor(size * ratio));
        el.style.fontSize = size + 'px';
        // Rounding/kerning can leave it still a hair too wide — one more step covers it.
        if (size > min && el.scrollWidth > el.clientWidth + 1) {
            el.style.fontSize = (size - 1) + 'px';
        }
    }

    function fitAllConsoleNames() {
        UI.children($('inputs-row')).concat(UI.children($('apps-row'))).forEach(function (wrap) {
            if (wrap._name) fitConsoleName(wrap._name);
        });
    }

    // Console tile for Settings lists: brand colours (or colour override) and logo only.
    function miniInputTile(input) {
        var brand = findBrand(input.brand || '');
        return miniTile({
            label: input.label,
            brand: brand && {
                key: brand.key,
                bg: consoleTileBg(input, brand.bg),
                fg: brand.fg,
                mark: brand.mark,
                text: brand.text,
                pad: brand.pad
            }
        });
    }

    // ---------- Home content

    function inputSeed(port, detectedName) {
        var fallback = 'HDMI ' + port;
        var label = String(detectedName || '').trim() || fallback;
        var detectedBrand = label !== fallback && window.brandKeyFromLabel
            ? brandKeyFromLabel(label)
            : '';
        return {
            hdmi: port,
            label: label,
            brand: detectedBrand || ((port >= 1 && port <= 4) ? ('hdmi' + port) : 'hdmi')
        };
    }

    // null = not edited yet (use TV discovery); [] = user cleared every console.
    function inputsOwned() {
        return Prefs.get().inputs != null;
    }

    // Consoles: user list once edited (including empty); else every HDMI the TV reports.
    function inputs() {
        if (inputsOwned()) return Prefs.get().inputs;
        if (state.discoveredInputs && state.discoveredInputs.length) return state.discoveredInputs;
        return cfg.inputs || [];
    }

    function setInputs(list) {
        Prefs.get().inputs = list;
        Prefs.save();
        renderHome();
    }

    function appsVisible() {
        return Prefs.get().appsVisible !== false;
    }

    function setAppsVisible(visible) {
        Prefs.get().appsVisible = !!visible;
        Prefs.save();
        renderHome();
    }

    function shelfLabelsVisible() {
        return Prefs.get().shelfLabelsVisible !== false;
    }

    function setShelfLabelsVisible(visible) {
        Prefs.get().shelfLabelsVisible = !!visible;
        Prefs.save();
        renderHome();
    }

    function shelfMode() {
        var mode = Prefs.get().shelfMode;
        return mode === 'quick' || mode === 'hidden' ? mode : 'consoles';
    }

    function setShelfMode(mode) {
        Prefs.get().shelfMode = ['consoles', 'quick', 'hidden'].indexOf(mode) >= 0 ? mode : 'consoles';
        Prefs.save();
        renderHome();
    }

    function quickCols() {
        var appCols = window.Appearance && Appearance.gridCols ? Appearance.gridCols() : 5;
        return appCols * 2;
    }

    function quickPicks() {
        return Array.isArray(Prefs.get().quickPicks) ? Prefs.get().quickPicks : [];
    }

    function isQuickAllApps(item) {
        return !!(item && item.type === QUICK_ALL_APPS_TYPE);
    }

    function quickItemsWithAllApps() {
        var items = quickPicks().slice();
        var savedPosition = Prefs.get().quickAllAppsPosition;
        var position = typeof savedPosition === 'number' && savedPosition >= 0
            ? Math.min(Math.floor(savedPosition), items.length) : items.length;
        items.splice(position, 0, { type: QUICK_ALL_APPS_TYPE, label: 'All apps' });
        return items;
    }

    // Settings → Home → Quick picks: a plain list with Remove, for managing without going to Home.
    // ---------- Settings → Home → Quick picks: a dedicated list with hold-OK to move,
    // mirroring the Home tile convention (tap = act, hold = pick up, ▲▼ = move, OK/Back = drop).
    var qpMoveIndex = -1;
    var qpHoldTimer = null;
    var qpHoldFired = false;

    function quickPickManageLi(item, index) {
        var li = el('li', 'setting-row setting-row-action');
        li.appendChild(el('span', 'setting-label', quickPickFullLabel(item)));
        li._item = { kind: 'quick-pick-manage', index: index };
        return li;
    }

    function renderQuickPickManageList() {
        var list = $('quick-pick-manage-list');
        if (!list) return;
        list.innerHTML = '';
        var addLi = el('li', 'setting-row setting-row-action');
        addLi.appendChild(el('span', 'setting-label', 'Add shortcut'));
        addLi._item = { kind: 'quick-pick-add' };
        list.appendChild(addLi);
        quickPicks().forEach(function (item, i) {
            var li = quickPickManageLi(item, i);
            if (i === qpMoveIndex) li.classList.add('moving');
            list.appendChild(li);
        });
    }

    function registerQuickPickManage() {
        UI.register('quick-pick-manage', {
            el: $('quick-pick-manage'),
            wrap: true,
            onShow: function () {
                qpMoveIndex = -1;
                renderQuickPickManageList();
            },
            rows: function () {
                return UI.children($('quick-pick-manage-list')).map(function (li) { return [li]; });
            },
            onBack: function () {
                if (qpMoveIndex >= 0) {
                    qpMoveIndex = -1;
                    renderQuickPickManageList();
                    UI.refresh();
                    return true;
                }
                return false;
            },
            onFocus: function () {
                if (UI.refreshHints) UI.refreshHints();
            },
            onKey: function (k) {
                if (k === KEY.ENTER) {
                    if (qpHoldTimer || qpHoldFired) return true;
                    var focused = document.querySelector('#quick-pick-manage .focused');
                    var item = focused && focused._item;
                    if (!item) return false;
                    if (item.kind === 'quick-pick-add') {
                        quickPickerRoot();
                        return true;
                    }
                    if (qpMoveIndex === item.index) {
                        qpMoveIndex = -1;
                        renderQuickPickManageList();
                        UI.refresh();
                        if (window.Sound) Sound.play('ok');
                        return true;
                    }
                    qpHoldFired = false;
                    qpHoldTimer = setTimeout(function () {
                        qpHoldTimer = null;
                        qpHoldFired = true;
                        qpMoveIndex = item.index;
                        renderQuickPickManageList();
                        var row = UI.children($('quick-pick-manage-list'))[item.index + 1];
                        if (row) UI.focusOn(row);
                        if (window.Sound) Sound.play('ok');
                    }, HOLD_MS);
                    return true;
                }
                if (k === KEY.UP || k === KEY.DOWN) {
                    if (qpMoveIndex < 0) return false;
                    var list = quickPicks();
                    var dir = k === KEY.UP ? -1 : 1;
                    var to = qpMoveIndex + dir;
                    if (to < 0 || to >= list.length) {
                        if (window.Sound) Sound.play('edge');
                        return true;
                    }
                    moveQuickPick(qpMoveIndex, to);
                    qpMoveIndex = to;
                    renderQuickPickManageList();
                    var row2 = UI.children($('quick-pick-manage-list'))[to + 1];
                    if (row2) UI.focusOn(row2);
                    return true;
                }
                if (k === KEY.LEFT) {
                    if (qpMoveIndex >= 0) return true;
                    UI.back();
                    return true;
                }
                return false;
            },
            hints: function () {
                if (qpMoveIndex >= 0) return [['▲▼', 'Move'], ['OK / Back', 'Drop']];
                return [['OK', 'Remove'], ['Hold OK', 'Move'], ['◀', 'Back']];
            }
        });
        document.addEventListener('keyup', function (e) {
            if (e.keyCode !== KEY.ENTER) return;
            if (!UI.isVisible('quick-pick-manage')) return;
            if (qpHoldTimer) {
                clearTimeout(qpHoldTimer);
                qpHoldTimer = null;
                var focused = document.querySelector('#quick-pick-manage .focused');
                var item = focused && focused._item;
                if (item && item.kind === 'quick-pick-manage') confirmRemoveQuickPickAt(item.index);
            }
            qpHoldFired = false;
        });
    }

    function moveQuickPick(from, to) {
        var list = quickPicks().slice();
        if (to < 0 || to >= list.length) return;
        var item = list.splice(from, 1)[0];
        list.splice(to, 0, item);
        setQuickPicks(list);
        if (window.Sound) Sound.play('move');
    }

    function confirmRemoveQuickPickAt(index) {
        var list = quickPicks();
        var item = list[index];
        if (!item) return;
        UI.menu('Remove ' + quickPickFullLabel(item) + '?', [
            { label: 'Cancel', kind: 'action', current: true },
            {
                label: 'Remove',
                kind: 'danger',
                run: function () {
                    var next = quickPicks().slice();
                    next.splice(index, 1);
                    setQuickPicks(next);
                    UI.toast('Removed');
                    if (window.Sound) Sound.play('ok');
                    renderQuickPickManageList();
                    if (UI.isVisible('quick-pick-manage')) UI.refresh();
                }
            }
        ]);
    }

    function setQuickPicks(list) {
        var prefs = Prefs.get();
        var oldPicks = quickPicks();
        var position = prefs.quickAllAppsPosition;
        var wasAtEnd = typeof position !== 'number' || position >= oldPicks.length;
        prefs.quickPicks = list.slice(0, QUICK_MAX);
        if (wasAtEnd) prefs.quickAllAppsPosition = prefs.quickPicks.length;
        else prefs.quickAllAppsPosition = Math.min(Math.floor(position), prefs.quickPicks.length);
        Prefs.save();
        renderHome();
    }

    function setQuickHomeLayout(items) {
        var picks = [];
        var position = 0;
        items.forEach(function (item) {
            if (isQuickAllApps(item)) position = picks.length;
            else picks.push(item);
        });
        var prefs = Prefs.get();
        prefs.quickPicks = picks.slice(0, QUICK_MAX);
        prefs.quickAllAppsPosition = Math.min(position, prefs.quickPicks.length);
        Prefs.save();
        renderHome();
    }

    // ---------- Settings → Home → Consoles: same hold-OK-to-move convention as Quick picks,
    // but a quick OK opens the full console Options menu (Rename / Logo / Color / Opens /
    // Remove) instead of a bare Remove — editing a console is more common here than deleting it.
    var cmMoveIndex = -1;
    var cmHoldTimer = null;
    var cmHoldFired = false;

    function consoleManageLi(input, index) {
        var li = el('li', 'setting-row setting-row-action');
        li.appendChild(el('span', 'setting-label', input.label || ('HDMI ' + input.hdmi)));
        li.appendChild(el('span', 'setting-value', input.app ? 'App'
            : 'HDMI ' + input.hdmi + (input.hidden ? ' · hidden' : '')));
        li._item = { kind: 'console-manage', index: index };
        return li;
    }

    function renderConsoleManageList() {
        var list = $('console-manage-list');
        if (!list) return;
        list.innerHTML = '';
        var addLi = el('li', 'setting-row setting-row-action');
        addLi.appendChild(el('span', 'setting-label', 'Add console'));
        addLi._item = { kind: 'console-add' };
        list.appendChild(addLi);
        inputs().forEach(function (input, i) {
            var li = consoleManageLi(input, i);
            if (i === cmMoveIndex) li.classList.add('moving');
            list.appendChild(li);
        });
    }

    function moveConsole(from, to) {
        var list = inputs().slice();
        if (to < 0 || to >= list.length) return;
        var item = list.splice(from, 1)[0];
        list.splice(to, 0, item);
        setInputs(list);
        if (window.Sound) Sound.play('move');
    }

    function registerConsoleManage() {
        UI.register('console-manage', {
            el: $('console-manage'),
            wrap: true,
            onShow: function () {
                cmMoveIndex = -1;
                renderConsoleManageList();
            },
            rows: function () {
                return UI.children($('console-manage-list')).map(function (li) { return [li]; });
            },
            onBack: function () {
                if (cmMoveIndex >= 0) {
                    cmMoveIndex = -1;
                    renderConsoleManageList();
                    UI.refresh();
                    return true;
                }
                return false;
            },
            onFocus: function () {
                if (UI.refreshHints) UI.refreshHints();
            },
            onKey: function (k) {
                if (k === KEY.ENTER) {
                    if (cmHoldTimer || cmHoldFired) return true;
                    var focused = document.querySelector('#console-manage .focused');
                    var item = focused && focused._item;
                    if (!item) return false;
                    if (item.kind === 'console-add') {
                        if (window.SettingsConsoles && SettingsConsoles.add) {
                            SettingsConsoles.add(function () {
                                renderConsoleManageList();
                                if (UI.isVisible('console-manage')) UI.refresh();
                            });
                        }
                        return true;
                    }
                    if (cmMoveIndex === item.index) {
                        cmMoveIndex = -1;
                        renderConsoleManageList();
                        UI.refresh();
                        if (window.Sound) Sound.play('ok');
                        return true;
                    }
                    cmHoldFired = false;
                    cmHoldTimer = setTimeout(function () {
                        cmHoldTimer = null;
                        cmHoldFired = true;
                        cmMoveIndex = item.index;
                        renderConsoleManageList();
                        var row = UI.children($('console-manage-list'))[item.index + 1];
                        if (row) UI.focusOn(row);
                        if (window.Sound) Sound.play('ok');
                    }, HOLD_MS);
                    return true;
                }
                if (k === KEY.UP || k === KEY.DOWN) {
                    if (cmMoveIndex < 0) return false;
                    var list = inputs();
                    var dir = k === KEY.UP ? -1 : 1;
                    var to = cmMoveIndex + dir;
                    if (to < 0 || to >= list.length) {
                        if (window.Sound) Sound.play('edge');
                        return true;
                    }
                    moveConsole(cmMoveIndex, to);
                    cmMoveIndex = to;
                    renderConsoleManageList();
                    var row2 = UI.children($('console-manage-list'))[to + 1];
                    if (row2) UI.focusOn(row2);
                    return true;
                }
                if (k === KEY.LEFT) {
                    if (cmMoveIndex >= 0) return true;
                    UI.back();
                    return true;
                }
                return false;
            },
            hints: function () {
                if (cmMoveIndex >= 0) return [['▲▼', 'Move'], ['OK / Back', 'Drop']];
                return [['OK', 'Options'], ['Hold OK', 'Move'], ['◀', 'Back']];
            }
        });
        document.addEventListener('keyup', function (e) {
            if (e.keyCode !== KEY.ENTER) return;
            if (!UI.isVisible('console-manage')) return;
            if (cmHoldTimer) {
                clearTimeout(cmHoldTimer);
                cmHoldTimer = null;
                var focused = document.querySelector('#console-manage .focused');
                var item = focused && focused._item;
                if (item && item.kind === 'console-manage' &&
                    window.SettingsConsoles && SettingsConsoles.openMenu) {
                    SettingsConsoles.openMenu(item.index);
                }
            }
            cmHoldFired = false;
        });
    }

    function quickCapacity() {
        return QUICK_MAX;
    }

    function addQuickPick(item) {
        if (!item || !item.type) return;
        var list = quickPicks().slice();
        var key = item.type === 'app' ? item.id
            : (item.type === 'background' ? item.mode
                : (item.type === 'live-provider' ? item.provider
                    : (item.type === 'console' ? item.hdmi : item.id)));
        if (list.some(function (pick) {
            var other = pick.type === 'background' ? pick.mode
                : (pick.type === 'live-provider' ? pick.provider
                    : (pick.type === 'console' ? pick.hdmi : pick.id));
            return pick.type === item.type && other === key;
        })) {
            UI.toast('Already in Quick picks');
            return;
        }
        if (list.length >= quickCapacity()) {
            UI.toast('Quick picks is full');
            return;
        }
        list.push(item);
        setQuickPicks(list);
        UI.toast('Added ' + (item.label || 'shortcut'));
        if (window.Sound) Sound.play('ok');
    }

    // Entries shown on Home: edited list from Settings, else config.js.
    function homeEntries() {
        return Prefs.get().home || cfg.apps || [];
    }

    // The Apps row may hold consoles too: a stored entry with an hdmi port is a console.
    function homeItems() {
        var seen = {};
        var out = [];
        homeEntries().forEach(function (entry) {
            if (entry.hdmi != null) {
                out.push(Object.assign({}, entry, { kind: 'input' }));
                return;
            }
            var item = Apps.curated(state.apps, { apps: [entry] })[0];
            if (!item || (item.id && seen[item.id])) return;
            if (item.id) seen[item.id] = true;
            out.push(item);
        });
        return out;
    }

    function homeEntryFromItem(i) {
        if (i.kind === 'input' || i.hdmi != null) {
            var con = Object.assign({}, i);
            delete con.kind;
            delete con.hidden;
            delete con.app;
            return con;
        }
        if (i.kind === 'tvsettings' || i.action === 'tvsettings') {
            return {
                action: 'tvsettings',
                label: i.label || 'TV Settings',
                brand: 'tvsettings'
            };
        }
        var entry = { id: i.id, label: i.label };
        if (i.brand) entry.brand = i.brand.key;
        if (i.iconPad) entry.iconPad = i.iconPad;
        return entry;
    }

    function setHomeItems(items) {
        Prefs.get().home = items.map(homeEntryFromItem);
        Prefs.save();
        renderHome();
    }

    // Consoles-row entries flagged app:true are apps; resolve them to a normal app item.
    function inputsRowAppItem(entry) {
        var plain = Object.assign({}, entry);
        delete plain.app;
        var item = Apps.curated(state.apps, { apps: [plain] })[0];
        if (!item) {
            item = {
                kind: 'app',
                id: entry.id,
                label: entry.label || 'App',
                brand: findBrand(entry.brand || ''),
                iconPath: ''
            };
        }
        return item;
    }

    function appsForHome() {
        if (rearrange.active && rearrange.kind === 'app') return rearrange.items;
        return homeItems();
    }

    function inputsForHome() {
        if (rearrange.active && rearrange.kind === 'input') return rearrange.items;
        return inputs();
    }

    function quickPicksForHome() {
        if (rearrange.active && rearrange.kind === 'quick') return rearrange.items;
        return quickItemsWithAllApps();
    }

    function appendQuickPicks(row) {
        quickPicksForHome().forEach(function (item, index) {
            if (isQuickAllApps(item)) row.appendChild(quickAllAppsTile(index));
            else row.appendChild(quickPickTile(item, index));
        });
        if (quickPicks().length < quickCapacity()) row.appendChild(addQuickPickTile());
    }

    function appsCols() {
        return window.Appearance && Appearance.gridCols ? Appearance.gridCols() : 5;
    }

    function homeAppRows() {
        return window.Appearance && Appearance.homeRows ? Appearance.homeRows() : 1;
    }

    // Leave the last cell(s) for All apps (+ Add console when none).
    function appsCap(reserveAddConsole) {
        var rows = homeAppRows();
        return Math.max(0, appsCols() * rows - 1 - (reserveAddConsole ? 1 : 0));
    }

    function appsFocusRows() {
        var kids = UI.children($('apps-row'));
        if (homeAppRows() > 1) return UI.chunk(kids, appsCols());
        return [kids];
    }

    // Quick picks is a single horizontally-scrolling row (like Apps/Consoles) — no wrap.
    function quickFocusRows() {
        return [UI.children($('inputs-row'))];
    }

    // Content width inside .row-viewport (excludes focus pad).
    function shelfViewWidth(port) {
        if (!port) return 0;
        var cs = getComputedStyle(port);
        return port.clientWidth
            - (parseInt(cs.paddingLeft, 10) || 0)
            - (parseInt(cs.paddingRight, 10) || 0);
    }

    function shelfOverflows(track) {
        if (!track || !track.parentNode) return false;
        return (track.scrollWidth || 0) - shelfViewWidth(track.parentNode) > 32;
    }

    // Clip half-tiles; show gear-column ▶ only when there is real overflow (ignore subpixel).
    function syncShelfMore(shelf, track) {
        if (!shelf) return;
        if (!track || !track.classList.contains('row-track')) {
            shelf.classList.remove('more-right');
            return;
        }
        var port = track.parentNode;
        var view = shelfViewWidth(port);
        var content = track.scrollWidth || 0;
        var pos = track._pos || 0;
        // Gutter-sized slack so a full row never false-triggers from rounding.
        shelf.classList.toggle('more-right', content - pos - view > 32);
    }

    function bindShelfMore(track) {
        if (!track) return;
        var port = track.parentNode;
        if (!port || !port.classList.contains('row-viewport')) return;
        var shelf = port.parentNode;
        if (!shelf || !shelf.classList.contains('shelf')) return;
        port._syncMore = function () { syncShelfMore(shelf, track); };
        setTimeout(port._syncMore, 0);
    }

    function syncAllShelfMore() {
        bindShelfMore($('apps-row'));
        bindShelfMore($('inputs-row'));
    }

    // Rebuilds only the Quick picks row (used when a thumbnail finishes warming — repainting
    // the whole Home screen for that would rebuild the apps row and console artwork too).
    function renderQuickRow() {
        if (shelfMode() !== 'quick') return;
        var row2 = $('inputs-row');
        if (!row2) return;
        row2.innerHTML = '';
        appendQuickPicks(row2);
        applyMovingClass();
        if (UI.isVisible('home')) UI.refresh();
    }

    function renderHome() {
        var row2 = $('inputs-row');
        var section2 = $('inputs-section');
        var mode = shelfMode();
        row2.innerHTML = '';
        var consoling = rearrange.active && rearrange.kind === 'input';
        var visible = [];
        inputsForHome().forEach(function (input) {
            if (!input.hidden) visible.push(input);
        });
        var empty = !visible.length && !consoling;
        var reserveAdd = empty && !consoling;
        var multi = homeAppRows() > 1;

        if (mode === 'consoles') {
            row2.className = 'row-track';
            visible.forEach(function (input) {
                row2.appendChild(input.app ? appTile(inputsRowAppItem(input)) : inputTile(input));
            });
        } else if (mode === 'quick') {
            row2.className = 'row-track quick-grid';
            appendQuickPicks(row2);
        } else {
            row2.className = 'row-track';
        }

        var items = appsForHome();
        if (!items.length) {
            items = Apps.allSorted(state.apps, false).slice(0, appsCap(reserveAdd));
        } else if (multi && !(rearrange.active && rearrange.kind === 'app')) {
            items = items.slice(0, appsCap(reserveAdd));
        }

        var home = $('home');
        if (home) {
            home.classList.toggle('home-apps-multi', multi);
            home.classList.toggle('home-apps-hidden', !appsVisible());
            home.classList.toggle('home-shelf-labels-hidden', !shelfLabelsVisible());
        }
        var section1 = $('apps-section');
        if (section1) section1.classList.toggle('hidden', !appsVisible());

        var row = $('apps-row');
        row.className = multi ? 'home-apps-grid grid' : 'row-track';
        if (UI.resetScroll) UI.resetScroll(row);
        if (UI.resetScroll) UI.resetScroll(row2);
        row.innerHTML = '';
        items.forEach(function (item) {
            row.appendChild(item.kind === 'input' ? inputTile(item) : appTile(item));
        });
        row.appendChild(allAppsTile());
        if (mode === 'consoles' && !empty && !consoling) row2.appendChild(addConsoleTile(false));
        if (reserveAdd) row.appendChild(addConsoleTile(true));
        section2.classList.toggle('hidden', mode === 'hidden' || (mode === 'consoles' && empty));
        section2.classList.toggle('quick-picks', mode === 'quick');
        var mixed = visible.some(function (input) { return input.app; });
        section2.querySelector('h2').textContent = mode === 'quick' ? 'Quick picks'
            : (mixed ? 'Consoles & apps' : 'Consoles');
        applyMovingClass();
        applyInputStatus();
        syncAllShelfMore();
        setTimeout(fitAllConsoleNames, 0);
        if (UI.isVisible('home')) UI.refresh();
    }

    function addAppToHome(item) {
        if (!item || (item.kind !== 'app' && item.kind !== 'tvsettings')) return;
        var items = homeItems().slice();
        var exists = items.some(function (i) {
            if (item.kind === 'tvsettings' || item.id === 'arn0:tvsettings') {
                return i.kind === 'tvsettings' || i.id === 'arn0:tvsettings';
            }
            return i.id === item.id;
        });
        if (exists) {
            UI.toast('Already on Home');
            if (window.Sound) Sound.play('edge');
            return;
        }
        items.push(item);
        setHomeItems(items);
        UI.toast('Added ' + item.label + ' to Home');
        if (window.Sound) Sound.play('ok');
    }

    function canRearrange(item) {
        return item && (item.kind === 'app' || item.kind === 'tvsettings' ||
            item.kind === 'input' || item.kind === 'quick-pick' || item.kind === 'quick-all-apps');
    }

    function rearrangeIndexFor(el) {
        var item = el && el._item;
        if (!canRearrange(item)) return -1;
        if (item.kind === 'quick-pick' || item.kind === 'quick-all-apps') return item.index;
        if (el.parentNode === $('inputs-row')) {
            var pos = UI.children($('inputs-row')).indexOf(el);
            var list = inputsForHome();
            var vis = -1;
            for (var i = 0; i < list.length; i++) {
                if (list[i].hidden) continue;
                vis++;
                if (vis === pos) return i;
            }
            return -1;
        }
        var apps = UI.children($('apps-row'));
        var idx = apps.indexOf(el);
        if (idx < 0) return -1;
        // All apps / Add console stay at the end — not reorderable.
        var allIdx = apps.length;
        for (var a = 0; a < apps.length; a++) {
            if (apps[a]._item && apps[a]._item.kind === 'all') {
                allIdx = a;
                break;
            }
        }
        if (idx >= allIdx) return -1;
        return idx;
    }

    function applyMovingClass() {
        var prev = document.querySelectorAll('#home .moving');
        for (var i = 0; i < prev.length; i++) prev[i].classList.remove('moving');
        if (!rearrange.active) return;
        var tile = rearrangeTile();
        if (tile) tile.classList.add('moving');
    }

    function rearrangeTile() {
        if (!rearrange.active) return null;
        if (rearrange.kind === 'app') {
            return UI.children($('apps-row'))[rearrange.index] || null;
        }
        if (rearrange.kind === 'quick') {
            return UI.children($('inputs-row'))[rearrange.index] || null;
        }
        var list = rearrange.items || [];
        var vis = -1;
        for (var i = 0; i <= rearrange.index && i < list.length; i++) {
            if (!list[i].hidden) vis++;
        }
        return vis >= 0 ? (UI.children($('inputs-row'))[vis] || null) : null;
    }

    function focusRearrangeTile() {
        var tile = rearrangeTile();
        if (tile) UI.focusOn(tile);
        else UI.refresh();
        applyMovingClass();
        if (UI.refreshHints) UI.refreshHints();
    }

    function clearHold() {
        clearTimeout(holdTimer);
        holdTimer = null;
        holdEl = null;
        if (!holdDone) holdFired = false;
    }

    function startHold(el) {
        if (holdTimer || holdDone) return;
        holdEl = el;
        holdFired = false;
        holdTimer = setTimeout(function () {
            holdTimer = null;
            holdFired = true;
            holdDone = true;
            var target = holdEl;
            holdEl = null;
            var idx = rearrangeIndexFor(target);
            if (idx < 0) return;
            var kind = target._item.kind === 'quick-pick' || target._item.kind === 'quick-all-apps' ? 'quick'
                : (target.parentNode === $('inputs-row') ? 'input' : 'app');
            beginRearrange(kind, idx);
        }, HOLD_MS);
    }

    function beginRearrange(kind, index) {
        rearrange.active = true;
        rearrange.armed = false;
        rearrange.kind = kind;
        rearrange.index = index;
        if (kind === 'app') {
            rearrange.items = homeItems().slice();
            if (!rearrange.items.length) {
                rearrange.items = Apps.allSorted(state.apps, false).slice(0, 8);
            }
        } else if (kind === 'quick') {
            rearrange.items = quickItemsWithAllApps().map(function (item) { return Object.assign({}, item); });
        } else {
            // Shallow-copy each console so colour / method / etc. survive OK.
            rearrange.items = inputs().map(function (inp) {
                return Object.assign({}, inp);
            });
        }
        renderHome();
        focusRearrangeTile();
        if (window.Sound) Sound.play('ok');
    }

    function endRearrange() {
        rearrange.active = false;
        rearrange.armed = false;
        rearrange.kind = null;
        rearrange.index = -1;
        rearrange.items = null;
    }

    function commitRearrange() {
        if (!rearrange.active) return;
        var kind = rearrange.kind;
        var items = rearrange.items;
        endRearrange();
        if (kind === 'app') setHomeItems(items);
        else if (kind === 'quick') setQuickHomeLayout(items);
        else setInputs(items);
        if (UI.refreshHints) UI.refreshHints();
        if (window.Sound) Sound.play('ok');
    }

    function cancelRearrange() {
        if (!rearrange.active) return;
        endRearrange();
        renderHome();
        if (UI.refreshHints) UI.refreshHints();
        if (window.Sound) Sound.play('back');
    }

    function swapAt(list, a, b) {
        var tmp = list[a];
        list[a] = list[b];
        list[b] = tmp;
    }

    function rearrangeMove(dc) {
        if (!rearrange.active || !rearrange.items) return true;
        var items = rearrange.items;
        if (rearrange.kind === 'app' || rearrange.kind === 'quick') {
            var n = items.length;
            if (n < 2) return true;
            var to = (rearrange.index + dc + n) % n;
            if (to === rearrange.index) return true;
            swapAt(items, rearrange.index, to);
            rearrange.index = to;
        } else {
            var visible = [];
            items.forEach(function (inp, i) {
                if (!inp.hidden) visible.push(i);
            });
            if (visible.length < 2) return true;
            var pos = visible.indexOf(rearrange.index);
            if (pos < 0) return true;
            var toPos = (pos + dc + visible.length) % visible.length;
            if (toPos === pos) return true;
            swapAt(items, visible[pos], visible[toPos]);
            rearrange.index = visible[toPos];
        }
        renderHome();
        focusRearrangeTile();
        if (window.Sound) Sound.play('move');
        return true;
    }

    // Drop the focused tile from the working list (same as Settings remove). OK still saves.
    function pickVisibleIndex(list, prefer) {
        var visible = [];
        list.forEach(function (inp, i) {
            if (!inp.hidden) visible.push(i);
        });
        if (!visible.length) return -1;
        if (prefer >= 0 && prefer < list.length && !list[prefer].hidden) return prefer;
        var pick = visible[0];
        for (var j = 0; j < visible.length; j++) {
            if (visible[j] >= prefer) return visible[j];
            pick = visible[j];
        }
        return pick;
    }

    function rearrangeRemoveApply() {
        if (!rearrange.active || !rearrange.items) return;
        var items = rearrange.items;
        if (rearrange.kind === 'app' || rearrange.kind === 'quick') {
            if (rearrange.kind === 'app' && items.length <= 1) return;
            items.splice(rearrange.index, 1);
            if (rearrange.index >= items.length) rearrange.index = items.length - 1;
            if (rearrange.index < 0) {
                var wasQuick = rearrange.kind === 'quick';
                endRearrange();
                if (wasQuick) setQuickHomeLayout(items);
                else renderHome();
                if (UI.refreshHints) UI.refreshHints();
                if (window.Sound) Sound.play('ok');
                return;
            }
        } else {
            var pos = rearrange.index;
            if (pos < 0 || pos >= items.length) return;
            items.splice(pos, 1);
            rearrange.index = pickVisibleIndex(items, pos);
            if (rearrange.index < 0) {
                renderHome();
                if (UI.refreshHints) UI.refreshHints();
                if (window.Sound) Sound.play('ok');
                return;
            }
        }
        renderHome();
        focusRearrangeTile();
        if (window.Sound) Sound.play('ok');
    }

    // ▼ while rearranging — Cancel-first confirm (same shape as console Options → Remove).
    function rearrangeRemove() {
        if (!rearrange.active || !rearrange.items) return true;
        var items = rearrange.items;
        var idx = rearrange.index;
        if (idx < 0 || idx >= items.length) return true;
        if (rearrange.kind === 'quick' && isQuickAllApps(items[idx])) {
            UI.toast('All apps can be moved but not removed');
            if (window.Sound) Sound.play('edge');
            return true;
        }
        if (rearrange.kind === 'app') {
            if (items.length <= 1) {
                UI.toast('Home needs at least one app');
                if (window.Sound) Sound.play('edge');
                return true;
            }
        }
        var item = items[idx];
        var name = (item && (item.label || item.name || item.title)) ||
            (rearrange.kind === 'app' ? 'this app' : (rearrange.kind === 'quick' ? 'this shortcut' : 'this console'));
        var title = rearrange.kind === 'app'
            ? ('Remove ' + name + ' from Home?')
            : ('Remove ' + name + '?');
        UI.menu(title, [
            { label: 'Cancel', kind: 'action', current: true },
            {
                label: 'Remove',
                kind: 'danger',
                run: rearrangeRemoveApply
            }
        ]);
        return true;
    }

    // Same console menu as Settings; edits stay in the working copy until OK / Back.
    function openConsoleOptions() {
        if (!rearrange.active || rearrange.kind === 'quick' || rearrange.index < 0) return true;
        if (!window.SettingsConsoles || !SettingsConsoles.openMenu) return true;
        var idx = rearrange.index;
        SettingsConsoles.openMenu(idx, {
            noMove: true,
            noHide: rearrange.kind === 'app',
            getList: function () { return rearrange.items; },
            apply: function (list) {
                rearrange.items = list;
                rearrange.index = pickVisibleIndex(list, idx);
                renderHome();
                if (rearrange.index >= 0) focusRearrangeTile();
                else if (UI.refreshHints) UI.refreshHints();
            }
        });
        return true;
    }

    // ▲ while rearranging: console options (consoles only) and moving to the other row.
    function openRearrangeOptions() {
        if (!rearrange.active || rearrange.kind === 'quick') return true;
        var item = rearrange.items[rearrange.index];
        if (!item) return true;
        var isConsole = item.hdmi != null;
        var fromApps = rearrange.kind === 'app';
        var options = [];
        if (isConsole) {
            options.push({ label: 'Console options', kind: 'action', run: openConsoleOptions });
        }
        options.push({
            label: fromApps ? 'Move to Consoles row' : 'Move to Apps row',
            kind: 'action',
            run: moveToOtherRow
        });
        options.push({ label: 'Cancel', kind: 'action', current: true });
        UI.menu(item.label || 'Item', options);
        return true;
    }

    // Both rows can hold apps and consoles; this swaps a tile between them.
    function moveToOtherRow() {
        if (!rearrange.active || rearrange.kind === 'quick') return;
        var fromApps = rearrange.kind === 'app';
        var item = rearrange.items[rearrange.index];
        if (!item) return;
        if (fromApps && rearrange.items.length <= 1) {
            UI.toast('Home needs at least one item in the Apps row');
            if (window.Sound) Sound.play('edge');
            return;
        }
        var rest = rearrange.items.slice();
        rest.splice(rearrange.index, 1);
        endRearrange();
        var prefs = Prefs.get();
        if (fromApps) {
            var moved = homeEntryFromItem(item);
            if (item.hdmi == null) moved.app = true;
            var list = inputs().slice();
            list.push(moved);
            prefs.home = rest.map(homeEntryFromItem);
            prefs.inputs = list;
        } else {
            var entry = homeEntryFromItem(item.app ? inputsRowAppItem(item) : item);
            prefs.inputs = rest;
            prefs.home = homeEntries().concat([entry]);
        }
        Prefs.save();
        renderHome();
        var where = fromApps ? 'Consoles row' : 'Apps row';
        UI.toast('Moved to ' + where + (fromApps && shelfMode() !== 'consoles'
            ? ' (lower shelf is not set to Consoles)' : ''));
        if (UI.refreshHints) UI.refreshHints();
        if (window.Sound) Sound.play('ok');
    }

    // A console Quick pick caches its own label/brand/color/method at add time (so the shelf
    // can render without re-reading the console list); editing the real console here keeps
    // that cached copy in sync, and drops the shortcut if the console itself was removed.
    function openConsoleOptionsForQuick() {
        if (!rearrange.active || rearrange.kind !== 'quick' || rearrange.index < 0) return true;
        var qitem = rearrange.items[rearrange.index];
        if (!qitem || qitem.type !== 'console') return true;
        if (!window.SettingsConsoles || !SettingsConsoles.openMenu) return true;
        var consoles = inputs();
        var ci = consoles.findIndex(function (c) { return c.hdmi === qitem.hdmi; });
        if (ci < 0) {
            UI.toast('That console no longer exists');
            return true;
        }
        var quickIndex = rearrange.index;
        SettingsConsoles.openMenu(ci, {
            apply: function (list) {
                setInputs(list);
                var updated = list[ci];
                var items = rearrange.items;
                if (updated) {
                    items[quickIndex] = Object.assign({}, items[quickIndex], {
                        hdmi: updated.hdmi,
                        label: updated.label,
                        brand: updated.brand,
                        color: updated.color,
                        method: updated.method
                    });
                    rearrange.index = quickIndex;
                } else {
                    // Removed from Options → Remove: the shortcut has nothing left to point at.
                    items.splice(quickIndex, 1);
                    rearrange.index = pickVisibleIndex(items, quickIndex);
                }
                renderHome();
                if (rearrange.index >= 0) focusRearrangeTile();
                else if (UI.refreshHints) UI.refreshHints();
            }
        });
        return true;
    }

    var GEAR_IDLE_MS = 3000;
    var gearIdleTimer = null;
    var idleHighlightEl = null;

    function resetGearIdleTimer() {
        var home = $('home');
        if (!home) return;
        if (idleHighlightEl) idleHighlightEl.classList.remove('idle-highlight-hidden');
        idleHighlightEl = null;
        home.classList.remove('gear-idle-hidden');
        clearTimeout(gearIdleTimer);
        gearIdleTimer = setTimeout(function () {
            if (!UI.isVisible('home') || rearrange.active) return;
            var gear = $('gear');
            if (gear && !gear.classList.contains('focused')) {
                home.classList.add('gear-idle-hidden');
            }
            var quickAllApps = home.querySelector('.quick-all.focused');
            if (quickAllApps) {
                quickAllApps.classList.add('idle-highlight-hidden');
                idleHighlightEl = quickAllApps;
            }
        }, GEAR_IDLE_MS);
    }

    function isTopChrome(el) {
        if (!el) return false;
        return isMusicControl(el) || el === $('gear');
    }

    function isMusicControl(el) {
        return el === $('music-btn-prev')
            || el === $('music-btn-play')
            || el === $('music-btn-next');
    }

    function quickMenuMini(kind, variant, imageUrl) {
        var mini = el('div', 'mini');
        var tile = el('div', 'tile quick-menu-mini quick-menu-' + kind);
        var icons = {
            app: '<svg viewBox="0 0 24 24"><path d="M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z"/></svg>',
            radio: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 0 0-5.7 16l1.3-1.6A7 7 0 1 1 19 12h2a9 9 0 0 0-9-9zm-1 12v6l5-3z"/></svg>',
            playlist: '<svg viewBox="0 0 24 24"><path d="M4 5h16v2H4zm0 5h12v2H4zm0 5h9v2H4zm14-1 4 3-4 3z"/></svg>',
            background: '<svg viewBox="0 0 24 24"><path d="M21 19V5H3v14h18zM5 7h14v10H5zm2 8 3.2-4 2.4 3 1.8-2 2.6 3z"/><circle cx="9" cy="10" r="1.2"/></svg>'
        };
        var graphic = icons[kind] || icons.background;
        if (kind === 'background' && variant === 'live') {
            graphic = '<svg viewBox="0 0 24 24"><path d="M6 18h12a4 4 0 0 0 .4-8A6.5 6.5 0 0 0 6 9a4.5 4.5 0 0 0 0 9zm0-2a2.5 2.5 0 0 1 .2-5 4.5 4.5 0 0 1 8.7-.7 2 2 0 0 1 2.7 2.2 2 2 0 0 1 .4 3.5z"/><path d="M10 12v4l3-2z"/></svg>';
        } else if (kind === 'background' && variant === 'off') {
            graphic = BG_OFF_ICON;
        }
        tile.style.background = glassBg(quickPickColor({ type: 'background', mode: variant }));
        tile.innerHTML = graphic;
        if (imageUrl) {
            var img = el('img', 'quick-menu-thumb');
            img.alt = '';
            img.src = imageUrl;
            img.onerror = function () { img.classList.add('hidden'); };
            tile.appendChild(img);
            var badge = el('span', 'quick-menu-badge', variant === 'live' ? 'LIVE' : 'LOCAL');
            tile.appendChild(badge);
        }
        mini.appendChild(tile);
        return mini;
    }

    function quickActionMenu(title, options, opts) {
        UI.menu(title, options.map(function (option) {
            return Object.assign({ kind: 'action' }, option);
        }), opts);
    }

    function quickPickerRoot() {
        if (quickPicks().length >= quickCapacity()) {
            UI.toast('Quick picks is full · remove one first');
            return;
        }
        UI.menu('Add Quick pick', [
            { label: 'App', value: 'Browse', run: openQuickApps },
            { label: 'Console', value: 'Browse', run: openQuickConsoles },
            { label: 'Radio station', value: 'Browse', run: openQuickRadio },
            { label: 'Navidrome playlist', value: 'Browse', run: openQuickPlaylists },
            { label: 'Background mode', value: 'Browse', run: openQuickBackground },
            { label: 'Screen Saver', value: 'Jump straight to it', run: function () {
                addQuickPick({ type: 'screensaver', label: 'Screen Saver' });
            } },
            { label: 'TV Settings', value: 'Open TV Settings', run: function () {
                addQuickPick({ type: 'tvsettings', id: 'arn0:tvsettings', label: 'TV Settings' });
            } },
            { label: 'Samsung Home', value: 'Smart Hub', run: function () {
                addQuickPick({ type: 'samsung-home', label: 'Samsung Home' });
            } }
        ]);
    }

    function openQuickConsoles() {
        var list = inputs().filter(function (input) { return !input.hidden && !input.app; });
        var rows = list.map(function (input) {
            return {
                label: input.label,
                mini: miniInputTile(input),
                run: function () {
                    addQuickPick({
                        type: 'console',
                        hdmi: input.hdmi,
                        label: input.label,
                        brand: input.brand,
                        color: input.color,
                        method: input.method
                    });
                }
            };
        });
        rows.push({
            label: 'Add new console…',
            run: function () {
                if (!window.SettingsConsoles || !SettingsConsoles.add) {
                    UI.toast('Could not add a console here');
                    return;
                }
                SettingsConsoles.add(function (index) {
                    var created = inputs()[index];
                    if (!created) return;
                    addQuickPick({
                        type: 'console',
                        hdmi: created.hdmi,
                        label: created.label,
                        brand: created.brand,
                        color: created.color,
                        method: created.method
                    });
                });
            }
        });
        quickActionMenu('Add console shortcut', rows, { onBack: quickPickerRoot });
    }

    // The Consoles row takes consoles and apps alike.
    function openAddToConsoleRow() {
        UI.menu('Add to Consoles row', [
            { label: 'Console', value: 'HDMI input', run: function () {
                if (window.SettingsConsoles && SettingsConsoles.add) SettingsConsoles.add();
            } },
            { label: 'App', value: 'Browse', run: openAddAppToConsoleRow },
            { label: 'Cancel', kind: 'action' }
        ]);
    }

    function openAddAppToConsoleRow() {
        var apps = Apps.allSorted(state.apps, state.showEverything);
        if (!apps.length) {
            UI.toast('No apps available yet');
            return;
        }
        quickActionMenu('Add app', apps.map(function (app) {
            return {
                label: app.label,
                run: function () {
                    var entry = { app: true, id: app.id, label: app.label };
                    if (app.brand) entry.brand = app.brand.key;
                    var list = inputs().slice();
                    list.push(entry);
                    setInputs(list);
                    UI.toast('Added ' + app.label);
                    if (window.Sound) Sound.play('ok');
                }
            };
        }), { onBack: openAddToConsoleRow });
    }

    function openQuickApps() {
        var root = quickPickerRoot;
        var apps = Apps.allSorted(state.apps, false);
        // Some Samsung TVs expose both Live TV entry-point ids. They share the TV brand/label,
        // so offer one shortcut and prefer the same id used by the default Home tile.
        var liveTvApps = apps.filter(function (app) {
            return app.brand && app.brand.key === 'livetv';
        });
        if (liveTvApps.length > 1) {
            var liveTv = liveTvApps.filter(function (app) {
                return app.id === 'com.samsung.tv.coba.livetv';
            })[0] || liveTvApps[0];
            apps = apps.filter(function (app) {
                return !app.brand || app.brand.key !== 'livetv';
            });
            apps.push(liveTv);
            apps.sort(function (a, b) { return a.label.localeCompare(b.label); });
        }
        if (!apps.length) {
            UI.toast('No apps available yet');
            return;
        }
        quickActionMenu('Add app shortcut', apps.map(function (app) {
            return {
                label: app.label,
                run: function () {
                    addQuickPick({ type: 'app', id: app.id, label: app.label, brand: app.brand && app.brand.key });
                }
            };
        }), { onBack: root });
    }

    function openQuickRadio() {
        UI.menu('Add radio shortcut', [
            { label: 'Radio Record', value: 'Browse', run: function () { openQuickRadioGenres('record'); } },
            { label: 'SomaFM', value: 'Browse', run: function () { openQuickRadioGenres('soma'); } },
            { label: 'Your list', value: 'Browse', run: openQuickYourList }
        ], { onBack: quickPickerRoot });
    }

    function quickRadioSource(key) {
        if (key === 'record') {
            return {
                name: 'Radio Record',
                refresh: function () { return window.RadioRecord ? RadioRecord.refresh() : Promise.resolve([]); },
                groups: function () {
                    return window.RadioRecord && Music.radioStations
                        ? RadioRecord.groupByGenre(Music.radioStations()) : [];
                }
            };
        }
        return {
            name: 'SomaFM',
            refresh: function () { return window.SomaFM ? SomaFM.refresh() : Promise.resolve([]); },
            groups: function () {
                return window.SomaFM ? SomaFM.groupByGenre(SomaFM.current()) : [];
            }
        };
    }

    function openQuickRadioGenres(key) {
        var source = quickRadioSource(key);
        quickAsyncStep(source.refresh(), function () {
            var groups = source.groups();
            if (!groups.length) {
                UI.toast(source.name + ' unavailable — check the connection');
                return;
            }
            UI.menu('Add ' + source.name + ' · Genre', groups.map(function (group) {
                return {
                    label: group.genre,
                    value: String(group.channels.length),
                    run: function () { openQuickRadioStations(key, group); }
                };
            }), { onBack: openQuickRadio });
        });
    }

    function openQuickRadioStations(key, group) {
        var source = quickRadioSource(key);
        quickActionMenu('Add ' + source.name + ' · ' + group.genre, group.channels.map(function (station) {
            var type = key === 'soma' ? 'soma' : 'radio';
            return {
                label: station.title,
                run: function () { addQuickPick({ type: type, id: station.id, label: station.title }); }
            };
        }), { onBack: function () { openQuickRadioGenres(key); } });
    }

    function openQuickYourList() {
        var stations = Music.customStations ? Music.customStations() : [];
        var options = [];
        if (stations.length > 1) {
            options.push({
                label: 'Your list · all ' + stations.length + ' streams (Next steps through)',
                run: function () {
                    addQuickPick({ type: 'radio-list', id: 'yourlist', label: 'Your list' });
                }
            });
        }
        stations.forEach(function (station) {
            options.push({
                label: station.title,
                run: function () {
                    addQuickPick({ type: 'radio', id: station.id, label: station.title });
                }
            });
        });
        options.push({ label: 'Add custom stream URL…', run: addQuickRadioUrl });
        quickActionMenu('Add from Your list', options, { onBack: openQuickRadio });
    }

    function addQuickRadioUrl() {
        if (!window.SettingsCore || !SettingsCore.rename) {
            UI.toast('Custom radio entry is unavailable');
            return;
        }
        SettingsCore.rename('https://', function (url) {
            var entry = Music.addCustomUrl(url);
            if (!entry) {
                UI.toast('Enter an HTTPS stream URL');
                return;
            }
            addQuickPick({ type: 'radio', id: 'custom:' + entry.id, label: entry.title });
        }, { title: 'Custom stream URL', maxLength: 200 });
    }

    function openQuickPlaylists() {
        var root = quickPickerRoot;
        if (!window.Subsonic || !Subsonic.configured()) {
            UI.toast('Configure Navidrome in Music settings first');
            return;
        }
        quickAsyncStep(Subsonic.getPlaylists(), function (playlists, failed) {
            if (failed) {
                UI.toast('Could not load playlists');
                return;
            }
            if (!playlists.length) {
                UI.toast('No Navidrome playlists found');
                return;
            }
            quickActionMenu('Add playlist shortcut', playlists.map(function (playlist) {
                return {
                    label: playlist.name,
                    run: function () {
                        addQuickPick({
                            type: 'playlist',
                            id: playlist.id,
                            label: playlist.name,
                            name: playlist.name
                        });
                    }
                };
            }), { onBack: root });
        });
    }

    function localBackgroundPreview() {
        var key = Prefs.get().wallpaper.photo;
        var local = (Wallpaper.pinsList ? Wallpaper.pinsList() : [])
            .concat(Wallpaper.bundledVisible ? Wallpaper.bundledVisible() : []);
        return local.find(function (entry) { return entry.key === key; }) || local[0] || null;
    }

    function liveBackgroundPreview() {
        var list = window.LiveWallpaper && LiveWallpaper.list ? LiveWallpaper.list() : [];
        var key = Prefs.get().wallpaper.liveKey;
        var found = list.find(function (entry) { return entry.key === key; }) || list[0];
        if (found) return found;
        var provider = Prefs.get().wallpaper.liveProvider;
        return window.LiveWallpaper && LiveWallpaper.providerPreview
            ? LiveWallpaper.providerPreview(provider) : null;
    }

    function openQuickBackground() {
        var root = quickPickerRoot;
        var local = localBackgroundPreview();
        var live = liveBackgroundPreview();
        var modes = [
            {
                mode: 'photo',
                label: 'Photo',
                mini: quickMenuMini('background', 'photo', local && (local.thumb || local.file)),
                run: function () { addQuickPick({ type: 'background', mode: 'photo', label: 'Photo' }); }
            },
            {
                mode: 'live',
                label: 'Live',
                mini: quickMenuMini('background', 'live', live && (live.thumb || live.file)),
                run: openQuickLiveProviders
            },
            {
                mode: 'off',
                label: 'Off',
                mini: quickMenuMini('background', 'off'),
                run: function () { addQuickPick({ type: 'background', mode: 'off', label: 'Off' }); }
            }
        ];
        quickActionMenu('Add background shortcut', modes, { onBack: root });
    }

    function openQuickLiveProviders() {
        var available = window.LiveWallpaper && LiveWallpaper.switchableProviders
            ? LiveWallpaper.switchableProviders() : [];
        var providers = (window.LiveWallpaper && LiveWallpaper.PROVIDERS || [])
            .filter(function (provider) { return available.indexOf(provider.key) >= 0; });
        if (!providers.length) {
            UI.toast('No live photo sources are available');
            return;
        }
        quickActionMenu('Add live provider shortcut', providers.map(function (provider) {
            return {
                label: provider.label,
                value: 'Add',
                run: function () {
                    var sample = LiveWallpaper.providerPreview && LiveWallpaper.providerPreview(provider.key);
                    var preview = sample && (sample.thumb || sample.file) || '';
                    if (String(preview).indexOf('blob:') === 0) preview = '';
                    addQuickPick({
                        type: 'live-provider',
                        provider: provider.key,
                        label: liveProviderShortName(provider.key),
                        preview: preview
                    });
                }
            };
        }), { onBack: openQuickBackground });
    }

    function activateLiveProviderPick(pick) {
        if (!window.LiveWallpaper || !LiveWallpaper.switchableProviders ||
                LiveWallpaper.switchableProviders().indexOf(pick.provider) < 0) {
            UI.toast('Set up this live source in Background settings first');
            return;
        }
        var wallpaper = Prefs.get().wallpaper;
        var changed = wallpaper.liveProvider !== pick.provider;
        if (pick.provider === 'mix') {
            if (changed) LiveWallpaper.setMixMode(true);
        } else if (LiveWallpaper.selectLiveProvider(pick.provider) == null) {
            UI.toast('This live source is no longer available');
            return;
        }
        wallpaper.mode = 'live';
        Prefs.save();
        if (pick.provider === 'mix' && changed) LiveWallpaper.switchProvider();
        Wallpaper.ensureLive(true);
    }

    function playQuickSoma(id) {
        if (!window.SomaFM) {
            UI.toast('SomaFM is unavailable');
            return;
        }
        function resolveChannel(channels) {
            var channel = (channels || []).find(function (entry) { return entry.id === id; });
            if (!channel) {
                UI.toast('This SomaFM channel is no longer available');
                return;
            }
            UI.busy(SomaFM.resolve(channel)).then(function (urls) {
                if (!urls.length) {
                    UI.toast('Could not load this SomaFM channel');
                    return;
                }
                Music.setSomaChannel(channel, urls, true);
            }, function () { UI.toast('Could not load this SomaFM channel'); });
        }
        var cached = SomaFM.current ? SomaFM.current() : [];
        if (cached.some(function (entry) { return entry.id === id; })) resolveChannel(cached);
        else UI.busy(SomaFM.refresh()).then(resolveChannel, function () { resolveChannel(SomaFM.current()); });
    }

    function playQuickRadioList() {
        var stations = Music.customStations ? Music.customStations() : [];
        if (!stations.length) {
            UI.toast('Your list is empty');
            return;
        }
        if (Music.setRadioNav) Music.setRadioNav('list');
        var current = Prefs.get().music.radioId;
        var resume = stations.some(function (s) { return s.id === current; }) ? current : stations[0].id;
        Music.setRadio(resume, true);
    }

    function runQuickPick(pick) {
        if (!pick) return;
        if (pick.type === 'app') {
            launchApp({ id: pick.id, label: pick.label });
        } else if (pick.type === 'radio') {
            var stations = (Music.radioStations ? Music.radioStations() : []).concat(
                Music.customStations ? Music.customStations() : []);
            if (!stations.some(function (station) { return station.id === pick.id; })) {
                UI.toast('This radio station is no longer available');
                return;
            }
            Music.setRadio(pick.id, true);
        } else if (pick.type === 'soma') {
            playQuickSoma(pick.id);
        } else if (pick.type === 'radio-list') {
            playQuickRadioList();
        } else if (pick.type === 'live-provider') {
            activateLiveProviderPick(pick);
        } else if (pick.type === 'playlist') {
            var wasPlaying = Music.isPlaying();
            Music.setSource('playlist', { id: pick.id, name: pick.name || pick.label });
            if (!wasPlaying) Music.play();
        } else if (pick.type === 'console') {
            openInput({ hdmi: pick.hdmi, label: pick.label || ('HDMI ' + pick.hdmi), method: pick.method });
        } else if (pick.type === 'background') {
            var wallpaper = Prefs.get().wallpaper;
            wallpaper.mode = pick.mode;
            Prefs.save();
            if (pick.mode === 'live') Wallpaper.ensureLive(true);
            else Wallpaper.apply();
        } else if (pick.type === 'screensaver') {
            if (window.Screensaver && Screensaver.open) Screensaver.open();
        } else if (pick.type === 'tvsettings') {
            openTvSettings();
        } else if (pick.type === 'samsung-home') {
            if (window.Settings && Settings.openSamsungHome) Settings.openSamsungHome();
        }
    }

    function activateHome(item) {
        if (item.kind === 'app') launchApp(item);
        else if (item.kind === 'tvsettings') openTvSettings();
        else if (item.kind === 'all' || item.kind === 'quick-all-apps') UI.show('all');
        else if (item.kind === 'input') openInput(item);
        else if (item.kind === 'quick-pick') runQuickPick(item.pick);
        else if (item.kind === 'quick-pick-add') quickPickerRoot();
        else if (item.kind === 'add-console') openAddToConsoleRow();
        else if (item.kind === 'settings') UI.show('settings');
        else if (item.kind === 'music') {
            if (item.action === 'toggle') Music.toggle();
            else if (item.action === 'next') Music.next();
            else if (item.action === 'prev') Music.prev();
        }
    }

    // Hold OK on All apps: pin to Home (short OK still launches).
    function startHoldAddHome(el) {
        if (holdTimer || holdDone) return;
        holdEl = el;
        holdFired = false;
        holdTimer = setTimeout(function () {
            holdTimer = null;
            holdFired = true;
            holdDone = true;
            var target = holdEl;
            holdEl = null;
            var item = target && target._item;
            if (item) addAppToHome(item);
        }, HOLD_MS);
    }

    function applyInputStatus() {
        UI.children($('inputs-row')).concat(UI.children($('apps-row'))).forEach(function (tile) {
            if (!tile._item || tile._item.kind !== 'input') return;
            var on = state.hdmi[tile._item.hdmi] === true;
            if (tile._dot) tile._dot.classList.toggle('on', on);
            tile.classList.toggle('input-on', on);
            if (tile._portLabel) {
                tile._portLabel.textContent = on
                    ? ('Connected · HDMI ' + tile._item.hdmi)
                    : ('HDMI ' + tile._item.hdmi);
            }
        });
    }

    function refreshInputStatus() {
        var discovered = Inputs.hdmiInputs
            ? Inputs.hdmiInputs()
            : Inputs.hdmiPorts().then(function (ports) {
                return ports.map(function (port) { return { hdmi: port, name: '' }; });
            });
        var pending = discovered.then(function (devices) {
            // Only auto-fill when the user has never edited consoles (null). [] stays empty.
            if (!inputsOwned() && devices && devices.length) {
                var next = devices.map(function (device) { return inputSeed(device.hdmi, device.name); });
                var prev = state.discoveredInputs;
                var same = prev && prev.length === next.length &&
                    prev.every(function (p, i) {
                        return p.hdmi === next[i].hdmi && p.label === next[i].label && p.brand === next[i].brand;
                    });
                state.discoveredInputs = next;
                if (!same) renderHome();
            }
            return Inputs.hdmiStatus();
        });
        pending.then(function (status) {
            state.hdmi = status;
            applyInputStatus();
        }).catch(function (err) {
            log('Input status unavailable: ' + DevLog.errorText(err));
        });
    }

    function renderAll() {
        var grid = $('all-grid');
        grid.innerHTML = '';
        UI.resetScroll(grid);
        var items = Apps.allSorted(state.apps, state.showEverything);
        items.forEach(function (item) { grid.appendChild(appTile(item, true)); });
        $('all-count').textContent = items.length + ' apps';
    }

    // All apps can contain hundreds of entries. Keep the grid available for focus navigation,
    // but only decode/process native icons for the focused row and nearby rows.
    function warmAllIcons(focused) {
        var grid = $('all-grid');
        var tiles = UI.children(grid);
        var index = tiles.indexOf(focused);
        if (index < 0) return;
        var cols = window.Appearance && Appearance.gridCols ? Appearance.gridCols() : GRID_COLS;
        var row = Math.floor(index / cols);
        var rowCount = Math.ceil(tiles.length / cols);
        var first = Math.max(0, row - 1);
        var end = Math.min(rowCount, row + 3);
        for (var r = first; r < end; r++) {
            var from = r * cols;
            var to = Math.min(tiles.length, from + cols);
            for (var i = from; i < to; i++) {
                if (tiles[i]._loadIcon) {
                    tiles[i]._loadIcon();
                    tiles[i]._loadIcon = null;
                }
            }
        }
    }

    function renderLab() {
        var actions = [
            { label: 'Send installed app list to log', run: labDumpApps },
            { label: 'Read raw HDMI metadata', run: labReadInputs },
            { label: 'Open Samsung TV viewer only', run: function () { runLogged('Open TV viewer', Inputs.openViewer()); } }
        ];
        if (window.Sound) actions = actions.concat(Sound.actions());
        if (window.Weather) actions = actions.concat(Weather.actions());
        if (window.RenderProbe) actions = actions.concat(RenderProbe.actions());
        if (window.PlatformProbe) actions = actions.concat(PlatformProbe.actions());
        if (window.SystemInfo) actions = actions.concat(SystemInfo.actions());
        if (window.Music) actions = actions.concat(Music.actions());
        if (window.Subsonic) actions = actions.concat(Subsonic.actions());
        if (window.LiveWallpaper) actions = actions.concat(LiveWallpaper.actions());
        inputs().forEach(function (input) {
            var item = { kind: 'input', hdmi: input.hdmi, label: input.label };
            var name = input.label + ' (HDMI ' + input.hdmi + ')';
            actions.push({ label: name + ': switch + viewer', run: function () { openInput(item, 'switch+viewer'); } });
            actions.push({ label: name + ': switch only', run: function () { openInput(item, 'switch'); } });
            actions.push({ label: name + ': inside launcher', run: function () { openInput(item, 'inapp'); } });
        });
        var list = $('lab-list');
        list.innerHTML = '';
        UI.resetScroll(list);
        actions.forEach(function (a) {
            var li = el('li', '', a.label);
            li._item = { kind: 'lab', run: a.run };
            list.appendChild(li);
        });
        paintLabLog();
        DevLog.onLine(paintLabLog);
    }

    function paintLabLog() {
        var log = $('lab-log');
        if (!log) return;
        log.textContent = DevLog.lines().slice(-120).join('\n');
        log.scrollTop = log.scrollHeight;
    }

    // ---------- Actions

    function runLogged(what, promise) {
        log(what + '…');
        return UI.busy(promise).then(function (v) {
            log(what + ': ok');
            return v;
        }, function (err) {
            log(what + ': FAILED ' + DevLog.errorText(err));
            throw err;
        });
    }

    function launchApp(item) {
        runLogged('Launch ' + item.id, Apps.launch(item.id)).catch(function (err) {
            UI.toast('Could not open ' + item.label + ': ' + DevLog.errorText(err));
        });
    }

    function openTvSettings() {
        runLogged('TV Settings', Apps.openTvSettings()).catch(function (err) {
            UI.toast('Could not open TV Settings: ' + DevLog.errorText(err));
        });
    }

    function openInput(item, method) {
        method = method || item.method || cfg.inputMethod;
        runLogged('Input HDMI ' + item.hdmi + ' via ' + method, Inputs.open(item.hdmi, method)).then(function (result) {
            log('Current source now: ' + Inputs.describeSource(Inputs.current()));
            if (result === 'inapp') enterTvMode();
        }).catch(function (err) {
            UI.toast('Could not switch to ' + item.label + ': ' + DevLog.errorText(err));
        });
    }

    function enterTvMode() {
        state.tvMode = true;
        document.documentElement.classList.add('tv-mode');
    }

    function exitTvMode() {
        state.tvMode = false;
        document.documentElement.classList.remove('tv-mode');
        Inputs.hide().catch(function (err) { log('Hide input failed: ' + DevLog.errorText(err)); });
    }

    function labDumpApps() {
        runLogged('App list', Apps.getInstalledApps()).then(function (apps) {
            log('apps: ' + apps.length + ' total, ' + apps.filter(function (a) { return a.show; }).length + ' with show=true',
                apps.map(Apps.describe));
            UI.toast('Sent ' + apps.length + ' apps to the log');
        }).catch(function () {});
    }

    function labReadInputs() {
        runLogged('Inputs', Inputs.sources()).then(function (info) {
            var fmt = function (list) { return (list || []).map(Inputs.describeSource).join(', ') || 'none'; };
            var current = Inputs.current();
            var rawSources;
            var rawCurrent;
            try { rawSources = JSON.stringify(info); } catch (e) { rawSources = String(info); }
            try { rawCurrent = JSON.stringify(current); } catch (e2) { rawCurrent = String(current); }
            log('VIDEOSOURCE raw: ' + rawSources);
            log('Current source raw: ' + rawCurrent);
            log('connected: ' + fmt(info.connected));
            log('disconnected: ' + fmt(info.disconnected));
            log('current: ' + Inputs.describeSource(current));
        }).catch(function () {});
    }

    // ---------- Clock, data, lifecycle

    function updateClock() {
        var d = Appearance.now();
        var t = Appearance.time(d);
        $('time-main').textContent = t.time;
        $('time-suffix').textContent = t.suffix;
        $('date').textContent = Appearance.date(d);
    }

    function updateWeather() {
        var el = $('home-weather');
        var clock = document.querySelector('#home .clock');
        var sep = $('home-music-sep');
        if (!el) return;
        var w = window.Weather && Weather.current();
        var header = Prefs.get().homeHeader || {};
        var weatherVisible = !header.weather || header.weather.visible !== false;
        var showWeather = !!w && weatherVisible;
        el.classList.toggle('hidden', !showWeather);
        if (clock) clock.classList.toggle('with-weather', showWeather);
        if (sep) {
            sep.classList.toggle('hidden', !(w && clock && clock.classList.contains('with-music')));
        }
        if (!w) {
            updateHeaderSeparators();
            return;
        }
        $('home-wx-icon').innerHTML = w.icon;
        $('home-wx-temp').textContent = w.temp;
        $('home-wx-range').textContent = w.range;
        $('home-wx-detail').textContent = w.detail;
        var week = $('home-wx-week');
        week.innerHTML = '';
        (w.days || []).forEach(function (d) {
            var day = document.createElement('div');
            day.className = 'home-wx-day';
            day.innerHTML =
                '<div class="home-wx-day-label"></div>' +
                '<div class="home-wx-day-icon"></div>' +
                '<div class="home-wx-day-temps"></div>';
            day.querySelector('.home-wx-day-label').textContent = d.label;
            day.querySelector('.home-wx-day-icon').innerHTML = d.icon;
            day.querySelector('.home-wx-day-temps').innerHTML =
                String(d.max).replace('°', '') + '/<span>' + d.min + '</span>';
            week.appendChild(day);
        });
        fitWeekTemps();
        updateHeaderSeparators();
    }

    function updateHeaderSeparators() {
        var home = $('home');
        var nodes = [
            home && home.querySelector('.clock-main'),
            $('home-weather'),
            $('music-bar')
        ].filter(function (node) { return !!node; });
        nodes.forEach(function (node) { node.classList.remove('header-separator'); });
        var visible = nodes.filter(function (node) {
            if (node.classList.contains('hidden')) return false;
            if (node.classList.contains('clock-main')) return !home.classList.contains('clock-hidden');
            var clock = home.querySelector('.clock');
            if (node === $('home-weather')) return clock.classList.contains('with-weather');
            return clock.classList.contains('with-music');
        });
        visible.sort(function (a, b) {
            return (parseInt(a.style.order, 10) || 0) - (parseInt(b.style.order, 10) || 0);
        });
        visible.slice(1).forEach(function (node) { node.classList.add('header-separator'); });
        var header = Prefs.get().homeHeader || {};
        home.classList.toggle('music-only-header', visible.length === 1 && visible[0] === $('music-bar'));
        home.classList.toggle('music-right-header', Number(header.music && header.music.position) === 3);
        fitSoloHeaderRowToStats();
    }

    // Give the solo music row the stats row's natural width, without spreading its labels.
    function fitSoloHeaderRowToStats() {
        var home = $('home');
        if (!home) return;
        if (!home.classList.contains('music-only-header')) {
            home.style.removeProperty('--solo-row-width');
            return;
        }
        if (home.style.getPropertyValue('--solo-row-width')) return;
        var stats = $('home-system');
        if (!stats || stats.classList.contains('hidden') || !stats.firstElementChild ||
            !stats.lastElementChild) return;
        var stage = $('stage');
        var scale = stage && stage.offsetWidth
            ? stage.getBoundingClientRect().width / stage.offsetWidth : 1;
        if (!scale) scale = 1;
        var contentWidth = (stats.lastElementChild.getBoundingClientRect().right -
            stats.firstElementChild.getBoundingClientRect().left) / scale;
        if (contentWidth <= 0) return;
        home.style.setProperty('--solo-row-width', (contentWidth + 24).toFixed(2) + 'px');
        if (window.Music && Music.renderBar) Music.renderBar();
    }

    // Shrinks a day's max/min text just enough to fit its column (Fahrenheit's 3-digit highs —
    // "104°" — and double-digit negatives are the usual culprits). The text itself is never
    // clipped (see .home-wx-day-temps), so "fits" is judged against the day column's own width,
    // not the text's own box, which free-sizes to its content and can't measure its overflow.
    function fitWeekTemps() {
        UI.children($('home-wx-week')).forEach(function (day) {
            var el = day.querySelector('.home-wx-day-temps');
            if (!el) return;
            el.style.fontSize = '';
            var size = parseFloat(getComputedStyle(el).fontSize) || 18;
            var min = 13;
            var colWidth = day.clientWidth;
            var over = el.scrollWidth - colWidth;
            if (over <= 1 || size <= min) return;
            var ratio = colWidth / el.scrollWidth;
            size = Math.max(min, Math.floor(size * ratio));
            el.style.fontSize = size + 'px';
            if (size > min && el.scrollWidth > colWidth + 1) {
                el.style.fontSize = (size - 1) + 'px';
            }
        });
    }

    // ---------- Optional Home display: CPU / memory / storage, one line top-right of Home.
    // See system-info.js for what tizen.systeminfo actually exposes (no RAM bytes, no temperature).
    var SYS_REFRESH_MS = 4000;

    function systemStatsOn() {
        return !!(Prefs.get().appearance && Prefs.get().appearance.showSystem);
    }

    function sysLevelClass(fraction) {
        if (fraction >= 0.85) return 'critical';
        if (fraction >= 0.6) return 'warn';
        return '';
    }

    function setSysItem(itemEl, fraction, text) {
        if (!itemEl) return;
        itemEl.textContent = text;
        itemEl.className = 'home-sys-item' + (fraction != null ? (' ' + sysLevelClass(fraction)) : '');
    }

    var sysUnavailableLogged = false;

    function renderSystemStats(snap) {
        var cpu = snap.cpu;
        var cpuLoad = (cpu.ok && cpu.value && typeof cpu.value.load === 'number') ? cpu.value.load : null;
        setSysItem($('home-sys-cpu'), cpuLoad, 'CPU: ' + (cpuLoad != null ? SystemInfo.pct(cpuLoad) : 'n/a'));

        var mem = snap.memory;
        var status = mem.ok && mem.value && mem.value.status;
        var memLevel = status === 'CRITICAL' ? 1 : (status === 'WARNING' ? 0.7 : (status ? 0 : null));
        setSysItem($('home-sys-mem'), memLevel,
            'Memory: ' + (status ? (status.charAt(0) + status.slice(1).toLowerCase()) : 'n/a'));

        var units = (snap.storage.ok && snap.storage.value && snap.storage.value.units) || [];
        var unit = units[0];
        var usable = unit && typeof unit.capacity === 'number' && typeof unit.availableCapacity === 'number'
            && unit.capacity > 0;
        // The system partition alone can already use most of a TV's small flash storage, so a
        // used-percentage threshold turns yellow out of the box on plenty of healthy TVs. What
        // actually matters is how much room is left to write to — flagged in absolute MB instead:
        // yellow at 500 MB free, red at 100 MB free.
        var freeMB = usable ? unit.availableCapacity / (1024 * 1024) : null;
        var storageLevel = freeMB == null ? null : (freeMB <= 100 ? 1 : (freeMB <= 500 ? 0.7 : 0));
        setSysItem($('home-sys-storage'), storageLevel,
            'Storage: ' + (usable
                ? SystemInfo.gbPair(unit.capacity - unit.availableCapacity, unit.capacity)
                : 'n/a'));

        fitSoloHeaderRowToStats();

        // Once, not every tick: tells us from a real device whether this TV's sandboxed
        // systeminfo supports these aspects at all (see Settings → Advanced → System for detail).
        if (!sysUnavailableLogged && !cpu.ok && !mem.ok && !snap.storage.ok) {
            sysUnavailableLogged = true;
            DevLog.log('Home system stats: CPU/Memory/Storage all unavailable — ' +
                cpu.error + ' / ' + mem.error + ' / ' + snap.storage.error);
        }
    }

    function tickSystemStats() {
        if (!systemStatsOn() || !UI.isVisible('home') || !window.SystemInfo) return;
        SystemInfo.snapshot().then(function (snap) {
            if (!systemStatsOn() || !UI.isVisible('home')) return;
            renderSystemStats(snap);
        });
    }

    // Called once at boot and whenever the Appearance toggle changes.
    function updateSystemStats() {
        var el = $('home-system');
        var on = systemStatsOn();
        if (el) el.classList.toggle('hidden', !on);
        if (on) tickSystemStats();
    }

    // The TV takes ~4 s to list its ~450 apps, so Home is drawn from the last list we saw
    // and only redrawn if a fresh list differs.
    function readCache() {
        try {
            return JSON.parse(localStorage.getItem(CACHE_KEY));
        } catch (e) {
            return null;
        }
    }

    function writeCache(apps) {
        try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(apps));
        } catch (e) {
            // Without the cache we only lose the fast start.
        }
    }

    var listeners = [];

    function setApps(apps) {
        var sig = apps.map(function (a) { return a.id + '|' + a.name + '|' + a.show; }).join(',');
        if (sig === state.appsSig) return;
        state.appsSig = sig;
        state.apps = apps;
        renderHome();
        if (UI.isVisible('all')) UI.show('all', { back: true });
        listeners.forEach(function (fn) { fn(); });
    }

    function loadApps() {
        if (state.loadingApps) return Promise.resolve();
        state.loadingApps = true;
        state.lastFetch = Date.now();
        return Apps.getInstalledApps().then(function (apps) {
            var list = Apps.launchable(apps).map(function (a) {
                return { id: a.id, name: a.name, show: a.show, iconPath: a.iconPath || '' };
            });
            writeCache(list);
            if (document.hidden) state.pendingApps = list;
            else setApps(list);
        }).catch(function (err) {
            if (!document.hidden) UI.toast('Could not list apps: ' + DevLog.errorText(err));
            log('App list failed: ' + DevLog.errorText(err));
        }).then(function () {
            state.loadingApps = false;
        });
    }

    function refreshAppsIfDue() {
        if (state.tvMode ||
                (window.Screensaver && Screensaver.isOpen && Screensaver.isOpen())) return;
        if (Date.now() - state.lastFetch >= REFRESH_AFTER_MS) loadApps();
    }

    function registerKeys() {
        try {
            tizen.tvinputdevice.registerKeyBatch(['ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue']);
        } catch (e) {
            log('Colour keys unavailable: ' + DevLog.errorText(e));
        }
    }

    function registerViews() {
        UI.register('home', {
            el: $('home'),
            startRow: 1,
            wrap: true,
            // Catches photo / live changes made in Settings so Quick picks thumbnails
            // reflect them as soon as Home is shown again (not just on the next app refresh).
            onShow: function () {
                resetGearIdleTimer();
                if (shelfMode() === 'quick') renderHome();
                tickSystemStats();
                fitWeekTemps();
            },
            hints: function () {
                if (rearrange.active) {
                    var movingQuickItem = rearrange.kind === 'quick' && rearrange.items
                        ? rearrange.items[rearrange.index] : null;
                    var moveHints = [['◀▶', 'Move']];
                    if (!isQuickAllApps(movingQuickItem)) moveHints.push(['▼', 'Remove']);
                    if (rearrange.kind !== 'quick' && rearrange.index >= 0) {
                        moveHints.push(['▲', 'Options']);
                    } else if (rearrange.kind === 'quick' && rearrange.index >= 0) {
                        var pickMoving = rearrange.items[rearrange.index];
                        if (pickMoving && pickMoving.type === 'console') moveHints.push(['▲', 'Options']);
                    }
                    moveHints.push(['OK', 'Done'], ['Back', 'Cancel']);
                    return moveHints;
                }
                var el = document.querySelector('#home .focused');
                var item = el && el._item;
                var ok = 'Open';
                if (item && item.kind === 'settings') ok = 'Settings';
                else if (item && item.kind === 'quick-all-apps') ok = 'All apps';
                else if (item && item.kind === 'music') {
                    if (item.action === 'next') ok = 'Next';
                    else if (item.action === 'prev') ok = 'Previous';
                    else ok = (Music.isPlaying && Music.isPlaying()) ? 'Pause' : 'Play';
                } else if (item && item.kind === 'input') ok = 'Switch';
                else if (item && (item.kind === 'add-console' || item.kind === 'quick-pick-add')) ok = 'Add';
                // ▲ Settings only when Up from gear/music opens Settings (not from apps/consoles).
                var hints = [['OK', ok]];
                if (isTopChrome(el)) hints.push(['▲', 'Settings']);
                var rail = item && ['input', 'quick-pick', 'quick-pick-add', 'quick-all-apps'].indexOf(item.kind) >= 0
                    ? $('inputs-row')
                    : (item && ['app', 'tvsettings', 'all'].indexOf(item.kind) >= 0 ? $('apps-row') : null);
                if (shelfOverflows(rail)) hints.push(['◀▶', 'Browse']);
                if (canRearrange(item)) hints.splice(1, 0, ['Hold OK', 'Options']);
                return hints;
            },
            rows: function () {
                // Clock / weather are display-only — configure in Settings.
                var top = [];
                if (window.Music && Music.barVisible()) {
                    top.push($('music-btn-prev'), $('music-btn-play'), $('music-btn-next'));
                }
                top.push($('gear'));
                var rowsOut = [top];
                if (appsVisible()) rowsOut = rowsOut.concat(appsFocusRows());
                var inputsSection = $('inputs-section');
                if (inputsSection && !inputsSection.classList.contains('hidden')) {
                    if (shelfMode() === 'quick') rowsOut = rowsOut.concat(quickFocusRows());
                    else rowsOut.push(UI.children($('inputs-row')));
                }
                return rowsOut;
            },
            activate: activateHome,
            // Home is the root: Back cancels rearrange, otherwise does nothing.
            onBack: function () {
                if (rearrange.active) {
                    cancelRearrange();
                    return true;
                }
                return true;
            },
            // ▲ hint is Settings: from apps/consoles Up still moves to the top row; on the top
            // row (gear / music) Up opens Settings instead of doing nothing at the edge.
            // Hold OK on an app/console starts rearrange; while moving, ◀▶ swap and OK places.
            onKey: function (k) {
                if (rearrange.active) {
                    if (k === KEY.LEFT) return rearrangeMove(-1);
                    if (k === KEY.RIGHT) return rearrangeMove(1);
                    if (k === KEY.DOWN) return rearrangeRemove();
                    if (k === KEY.UP) {
                        if (rearrange.kind !== 'quick' && rearrange.index >= 0) {
                            return openRearrangeOptions();
                        }
                        if (rearrange.kind === 'quick' && rearrange.index >= 0) {
                            var movingItem = rearrange.items[rearrange.index];
                            if (movingItem && movingItem.type === 'console') {
                                return openConsoleOptionsForQuick();
                            }
                        }
                        return true;
                    }
                    if (k === KEY.ENTER) {
                        // Ignore repeats from the same hold that entered move mode.
                        if (rearrange.armed) commitRearrange();
                        return true;
                    }
                    return false;
                }
                if (k === KEY.ENTER) {
                    var focused = document.querySelector('#home .focused');
                    if (canRearrange(focused && focused._item) && rearrangeIndexFor(focused) >= 0) {
                        // Swallow repeats while the key is down / after a hold already fired.
                        if (holdTimer || holdDone) return true;
                        startHold(focused);
                        return true;
                    }
                    return false;
                }
                if (k !== KEY.UP) return false;
                var el = document.querySelector('#home .focused');
                if (isTopChrome(el)) {
                    UI.show('settings');
                    return true;
                }
                return false;
            },
            onFocus: function (el) {
                resetGearIdleTimer();
                if (window.Music) {
                    if (isMusicControl(el)) Music.showFull();
                    else if (Music.releaseFull) Music.releaseFull();
                }
                syncAllShelfMore();
                if (UI.refreshHints) UI.refreshHints();
            }
        });
        $('gear')._item = { kind: 'settings' };

        document.addEventListener('keydown', function (e) {
            if (!UI.isVisible('home')) return;
            if (e.keyCode === KEY.UP || e.keyCode === KEY.DOWN ||
                e.keyCode === KEY.LEFT || e.keyCode === KEY.RIGHT) {
                resetGearIdleTimer();
            }
        });

        document.addEventListener('keyup', function (e) {
            if (e.keyCode !== KEY.ENTER) return;
            if (rearrange.active) rearrange.armed = true;
            if (holdTimer && holdEl) {
                var target = holdEl;
                var fired = holdFired;
                clearHold();
                if (!fired) {
                    var item = target && target._item;
                    if (item && UI.isVisible('home') && !rearrange.active) activateHome(item);
                    else if (item && UI.isVisible('all') && item.kind === 'app') launchApp(item);
                }
            }
            holdDone = false;
            holdFired = false;
            holdEl = null;
        });

        UI.register('all', {
            el: $('all'),
            wrap: true,
            rows: function () {
                var cols = window.Appearance && Appearance.gridCols ? Appearance.gridCols() : GRID_COLS;
                return UI.chunk(UI.children($('all-grid')), cols);
            },
            onShow: renderAll,
            onFocus: warmAllIcons,
            activate: launchApp,
            onKey: function (k) {
                if (k !== KEY.ENTER) return false;
                var focused = document.querySelector('#all .focused');
                var item = focused && focused._item;
                if (!item || item.kind !== 'app') return false;
                if (holdTimer || holdDone) return true;
                startHoldAddHome(focused);
                return true;
            },
            hints: function () {
                return [['OK', 'Open'], ['Hold OK', 'Add to Home'], ['Back', 'Home']];
            }
        });

        UI.register('lab', {
            el: $('lab'),
            wrap: true,
            rows: function () {
                var log = $('lab-log');
                return UI.children($('lab-list')).map(function (li) { return [li, log]; });
            },
            activate: function (item) { if (item && item.run) item.run(); },
            onFocus: function () { UI.refreshHints(); },
            onKey: function (k) {
                var log = $('lab-log');
                // Actions column: ◀ backs to Settings (same as other settings pages).
                if (k === KEY.LEFT && UI.atRowStart && UI.atRowStart()) {
                    UI.back();
                    return true;
                }
                if (!log || !log.classList.contains('focused')) return false;
                if (k === KEY.UP) {
                    log.scrollTop = Math.max(0, log.scrollTop - 56);
                    if (window.Sound) Sound.play('move');
                    return true;
                }
                if (k === KEY.DOWN) {
                    var max = Math.max(0, log.scrollHeight - log.clientHeight);
                    log.scrollTop = Math.min(max, log.scrollTop + 56);
                    if (window.Sound) Sound.play(log.scrollTop >= max ? 'edge' : 'move');
                    return true;
                }
                return false;
            },
            hints: function () {
                var back = window.SettingsCore && SettingsCore.backPair
                    ? SettingsCore.backPair('Settings')
                    : ['Back', 'Settings'];
                var log = $('lab-log');
                if (log && log.classList.contains('focused')) {
                    return [['▲▼', 'Scroll'], ['◀', 'Actions'], back];
                }
                return [['OK', 'Run'], ['▶', 'Log'], ['◀', 'Back'], back];
            }
        });
    }

    function init() {
        registerKeys();
        registerViews();
        registerQuickPickManage();
        registerConsoleManage();
        UI.setKeyHook(function (k) {
            if (state.tvMode) {
                if (k === KEY.BACK || k === KEY.ESC || k === KEY.BACKSPACE) exitTvMode();
                return true;
            }
            return false;
        });
        Appearance.apply();
        updateClock();
        updateWeather();
        updateSystemStats();
        setInterval(updateClock, 10000);
        setInterval(tickSystemStats, SYS_REFRESH_MS);
        // Refresh the local installed-app catalog while background-support keeps the WebView warm.
        // Avoid HDMI/screen saver; hidden results are cached and painted only when we resume.
        setInterval(refreshAppsIfDue, 60 * 1000);
        if (window.Weather) {
            Weather.onUpdate(function () {
                updateWeather();
                updateClock();
            });
        }
        renderLab();
        var cached = readCache();
        if (cached && cached.length) setApps(cached);
        else renderHome();
        UI.show('home');
        Wallpaper.start();

        document.addEventListener('visibilitychange', function () {
            if (document.hidden) {
                if (state.tvMode) exitTvMode();
                return;
            }
            // Apply any app list fetched while hidden only after the launcher is visible.
            if (state.pendingApps) {
                var pendingApps = state.pendingApps;
                state.pendingApps = null;
                setApps(pendingApps);
            }
            // Cheap DOM first so the compositor can show the existing Home frame.
            updateClock();
            updateWeather();
            tickSystemStats();
            refreshInputStatus();
            // Network / wallpaper rotate after a beat — competing with resume was linked to
            // multi-second Home activate and FPS 0 while Unsplash/media work ran.
            setTimeout(function () {
                if (document.hidden) return;
                if (window.Weather) Weather.refresh();
                if (UI.isVisible('home')) Wallpaper.homeShown();
            }, 250);
            if (Date.now() - state.lastFetch > REFRESH_AFTER_MS) setTimeout(loadApps, 1500);
        });
        // With a cache, let the first frames and key presses through before the slow app list.
        setTimeout(loadApps, cached ? 2000 : 0);
        refreshInputStatus();
        log('Launcher started');
    }

    window.Home = {
        init: init,
        apps: function () { return state.apps; },
        homeItems: homeItems,
        setHomeItems: setHomeItems,
        inputs: inputs,
        setInputs: setInputs,
        appsVisible: appsVisible,
        setAppsVisible: setAppsVisible,
        shelfLabelsVisible: shelfLabelsVisible,
        setShelfLabelsVisible: setShelfLabelsVisible,
        shelfMode: shelfMode,
        setShelfMode: setShelfMode,
        quickCols: quickCols,
        quickCapacity: quickCapacity,
        quickPicks: quickPicks,

        hdmiStatus: function () { return state.hdmi; },
        // An HDMI input shown inside the launcher: no screen saver over it.
        tvMode: function () { return state.tvMode; },
        refreshInputStatus: refreshInputStatus,
        render: renderHome,
        renderLab: renderLab,
        updateClock: updateClock,
        updateWeather: updateWeather,
        updateHeaderSeparators: updateHeaderSeparators,
        updateSystemStats: updateSystemStats,
        reloadApps: loadApps,
        miniTile: miniTile,
        miniInputTile: miniInputTile,
        onAppsChanged: function (fn) { listeners.push(fn); }
    };
})();
