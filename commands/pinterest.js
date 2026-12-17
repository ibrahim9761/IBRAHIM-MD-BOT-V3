const { resolvePinterestSearch, resolvePinterestPin, dlDownload, mediaBuffer } = require('../lib/downloader');
const { getQuery, firstUrl, react, createGuard, sendVideo, friendlyError, BRAND } = require('../lib/mediaUtils');

const guard = createGuard();
const MAX_IMAGES = 4;

module.exports = async function pinterestCommand(sock, chatId, msg, q) {
    const release = guard.acquire(chatId, msg);
    if (!release) return;

    try {
        const input = getQuery(msg, q);
        if (!input) {
            await sock.sendMessage(chatId, { text: '⚠️ Usage: .pinterest <search words or pin link>' }, { quoted: msg });
            return;
        }

        await react(sock, chatId, msg.key, '⏳');

        const url = firstUrl(input);
        if (url && /pinterest\.|pin\.it/i.test(url)) {
            // Pin link -> download the pin itself
            const pin = await resolvePinterestPin(url);
            if (pin.video) {
                const buffer = await mediaBuffer({ link: pin.video }, { minBytes: 1000 });
                await sendVideo(sock, chatId, msg, buffer, { title: pin.title, caption: `*📌 ${pin.title}*\n\n${BRAND}` });
            } else {
                const buffer = await dlDownload(pin.image, { minBytes: 1000 });
                await sock.sendMessage(chatId, { image: buffer, caption: `*📌 ${pin.title}*\n\n${BRAND}` }, { quoted: msg });
            }
        } else {
            // Search -> send the first few images that download successfully
            const results = await resolvePinterestSearch(input);
            let sent = 0;
            for (const item of results) {
                if (sent >= MAX_IMAGES) break;
                try {
                    const buffer = await dlDownload(item.image, { minBytes: 1000, timeout: 30000 });
                    const caption = sent === 0 ? `*📌 Pinterest: ${input}*\n\n${BRAND}` : '';
                    await sock.sendMessage(chatId, { image: buffer, caption }, { quoted: msg });
                    sent++;
                } catch (e) {
                    console.error('[PINTEREST] image failed:', e.message);
                }
            }
            if (!sent) throw new Error('could not download any images');
        }

        await react(sock, chatId, msg.key, '✅');
    } catch (e) {
        console.error('Pinterest Error:', e);
        await sock.sendMessage(chatId, { text: friendlyError(e, 'get Pinterest media') }, { quoted: msg }).catch(() => {});
        await react(sock, chatId, msg.key, '❌');
    } finally {
        release();
    }
};
