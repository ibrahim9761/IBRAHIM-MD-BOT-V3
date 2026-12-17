const { resolveFacebook, mediaBuffer } = require('../lib/downloader');
const { getQuery, firstUrl, react, createGuard, sendVideo, friendlyError, BRAND } = require('../lib/mediaUtils');

const guard = createGuard();
const FB_RE = /(?:facebook\.com|fb\.watch|fb\.com|fb\.me)/i;

// Share / short links redirect to the real video page - resolve them first
async function expandUrl(url) {
    try {
        const res = await fetch(url, {
            redirect: 'follow',
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
            signal: AbortSignal.timeout(15000)
        });
        try { await res.body?.cancel(); } catch {}
        return res.url && /^https?:\/\//i.test(res.url) ? res.url : url;
    } catch {
        return url;
    }
}

async function facebookCommand(sock, chatId, message, q) {
    const release = guard.acquire(chatId, message);
    if (!release) return;

    try {
        const url = firstUrl(getQuery(message, q));
        if (!url) {
            await sock.sendMessage(chatId, { text: 'Please provide a Facebook video URL.\nExample: .fb https://www.facebook.com/...' }, { quoted: message });
            return;
        }
        if (!FB_RE.test(url)) {
            await sock.sendMessage(chatId, { text: 'That is not a Facebook link.' }, { quoted: message });
            return;
        }

        await react(sock, chatId, message.key, '⏳');

        let media;
        try {
            media = await resolveFacebook(url);
        } catch (firstErr) {
            const expanded = await expandUrl(url);
            if (expanded === url) throw firstErr;
            media = await resolveFacebook(expanded);
        }

        const buffer = await mediaBuffer(media);
        await sendVideo(sock, chatId, message, buffer, {
            title: media.title || 'facebook',
            caption: `📝 *${media.title || 'Facebook Video'}*\n\n${BRAND}`
        });
        await react(sock, chatId, message.key, '✅');
    } catch (error) {
        console.error('Error in Facebook command:', error);
        await sock.sendMessage(chatId, { text: friendlyError(error, 'download this Facebook video') }, { quoted: message }).catch(() => {});
        await react(sock, chatId, message.key, '❌');
    } finally {
        release();
    }
}

module.exports = facebookCommand;
