const {
    resolveYoutubeVideo, mediaBuffer, searchYoutube, isYoutubeUrl
} = require('../lib/downloader');
const {
    getQuery, firstUrl, formatDuration, react, createGuard, sendVideo, friendlyError, BRAND, FALLBACK_THUMB
} = require('../lib/mediaUtils');

const guard = createGuard();

async function videoCommand(sock, chatId, message, q, opts = {}) {
    const release = guard.acquire(chatId, message);
    if (!release) return;

    try {
        const query = getQuery(message, q);
        if (!query) {
            await sock.sendMessage(chatId, { text: opts.usage || 'Usage: .video <name or YouTube link>' }, { quoted: message });
            return;
        }

        await react(sock, chatId, message.key, '⏳');

        let url = '';
        let info = { title: 'YouTube Video', duration: '', thumbnail: '' };

        if (isYoutubeUrl(query)) {
            url = firstUrl(query) || query;
        } else {
            const results = await searchYoutube(query, 1).catch(e => {
                console.error('[VIDEO] search failed:', e.message);
                return [];
            });
            if (!results.length) {
                await sock.sendMessage(chatId, { text: '❌ No videos found!' }, { quoted: message });
                await react(sock, chatId, message.key, '❌');
                return;
            }
            url = results[0].url;
            info = results[0];
        }

        await sock.sendMessage(chatId, {
            image: { url: info.thumbnail || FALLBACK_THUMB },
            caption: `🎥 *${info.title || 'YouTube Video'}*\n⏱ Duration: ${formatDuration(info.duration)}\n\n⏳ Downloading, please wait...`
        }, { quoted: message }).catch(() => {});

        const media = await resolveYoutubeVideo(url);
        const buffer = await mediaBuffer(media, { minBytes: 10000 });
        const title = media.title && media.title !== 'YouTube Video' ? media.title : (info.title || 'video');

        await sendVideo(sock, chatId, message, buffer, {
            title,
            caption: `*${title}*\n\n🔗 ${url}\n\n${BRAND}`
        });
        await react(sock, chatId, message.key, '✅');
    } catch (error) {
        console.error('Video error:', error);
        await sock.sendMessage(chatId, { text: friendlyError(error, 'download this video') }, { quoted: message }).catch(() => {});
        await react(sock, chatId, message.key, '❌');
    } finally {
        release();
    }
}

module.exports = videoCommand;
