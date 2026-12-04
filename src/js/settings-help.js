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
                'Home has a top bar for the clock, weather, music controls, and Settings. Below it are the ' +
                    'Apps row and an optional lower shelf.',
                'Settings → Home & Appearance → Apps row hides or restores the Apps row. Hiding it leaves an empty space; ' +
                    'the lower shelf does not move up. Shelf labels hides the “Apps” and lower-shelf headings ' +
                    'without moving either row.',
                'Use Settings → Home & Appearance → Lower shelf to show Consoles, Quick picks, or no lower shelf.',
                'Hold OK on an app, console, or Quick pick to pick it up. Use ◀▶ to move it, then OK or Back ' +
                    'to place it. ▼ removes it from Home. ▲ moves an app or console to the other row; for consoles it ' +
                    'also opens options such as rename, logo, HDMI port, and remove. The + tile on the Consoles row ' +
                    'adds a console or an app, and Quick picks ends with an All apps tile.',
                'Removing an app from Home only removes its Home tile; it remains installed and available in ' +
                    'All apps. Removing a console or Quick pick removes that shortcut. Consoles can be added ' +
                    'again in Settings → Home & Appearance → Consoles; Quick picks can be added again from the + tile.',
                'Hold OK on an app in All apps to add it to Home instead of launching it.'
            ]
        },
        {
            title: 'Quick picks',
            body: [
                'Quick picks is a shelf for shortcuts you choose. It can contain apps, consoles, radio ' +
                    'stations, playlists, or wallpaper actions.',
                'Add a shortcut from the + tile on Home, or choose Settings → Home & Appearance → Quick picks → Add ' +
                    'shortcut. Pick a shortcut type, then choose the app, station, playlist, console, or ' +
                    'background action it should open.',
                'Radio shortcuts can open a built-in station, a SomaFM channel, or one of your custom URLs. ' +
                    '“Your list · all streams” steps through your custom URLs when you press Next.',
                'Console shortcuts use a console already in Settings → Home & Appearance → Consoles, or let you add one ' +
                    'without leaving the picker.',
                'Wallpaper shortcuts can select Photo, Off, or a specific Live provider. A provider shortcut ' +
                    'shows a thumbnail after its first photo is cached.',
                'TV Settings, Screen saver, and Samsung Home are available as one-tap shortcuts. TV Settings ' +
                    'opens the TV’s settings; Back exits the screen saver; Samsung Home opens Smart Hub.',
                'On Home, hold OK to pick up a shortcut, use ◀▶ to move it, then press OK or Back to place it. ' +
                    '▼ removes it.',
                'In Settings → Home & Appearance → Quick picks, tap OK to remove a shortcut. Hold OK, then use ▲▼ to ' +
                    'reorder the list.',
                'The shelf supports up to 23 shortcuts and scrolls horizontally.'
            ]
        },
        {
            title: 'Consoles (HDMI)',
            body: [
                'Add a console from the + tile on the Consoles shelf or from Quick picks → Console → Add ' +
                    'new console. Choose an HDMI port, a name, and a brand for its tile artwork.',
                'Hold OK on a console tile, then press ▲ to open its options. You can change its HDMI port, ' +
                    'logo, color, name, or what happens when you open it.',
                'The Opens setting either switches the TV to that HDMI input or keeps you inside Arn0+. ' +
                    'In-app mode is useful for a media box you access through an app; Back returns to Home.',
                'Console shortcuts can also live on the Quick picks shelf. Manage all consoles from ' +
                    'Settings → Home & Appearance → Consoles, no matter which lower shelf is active.',
                'In the console list, tap OK for options or hold OK and use ▲▼ to reorder. A console used as ' +
                    'a Quick pick has the same options menu.'
            ]
        },
        {
            title: 'Live backgrounds',
            body: [
                'Open Settings → Background & Screen saver → Background to choose Off, Photo, or Live. Photo holds a ' +
                    'still; Live picks new images online. Saved photos can also be rotated.',
                'Live sources include Bing, NASA APOD, Wikimedia Picture of the Day, Wallhaven (SFW), ' +
                    'Unsplash, and Immich. Unsplash needs an Access Key; Immich needs a shared album link.',
                'Choose one Live source, or turn on Mix and select several. Mix rotates among the selected ' +
                    'sources without using the same source twice in a row.',
                'Wallhaven can be filtered by topic. Unsplash can use a collection. Portrait photos can be ' +
                    'skipped or allowed.',
                'Pin a Live photo to keep it available offline. From the screen saver, hold OK and choose ' +
                    'Keep this picture. You can also pin one from Background settings.',
                'Wallpaper dimming has Off, Light, Medium, and Strong levels. It darkens the Home wallpaper, ' +
                    'not the menus or tiles.',
                'A Quick pick can open a specific Live provider or switch to the current Live mode.'
            ]
        },
        {
            title: 'Music & Radio',
            body: [
                'Settings → Music & Radio → Music offers online Radio (Radio Record, SomaFM, or your own stream URLs) or ' +
                    'your Navidrome / Subsonic library. Radio needs no server; a library can play random ' +
                    'tracks or a chosen playlist.',
                'On the Music page, go to Radio → Your list → Add custom stream URL. Use a ' +
                    'direct audio-stream address, not a web page, YouTube link, or playlist file.',
                'The Home controls and radio Quick picks use the same Music settings. A Quick pick can start ' +
                    'a station, SomaFM channel, playlist, or your full custom-stream list.',
                'On Home, the music controls and track text stay together as one group. The group is centered ' +
                    'when the text is short, expands into available space as it grows, and scrolls the text ' +
                    'only when it no longer fits. Highlighting the controls keeps the current scroll position.'
            ]
        },
        {
            title: 'Screen saver',
            body: [
                'Settings → Background & Screen saver → Screen saver controls when it starts, how often photos change, when the display ' +
                    'goes dark, and the photo drift and blur fill.',
                'A quick key press acts immediately: ◀▶ changes the photo, ▲▼ changes the music, OK pauses ' +
                    'or resumes music, and Back exits.',
                'Hold ▶ to choose a photo source. Hold ▲ to choose a music source. Hold OK for the full ' +
                    'menu, including keeping the current Live photo or turning photo rotation on or off.',
                'In a menu, use ▲▼ to move, OK or ▶ to select, and ◀ or Back to return. Menus close after ' +
                    'a short idle period.',
                'After the screen fades to black or its hints fade away, the first key press wakes the text. ' +
                    'Press again to perform that key’s action.'
            ]
        },
        {
            title: 'Appearance & Weather',
            body: [
                'Settings → Home & Appearance → Appearance controls the Home clock, tile layout, and overall look. Choose a ' +
                    '12- or 24-hour clock, show or hide the date, pick a date language, and choose a font.',
                'Show clock affects both Home and the screen saver. Home clock size and position affect ' +
                    'Home only. Position moves the clock block left, center, or right; the clock remains ' +
                    'centered inside its selected block.',
                'Header plate turns the translucent background behind the Home header and Settings gear on ' +
                    'or off. Tile size, one or two Home rows, focus style, app-name visibility, and Icon ' +
                    'background are also configurable. Compact tiles fit more apps and enable the second row.',
                'Settings → Home & Appearance → Weather sets a place automatically or by search, and chooses °C or °F. Its ' +
                    'forecast can appear on Home and the screen saver.',
                'The clock follows the Weather place’s time zone by default. In Home & Appearance → Clock → Time ' +
                    'zone, choose Automatic or a fixed UTC offset. Daylight saving adds one hour to a fixed ' +
                    'offset; named time zones handle daylight saving automatically.',
                'Sync with internet corrects a TV clock that has drifted or is inaccurate. It checks an ' +
                    'internet time service over HTTPS; the selected time zone still controls how that time ' +
                    'is displayed.'
            ]
        },
        {
            title: 'System',
            body: [
                'Turn on Home & Appearance → Appearance → System stats to show CPU load, memory status, and storage ' +
                    'used in one line at the top-right of Home. It is off by default.',
                'Tizen reports CPU load and memory status, but not CPU temperature or exact RAM usage. ' +
                    'System stats shows only the information the TV provides.'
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
