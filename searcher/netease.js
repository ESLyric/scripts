/*

all credits to：
https://github.com/Binaryify/NeteaseCloudMusicApi
https://github.com/entronad/crypto-es

*/

let crypto;
let querystringLoaded = false;

// weapi encrypts the payload with an aes key whose rsa blob is sent along; the
// key pair is fixed so both can be hardcoded (script engines have no bigint)
const kWeapiIv = "0102030405060708";
const kWeapiPresetKey = "0CoJUm6Qyw8W8jud";
const kWeapiSecKey = "0123456789abcdef";
const kWeapiEncSecKey = "35701388baf89fed412e11269b9c76625d095ecaf17f03fa018abe19ea2d38b949debf242ee39a71ca1f6cda71b1b86a45aa909ee27f7e78e267d34e732f0de948206c3340a788d0003372183e2f753c1f78b66ac23d134ac1fc9b993156520ea826b8aa89a962d4491b4b8d7e08738e1da9b07aa39bf4a7ef0b1c210728cd52";
const kEapiKey = "e82ckenh8dichen8";

const kUserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

const aesCbcBase64 = (text, key) => {
    if (!crypto)
        crypto = importSync('crypto-es/lib/index.js').default;
    const encrypted = crypto.AES.encrypt(text, crypto.enc.Utf8.parse(key), {
        iv: crypto.enc.Utf8.parse(kWeapiIv),
        mode: crypto.mode.CBC,
        padding: crypto.pad.Pkcs7
    });
    return encrypted.toString();
};

const aesEcbHex = (text, key) => {
    if (!crypto)
        crypto = importSync('crypto-es/lib/index.js').default;
    const encrypted = crypto.AES.encrypt(text, crypto.enc.Latin1.parse(key), {
        mode: crypto.mode.ECB,
        padding: crypto.pad.Pkcs7
    });
    return encrypted.ciphertext.toString(crypto.enc.Hex).toUpperCase();
};

const weapiBody = (object) => {
    const once = aesCbcBase64(JSON.stringify(object), kWeapiPresetKey);
    return "params=" + encodeURIComponent(aesCbcBase64(once, kWeapiSecKey)) + "&encSecKey=" + kWeapiEncSecKey;
};

// eapi wraps the payload with the request path and its digest
const eapiBody = (apiPath, object) => {
    if (!crypto)
        crypto = importSync('crypto-es/lib/index.js').default;
    const text = JSON.stringify(object);
    const digest = crypto.MD5("nobody" + apiPath + "use" + text + "md5forencrypt").toString();
    const data = apiPath + "-36cd479b6b5-" + text + "-36cd479b6b5-" + digest;
    return "params=" + encodeURIComponent(aesEcbHex(crypto.enc.Utf8.parse(data), kEapiKey));
};

const post = (url, body, headers, onSuccess, onFailure) => {
    const settings = {
        method: 'POST',
        url: url,
        headers: headers,
        body: body
    };
    request(settings, (err, res, body) => {
        if (err || !res)
            return onFailure(err ? (err.message || err) : 'no response');
        if (res.statusCode !== 200)
            return onFailure('http ' + res.statusCode);
        let code = -1;
        try {
            const obj = JSON.parse(body);
            code = obj && typeof (obj['code']) !== 'undefined' ? obj['code'] : -1;
        } catch (e) {
            return onFailure('bad json');
        }
        if (code !== 200)
            return onFailure('api code ' + code);
        onSuccess(body);
    });
};

const weapiHeaders = {
    'Content-Type': 'application/x-www-form-urlencoded',
    'User-Agent': kUserAgent,
    'Referer': 'https://music.163.com'
};

const eapiHeaders = {
    'Content-Type': 'application/x-www-form-urlencoded',
    'User-Agent': kUserAgent,
    'Origin': 'https://music.163.com',
    'Referer': 'https://music.163.com'
};

const weapiRequest = (apiName, data, onSuccess, onFailure) =>
    post('https://music.163.com/weapi/' + apiName, weapiBody(data), weapiHeaders, onSuccess, onFailure);

const plainRequest = (apiName, data, onSuccess, onFailure) => {
    if (!querystringLoaded) {
        evalLib('querystring/querystring.min.js');
        querystringLoaded = true;
    }
    post('https://music.163.com/api/' + apiName, querystring.stringify(data), weapiHeaders, onSuccess, onFailure);
};

// interface3 is the only host that serves eapi without a client identity;
// apiPath keeps its /api prefix because the digest covers it
const eapiRequest = (apiPath, data, onSuccess, onFailure) =>
    post('https://interface3.music.163.com/eapi' + apiPath.replace(/^\/api/, ''), eapiBody(apiPath, data), eapiHeaders, onSuccess, onFailure);

const procKeywords = (str) => {
    var s = str;
    s = s.toLowerCase();
    s = s.replace(/\'|·|\$|\&|–/g, "");
    //truncate all symbols
    s = s.replace(/\(.*?\)|\[.*?]|{.*?}|（.*?/g, "");
    s = s.replace(/[-/:-@[-`{-~]+/g, "");
    s = s.replace(/[\u2014\u2018\u201c\u2026\u3001\u3002\u300a\u300b\u300e\u300f\u3010\u3011\u30fb\uff01\uff08\uff09\uff0c\uff1a\uff1b\uff1f\uff5e\uffe5]+/g, "");
    return s;
}

export function getConfig(config) {
    config.name = "网易云音乐";
    config.names = {
        "zh_TW": "網易雲音樂",
        "en_US": "NetEase Cloud Music",
        "ja_JP": "NetEase Cloud Music"
    };
    config.version = "0.4";
    config.author = "ohyeah";
    config.lyricType = "word-synced";
}

export function getLyrics(meta, man) {
    var title = procKeywords(meta.rawTitle);
    var artist = procKeywords(meta.rawArtist);
    const data = {
        s: title + " " + artist,
        type: 1,
        limit: 10,
        offset: 0
    }

    weapiRequest('search/get', data, (body) => {
        for (const item of parseSearchResults(body))
            fetchLyric(item, man);
    }, () => {
        plainRequest('search/get', data, (body) => {
            for (const item of parseSearchResults(body))
                fetchLyric(item, man);
        });
    });
}

function fetchLyric(item, man) {
    // only eapi serves yrc (per-word timing); the others fall back to lrc
    const eapiData = {
        id: item.id,
        cp: false,
        tv: -1,
        lv: -1,
        rv: -1,
        kv: -1,
        yv: -1,
        ytv: -1,
        yrv: -1
    };
    eapiRequest('/api/song/lyric/v1', eapiData, (body) => {
        if (!parseLyricResponse(item, man, body))
            fallbackLyric(item, man, 'eapi returned no lyric');
    }, (error) => fallbackLyric(item, man, 'eapi/song/lyric/v1 failed: ' + error));
}

function fallbackLyric(item, man, reason) {
    console.log("[netease] " + reason + ", retry weapi");
    const data = { id: item.id, lv: -1, tv: -1, rv: -1, yv: -1 };
    weapiRequest('song/lyric', data, (body) => {
        if (!parseLyricResponse(item, man, body))
            plainFallbackLyric(item, man, 'weapi returned no lyric');
    }, () => plainFallbackLyric(item, man, 'weapi/song/lyric failed'));
}

function plainFallbackLyric(item, man, reason) {
    console.log("[netease] " + reason + ", retry plain api");
    const data = { id: item.id, lv: -1, tv: -1, rv: -1, yv: -1 };
    plainRequest('song/lyric', data, (body) => {
        if (!parseLyricResponse(item, man, body))
            console.log("[netease] no lyric for " + item.title);
    }, (error) => {
        console.log("[netease] song/lyric failed: " + error);
    });
}

function parseSearchResults(body) {
    let candicates = [];
    try {
        let obj = JSON.parse(body);
        let results = obj['result'] || {};
        let songs = results['songs'] || [];
        for (const song of songs) {
            if (typeof (song['id']) === 'undefined' || typeof (song['name']) === 'undefined')
                continue;
            let id = song['id'];
            let title = song['name'];
            let names = [];
            for (const item of (song['artists'] || []))
                if ('name' in item)
                    names.push(item['name']);
            let album = song['album'] || {};
            album = album['name'] || '';
            candicates.push({ id: id, title: title, artist: names.join(' / '), album: album });
        }
    } catch (e) { }
    return candicates;
}

function parseLyricResponse(item, man, body) {
    try {
        const lyricObj = JSON.parse(body);
        const lrcObj = lyricObj['lrc'] || {};
        const textOf = (obj) => (obj && obj['lyric']) || '';
        let added = 0;
        // per-word lines pair with ytlrc, plain lines with tlyric; never mix them
        const yrcText = textOf(lyricObj['yrc']);
        if (yrcText) {
            const words = parseYrc(yrcText);
            if (words.length && addLyric(item, man, words, parseExtraText(textOf(lyricObj['ytlrc']))))
                ++added;
        }
        // lrc version 1 means the song has no lyric at all
        const lrcText = textOf(lrcObj);
        if (lrcText && (lrcObj['version'] || 0) != 1) {
            const lines = parseLrc(lrcText);
            const extra = parseExtraText(textOf(lyricObj['tlyric']));
            if (lines.length && addLyric(item, man, lines, extra))
                ++added;
        }
        return added > 0;
    } catch (e) {
        console.log("[netease] parse failed: " + (e && e.message ? e.message : e));
        return false;
    }
}

const parseExtraText = (text) => (text ? parseLrc(text).filter((line) => !line.meta) : []);

function addLyric(item, man, lines, extra) {
    lines = relocateMetadata(lines);
    let meta = man.createLyric();
    meta.title = item.title;
    meta.artist = item.artist;
    meta.album = item.album;
    meta.lyricText = attachExtraLines(lines, extra).join("\r\n");
    man.addLyric(meta);
    return true;
}

// credits come with near-identical timestamps, so space them a second apart;
// whatever does not fit before the first lyric is dropped instead of flashing
function relocateMetadata(lines) {
    const firstLyric = lines.find((line) => !line.meta);
    const limit = firstLyric ? firstLyric.time - 300 : Infinity;
    const result = [];
    let prev = -1000;
    for (const line of lines) {
        if (!line.meta) {
            result.push(line);
            continue;
        }
        const time = Math.max(line.time, prev + 1000);
        if (time > limit)
            continue;
        line.time = time;
        result.push(line);
        prev = time;
    }
    return result;
}

// netease yrc: [lineStart,lineDuration](wordStart,wordDuration,0)word...
// the same field also carries json header lines, parsed as credits
function parseYrc(text) {
    const lines = [];
    const headRegex = /^\[(\d+),(\d+)\]/;
    const wordRegex = /\((\d+),(\d+),\d+\)/g;
    for (const raw of text.split(/[\r\n]+/)) {
        const line = raw.trim();
        if (!line) continue;
        if (line.charAt(0) == '{') {
            const credit = parseCredit(line);
            if (credit)
                lines.push(credit);
            continue;
        }
        const head = headRegex.exec(line);
        if (!head) continue;
        const start = parseInt(head[1]);
        const duration = parseInt(head[2]);
        const body = line.slice(head[0].length);
        const words = [];
        let pos = 0;
        let match;
        wordRegex.lastIndex = 0;
        while ((match = wordRegex.exec(body)) !== null) {
            // text after the previous marker belongs to the previous word
            if (words.length)
                words[words.length - 1].text = body.slice(pos, match.index);
            words.push({ time: parseInt(match[1]), text: "" });
            pos = wordRegex.lastIndex;
        }
        if (!words.length) {
            if (body.trim())
                lines.push({ time: start, text: body.trim() });
            continue;
        }
        words[words.length - 1].text = body.slice(pos);
        let enhanced = "";
        for (const word of words)
            enhanced += "<" + formatTime(word.time) + ">" + word.text;
        enhanced += "<" + formatTime(start + duration) + ">";
        lines.push({ time: start, text: enhanced });
    }
    return lines;
}

function parseLrc(text) {
    const lines = [];
    const tagRegex = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/;
    for (const raw of text.split(/[\r\n]+/)) {
        let rest = raw.trim();
        if (!rest) continue;
        // credits are sent as one json object per line
        if (rest.charAt(0) == '{') {
            const credit = parseCredit(rest);
            if (credit) {
                lines.push(credit);
                continue;
            }
        }
        const stamps = [];
        let match;
        while ((match = tagRegex.exec(rest)) !== null) {
            stamps.push(toMs(match[1], match[2], match[3]));
            rest = rest.slice(match[0].length);
        }
        if (!stamps.length) continue;
        let content = rest.trim();
        // unknown braces block, drop it instead of showing it
        if (/^\{.*\}/.test(content))
            content = content.replace(/^\{.*\}\s*/, '').trim();
        if (!content) continue;
        for (const time of stamps)
            lines.push({ time: time, text: content });
    }
    return lines;
}

// {"t":0,"c":[{"tx":"作词: "},{"tx":"周杰伦","li":"..jpg","or":"orpheus://.."}]}
function parseCredit(line) {
    try {
        const obj = JSON.parse(line);
        if (!obj || typeof (obj['t']) === 'undefined' || !Array.isArray(obj['c']))
            return null;
        let text = "";
        for (const cell of obj['c'])
            if (cell && cell['tx'])
                text += cell['tx'];
        text = text.trim();
        if (!text) return null;
        return { time: obj['t'], text: text, meta: true };
    } catch (e) {
        return null;
    }
}

// translation is emitted as a second line sharing the timestamp of its lyric line
function attachExtraLines(lines, extra) {
    const result = [];
    if (!extra.length) {
        for (const line of lines)
            result.push("[" + formatTime(line.time) + "]" + line.text);
        return result;
    }
    const used = [];
    for (const line of lines) {
        result.push("[" + formatTime(line.time) + "]" + line.text);
        // credits have no translation of their own
        if (line.meta) continue;
        let best = -1;
        let bestDelta = 150;
        for (let i = 0; i < extra.length; ++i) {
            if (used[i]) continue;
            const delta = Math.abs(extra[i].time - line.time);
            if (delta <= bestDelta) {
                best = i;
                bestDelta = delta;
            }
        }
        if (best < 0) continue;
        used[best] = true;
        if (extra[best].text == line.text) continue;
        result.push("[" + formatTime(line.time) + "]" + extra[best].text);
    }
    return result;
}

function toMs(min, sec, frac) {
    let time = (parseInt(min) * 60 + parseInt(sec)) * 1000;
    if (frac) {
        if (frac.length == 1) time += parseInt(frac) * 100;
        else if (frac.length == 2) time += parseInt(frac) * 10;
        else time += parseInt(frac);
    }
    return time;
}

function zpad(n) {
    var s = n.toString();
    return (s.length < 2) ? "0" + s : s;
}

function formatTime(time) {
    var total = Math.round(Math.abs(time) / 10);
    var cs = total % 100;
    var totalSeconds = (total - cs) / 100;
    var s = totalSeconds % 60;
    var totalMinutes = (totalSeconds - s) / 60;
    var m = totalMinutes % 60;
    var h = (totalMinutes - m) / 60;
    return (h ? zpad(h) + ":" : "") + zpad(m) + ":" + zpad(s) + "." + zpad(cs);
}
