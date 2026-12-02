/* Clock, date and font settings (Prefs.appearance). */
(function () {
    'use strict';

    var FONTS = [
        { key: 'manrope', label: 'Manrope', family: '"Manrope"' },
        { key: 'inter', label: 'Inter', family: '"Inter"' },
        { key: 'outfit', label: 'Outfit', family: '"Outfit"' },
        { key: 'dm-sans', label: 'DM Sans', family: '"DM Sans"' }
    ];

    var LOCALES = [
        { key: 'en-GB', label: 'English' },
        { key: 'es-ES', label: 'Español' },
        { key: 'fr-FR', label: 'Français' }
    ];

    var FALLBACK = ', "SamsungOne", "Helvetica Neue", Arial, sans-serif';

    // ---------- Sync with internet (Settings → Appearance → Clock)
    //
    // Tizen web apps have no raw UDP socket API, so real NTP isn't reachable from here — the
    // practical equivalent is reading an accurate "now" out of a plain HTTPS response instead.
    // That timestamp has to come from the response BODY, not a header: CORS only lets JS read a
    // small safelisted set of response headers on a cross-origin request (Content-Type, Content-
    // Length, etc.) — `Date` isn't on that list, and almost no API bothers to explicitly expose it
    // (Open-Meteo, which this used at first, does not either) — so `getResponseHeader('Date')`
    // silently returns null forever and the sync looks like it's doing nothing. A JSON body with
    // the time in it has no such restriction once CORS allows the response at all.
    // worldtimeapi.org first (fine-grained unixtime); timeapi.io as a fallback if that one's down
    // (any single free provider can have outages) — both return the time in the JSON body so
    // neither depends on a header CORS might hide.
    var NET_PROVIDERS = [
        {
            url: 'https://worldtimeapi.org/api/timezone/Etc/UTC',
            parse: function (data) {
                if (data && typeof data.unixtime === 'number') return data.unixtime * 1000;
                if (data && data.utc_datetime) return Date.parse(data.utc_datetime);
                return NaN;
            }
        },
        {
            url: 'https://timeapi.io/api/time/current/zone?timeZone=UTC',
            parse: function (data) {
                // dateTime has no timezone suffix (ambiguous for Date.parse) — build it explicitly.
                if (!data || typeof data.year !== 'number') return NaN;
                return Date.UTC(
                    data.year, data.month - 1, data.day,
                    data.hour, data.minute, data.seconds, data.milliSeconds || 0
                );
            }
        }
    ];
    var NET_RESYNC_MS = 60 * 60 * 1000;   // re-check hourly — the TV clock does not drift fast
    var NET_RETRY_MS = 5 * 60 * 1000;
    var NET_TIMEOUT_MS = 8000;
    var netOffsetMs = 0;
    var netSyncing = false;
    var netLastSync = 0;
    var netLastAttempt = 0;

    function netClockOn() { return !!prefs().netClock; }

    function tryNetProvider(i) {
        if (i >= NET_PROVIDERS.length) {
            netSyncing = false;
            return;
        }
        var provider = NET_PROVIDERS[i];
        var sentAt = Date.now();
        var xhr = new XMLHttpRequest();
        try {
            xhr.open('GET', provider.url, true);
        } catch (e) {
            tryNetProvider(i + 1);
            return;
        }
        xhr.timeout = NET_TIMEOUT_MS;
        xhr.onload = function () {
            var serverMs = NaN;
            try {
                serverMs = provider.parse(JSON.parse(xhr.responseText));
            } catch (e) {
                serverMs = NaN;
            }
            if (isNaN(serverMs)) {
                tryNetProvider(i + 1);
                return;
            }
            netSyncing = false;
            // Half the round trip as a rough one-way-latency correction (same idea NTP itself uses).
            var rtt = Date.now() - sentAt;
            netOffsetMs = (serverMs + rtt / 2) - Date.now();
            netLastSync = Date.now();
            if (window.DevLog) DevLog.log('Clock: synced with internet, offset ' + Math.round(netOffsetMs / 1000) + 's');
        };
        xhr.onerror = function () { tryNetProvider(i + 1); };
        xhr.ontimeout = function () { tryNetProvider(i + 1); };
        xhr.send();
    }

    // Fire-and-forget: called opportunistically from now(), never blocks the caller.
    function syncNetClock() {
        if (!netClockOn() || netSyncing) return;
        var since = Date.now() - (netLastSync || 0);
        if (netLastSync && since < NET_RESYNC_MS) return;
        if (netLastAttempt && Date.now() - netLastAttempt < NET_RETRY_MS) return;
        netSyncing = true;
        netLastAttempt = Date.now();
        tryNetProvider(0);
    }

    function setNetClock(on) {
        prefs().netClock = !!on;
        Prefs.save();
        if (on) {
            netLastSync = 0;
            netLastAttempt = 0;
            syncNetClock();
        } else {
            netOffsetMs = 0;
        }
    }

    // Short status line for the Settings row — makes it visible that a check actually ran and
    // what it found, instead of the toggle being a vague "trust me" switch.
    function netClockStatus() {
        if (!netClockOn()) return null;
        if (netSyncing && !netLastSync) return 'Checking…';
        if (!netLastSync) return 'Not checked yet.';
        var ago = Math.round((Date.now() - netLastSync) / 60000);
        var when = ago < 1 ? 'just now' : (ago === 1 ? '1 minute ago' : ago + ' minutes ago');
        var secs = Math.round(netOffsetMs / 1000);
        var drift = Math.abs(secs) < 1
            ? 'the TV\u2019s own clock was already correct'
            : ('the TV\u2019s own clock was off by ' + Math.abs(secs) + 's — now corrected');
        return 'Checked ' + when + ': ' + drift + '.';
    }

    // The TV's own clock, corrected by the internet offset when Sync with internet is on.
    function now() {
        syncNetClock();
        return netClockOn() ? new Date(Date.now() + netOffsetMs) : new Date();
    }

    function prefs() { return Prefs.get().appearance; }

    function font(key) {
        return FONTS.find(function (f) { return f.key === key; }) || FONTS[0];
    }

    function pad(n) { return String(n).padStart(2, '0'); }

    // Manual override (Settings → Appearance → Clock → Time zone) wins; otherwise the Weather
    // place's timezone when set; otherwise the TV's own local zone.
    //
    // The manual override is a plain hour offset (prefs().timezone, null = Automatic), applied
    // with Date arithmetic rather than through Intl's timeZone option — embedded ICU builds (this
    // one included, on some Tizen versions) often trim "Etc/GMT±N" out of their bundled timezone
    // database even though they keep named city zones, so looking one up could silently throw and
    // fall straight through to TV-local time with no visible error. Plain arithmetic always works.
    //
    // Fixed offsets never observe daylight saving on their own (that's how they're defined) — the
    // separate "Daylight saving" toggle adds the hour back in manually, the same way a simple
    // router/DVR/camera's own manual time zone setting works.
    function clockOffsetHours() {
        var p = prefs();
        if (typeof p.timezone !== 'number') return null;
        var h = p.timezone + (p.timezoneDst ? 1 : 0);
        if (h > 14) h = 14;
        if (h < -12) h = -12;
        return h;
    }

    // Named IANA zone from the Weather place — only consulted when no manual offset is set.
    function clockZone() {
        return (window.Weather && Weather.timeZone && Weather.timeZone()) || undefined;
    }

    // Returns { time: '16:05', suffix: '' } or { time: '4:05', suffix: 'PM' }.
    function time(d) {
        var twelve = prefs().clock === '12h';
        var fixed = clockOffsetHours();
        if (fixed != null) {
            var shifted = new Date(d.getTime() + fixed * 3600000);
            var hh = shifted.getUTCHours();
            var mm = shifted.getUTCMinutes();
            if (twelve) {
                return { time: (hh % 12 || 12) + ':' + pad(mm), suffix: hh < 12 ? 'AM' : 'PM' };
            }
            return { time: pad(hh) + ':' + pad(mm), suffix: '' };
        }
        var tz = clockZone();
        if (tz) {
            try {
                var parts = new Intl.DateTimeFormat('en-GB', {
                    timeZone: tz,
                    hour: 'numeric',
                    minute: '2-digit',
                    hourCycle: twelve ? 'h12' : 'h23'
                }).formatToParts(d);
                var hour = '';
                var minute = '';
                var period = '';
                parts.forEach(function (p) {
                    if (p.type === 'hour') hour = p.value;
                    else if (p.type === 'minute') minute = p.value;
                    else if (p.type === 'dayPeriod') period = p.value;
                });
                if (twelve) {
                    return { time: hour + ':' + minute, suffix: (period || '').toUpperCase() };
                }
                return { time: pad(parseInt(hour, 10)) + ':' + minute, suffix: '' };
            } catch (e) {
                // Fall through to TV-local time if the zone string is unknown.
            }
        }
        if (prefs().clock === '12h') {
            var h = d.getHours() % 12 || 12;
            return { time: h + ':' + pad(d.getMinutes()), suffix: d.getHours() < 12 ? 'AM' : 'PM' };
        }
        return { time: pad(d.getHours()) + ':' + pad(d.getMinutes()), suffix: '' };
    }

    function date(d) {
        try {
            var opts = { weekday: 'long', day: 'numeric', month: 'long' };
            var base = d;
            var fixed = clockOffsetHours();
            if (fixed != null) {
                // Shift the instant by the offset, then read it back out as UTC — avoids relying
                // on Intl recognising the offset as a named zone (see clockOffsetHours above).
                base = new Date(d.getTime() + fixed * 3600000);
                opts.timeZone = 'UTC';
            } else {
                var tz = clockZone();
                if (tz) opts.timeZone = tz;
            }
            var text = base.toLocaleDateString(prefs().locale, opts);
            return text.charAt(0).toUpperCase() + text.slice(1);
        } catch (e) {
            return d.toDateString();
        }
    }

    function resolveFocus(p) {
        if (p.focus === 'scale' || p.focus === 'ring') return p.focus;
        return 'both';
    }

    function gridCols() {
        return prefs().tiles === 'compact' ? 6 : 5;
    }

    // Two rows only with Compact tiles — Comfortable stays a single shelf row.
    function homeRows() {
        var p = prefs();
        if (p.tiles !== 'compact') return 1;
        return Number(p.homeRows) === 2 ? 2 : 1;
    }

    function apply() {
        var p = prefs();
        // Comfortable + two rows is invalid; keep Comfortable as one row.
        if (p.tiles !== 'compact' && Number(p.homeRows) === 2) {
            p.homeRows = 1;
            if (window.Prefs && Prefs.save) Prefs.save();
        }
        document.documentElement.style.setProperty('--font', font(p.font).family + FALLBACK);
        var home = document.getElementById('home');
        home.classList.toggle('names-focused', p.names === 'focused');
        home.classList.toggle('names-never', p.names === 'never');
        home.classList.toggle('no-date', !p.showDate);
        var header = Prefs.get().homeHeader || {};
        var clockHeader = header.clock || { position: 2, visible: true };
        home.classList.toggle('clock-hidden', clockHeader.visible === false);
        home.classList.toggle('clock-small', p.clockSize === 'small');
        home.classList.toggle('clock-large', p.clockSize === 'large');
        var headerNodes = {
            clock: home.querySelector('.clock-main'),
            weather: home.querySelector('.home-weather'),
            music: home.querySelector('.music-bar')
        };
        Object.keys(headerNodes).forEach(function (name) {
            var item = header[name] || {};
            if (headerNodes[name]) headerNodes[name].style.order = String(item.position || 1);
        });
        home.classList.toggle('header-plate-off', p.homePlate === false);
        var screensaver = document.getElementById('screensaver');
        if (screensaver) screensaver.classList.toggle('clock-hidden', clockHeader.visible === false);
        var root = document.documentElement;
        var focus = resolveFocus(p);
        root.classList.remove('motion-full', 'motion-reduced', 'motion-off', 'focus-off');
        root.classList.toggle('focus-both', focus === 'both');
        root.classList.toggle('focus-scale', focus === 'scale');
        root.classList.toggle('focus-ring', focus === 'ring');
        var tiles = p.tiles === 'compact' ? 'compact' : 'comfortable';
        root.classList.toggle('tiles-comfortable', tiles === 'comfortable');
        root.classList.toggle('tiles-compact', tiles === 'compact');
    }

    window.Appearance = {
        FONTS: FONTS,
        LOCALES: LOCALES,
        font: font,
        gridCols: gridCols,
        homeRows: homeRows,
        time: time,
        date: date,
        clockZone: clockZone,
        clockOffsetHours: clockOffsetHours,
        now: now,
        netClockOn: netClockOn,
        netClockStatus: netClockStatus,
        setNetClock: setNetClock,
        apply: apply
    };
})();
