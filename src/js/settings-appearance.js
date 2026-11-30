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
                title: 'Clock',
                key: 'clock',
                options: [['24h', '24-hour'], ['12h', '12-hour']]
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
            var chips = el('div', 'chips');
            b.options.forEach(function (o) {
                var c = chip(o[1], p[b.key] === o[0], { key: b.key, value: o[0] });
                if (o[2]) c.style.fontFamily = o[2];
                chips.appendChild(c);
            });
            block.appendChild(chips);
            if (b.key === 'clock') {
                var tz = window.Weather && Weather.timeZone && Weather.timeZone();
                block.appendChild(note(
                    tz
                        ? ('Time zone follows Weather place (' + tz + ').')
                        : 'Time zone follows Weather place when set; otherwise the TV clock.'
                ));
            } else if (b.note) {
                block.appendChild(note(b.note));
            }
            body.appendChild(block);
        });
    }

    function activateAppearance(item) {
        var p = Prefs.get().appearance;
        p[item.key] = item.value;
        // Two rows is Compact-only; Comfortable always uses one row.
        if (item.key === 'tiles' && item.value === 'comfortable') p.homeRows = 1;
        if (item.key === 'homeRows' && Number(item.value) === 2) p.tiles = 'compact';
        Prefs.save();
        Appearance.apply();
        Home.updateClock();
        if (item.key === 'tiles' || item.key === 'homeRows') Home.render();
        if (item.key === 'showSystem' && Home.updateSystemStats) Home.updateSystemStats();
        SettingsCore.withFocusRestore($('appearance-body'), renderAppearance);
    }

    SettingsCore.openClock = openClock;
    SettingsCore.openLook = openLook;

    window.SettingsAppearance = { render: renderAppearance, activate: activateAppearance };
})();
