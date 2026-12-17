const { resolveTiktok, mediaBuffer } = require('../lib/downloader');
const { getQuery, firstUrl, react, createGuard, sendVideo, friendlyError, BRAND } = require('../lib/mediaUtils');

const guard = createGuard();

async function tiktokCommand(sock, from, msg, q) {
    const release = guard.acquire(from, msg);
    if (!release) return;

    try {
        const url = firstUrl(getQuery(msg, q));
        if (!url) {
            await sock.sendMessage(from, { text: '❌ Please provide a TikTok URL.\nExample: .tiktok https://vm.tiktok.com/...' }, { quoted: msg });
            return;
        }
        if (!/tiktok\.com/i.test(url)) {
            await sock.sendMessage(from, { text: '❌ That is not a TikTok link.' }, { quoted: msg });
            return;
        }

        await react(sock, from, msg.key, '⏳');

        const media = await resolveTiktok(url);
        const buffer = await mediaBuffer(media);
        const caption = `*🎥 TikTok Downloader*\n\n` +
            `📝 *Title:* ${media.title}\n` +
            `👤 *Author:* ${media.author}\n` +
            `👁 *Views:* ${media.views}   ❤️ *Likes:* ${media.likes}\n\n${BRAND}`;

        await sendVideo(sock, from, msg, buffer, { title: media.title || 'tiktok', caption });
        await react(sock, from, msg.key, '✅');
    } catch (e) {
        console.error('TikTok Error:', e);
        await sock.sendMessage(from, { text: friendlyError(e, 'download this TikTok') }, { quoted: msg }).catch(() => {});
        await react(sock, from, msg.key, '❌');
    } finally {
        release();
    }
}

module.exports = tiktokCommand;
