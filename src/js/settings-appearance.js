/*
 * Settings → Appearance page (clock style and look). Entry points are exposed on
 * window.SettingsAppearance and wired up by settings.js.
 */
(function () {
    'use strict';

    var $ = UI.$;
    var el = UI.el;
    var chip = SettingsCore.chip;
    var note = SettingsCore.note;

    // Same view, two entry points: Advanced → Clock; Advanced → Appearance (font / names).
    var appearanceSection = 'clock';

    function appearanceBlocks() {
        var clock = [
            {
                title: 'Show clock',
                key: 'showClock',
                note: 'Shows the clock on Home and the screen saver.',
                options: [[true, 'Show'], [false, 'Hide']]
            },
            {
                title: 'Clock',
                key: 'clock',
                options: [['24h', '24-hour'], ['12h', '12-hour']]
            },
            {
                title: 'Home clock size',
                key: 'clockSize',
                note: 'Changes the Home clock size; the screen-saver clock keeps its own layout.',
                options: [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']]
            },
            {
                title: 'Home clock position',
                key: 'clockPosition',
                note: 'Moves the clock block left, center, or right; the clock stays centered within its block.',
                options: [['left', 'Left'], ['center', 'Center'], ['right', 'Right']]
            },
            {
                title: 'Date',
                key: 'showDate',
                note: 'Shows under the clock on Home and the screen saver.',
                options: [[true, 'Show'], [false, 'Hide']]
            },
            {
                title: 'Date language',
                key: 'locale',
                note: 'Weekday and month wording for the date line.',
                options: Appearance.LOCALES.map(function (l) { return [l.key, l.label]; })
            },
            {
                title: 'Time zone',
                key: 'timezone',
                dropdown: true,
                note: 'Automatic follows the Weather place. Pick a fixed UTC offset instead if ' +
                    'that doesn’t match where the TV actually is.'
            },
            {
                title: 'Sync with internet',
                key: 'netClock',
                note: 'Fixes the clock itself if the TV\u2019s own clock has drifted or is wrong — ' +
                    'checks an internet time source hourly and corrects for the difference. This ' +
                    'does not change the time zone: the Time zone setting above still decides how ' +
                    'the corrected time is displayed.',
                options: [[true, 'On'], [false, 'Off']]
            }
        ];
        var look = [
            {
                title: 'Font',
                key: 'font',
                note: 'UI typeface on Home and in Settings.',
                options: Appearance.FONTS.map(function (f) { return [f.key, f.label, f.family]; })
            },
            {
                title: 'App names',
                key: 'names',
                note: 'Labels under Home app and console tiles.',
                options: [['always', 'Always'], ['focused', 'When selected'], ['never', 'Never']]
            },
            {
                title: 'Header plate',
                key: 'homePlate',
                note: 'Soft transparent background behind the Home header and Settings gear.',
                options: [[true, 'On'], [false, 'Off']]
            },
            {
                title: 'Icon background',
                key: 'iconBg',
                note: 'Makes each tile\u2019s own colored backdrop more opaque, so it reads clearly ' +
                    'instead of washing out against a bright or busy wallpaper.',
                options: [['off', 'Off'], ['subtle', 'Subtle'], ['solid', 'Solid']]
            },
            {
                title: 'Focus',
                key: 'focus',
                note: 'Home tiles only. Settings and menus keep a fixed simple highlight.',
                options: [['both', 'Both'], ['scale', 'Scale'], ['ring', 'Ring']]
            },
            {
                title: 'Tiles',
                key: 'tiles',
                note: 'Comfortable is larger. Compact fits more across the row.',
                options: [['comfortable', 'Comfortable'], ['compact', 'Compact']]
            },
            {
                title: 'Home rows',
                key: 'homeRows',
                note: 'Two rows needs Compact tiles (Comfortable stays one row).',
                options: [[1, 'One'], [2, 'Two']]
            },
            {
                title: 'System stats',
                key: 'showSystem',
                note: 'A single plain text line in the top-right corner of Home: CPU, memory, and storage.',
                options: [[true, 'Show'], [false, 'Hide']]
            }
        ];
        if (appearanceSection === 'look') return look;
        return clock;
    }

    function setAppearanceTitle() {
        var h = $('appearance') && $('appearance').querySelector('.page-head h1');
        if (h) h.textContent = appearanceSection === 'look' ? 'Appearance' : 'Clock';
    }

    function openClock() {
        appearanceSection = 'clock';
        setAppearanceTitle();
        UI.show('appearance');
    }

    function openLook() {
        appearanceSection = 'look';
        setAppearanceTitle();
        UI.show('appearance');
    }

    function renderAppearance() {
        setAppearanceTitle();
        var p = Prefs.get().appearance;
        var body = $('appearance-body');
        body.innerHTML = '';
        appearanceBlocks().forEach(function (b) {
            var block = el('div', 'setting-block');
            block.appendChild(el('h2', '', b.title));
            if (b.dropdown) {
                var auto = typeof p[b.key] !== 'number';
                var offset = auto ? 0 : p[b.key];
                var current = auto
                    ? 'Automatic'
                    : ('UTC' + (offset >= 0 ? '+' : '') + offset + (p.timezoneDst ? ' + DST' : ''));
                var rowWrap = el('div', 'chips');
                var row = el('div', 'setting-row');
                row.appendChild(el('span', 'setting-label', b.title));
                row.appendChild(el('span', 'setting-value', current));
                row.appendChild(el('span', 'setting-chevron', '\u203A'));
                row._item = { kind: 'tzOpen' };
                rowWrap.appendChild(row);
                block.appendChild(rowWrap);
                block.appendChild(note(b.note));
                body.appendChild(block);
                return;
            }
            var chips = el('div', 'chips wrap');
            b.options.forEach(function (o) {
                var c = chip(o[1], p[b.key] === o[0], { key: b.key, value: o[0] });
                if (o[2]) c.style.fontFamily = o[2];
                chips.appendChild(c);
            });
            block.appendChild(chips);
            if (b.key === 'clock') {
                var p2 = Prefs.get().appearance;
                var tzText;
                if (typeof p2.timezone === 'number') {
                    var h2 = Appearance.clockOffsetHours();
                    tzText = 'Clock uses UTC' + (h2 >= 0 ? '+' : '') + h2 + '.';
                } else {
                    var place = window.Weather && Weather.timeZone && Weather.timeZone();
                    tzText = place ? ('Clock uses ' + place + '.') : 'Clock uses the TV\u2019s own time zone.';
                }
                block.appendChild(note(tzText));
            } else if (b.note) {
                block.appendChild(note(b.note));
            }
            if (b.key === 'netClock' && p.netClock) {
                var status = Appearance.netClockStatus && Appearance.netClockStatus();
                if (status) block.appendChild(note(status));
            }
            body.appendChild(block);
        });
    }

    function timezoneRenderList() {
        var p = Prefs.get().appearance;
        var current = typeof p.timezone === 'number' ? p.timezone : null;
        var entries = [{
            label: 'Daylight saving',
            value: p.timezoneDst ? 'On' : 'Off',
            kind: 'action',
            run: function () {
                p.timezoneDst = !p.timezoneDst;
                Prefs.save();
                Appearance.apply();
                Home.updateClock();
                SettingsCore.withFocusRestore($('tz-pick-list'), timezoneRenderList);
            }
        }, {
            label: (current === null ? '\u2713 ' : '') + 'Automatic',
            kind: 'action',
            run: function () { setTimezone(null); }
        }];
        for (var h = -12; h <= 14; h++) {
            (function (h) {
                entries.push({
                    label: (current === h ? '\u2713 ' : '') + 'UTC' + (h >= 0 ? '+' : '') + h,
                    kind: 'action',
                    run: function () { setTimezone(h); }
                });
            })(h);
        }
        var list = $('tz-pick-list');
        if (!list) return;
        list.innerHTML = '';
        entries.forEach(function (e) {
            var li = el('li', 'setting-row setting-row-action');
            li.appendChild(el('span', 'setting-label', e.label));
            if (e.value) li.appendChild(el('span', 'setting-value', e.value));
            li._item = e;
            list.appendChild(li);
        });
    }

    function setTimezone(h) {
        var p = Prefs.get().appearance;
        p.timezone = h;
        Prefs.save();
        Appearance.apply();
        Home.updateClock();
        UI.back();
    }

    function registerTimezonePick() {
        var KEY = UI.KEY;
        UI.register('tz-pick', {
            el: $('tz-pick'),
            wrap: true,
            onShow: timezoneRenderList,
            rows: function () {
                return UI.children($('tz-pick-list')).map(function (li) { return [li]; });
            },
            activate: function (item) { if (item.run) item.run(); },
            // Single-column list: ▶ opens, ◀ goes back — same convention as Help/Consoles.
            onKey: function (k) {
                if (k === KEY.RIGHT) {
                    var cur = document.querySelector('#tz-pick .focused');
                    if (cur && cur._item && cur._item.run) {
                        if (window.Sound) Sound.play('select');
                        cur._item.run();
                    }
                    return true;
                }
                if (k === KEY.LEFT) {
                    UI.back();
                    return true;
                }
                return false;
            },
            onFocus: function () { UI.refreshHints(); },
            hints: function () {
                return [['OK / \u25b6', 'Select'], ['\u25c0', 'Appearance']];
            }
        });
    }

    function activateAppearance(item) {
        var p = Prefs.get().appearance;
        if (item.kind === 'tzOpen') {
            UI.show('tz-pick');
            return;
        }
        if (item.key === 'netClock') {
            Appearance.setNetClock(item.value);
            SettingsCore.withFocusRestore($('appearance-body'), renderAppearance);
            // The check itself runs async (an HTTPS request) — refresh once it's likely done so
            // the status line below the toggle shows the real result instead of "Checking…".
            if (item.value) {
                setTimeout(function () {
                    if (UI.isVisible('appearance')) {
                        SettingsCore.withFocusRestore($('appearance-body'), renderAppearance);
                    }
                }, 1500);
            }
            return;
        }
        p[item.key] = item.value;
        // Two rows is Compact-only; Comfortable always uses one row.
        if (item.key === 'tiles' && item.value === 'comfortable') p.homeRows = 1;
        if (item.key === 'homeRows' && Number(item.value) === 2) p.tiles = 'compact';
        Prefs.save();
        Appearance.apply();
        Home.updateClock();
        if (item.key === 'tiles' || item.key === 'homeRows' || item.key === 'iconBg') Home.render();
        if (item.key === 'showSystem' && Home.updateSystemStats) Home.updateSystemStats();
        SettingsCore.withFocusRestore($('appearance-body'), renderAppearance);
    }

    SettingsCore.openClock = openClock;
    SettingsCore.openLook = openLook;

    window.SettingsAppearance = { render: renderAppearance, activate: activateAppearance, register: registerTimezonePick };
})();
