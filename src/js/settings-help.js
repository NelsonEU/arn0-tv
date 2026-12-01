/*
 * Settings → Help: a short in-app guide. Two views — a topic list (help) and the topic's
 * text (help-detail), styled like Lab's scrollable log but with no actions, just prose.
 */
(function () {
    'use strict';

    var $ = UI.$;
    var el = UI.el;
    var KEY = UI.KEY;

    var TOPICS = [
        {
            title: 'Home screen',
            body: [
                'Home shows the clock, an optional Apps row, and an optional lower shelf for HDMI consoles or Quick picks.',
                'Hold OK on an app, console, or Quick pick to pick it up; the hint bar then shows ' +
                    'Options for the tile. While it is picked up, ◀▶ swap it with its neighbour, ▲ opens ' +
                    'its options (consoles only — rename, artwork, HDMI port, Remove), ▼ removes it from ' +
                    'Home, and OK or Back drops it in its new place.',
                'Removing an app from Home this way just hides it there — it still opens from All apps, ' +
                    'at the end of the Apps row. Removing a console or Quick pick deletes that tile for good ' +
                    '(consoles can be re-added later; Quick picks can be added again from the + tile).',
                'Hold OK on a tile inside All apps to pin it back onto Home instead of just opening it.',
                'Settings → Home can hide or restore the Apps row, hide the Apps and lower-shelf labels, and ' +
                    'choose what the lower shelf shows: Consoles, Quick picks, or hidden. Hiding Apps leaves ' +
                    'its space open; the lower shelf stays put.'
            ]
        },
        {
            title: 'Quick picks',
            body: [
                'Quick picks is a shelf of shortcuts you choose yourself — apps, consoles, radio stations, ' +
                    'playlists, background modes, or a specific live-photo provider.',
                'Add one from the + tile at the end of the Quick picks shelf on Home, or from ' +
                    'Settings → Home → Quick picks → Add shortcut. Both open the same card-style picker: ' +
                    'choose a type, then — depending on the type — a station, genre, playlist, console, or ' +
                    'background mode to finish it.',
                'Radio shortcuts can point at one built-in station, one SomaFM channel, one of your own ' +
                    'custom stream URLs, or the whole “Your list · all streams” entry, which steps through ' +
                    'every custom stream you have added with Next.',
                'Console shortcuts reuse a console you already set up, or create a brand-new one on the ' +
                    'spot via “Add new console…” without leaving the picker.',
                'Background shortcuts can set a flat mode (Photo, Off) or a specific Live provider; their ' +
                    'tile shows a live thumbnail once one is cached, and keeps it refreshed automatically.',
                'Two one-tap shortcuts need no setup: Screen saver jumps straight into it (Back returns to ' +
                    'where you were), and Samsung Home opens the TV’s own Smart Hub.',
                'On Home, hold OK on a shortcut to pick it up, ◀▶ to move it, ▼ to remove it, and OK or ' +
                    'Back to drop it in place — the same convention as apps and consoles.',
                'In Settings → Home → Quick picks, tap OK to remove a shortcut (with a confirm), or hold OK ' +
                    'to pick it up and use ▲▼ to reorder, since that list scrolls vertically.',
                'Up to 23 shortcuts fit on the shelf, scrolling left/right like Apps and Consoles.'
            ]
        },
        {
            title: 'Consoles (HDMI)',
            body: [
                'Add a console from the + tile on the Consoles shelf, or from Quick picks → Console → ' +
                    'Add new console…; either way, pick its HDMI port, a brand (for matching artwork and ' +
                    'color), and a name.',
                'Hold OK on a console tile on Home to pick it up, then press ▲ for its options menu: HDMI ' +
                    'port, Logo, Color, Opens (switch the TV input, or stay inside the launcher), Rename, ' +
                    'and Remove.',
                '“Opens” controls what pressing the tile does: switching the real TV input (so Game Mode ' +
                    'still applies) or staying in-app with Back returning to Home — useful for things like a ' +
                    'media box reached through its own app rather than a physical HDMI port.',
                'Consoles can also be added as Quick picks shortcuts while the shelf itself is set to ' +
                    'Quick picks, not just when it is set to Consoles.',
                'Settings → Home → Consoles lists every console the same way, no matter which shelf is ' +
                    'active: tap OK on one for its Options menu, or hold OK to pick it up and use ▲▼ to ' +
                    'reorder it, with an Add console row at the top.',
                'Hold OK on a console Quick pick (while picked up on Home) and press ▲ for the same ' +
                    'Options menu — the shortcut updates to match whatever you change.'
            ]
        },
        {
            title: 'Live backgrounds',
            body: [
                'Settings → Atmosphere → Background offers Off, a single Photo, Rotate through your own ' +
                    'photos, or Live.',
                'Live sources: Bing, NASA APOD, Wikimedia Picture of the Day, Wallhaven (SFW), Unsplash ' +
                    '(needs a free Access Key), Immich (a shared album link), or your own pinned Photos.',
                'Mix Mode Off plays one source; On lets you pick several sources from a checklist and it ' +
                    'shuffles between them, never repeating a source back-to-back.',
                'Wallhaven lets you narrow to specific topics; Unsplash lets you pick a collection; Immich ' +
                    'needs a shared album link pasted in from its web app.',
                'Pin a Live photo you like — from the screen saver (hold OK → Keep this picture) or from ' +
                    'Settings → Atmosphere → Background — so it is always available even when offline, and ' +
                    'shows up under Rotate.',
                'Wallpaper dimming in Background darkens the Home photo without darkening the menus or tiles.',
                'A Quick pick can point at a specific Live provider (its tile shows that provider’s own ' +
                    'thumbnail) or at the generic Live photos mode (whichever provider is currently active).'
            ]
        },
        {
            title: 'Music & Radio',
            body: [
                'Settings → Music offers curated online Radio (Radio Record genres, SomaFM channels, or ' +
                    'your own custom stream URLs) with no server needed, or a Navidrome / Subsonic server ' +
                    'for your own library (random play, or a chosen playlist).',
                'Add a custom stream URL from Settings → Music → Radio → Your list → Add custom stream ' +
                    'URL…; it must be a direct audio stream address (ending in the stream itself, not a web ' +
                    'page, a YouTube link, or a playlist file).',
                'The Home music controls (prev / play-pause / next) and the Quick pick radio shortcuts both ' +
                    'use this same Music source, so a change in one shows up in the other.',
                'A Quick pick can play one specific station or SomaFM channel, a Navidrome playlist, or ' +
                    '“Your list · all streams”, which steps through every custom stream you have added with ' +
                    'Next, skipping to the next mirror automatically if one fails to connect.'
            ]
        },
        {
            title: 'Screen saver',
            body: [
                'Settings → Screen saver sets the idle delay, how long each photo stays up, and whether ' +
                    'the screen fades to black afterwards.',
                'While it is showing, a quick tap on each key does a direct action: ◀▶ shows the next ' +
                    'photo, ▲▼ changes the music track, OK pauses or resumes music, and Back exits.',
                'Holding a key instead opens a small on-screen menu for that key: hold ▶ for Picture ' +
                    'source (switch between Photo, Rotate, or any configured Live provider), hold ▲ for ' +
                    'Music source (Radio, a Navidrome playlist, Random), and hold OK for the full menu — ' +
                    'picture source, keep this picture (Live), rotate on/off (Photos), and music source ' +
                    'together in one place.',
                'Inside any of these menus, ▲▼ move between rows, ▶ or OK opens a row, ◀ or Back steps ' +
                    'back one level (or closes the menu from the top level), and the menu itself closes on ' +
                    'its own after a few seconds of no input.',
                'If the screen has faded to black or the on-screen legend has faded out, the first key ' +
                    'press just wakes it back up — press again for its usual action.'
            ]
        },
        {
            title: 'Appearance & Weather',
            body: [
                'Settings → Appearance sets the clock style (12/24-hour, with or without the date), lets ' +
                    'you hide the clock on both Home and the screen saver, adjust the Home clock size and ' +
                    'move it left, center, or right in the header, and control the Home header plate, font, ' +
                    'tile size (Comfortable or Compact), ' +
                    'and app-name labels.',
                'Compact tiles fit more apps on screen at once and are also what makes room for a second ' +
                    'Home row when that option is on.',
                'Settings → Appearance → Icon background (Off by default) makes every tile\u2019s own ' +
                    'colored backdrop more opaque, so app, console, and Quick pick tiles stay clearly ' +
                    'visible instead of washing out against a bright or busy wallpaper.',
                'Settings → Weather sets your place (auto-detect or search by name) and °C / °F; once set, ' +
                    'it shows on Home and can also show on the screen saver.',
                'The clock normally follows the Weather place’s time zone. Settings → Appearance → Clock ' +
                    '→ Time zone opens its own list — Daylight saving at the top, then Automatic and ' +
                    'every fixed UTC offset below it — the same kind of list used for picking a radio ' +
                    'station or playlist. Turning Daylight saving on adds an hour on top of whichever ' +
                    'offset is selected, since a fixed offset (unlike a named city zone) never shifts ' +
                    'for daylight saving by itself. Useful if the automatic detection doesn’t match ' +
                    'where the TV actually is.',
                'Settings → Appearance → Clock → Sync with internet corrects the clock itself if the ' +
                    'TV’s own clock is wrong or has drifted. Apps can’t use real NTP, so it checks a ' +
                    'plain HTTPS time service instead and applies the difference — same result as ' +
                    'NTP, just carried over HTTPS. It only fixes *when* the clock thinks it is; the ' +
                    'zone/offset above still decides how that\u2019s shown.'
            ]
        },
        {
            title: 'System',
            body: [
                'Settings → Appearance → System stats shows CPU load, memory pressure, and storage used, ' +
                    'as a single plain text line in the top-right corner of Home — off by default, since ' +
                    'most people don’t want it.',
                'Tizen does not give a web app a CPU temperature or an exact RAM figure at all (only a ' +
                    '0–100% load and a Normal / Warning / Critical memory status), so this sticks to what ' +
                    'the TV can actually report instead of showing a made-up number.'
            ]
        }
    ];

    function openTopic(i) {
        var topic = TOPICS[i];
        if (!topic) return;
        $('help-detail-title').textContent = topic.title;
        var body = $('help-detail-body');
        body.innerHTML = '';
        topic.body.forEach(function (p) {
            body.appendChild(el('p', 'help-detail-p', p));
        });
        body.scrollTop = 0;
        UI.show('help-detail');
    }

    function topicEntries() {
        return TOPICS.map(function (topic, i) {
            return { label: topic.title, run: function () { openTopic(i); } };
        });
    }

    function register() {
        SettingsCore.registerList('help', topicEntries, function () {
            return [['OK / \u25b6', 'Open'], ['\u25c0', 'Back']];
        });

        UI.register('help-detail', {
            el: $('help-detail'),
            wrap: true,
            rows: function () { return [[$('help-detail-body')]]; },
            onFocus: function () { UI.refreshHints(); },
            onKey: function (k) {
                var body = $('help-detail-body');
                if (k === KEY.LEFT) { UI.back(); return true; }
                if (k === KEY.UP) {
                    body.scrollTop = Math.max(0, body.scrollTop - 56);
                    if (window.Sound) Sound.play('move');
                    return true;
                }
                if (k === KEY.DOWN) {
                    var max = Math.max(0, body.scrollHeight - body.clientHeight);
                    body.scrollTop = Math.min(max, body.scrollTop + 56);
                    if (window.Sound) Sound.play(body.scrollTop >= max ? 'edge' : 'move');
                    return true;
                }
                return false;
            },
            hints: function () { return [['\u25b2\u25bc', 'Scroll'], ['\u25c0', 'Help']]; }
        });
    }

    window.SettingsHelp = { register: register };
})();
