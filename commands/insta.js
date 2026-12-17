const { resolveInstagram, dlDownload } = require('../lib/downloader');
const { getQuery, firstUrl, react, createGuard, friendlyError, BRAND } = require('../lib/mediaUtils');

const guard = createGuard();

async function instaCommand(sock, from, msg, q) {
    const release = guard.acquire(from, msg);
    if (!release) return;

    try {
        const url = firstUrl(getQuery(msg, q));
        if (!url) {
            await sock.sendMessage(from, { text: '❌ Please provide an Instagram URL.\nExample: .insta https://www.instagram.com/reel/...' }, { quoted: msg });
            return;
        }
        if (!/instagram\.com|instagr\.am/i.test(url)) {
            await sock.sendMessage(from, { text: '❌ That is not an Instagram link.' }, { quoted: msg });
            return;
        }

        await react(sock, from, msg.key, '⏳');

        const post = await resolveInstagram(url);
        const items = post.media.slice(0, 10);
        const header = `*📷 Instagram Downloader*\n👤 @${post.username}`;
        let sent = 0;

        for (const item of items) {
            try {
                const buffer = await dlDownload(item.url, { minBytes: 1000 });
                const caption = sent === 0 ? `${header}\n\n${BRAND}` : '';
                if (item.type === 'mp4') {
                    await sock.sendMessage(from, { video: buffer, mimetype: 'video/mp4', caption }, { quoted: msg });
                } else {
                    await sock.sendMessage(from, { image: buffer, caption }, { quoted: msg });
                }
                sent++;
            } catch (e) {
                console.error('[INSTA] item failed:', e.message);
            }
        }

        if (!sent) throw new Error('could not download any media from this post');
        await react(sock, from, msg.key, '✅');
    } catch (e) {
        console.error('Instagram Error:', e);
        await sock.sendMessage(from, { text: friendlyError(e, 'download this Instagram post') }, { quoted: msg }).catch(() => {});
        await react(sock, from, msg.key, '❌');
    } finally {
        release();
    }
}

module.exports = instaCommand;
