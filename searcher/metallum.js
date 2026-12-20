export function getConfig(cfg) {
	cfg.name = 'Metallum';
	cfg.version = '0.2';
	cfg.author = 'TT';
	cfg.useRawMeta = false;
	cfg.lyricType = 'unsynced';
}

export function getLyrics(meta, man) {
	const Clean = (text) => text
		.replace(/\(.*\)|{.*}|\[.*\]|【.*】/g, '').normalize().trim().toLowerCase()
		.replace(/[^a-z0-9\- ]/g, '')
		.replace(/@/g, 'at')
		.replace(/&/g, 'and');

	const artist = Clean(meta.artist || '').replaceAll('the ', ''); // Metallum formatting
	const album = Clean(meta.album || '');
	const title = Clean(meta.title || '');
	const url = `https://www.metal-archives.com/search/ajax-advanced/searching/songs/?bandName=${encodeURIComponent(artist)}&releaseTitle=${encodeURIComponent(album)}&songTitle=${encodeURIComponent(title)}`;
	const settings = { url, timeout: 5000 };

	if (artist === '' || album === '' || title === '') return;

	// Get the lyrics id from the search results
	request(settings, (err, res, body) => {
		if (err || res.statusCode !== 200) {
			console.log(`metallum search failed: ${err ? err.message : res.statusCode}`);
			return;
		}
		let jsonElement;
		try {
			jsonElement = JSON.parse(body);
		} catch (e) {
			console.log(`metallum search parse failed: ${e.message}`);
			return;
		}
		const rows = jsonElement && jsonElement.aaData;
		if (!Array.isArray(rows) || rows.length === 0) return;
		const lyricsIdLink = rows[0] && rows[0][4];
		const match = typeof lyricsIdLink === 'string' ? lyricsIdLink.match(/id="lyricsLink_(\d+)"/) : null;
		if (!match) return;
		const lyricsUrl = `https://www.metal-archives.com/release/ajax-view-lyrics/id/${match[1]}`;
		request({ url: lyricsUrl, timeout: 5000 }, (err2, res2, body2) => {
			if (err2 || res2.statusCode !== 200) {
				console.log(`metallum lyrics failed: ${err2 ? err2.message : res2.statusCode}`);
				return;
			}
			let lyricText = parseLyrics(findLyrics(body2));
			if (lyricText === '') return;
			const lyricMeta = man.createLyric();
			lyricMeta.title = meta.title;
			lyricMeta.artist = meta.artist;
			lyricMeta.lyricText = lyricText;
			lyricMeta.location = lyricsUrl;
			man.addLyric(lyricMeta);
		});
	});
}

function findLyrics(content) {
	return content.trim();
}

function parseLyrics(lyricText) {
	const Clean = (rawString) => rawString.trim()
		.replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16))) // HTML characters decode
		.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)))
		.replace(/&amp(;|)/gi, '&')
		.replace(/&gt(;|)/gi, '>')
		.replace(/&lt(;|)/gi, '<')
		.replace(/&nbsp(;|)/gi, '')
		.replace(/&quot(;|)/gi, '"')
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/\uFF1A/gi, ':')
		.replace(/\uFF08/gi, '(')
		.replace(/\uFF09/gi, ')')
		.replace(/\u00E2\u20AC\u2122|\u2019|\uFF07|[\u0060\u00B4]|â€™(;|)|â€˜(;|)|&apos(;|)|&#39(;|)|(&#(?:039|8216|8217|8220|8221|8222|8223|x27);)/gi, "'") // Apostrophe variants
		.replace(/[\u2000-\u200F\u2028-\u202F\u205F-\u206F\u3000\uFEFF]/gi, ' '); // Whitespace variants

	return Clean(lyricText);
}
