/*
 * 2022-07-25 ohyeah
 * 2023-09-23 TT
 * 2026-09-17 andrechris24
 */

export function getConfig(cfg) {
	cfg.name = 'Musixmatch';
	cfg.version = '0.5';
	cfg.author = 'Community';
	cfg.useRawMeta = false;
	cfg.lyricType = 'line-synced';
}

export function getLyrics(meta, man) {
	const token = queryToken(man);
	if (token === '') {
		log('cannot query token!');
		return;
	}

	const params = {
		user_language: 'en',
		app_id: 'mac-ios-v2.0',
		format: 'json',
		subtitle_format: 'lrc',
		q_track: meta.title,
		q_artist: meta.artist,
		q_album: meta.album,
		f_has_lyrics: 1,
		usertoken: token,
		t: new Date().getTime()
	};

	const headers = getHeaders();

	let url = 'https://apic-appmobile.musixmatch.com/ws/1.1/track.search?';
	evalLib('querystring/querystring.min.js');
	url += querystring.stringify(params);

	const settings = {
		url,
		method: 'GET',
		headers
	};

	const songList = [];
	request(settings, (err, res, body) => {
		if (err) {
			log(`search request failed: ${err}`);
			return;
		}

		let obj;
		try {
			obj = JSON.parse(body);
		} catch (e) {
			log(`parse exception: ${e.message}`);
			return;
		}

		const header = obj && obj.message && obj.message.header;
		if (header && handleHint(man, header)) {
			return;
		}

		const status = header ? header.status_code : (res ? res.statusCode : 0);
		if ((status | 0) !== 200) {
			log(`search request status: ${status}`);
			return;
		}

		const trackList = (obj.message.body && obj.message.body.track_list) || [];
		for (const trackObj of trackList) {
			const track = trackObj.track;
			const id = track.commontrack_id | 0;
			const title = track.track_name;
			const artist = track.artist_name;
			const album = track.album_name;
			const has_lyrics = track.has_lyrics | 0;
			const has_subtitles = track.has_subtitles | 0;

			if (id === 0) {
				continue;
			}

			if (has_lyrics === 0 && has_subtitles === 0) {
				continue;
			}

			songList.push({ id, title, artist, album, has_lyrics: has_lyrics !== 0, has_subtitles: has_subtitles !== 0 });
		}
	});

	const lyricMeta = man.createLyric();

	for (const song of songList) {
		if (man.checkAbort()) {
			return;
		}

		let lyricText = null;
		if (song.has_subtitles) {
			lyricText = queryLyric(man, token, song.id, true);
		}
		else if (song.has_lyrics) {
			lyricText = queryLyric(man, token, song.id, false);
		}

		if (lyricText == null || lyricText.trim() === '') {
			continue;
		}

		lyricMeta.title = song.title;
		lyricMeta.artist = song.artist;
		lyricMeta.album = song.album;
		lyricMeta.lyricText = lyricText;
		man.addLyric(lyricMeta);
	}
}

function queryLyric(man, token, id, isSync) {
	const kUrl = `https://apic-appmobile.musixmatch.com/ws/1.1/track.${isSync ? 'subtitle' : 'lyrics'}.get?`;
	const kBodyKey = isSync ? 'subtitle' : 'lyrics';
	const kLyricKey = isSync ? 'subtitle_body' : 'lyrics_body';
	const params = {
		user_language: 'en',
		app_id: 'mac-ios-v2.0',
		commontrack_id: id,
		usertoken: token
	};

	const headers = getHeaders();

	const queryUrl = kUrl + querystring.stringify(params);
	const settings = {
		url: queryUrl,
		method: 'GET',
		headers
	};

	let lyricText = null;

	request(settings, (err, res, body) => {
		if (err) {
			log(`queryLyric request failed: ${err}`);
			return;
		}

		let obj;
		try {
			obj = JSON.parse(body);
		} catch (e) {
			log(`queryLyric exception: ${e.message}`);
			return;
		}

		const header = obj && obj.message && obj.message.header;
		if (header && handleHint(man, header)) {
			return;
		}

		const status = header ? header.status_code : (res ? res.statusCode : 0);
		const data = obj.message.body && obj.message.body[kBodyKey];
		if (data && (data.restricted | 0) !== 0) {
			log(`lyric restricted: ${id}`);
			return;
		}

		if ((status | 0) !== 200) {
			log(`queryLyric status: ${status}`);
			return;
		}

		if (!data) {
			return;
		}

		lyricText = data[kLyricKey];
		if (typeof lyricText !== 'string' || lyricText.trim() === '') {
			lyricText = null;
		}
	});

	return lyricText;
}

function queryToken(man) {
	let token = man.getSvcData('token') || '';
	if (token === 'UpgradeOnlyUpgradeOnlyUpgradeOnlyUpgradeOnly') {
		token = '';
	}

	if (token === '') {
		const kUrl = 'https://apic-appmobile.musixmatch.com/ws/1.1/token.get?';
		const params = {
			user_language: 'en',
			app_id: 'mac-ios-v2.0',
			t: new Date().getTime()
		};

		const headers = getHeaders();

		const queryUrl = kUrl + querystring.stringify(params);
		const settings = {
			url: queryUrl,
			method: 'GET',
			headers
		};

		log('query token...');

		request(settings, (err, res, body) => {
			if (err) {
				log(`token request failed: ${err}`);
				return;
			}

			let obj;
			try {
				obj = JSON.parse(body);
			} catch (e) {
				log(`queryToken exception: ${e.message}`);
				return;
			}

			const header = obj && obj.message && obj.message.header;
			if (header && handleHint(man, header)) {
				token = '';
				return;
			}

			const status = header ? header.status_code : (res ? res.statusCode : 0);
			if ((status | 0) !== 200) {
				log(`token request status: ${status}`);
				token = '';
				return;
			}

			token = obj.message.body.user_token || '';
			if (/^0+$/.test(token)) {
				log('invalid token received');
				token = '';
			}
		});

		if (token !== '') {
			man.setSvcData('token', token);
			man.setSvcData('lastTokenUpdated', new Date().toUTCString());
		}
	}

	return token;
}

function handleHint(man, header) {
	if (!header || typeof header.hint === 'undefined') {
		return false;
	}

	if (header.hint === 'renew') {
		log('Token expired or invalid and will regenerate on next request.');
		man.setSvcData('token', '');
	} else if (header.hint === 'captcha') {
		log('Captcha required.');
		man.setSvcData('token', '');
	} else {
		log('Unknown hint: ' + header.hint);
	}

	return true;
}

function getHeaders() {
	return {
		'X-Cookie': 'x-mxm-token-guid=',
		'x-mxm-app-version': '10.1.1',
		'X-User-Agent': 'Musixmatch/2025120901 CFNetwork/3860.300.31 Darwin/25.2.0',
		'Accept-Language': 'en-US,en;q=0.9',
		'Accept': 'application/json'
	};
}

function log(str) {
	console.log(`[musixmatch]${str}`);
}
