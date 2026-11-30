/*
 * Shared tizen.systeminfo access for Settings -> Advanced -> System and the optional Home strip.
 * Tizen's public systeminfo API only ever gives a 0..1 CPU load average, a coarse NORMAL / WARNING /
 * CRITICAL memory status, and real storage capacity figures — no RAM byte counts and no temperature
 * at all (there is no thermal aspect in the spec for a TV profile). Callers show exactly that, with
 * a plain error message when a property isn't there, rather than guessing or omitting silently.
 */
(function () {
    'use strict';

    function getProp(aspect) {
        return new Promise(function (resolve) {
            if (!window.tizen || !tizen.systeminfo || typeof tizen.systeminfo.getPropertyValue !== 'function') {
                resolve({ ok: false, error: 'systeminfo is not available' });
                return;
            }
            try {
                tizen.systeminfo.getPropertyValue(aspect, function (value) {
                    resolve({ ok: true, value: value });
                }, function (e) {
                    resolve({ ok: false, error: DevLog.errorText(e) });
                });
            } catch (e) {
                resolve({ ok: false, error: DevLog.errorText(e) });
            }
        });
    }

    function bytes(n) {
        if (typeof n !== 'number' || !isFinite(n) || n < 0) return '—';
        var units = ['B', 'KB', 'MB', 'GB', 'TB'];
        var i = 0;
        while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
        return (i === 0 ? n : n.toFixed(1)) + ' ' + units[i];
    }

    function pct(n) {
        return Math.round(Math.max(0, Math.min(1, n)) * 100) + '%';
    }

    // "20.4/32 GB" — both figures in the same unit (always GB; a TV's storage is never small
    // enough to need MB, and mixed units in a ratio like this read worse than one decimal place).
    function gbPair(used, total) {
        if (typeof used !== 'number' || typeof total !== 'number' || !isFinite(total) || total <= 0) return '—';
        var gb = 1024 * 1024 * 1024;
        var round = function (n) {
            var v = n / gb;
            return v >= 10 ? Math.round(v) : Math.round(v * 10) / 10;
        };
        return round(used) + '/' + round(total) + ' GB';
    }

    // { cpu, memory, storage }, each { ok, value|error } as returned by getProp.
    function snapshot() {
        return Promise.all([getProp('CPU'), getProp('MEMORY'), getProp('STORAGE')]).then(function (res) {
            return { cpu: res[0], memory: res[1], storage: res[2] };
        });
    }

    function errText(e) {
        if (!e) return 'no error';
        return (e.name || 'Error') + ': ' + (e.message || String(e));
    }

    // Lab-only: ask the device directly whether CPU/MEMORY/STORAGE are actually implemented here,
    // and what they return — same "ask the device" approach as platform-probe.js, since whether
    // a documented aspect is really there varies by firmware and cannot be assumed from the spec.
    function probe() {
        DevLog.log('--- systeminfo probe start ---');
        if (!window.tizen || !tizen.systeminfo) {
            DevLog.log('  tizen.systeminfo is absent (browser preview, or the TV denied it)');
            DevLog.log('--- systeminfo probe end ---');
            return;
        }
        ['CPU', 'MEMORY', 'STORAGE'].forEach(function (aspect) {
            try {
                tizen.systeminfo.getPropertyValue(aspect, function (value) {
                    DevLog.log('  ' + aspect + ' -> ' + JSON.stringify(value));
                }, function (e) {
                    DevLog.log('  ' + aspect + ' threw ' + errText(e));
                });
            } catch (e) {
                DevLog.log('  ' + aspect + ' call itself threw ' + errText(e));
            }
        });
        DevLog.log('--- systeminfo probe end (async results above may lag this line) ---');
    }

    window.SystemInfo = {
        getProp: getProp,
        bytes: bytes,
        pct: pct,
        gbPair: gbPair,
        snapshot: snapshot,
        actions: function () {
            return [{ label: 'System info probe: CPU / Memory / Storage', run: probe }];
        }
    };
})();
