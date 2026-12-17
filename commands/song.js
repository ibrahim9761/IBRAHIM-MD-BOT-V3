const {
    resolveYoutubeAudio, mediaBuffer, searchYoutube, isYoutubeUrl
} = require('../lib/downloader');
const {
    getQuery, firstUrl, formatDuration, react, createGuard, sendAudio, friendlyError, FALLBACK_THUMB
} = require('../lib/mediaUtils');

const guard = createGuard();

async function sendCard(sock, chatId, message, info) {
    const caption = `🎵 *${info.title || 'Song'}*\n⏱ Duration: ${formatDuration(info.duration)}\n\n⏳ Downloading, please wait...`;
    try {
        await sock.sendMessage(chatId, { image: { url: info.thumbnail || FALLBACK_THUMB }, caption }, { quoted: message });
    } catch {
        await sock.sendMessage(chatId, { text: caption }, { quoted: message }).catch(() => {});
    }
}

async function songCommand(sock, chatId, message, q) {
    const release = guard.acquire(chatId, message);
    if (!release) return;

    try {
        const query = getQuery(message, q);
        if (!query) {
            await sock.sendMessage(chatId, { text: 'Usage: .song <song name or YouTube link>' }, { quoted: message });
            return;
        }

        await react(sock, chatId, message.key, '⏳');

        let input = query;
        let cardSent = false;

        if (isYoutubeUrl(query)) {
            input = firstUrl(query) || query;
        } else {
            // Search first so the user sees the song card immediately
            try {
                const [video] = await searchYoutube(query, 1);
                if (video) {
                    input = video.url;
                    await sendCard(sock, chatId, message, video);
                    cardSent = true;
                }
            } catch (e) {
                console.error('[SONG] search failed, using direct lookup:', e.message);
            }
        }

        const media = await resolveYoutubeAudio(input);
        if (!cardSent) await sendCard(sock, chatId, message, media);

        const buffer = await mediaBuffer(media, { minBytes: 1000 });
        await sendAudio(sock, chatId, message, buffer, media.title || 'song');
        await react(sock, chatId, message.key, '✅');
    } catch (err) {
        console.error('Song command error:', err);
        await sock.sendMessage(chatId, { text: friendlyError(err, 'download this song') }, { quoted: message }).catch(() => {});
        await react(sock, chatId, message.key, '❌');
    } finally {
        release();
    }
}

module.exports = songCommand;
