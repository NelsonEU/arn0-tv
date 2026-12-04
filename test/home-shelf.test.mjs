import test from 'node:test';
import assert from 'node:assert/strict';
import { createLauncherSandbox } from './harness.mjs';

test('new shelf preferences keep Consoles as the non-breaking default', function () {
    var ctx = createLauncherSandbox();
    var prefs = ctx.Prefs.get();
    assert.equal(prefs.appsVisible, true);
    assert.equal(prefs.shelfLabelsVisible, true);
    assert.equal(prefs.shelfMode, 'consoles');
    assert.equal(prefs.quickRows, 1);
    assert.deepEqual(Array.from(prefs.quickPicks), []);
    assert.equal(prefs.quickAllAppsPosition, null);
});

test('clock layout and wallpaper dimming have readable defaults', function () {
    var ctx = createLauncherSandbox();
    var prefs = ctx.Prefs.get();
    assert.equal(prefs.appearance.clockSize, 'normal');
    assert.equal(prefs.appearance.clockPosition, 'center');
    assert.deepEqual(JSON.parse(JSON.stringify(prefs.homeHeader)), {
        clock: { position: 2, visible: true },
        weather: { position: 1, visible: true },
        music: { position: 3, visible: true }
    });
    assert.equal(prefs.wallpaper.dim, 0);
    assert.deepEqual(JSON.parse(JSON.stringify(prefs.wallpaper.excludedLive)), []);
});

test('all new appearance and Home visibility preferences survive a reload', function () {
    var ctx = createLauncherSandbox({
        prefs: {
            wallpaper: { dim: 0.36 },
            appearance: {
                showClock: false,
                clockSize: 'large',
                clockPosition: 'right',
                homePlate: false
            },
            appsVisible: false,
            shelfLabelsVisible: false,
            quickAllAppsPosition: 0
        }
    });
    var prefs = ctx.Prefs.get();
    assert.equal(prefs.wallpaper.dim, 0.36);
    assert.equal(prefs.appearance.showClock, false);
    assert.equal(prefs.appearance.clockSize, 'large');
    assert.equal(prefs.appearance.clockPosition, 'right');
    assert.equal(prefs.homeHeader.clock.position, 3);
    assert.equal(prefs.homeHeader.clock.visible, false);
    assert.equal(prefs.homeHeader.weather.position, 1);
    assert.equal(prefs.homeHeader.music.position, 2);
    assert.equal(prefs.appearance.homePlate, false);
    assert.equal(prefs.appsVisible, false);
    assert.equal(prefs.shelfLabelsVisible, false);
    assert.equal(prefs.quickAllAppsPosition, 0);
});

test('Top Home positions and visibility load independently of appearance settings', function () {
    var ctx = createLauncherSandbox({
        prefs: {
            homeHeader: {
                clock: { position: 1, visible: false },
                weather: { position: 3, visible: true },
                music: { position: 2, visible: false }
            }
        }
    });
    assert.deepEqual(JSON.parse(JSON.stringify(ctx.Prefs.get().homeHeader)), {
        clock: { position: 1, visible: false },
        weather: { position: 3, visible: true },
        music: { position: 2, visible: false }
    });
});

test('excluded Live photos persist as small metadata records', function () {
    var ctx = createLauncherSandbox({
        prefs: {
            wallpaper: {
                excludedLive: [
                    { key: 'bing:2026-12-01', file: 'https://images.example/a.jpg', title: 'Winter sky', source: 'bing' },
                    null,
                    { key: 'nasa:invalid', file: 7 }
                ]
            }
        }
    });
    assert.deepEqual(JSON.parse(JSON.stringify(ctx.Prefs.get().wallpaper.excludedLive)), [
        { key: 'bing:2026-12-01', file: 'https://images.example/a.jpg', title: 'Winter sky', source: 'bing' },
        { key: 'nasa:invalid', file: '7', title: '', source: '' }
    ]);
});

test('existing console preferences survive the new shelf settings', function () {
    var ctx = createLauncherSandbox({
        prefs: {
            inputs: [{ hdmi: 2, label: 'PlayStation', brand: 'playstation' }]
        }
    });
    var prefs = ctx.Prefs.get();
    assert.equal(prefs.shelfMode, 'consoles');
    assert.equal(prefs.inputs[0].hdmi, 2);
    assert.equal(prefs.inputs[0].label, 'PlayStation');
});

test('live provider shortcut artwork uses that provider cached pick', function () {
    var ctx = createLauncherSandbox();
    ctx.LiveState.pickCatalog['nasa:today'] = {
        key: 'nasa:today', source: 'nasa', thumb: 'https://images.example/nasa-thumb.jpg', file: 'https://images.example/nasa.jpg'
    };
    ctx.LiveState.pickCatalog['bing:today'] = {
        key: 'bing:today', source: 'bing', thumb: 'https://images.example/bing-thumb.jpg', file: 'https://images.example/bing.jpg'
    };
    assert.equal(ctx.LiveWallpaper.providerPreview('nasa').key, 'nasa:today');
    assert.equal(ctx.LiveWallpaper.providerPreview('bing').thumb, 'https://images.example/bing-thumb.jpg');
});

test('quick shelf choices load and ignore unsupported shortcut kinds', function () {
    var ctx = createLauncherSandbox({
        prefs: {
            shelfMode: 'quick',
            quickRows: 2,
            quickPicks: [
                { type: 'app', id: 'netflix', label: 'Netflix' },
                { type: 'radio', id: 'jazz', label: 'Jazz' },
                { type: 'radio-list', id: 'yourlist', label: 'Your list' },
                { type: 'soma', id: 'groove-salad', label: 'SomaFM · Groove Salad' },
                { type: 'live-provider', provider: 'bing', label: 'Live · Bing' },
                { type: 'console', hdmi: 2, label: 'PlayStation' },
                { type: 'screensaver', label: 'Screen saver' },
                { type: 'tvsettings', id: 'arn0:tvsettings', label: 'TV Settings' },
                { type: 'samsung-home', label: 'Samsung Home' },
                { type: 'other', id: 'invalid' }
            ]
        }
    });
    var prefs = ctx.Prefs.get();
    assert.equal(prefs.shelfMode, 'quick');
    assert.equal(prefs.quickRows, 2);
    assert.deepEqual(Array.from(prefs.quickPicks, function (item) { return item.type; }),
        ['app', 'radio', 'radio-list', 'soma', 'live-provider', 'console', 'screensaver', 'tvsettings', 'samsung-home']);
});
