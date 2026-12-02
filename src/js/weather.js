/*
 * Weather for the screen saver, from Open-Meteo. No API key, free for non-commercial use.
 *
 * Place and unit live in Prefs (Settings → Weather). config.js only supplies defaults.
 * Place is Off, Automatic (IP detect on start), or a custom lat/lon/label from search.
 * When a place is set, its IANA timezone is stored and Home / screen saver clocks follow it.
 *
 * There is no polling. Even with background-support enabled we idle behind other apps, so a
 * timer would be rude; the reading is refreshed when something is about to show it, and never
 * more than once an hour. The last reading is cached in localStorage so the screen saver opens
 * with real numbers rather than a blank corner, even after the TV has been off.
 */
(function () {
    'use strict';

    var STORE_KEY = 'arn0.weather.v5';
    var ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
    var GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';
    var IP_ENDPOINTS = [
        'https://ipwho.is/',
        'https://ipapi.co/json/'
    ];
    var FRESH_MS = 60 * 60 * 1000;
    var USABLE_MS = 3 * 60 * 60 * 1000;
    var TIMEOUT_MS = 8000;
    var RETRY_MS = 10 * 60 * 1000;

    function group(code) {
        if (code <= 1) return 'clear';
        if (code <= 3) return 'cloudy';
        if (code <= 48) return 'fog';
        if (code <= 57) return 'drizzle';
        if (code <= 67) return 'rain';
        if (code <= 77) return 'snow';
        if (code <= 84) return 'showers';
        if (code <= 86) return 'snow';
        return 'storm';
    }

    var LABELS = {
        'en-GB': {
            clear: 'Clear', cloudy: 'Cloudy', fog: 'Fog', drizzle: 'Drizzle',
            rain: 'Rain', showers: 'Showers', snow: 'Snow', storm: 'Thunderstorm'
        },
        'es-ES': {
            clear: 'Despejado', cloudy: 'Nublado', fog: 'Niebla', drizzle: 'Llovizna',
            rain: 'Lluvia', showers: 'Chubascos', snow: 'Nieve', storm: 'Tormenta'
        },
        'fr-FR': {
            clear: 'Dégagé', cloudy: 'Nuageux', fog: 'Brouillard', drizzle: 'Bruine',
            rain: 'Pluie', showers: 'Averses', snow: 'Neige', storm: 'Orage'
        }
    };

    var CLOUD = 'M7.5 18.5h9a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.5-1A3.75 3.75 0 0 0 7.5 18.5z';
    var SUN = '<circle cx="12" cy="13" r="3.8"/>' +
        '<path d="M12 7.8V5.6M12 18.2v2.2M6.8 13H4.6M17.2 13h2.2' +
        'M9.3 10.3L7.1 8.1M14.7 15.7l2.2 2.2M14.7 10.3l2.2-2.2M9.3 15.7L7.1 17.9"/>';

    var ICONS = {
        clear: SUN,
        cloudy: '<path d="' + CLOUD + '"/>',
        fog: '<path d="' + CLOUD + '"/><path d="M5 21h5M14 21h5"/>',
        drizzle: '<path d="' + CLOUD + '"/><path d="M10 21v1M14 21v1"/>',
        rain: '<path d="' + CLOUD + '"/><path d="M9 20.5v2.5M12.5 20.5v2.5M16 20.5v2.5"/>',
        showers: '<path d="' + CLOUD + '"/><path d="M9.5 20.5L8 23M13 20.5L11.5 23M16.5 20.5L15 23"/>',
        snow: '<path d="' + CLOUD + '"/><path d="M9 21.5h.01M12.5 22.5h.01M16 21.5h.01"/>',
        storm: '<path d="' + CLOUD + '"/><path d="M13 19.5l-3 3.5h4l-2.5 3"/>'
    };

    function icon(name) {
        return '<svg viewBox="0 0 24 26" fill="none" stroke="currentColor" stroke-width="1.6" ' +
            'stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || ICONS.cloudy) +
            '</svg>';
    }

    // ---------- Configuration (Prefs, with config.js as seed for defaults)

    function configDefaults() {
        return (window.LAUNCHER_CONFIG && window.LAUNCHER_CONFIG.weather) || {};
    }

    function prefsWeather() {
        return Prefs.get().weather;
    }

    function coords() {
        var p = prefsWeather();
        if (p.place !== 'custom' && p.place !== 'auto') return null;
        if (typeof p.latitude === 'number' && typeof p.longitude === 'number') {
            return { latitude: p.latitude, longitude: p.longitude, unit: p.unit };
        }
        return null;
    }

    function configured() {
        return !!coords();
    }

    function headerVisible() {
        var header = Prefs.get().homeHeader || {};
        return !header.weather || header.weather.visible !== false;
    }

    function enabled() {
        return headerVisible() && prefsWeather().place !== 'off';
    }

    // Seed prefs.weather from config.js when the user has not chosen a place yet.
    function seedFromConfig(target) {
        var c = configDefaults();
        target.unit = c.unit === 'fahrenheit' ? 'fahrenheit' : 'celsius';
        if (typeof c.latitude === 'number' && typeof c.longitude === 'number') {
            target.place = 'custom';
            target.latitude = c.latitude;
            target.longitude = c.longitude;
            target.label = typeof c.label === 'string' ? c.label : null;
        } else {
            // No fixed coords in config → Automatic (IP lookup on start).
            target.place = 'auto';
            target.latitude = null;
            target.longitude = null;
            target.label = null;
            target.timezone = null;
        }
        return target;
    }

    // quiet: skip listeners (caller will notify), e.g. mid forecast accept.
    function setTimezone(tz, quiet) {
        var p = prefsWeather();
        var next = typeof tz === 'string' && tz ? tz : null;
        if (p.timezone === next) return false;
        p.timezone = next;
        Prefs.save();
        if (!quiet) listeners.forEach(function (fn) { fn(); });
        return true;
    }

    function timeZone() {
        if (!enabled()) return null;
        return prefsWeather().timezone || null;
    }

    function applyDetected(loc) {
        var p = prefsWeather();
        p.place = 'auto';
        p.latitude = loc.latitude;
        p.longitude = loc.longitude;
        p.label = loc.label || null;
        if (loc.timezone) p.timezone = loc.timezone;
        Prefs.save();
        clearReading();
        lastFailure = 0;
        refresh(true);
        listeners.forEach(function (fn) { fn(); });
    }

    // IP lookup when place is Automatic and we do not yet have coordinates.
    function ensureAuto() {
        var p = prefsWeather();
        if (!enabled() || p.place !== 'auto') return;
        if (configured()) {
            refresh();
            return;
        }
        DevLog.log('Weather: detecting location…');
        detectLocation(function (err, loc) {
            if (!enabled()) return;
            if (err || !loc) {
                DevLog.log('Weather auto-detect failed: ' + (err || 'unknown'));
                return;
            }
            DevLog.log('Weather: auto → ' + (loc.label || (loc.latitude + ',' + loc.longitude)));
            applyDetected(loc);
        });
    }

    function getJson(url, done) {
        var xhr = new XMLHttpRequest();
        xhr.open('GET', url, true);
        xhr.timeout = TIMEOUT_MS;
        xhr.onload = function () {
            if (xhr.status < 200 || xhr.status >= 300) {
                done('HTTP ' + xhr.status);
                return;
            }
            try {
                done(null, JSON.parse(xhr.responseText));
            } catch (e) {
                done('bad JSON');
            }
        };
        xhr.onerror = function () { done('request failed'); };
        xhr.ontimeout = function () { done('request timed out'); };
        xhr.send();
    }

    function formatPlaceLabel(name, admin, country) {
        var parts = [name, admin, country].filter(Boolean);
        // Drop duplicate admin when it repeats the city name (e.g. Tirana / Tirana / Albania).
        var out = [];
        parts.forEach(function (p) {
            if (!out.length || out[out.length - 1].toLowerCase() !== String(p).toLowerCase()) {
                out.push(p);
            }
        });
        return out.join(', ');
    }

    function parseIpLocation(data) {
        if (!data || data.success === false) return null;
        var lat = data.latitude;
        var lon = data.longitude;
        if (typeof lat !== 'number' || typeof lon !== 'number') return null;
        if (!isFinite(lat) || !isFinite(lon)) return null;
        var label = formatPlaceLabel(data.city, data.region || data.region_code, data.country);
        if (!label) label = lat.toFixed(2) + ', ' + lon.toFixed(2);
        var tz = null;
        if (typeof data.timezone === 'string') tz = data.timezone;
        else if (data.timezone && typeof data.timezone.id === 'string') tz = data.timezone.id;
        return { latitude: lat, longitude: lon, label: label, timezone: tz };
    }

    function detectLocation(done) {
        var i = 0;
        function tryNext(err) {
            if (i >= IP_ENDPOINTS.length) {
                done(err || 'location lookup failed');
                return;
            }
            var url = IP_ENDPOINTS[i++];
            getJson(url, function (e, data) {
                if (e) {
                    tryNext(e);
                    return;
                }
                var loc = parseIpLocation(data);
                if (!loc) {
                    tryNext('no coordinates');
                    return;
                }
                done(null, loc);
            });
        }
        tryNext();
    }

    function searchPlaces(query, done) {
        var q = String(query || '').trim();
        if (q.length < 2) {
            done('type at least 2 characters');
            return;
        }
        var url = GEOCODE +
            '?name=' + encodeURIComponent(q) +
            '&count=8&language=en&format=json';
        getJson(url, function (err, data) {
            if (err) {
                done(err);
                return;
            }
            var rows = (data && data.results) || [];
            var out = [];
            rows.forEach(function (r) {
                if (typeof r.latitude !== 'number' || typeof r.longitude !== 'number') return;
                var label = formatPlaceLabel(r.name, r.admin1, r.country);
                out.push({
                    latitude: r.latitude,
                    longitude: r.longitude,
                    label: label || r.name,
                    name: r.name,
                    timezone: typeof r.timezone === 'string' ? r.timezone : null
                });
            });
            done(null, out);
        });
    }

    function resolvePlace(lat, lon, label, timezone) {
        return {
            place: 'custom',
            latitude: lat,
            longitude: lon,
            label: label || 'Custom',
            timezone: typeof timezone === 'string' && timezone ? timezone : null
        };
    }

    // ---------- Cache

    var reading = null;
    var fetching = false;
    var pendingRequest = null;
    var requestGeneration = 0;
    var lastFailure = 0;
    var listeners = [];

    function load() {
        try {
            reading = JSON.parse(localStorage.getItem(STORE_KEY));
        } catch (e) {
            reading = null;
        }
    }

    function store() {
        try {
            localStorage.setItem(STORE_KEY, JSON.stringify(reading));
        } catch (e) {
            // Without the cache we only lose the instant first paint.
        }
    }

    function clearReading() {
        requestGeneration++;
        if (pendingRequest && pendingRequest.abort) {
            try { pendingRequest.abort(); } catch (e) { /* ignore */ }
        }
        pendingRequest = null;
        fetching = false;
        reading = null;
        try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
        listeners.forEach(function (fn) { fn(); });
    }

    function age() {
        return reading && reading.at ? Date.now() - reading.at : Infinity;
    }

    function placeLabel() {
        var p = prefsWeather();
        if (p.place !== 'custom' && p.place !== 'auto') return '';
        return p.label || (p.place === 'auto' ? '' : 'Custom');
    }

    function dayLabel(iso, locale) {
        try {
            var d = new Date(iso + 'T12:00:00');
            return d.toLocaleDateString(locale, { weekday: 'short' });
        } catch (e) {
            return iso.slice(5);
        }
    }

    function current() {
        if (!enabled() || !configured() || !reading || age() > USABLE_MS) return null;
        var locale = Prefs.get().appearance.locale;
        var labels = LABELS[locale] || LABELS['en-GB'];
        var name = group(reading.code);
        var city = placeLabel();
        var days = (reading.days || []).map(function (d) {
            var g = group(d.code);
            return {
                label: dayLabel(d.date, locale),
                max: Math.round(d.max) + '°',
                min: Math.round(d.min) + '°',
                icon: icon(g)
            };
        });
        return {
            temp: Math.round(reading.temp) + '°',
            range: Math.round(reading.max) + '° / ' + Math.round(reading.min) + '°',
            place: city,
            detail: city ? city + ' · ' + labels[name] : labels[name],
            icon: icon(name),
            days: days
        };
    }

    function url() {
        var c = coords();
        if (!c) return '';
        return ENDPOINT +
            '?latitude=' + encodeURIComponent(c.latitude) +
            '&longitude=' + encodeURIComponent(c.longitude) +
            '&current=temperature_2m,weather_code' +
            '&daily=weather_code,temperature_2m_max,temperature_2m_min' +
            '&forecast_days=8' +
            (c.unit === 'fahrenheit' ? '&temperature_unit=fahrenheit' : '') +
            '&timezone=auto';
    }

    function accept(data) {
        var now = data && data.current;
        var day = data && data.daily;
        if (!now || !day || typeof now.temperature_2m !== 'number') return false;
        if (!day.time || !day.temperature_2m_max || !day.temperature_2m_min) return false;
        // Strip: next 7 days after today (today is shown in the current block above).
        var days = [];
        for (var i = 1; i < day.time.length && days.length < 7; i++) {
            days.push({
                date: day.time[i],
                max: day.temperature_2m_max[i],
                min: day.temperature_2m_min[i],
                code: day.weather_code && typeof day.weather_code[i] === 'number' ? day.weather_code[i] : 3
            });
        }
        reading = {
            at: Date.now(),
            temp: now.temperature_2m,
            code: typeof now.weather_code === 'number' ? now.weather_code : 3,
            max: day.temperature_2m_max[0],
            min: day.temperature_2m_min[0],
            days: days
        };
        // Forecast timezone=auto — keep the clock aligned with this place.
        if (typeof data.timezone === 'string' && data.timezone) setTimezone(data.timezone, true);
        store();
        listeners.forEach(function (fn) { fn(); });
        return true;
    }

    function failed(why) {
        fetching = false;
        lastFailure = Date.now();
        DevLog.log('Weather: ' + why);
    }

    function refresh(force) {
        if (!enabled() || !configured() || fetching) return;
        if (!force && age() < FRESH_MS) return;
        if (!force && Date.now() - lastFailure < RETRY_MS) return;
        fetching = true;
        var generation = ++requestGeneration;
        var xhr = new XMLHttpRequest();
        pendingRequest = xhr;
        xhr.open('GET', url(), true);
        xhr.timeout = TIMEOUT_MS;
        xhr.onload = function () {
            if (generation !== requestGeneration) return;
            pendingRequest = null;
            var ok = false;
            try {
                ok = xhr.status >= 200 && xhr.status < 300 && accept(JSON.parse(xhr.responseText));
            } catch (e) {
                ok = false;
            }
            if (ok) {
                fetching = false;
                lastFailure = 0;
            } else {
                failed('unusable response (HTTP ' + xhr.status + ')');
            }
        };
        xhr.onerror = function () {
            if (generation !== requestGeneration) return;
            pendingRequest = null;
            failed('request failed');
        };
        xhr.ontimeout = function () {
            if (generation !== requestGeneration) return;
            pendingRequest = null;
            failed('request timed out');
        };
        xhr.send();
    }

    function applySettings() {
        clearReading();
        lastFailure = 0;
        if (!headerVisible()) return;
        if (prefsWeather().place === 'off') {
            setTimezone(null);
            return;
        }
        if (prefsWeather().place === 'auto') {
            ensureAuto();
            return;
        }
        if (configured()) refresh(true);
    }

    function start() {
        load();
        var p = prefsWeather();
        if (!enabled()) {
            DevLog.log('Weather disabled from Top Home layout or Settings → Weather');
            return;
        }
        if (p.place === 'auto') {
            ensureAuto();
            return;
        }
        if (!configured()) {
            DevLog.log('Weather off: pick a place in Settings → Weather');
            return;
        }
        refresh();
    }

    function summary() {
        var p = prefsWeather();
        var status;
        if (p.place === 'off') status = 'Off';
        else if (p.place === 'auto' && !configured()) status = 'Automatic…';
        else if (!configured()) status = 'Off';
        else {
            var where = p.place === 'auto' ? ('Auto · ' + (placeLabel() || 'located')) : placeLabel();
            status = where + ' · ' + (p.unit === 'fahrenheit' ? '°F' : '°C');
        }
        return headerVisible() ? status : ('Hidden · ' + status);
    }

    // Cached reading available before Home paints; network refresh stays in start().
    load();

    window.Weather = {
        seedFromConfig: seedFromConfig,
        resolvePlace: resolvePlace,
        detectLocation: detectLocation,
        searchPlaces: searchPlaces,
        placeLabel: placeLabel,
        timeZone: timeZone,
        applyDetected: applyDetected,
        ensureAuto: ensureAuto,
        start: start,
        refresh: refresh,
        applySettings: applySettings,
        clearReading: clearReading,
        current: current,
        configured: configured,
        summary: summary,
        icon: icon,
        group: group,
        onUpdate: function (fn) { listeners.push(fn); },
        actions: function () {
            return [{
                label: 'Weather: fetch now and log the reading',
                run: function () {
                    if (!enabled()) {
                        UI.toast('Show Weather in Top Home layout to enable it');
                        return;
                    }
                    DevLog.log('Weather: requesting ' + url());
                    var before = reading && reading.at;
                    UI.busyShow();
                    var done = false;
                    var finish = function (ok) {
                        if (done) return;
                        done = true;
                        UI.busyHide();
                        if (ok) {
                            DevLog.log('Weather: ' + JSON.stringify(reading));
                            UI.toast('Weather updated');
                        } else {
                            UI.toast('Weather fetch failed');
                        }
                    };
                    var once = function () {
                        var i = listeners.indexOf(once);
                        if (i >= 0) listeners.splice(i, 1);
                        finish(true);
                    };
                    listeners.push(once);
                    refresh(true);
                    // Failures do not notify listeners — time out the spinner.
                    setTimeout(function () {
                        var i = listeners.indexOf(once);
                        if (i >= 0) listeners.splice(i, 1);
                        finish(reading && reading.at !== before);
                    }, 10000);
                }
            }];
        }
    };
})();
