export function getConfig(cfg) {
	cfg.name = 'LRCLIB';
	cfg.version = '0.2';
	cfg.author = 'TT';
	cfg.useRawMeta = false;
	cfg.lyricType = 'mixed';
}

export function getLyrics(meta, man) {
	if (!meta || !meta.title || !meta.artist) return;

	const url = `https://lrclib.net/api/search?track_name=${encodeURIComponent(meta.title)}&artist_name=${encodeURIComponent(meta.artist)}`;
	const settings = {
		url,
		timeout: 8000,
		headers: { 'User-Agent': 'ESLyric (https://github.com/ESLyric/feedback)' }
	};

	request(settings, (err, res, body) => {
		if (err || !res || res.statusCode !== 200) return;

		let results;
		try {
			results = JSON.parse(body);
		} catch (e) {
			return;
		}
		if (!Array.isArray(results)) return;

		const matches = results.filter((item) => item && (
			(typeof item.syncedLyrics === 'string' && item.syncedLyrics.trim()) ||
			(typeof item.plainLyrics === 'string' && item.plainLyrics.trim()) ||
			(item.hasWordSync === true && typeof item.lyricsfile === 'string' && item.lyricsfile.trim())
		));
		if (matches.length === 0) return;

		const target = Number(meta.duration) || 0;
		if (target > 0) {
			matches.sort((a, b) => Math.abs((a.duration || 0) - target) - Math.abs((b.duration || 0) - target));
		}

		const seen = new Set();
		let added = 0;
		for (const item of matches) {
			if (added >= 10) break;
			if (seen.has(item.id)) continue;
			seen.add(item.id);

			const hasSynced = typeof item.syncedLyrics === 'string' && item.syncedLyrics.trim();
			const hasPlain = typeof item.plainLyrics === 'string' && item.plainLyrics.trim();
			let wordLrc = null;
			if (item.hasWordSync === true && typeof item.lyricsfile === 'string' && item.lyricsfile.trim()) {
				try {
					wordLrc = lyricsfileToLrc(item.lyricsfile);
				} catch (e) {
					wordLrc = null;
				}
			}

			const variants = [];
			if (wordLrc) {
				variants.push({ text: wordLrc, parsed: true });
			} else if (hasSynced) {
				variants.push({ text: item.syncedLyrics, parsed: false });
			}
			if (hasPlain) {
				variants.push({ text: item.plainLyrics, parsed: false });
			}

			for (const variant of variants) {
				if (added >= 10) break;
				const lyricText = variant.parsed ? variant.text : parseLyrics(variant.text);
				if (!lyricText) continue;

				const lyricMeta = man.createLyric();
				lyricMeta.title = item.trackName || meta.title;
				lyricMeta.album = item.albumName || meta.album;
				lyricMeta.artist = item.artistName || meta.artist;
				lyricMeta.lyricText = lyricText;
				lyricMeta.location = `https://lrclib.net/api/get/${item.id}`;
				man.addLyric(lyricMeta);
				added++;
			}
		}
	});
}

function parseLyricsfile(yamlText) {
	const result = [];
	let currentLine = null;
	let currentWord = null;
	let inLines = false;
	let inWords = false;
	const rows = String(yamlText).replace(/\r\n?/g, '\n').split('\n');

	for (const raw of rows) {
		const trimmed = raw.trim();
		if (!trimmed || trimmed.startsWith('#')) continue;
		const indent = raw.length - raw.trimStart().length;
		const content = raw.slice(indent);

		if (indent === 0 && !content.startsWith('-')) {
			inLines = /^lines\s*:/.test(content);
			inWords = false;
			currentLine = null;
			currentWord = null;
			continue;
		}
		if (!inLines) continue;

		if (indent === 0 && content.startsWith('- ')) {
			const field = splitField(content.slice(2));
			if (field && field.key === 'text') {
				currentLine = { text: parseScalar(field.value), words: [] };
				result.push(currentLine);
				currentWord = null;
				inWords = false;
			}
			continue;
		}
		if (indent === 2 && content.startsWith('- ')) {
			if (!currentLine || !inWords) continue;
			const field = splitField(content.slice(2));
			if (field && field.key === 'text') {
				currentWord = { text: parseScalar(field.value) };
				currentLine.words.push(currentWord);
			}
			continue;
		}

		const field = splitField(content);
		if (!field) continue;
		if (indent === 2 && currentLine) {
			inWords = field.key === 'words';
			if (field.key === 'text')
				currentLine.text = parseScalar(field.value);
			else if (field.key === 'start_ms')
				currentLine.start = parseNumber(field.value);
			else if (field.key === 'end_ms')
				currentLine.end = parseNumber(field.value);
		} else if (indent === 4 && inWords && currentWord) {
			if (field.key === 'start_ms')
				currentWord.start = parseNumber(field.value);
			else if (field.key === 'end_ms')
				currentWord.end = parseNumber(field.value);
			else if (field.key === 'text')
				currentWord.text = parseScalar(field.value);
		}
	}
	return result;
}

function lyricsfileToLrc(yamlText) {
	const lines = parseLyricsfile(yamlText);
	if (!lines.length) return null;

	const result = [];
	let hasWords = false;
	for (const line of lines) {
		if (line.start == null) continue;
		const lineTime = formatTime(line.start);
		const words = Array.isArray(line.words) ? line.words.filter((word) => word && word.start != null && typeof word.text === 'string') : [];
		if (words.length === 0) {
			result.push('[' + lineTime + ']' + decodeText(line.text || '').trim());
			continue;
		}
		hasWords = true;
		let enhanced = '';
		for (const word of words)
			enhanced += '<' + formatTime(word.start) + '>' + decodeText(word.text);
		if (line.end != null && line.end >= line.start)
			enhanced += '<' + formatTime(line.end) + '>';
		result.push('[' + lineTime + ']' + enhanced);
	}
	return hasWords && result.length ? result.join('\n') : null;
}

function splitField(content) {
	const index = content.indexOf(':');
	if (index <= 0) return null;
	const key = content.slice(0, index).trim();
	if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) return null;
	return { key, value: content.slice(index + 1).replace(/^[ \t]+/, '') };
}

function parseScalar(raw) {
	const value = raw.trim();
	if (value.length >= 2 && value[0] === "'") {
		const end = value.lastIndexOf("'");
		if (end > 0)
			return value.slice(1, end).replace(/''/g, "'");
	}
	if (value.length >= 2 && value[0] === '"') {
		try {
			return JSON.parse(value);
		} catch (e) {
			return value.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
		}
	}
	return value;
}

function parseNumber(value) {
	if (String(value).trim() === '') return null;
	const number = Number(value);
	return Number.isFinite(number) ? number : null;
}

function zpad(number) {
	const text = String(number);
	return text.length < 2 ? '0' + text : text;
}

function formatTime(time) {
	let cs = Math.round(Math.abs(Number(time) || 0) / 10);
	const hours = Math.floor(cs / 360000);
	cs -= hours * 360000;
	const minutes = Math.floor(cs / 6000);
	cs -= minutes * 6000;
	const seconds = Math.floor(cs / 100);
	cs -= seconds * 100;
	return (hours ? zpad(hours) + ':' : '') + zpad(minutes) + ':' + zpad(seconds) + '.' + zpad(cs);
}

function parseLyrics(lyricText) {
	return decodeText(lyricText).trim();
}

function decodeText(rawString) {
	return String(rawString || '')
		.replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
		.replace(/&amp(;|)/gi, '&')
		.replace(/&gt(;|)/gi, '>')
		.replace(/&lt(;|)/gi, '<')
		.replace(/&nbsp(;|)/gi, '')
		.replace(/&quot(;|)/gi, '"')
		.replace(/<br>/gi, '')
		.replace(/\uFF1A/gi, ':')
		.replace(/\uFF08/gi, '(')
		.replace(/\uFF09/gi, ')')
		.replace(/\u00E2\u20AC\u2122|\u2019|\uFF07|[\u0060\u00B4]|â€™(;|)|â€˜(;|)|&apos(;|)|&#39(;|)|(&#(?:039|8216|8217|8220|8221|8222|8223|x27);)/gi, "'")
		.replace(/[\u2000-\u200F\u2028-\u202F\u205F-\u206F\u3000\uFEFF]/gi, ' ');
}
