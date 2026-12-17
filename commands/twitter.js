const { resolveTwitter, mediaBuffer } = require('../lib/downloader');
const { getQuery, firstUrl, react, createGuard, sendVideo, friendlyError, BRAND } = require('../lib/mediaUtils');

const guard = createGuard();

module.exports = async function twitterCommand(sock, chatId, msg, q) {
    const release = guard.acquire(chatId, msg);
    if (!release) return;

    try {
        const url = firstUrl(getQuery(msg, q));
        if (!url) {
            await sock.sendMessage(chatId, { text: '⚠️ Usage: .twitter <tweet url>' }, { quoted: msg });
            return;
        }
        if (!/(?:twitter|x)\.com\/|t\.co\//i.test(url)) {
            await sock.sendMessage(chatId, { text: '❌ That is not a Twitter/X link.' }, { quoted: msg });
            return;
        }

        await react(sock, chatId, msg.key, '⏳');

        const media = await resolveTwitter(url);
        const buffer = await mediaBuffer(media);
        await sendVideo(sock, chatId, msg, buffer, {
            title: media.title || 'twitter',
            caption: `*🐦 Twitter/X Downloader*\n\n📝 ${media.title}\n🎞 Quality: ${media.quality}\n\n${BRAND}`
        });
        await react(sock, chatId, msg.key, '✅');
    } catch (e) {
        console.error('Twitter Error:', e);
        await sock.sendMessage(chatId, { text: friendlyError(e, 'download this tweet') }, { quoted: msg }).catch(() => {});
        await react(sock, chatId, msg.key, '❌');
    } finally {
        release();
    }
};
