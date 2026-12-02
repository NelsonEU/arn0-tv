/*
 * Settings → Top Home layout: move the three header items and toggle their visibility.
 */
(function () {
    'use strict';

    var $ = UI.$;
    var el = UI.el;
    var KEY = UI.KEY;
    var HOLD_MS = 600;
    var ITEMS = [
        { key: 'clock', label: 'Clock' },
        { key: 'weather', label: 'Weather' },
        { key: 'music', label: 'Music' }
    ];
    var moveIndex = -1;
    var holdTimer = null;
    var holdFired = false;

    function layout() {
        var p = Prefs.get();
        if (!p.homeHeader) {
            p.homeHeader = {
                clock: { position: 2, visible: true },
                weather: { position: 1, visible: true },
                music: { position: 3, visible: true }
            };
        }
        return p.homeHeader;
    }

    function orderedItems() {
        var p = layout();
        return ITEMS.slice().sort(function (a, b) {
            return p[a.key].position - p[b.key].position;
        });
    }

    function summary() {
        var p = layout();
        return orderedItems().map(function (item) {
            return item.label + (p[item.key].visible === false ? ' · hidden' : '');
        }).join(' · ');
    }

    function render() {
        var list = $('home-layout-list');
        if (!list) return;
        list.innerHTML = '';
        orderedItems().forEach(function (item, index) {
            var setting = layout()[item.key];
            var row = el('li', 'setting-row setting-row-action');
            var title = el('div', 'home-layout-title');
            title.appendChild(el('span', 'setting-label', item.label));
            title.appendChild(el('span', 'home-layout-position', ['Left', 'Center', 'Right'][index]));
            row.appendChild(title);
            row.appendChild(el('span', 'chip home-layout-status' + (setting.visible === false ? '' : ' on'),
                setting.visible === false ? 'Disabled' : 'Enabled'));
            row._item = { kind: 'home-layout-item', key: item.key, index: index };
            if (index === moveIndex) row.classList.add('moving');
            list.appendChild(row);
        });
    }

    function applyLayout(changedKey) {
        Prefs.save();
        if (changedKey === 'weather' && window.Weather && Weather.applySettings) {
            Weather.applySettings();
        }
        if (changedKey === 'music' && window.Music && Music.setEnabled) {
            Music.setEnabled(layout().music.visible !== false);
        }
        Appearance.apply();
        if (window.Home) {
            if (Home.updateClock) Home.updateClock();
            if (Home.updateWeather) Home.updateWeather();
        }
        if (window.Music && Music.renderBar) Music.renderBar();
        render();
        UI.refresh();
    }

    function toggleVisible(item) {
        var setting = layout()[item.key];
        if (!setting) return;
        setting.visible = setting.visible === false;
        applyLayout(item.key);
    }

    function move(from, to) {
        var items = orderedItems();
        if (to < 0 || to >= items.length) {
            if (window.Sound) Sound.play('edge');
            return false;
        }
        var item = items.splice(from, 1)[0];
        items.splice(to, 0, item);
        items.forEach(function (entry, index) {
            layout()[entry.key].position = index + 1;
        });
        Prefs.save();
        Appearance.apply();
        if (window.Home && Home.updateHeaderSeparators) Home.updateHeaderSeparators();
        moveIndex = to;
        render();
        var row = UI.children($('home-layout-list'))[to];
        if (row) UI.focusOn(row);
        if (window.Sound) Sound.play('move');
        return true;
    }

    function register() {
        UI.register('home-layout', {
            el: $('home-layout'),
            wrap: true,
            onShow: function () {
                moveIndex = -1;
                holdTimer = null;
                holdFired = false;
                render();
            },
            rows: function () {
                return UI.children($('home-layout-list')).map(function (row) { return [row]; });
            },
            onBack: function () {
                if (moveIndex < 0) return false;
                moveIndex = -1;
                render();
                UI.refresh();
                return true;
            },
            onFocus: function () { UI.refreshHints(); },
            onKey: function (key) {
                if (key === KEY.ENTER) {
                    if (holdTimer || holdFired) return true;
                    var focused = document.querySelector('#home-layout .focused');
                    var item = focused && focused._item;
                    if (!item) return false;
                    if (moveIndex >= 0) {
                        moveIndex = -1;
                        render();
                        UI.refresh();
                        if (window.Sound) Sound.play('ok');
                        return true;
                    }
                    holdFired = false;
                    holdTimer = setTimeout(function () {
                        holdTimer = null;
                        holdFired = true;
                        moveIndex = item.index;
                        render();
                        var row = UI.children($('home-layout-list'))[item.index];
                        if (row) UI.focusOn(row);
                        if (window.Sound) Sound.play('ok');
                    }, HOLD_MS);
                    return true;
                }
                if (key === KEY.UP || key === KEY.DOWN) {
                    if (moveIndex < 0) return false;
                    move(moveIndex, moveIndex + (key === KEY.UP ? -1 : 1));
                    return true;
                }
                if (key === KEY.LEFT) {
                    if (moveIndex >= 0) return true;
                    UI.back();
                    return true;
                }
                return false;
            },
            hints: function () {
                if (moveIndex >= 0) return [['▲▼', 'Move'], ['OK / Back', 'Drop']];
                return [['OK', 'Enable / Disable'], ['Hold OK', 'Move'], ['◀', 'Back']];
            }
        });

        document.addEventListener('keyup', function (event) {
            if (event.keyCode !== KEY.ENTER || !UI.isVisible('home-layout')) return;
            if (holdTimer) {
                clearTimeout(holdTimer);
                holdTimer = null;
                var focused = document.querySelector('#home-layout .focused');
                var item = focused && focused._item;
                if (item && item.kind === 'home-layout-item') toggleVisible(item);
            }
            holdFired = false;
        });
    }

    window.SettingsHomeLayout = { register: register, render: render, summary: summary };
})();
