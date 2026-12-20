const lyricContainerElements = [];

export function getConfig(cfg) {
	cfg.name = 'LyricsMania';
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
		.replace(/&/g, 'and')
		.replace(/ /g, '_'); // LyricsMania formatting

	const artist = Clean(meta.artist || '');
	const title = Clean(meta.title || '');
	const url = `https://www.lyricsmania.com/${title}_lyrics_${artist}.html`;
	const settings = { url, timeout: 5000 };

	if (artist === '' || title === '') return;

	request(settings, (err, res, body) => {
		if (err || res.statusCode !== 200) {
			console.log(`lyricsmania request failed: ${err ? err.message : res.statusCode}`);
			return;
		}

		const { parse } = importSync('himalaya/src/index.js');
		const jsonElement = parse(body);
		const htmlElement = jsonElement.find(element => element.type === 'element' && element.tagName === 'html');
		if (!htmlElement) return;

		const bodyElement = htmlElement.children.find(element => element.type === 'element' && element.tagName === 'body');
		if (!bodyElement) return;

		let lyricText = '';
		lyricContainerElements.length = 0;
		if (findLyrics(bodyElement)) {
			for (const element of lyricContainerElements) {
				lyricText = parseLyrics(element, lyricText);
			}
			lyricText = cleanLyricText(lyricText);
			if (lyricText === '') return;
			const lyricMeta = man.createLyric();
			lyricMeta.title = meta.title;
			lyricMeta.artist = meta.artist;
			lyricMeta.lyricText = lyricText;
			lyricMeta.location = url;
			man.addLyric(lyricMeta);
		}
	});
}

function findLyrics(rootElement) {
	const type = rootElement.type || '';
	const children = rootElement.children || [];
	const attributes = rootElement.attributes || [];

	if (type !== 'element' || !children || children.length === 0) {
		return false;
	}

	for (const attribute of attributes) {
		if (attribute.key === 'class' && attribute.value === 'lyrics-body') {
			lyricContainerElements.push(rootElement);
			return true;
		}
	}

	for (const child of children) {
		if (findLyrics(child)) {
			return true;
		}
	}

	return false;
}

function cleanLyricText(rawString) {
	return rawString
		.replace(/\r\n|\r/g, '\n')
		.replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16))) // HTML characters decode
		.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)))
		.replace(/&amp(;|)/gi, '&')
		.replace(/&gt(;|)/gi, '>')
		.replace(/&lt(;|)/gi, '<')
		.replace(/&nbsp(;|)/gi, '')
		.replace(/&quot(;|)/gi, '"')
		.replace(/<br>/gi, '')
		.replace(/\uFF1A/gi, ':')
		.replace(/\uFF08/gi, '(')
		.replace(/\uFF09/gi, ')')
		.replace(/\u00E2\u20AC\u2122|\u2019|\uFF07|[\u0060\u00B4]|â€™(;|)|â€˜(;|)|&apos(;|)|&#39(;|)|(&#(?:039|8216|8217|8220|8221|8222|8223|x27);)/gi, "'") // Apostrophe variants
		.replace(/[\u2000-\u200F\u2028-\u202F\u205F-\u206F\u3000\uFEFF]/gi, ' ')
		.trim();
}

function parseLyrics(element, lyricText) {
	const tag = element.tagName || '';
	const type = element.type || '';
	const children = element.children || [];
	const content = element.content || '';

	if (type === 'text') {
		return lyricText + content;
	}

	if (tag === 'br') {
		return lyricText + '\n';
	}

	if (tag === 'h5') {
		return lyricText;
	}

	for (const child of children) {
		lyricText = parseLyrics(child, lyricText);
	}

	return lyricText;
}
