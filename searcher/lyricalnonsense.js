const lyricContainerElements = [];

export function getConfig(cfg) {
	cfg.name = 'UtaTime';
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
		.replace(/ /g, '-'); // Lyrical Nonsense formatting

	const artist = Clean(meta.artist || '');
	const title = Clean(meta.title || '');
	const url = `https://www.utatime.com/lyrics/${artist}/${title}/`;
	const settings = {
		url,
		timeout: 5000,
		headers: {
			'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
		}
	};

	if (artist === '' || title === '') return;

	request(settings, (err, res, body) => {
		if (err || res.statusCode !== 200) {
			console.log(`utatime request failed: ${err ? err.message : res.statusCode}`);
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
		if ((attribute.key === 'class' && attribute.value.split(/\s+/).includes('olyrictext')) || (attribute.key === 'id' && attribute.value === 'PriLyr')) {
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
	const attributes = element.attributes || [];

	if (type === 'text') {
		return lyricText + content.replace(/\u00A0/g, ' ');
	}

	if (tag === 'script' || tag === 'style' || tag === 'noscript') {
		return lyricText;
	}

	if (tag === 'br') {
		return lyricText + '\n';
	}

	for (const attribute of attributes) {
		if (attribute.key === 'id' && attribute.value === 'freestar-video-parent') {
			return lyricText;
		}
		if (attribute.key === 'class' && attribute.value.split(/\s+/).some(cls => cls === 'line-number' || cls.startsWith('freestar-'))) {
			return lyricText;
		}
	}

	for (const child of children) {
		lyricText = parseLyrics(child, lyricText);
	}

	if (tag === 'p') {
		return lyricText + '\n';
	}

	return lyricText;
}
