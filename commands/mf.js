const axios = require('axios');
const cheerio = require('cheerio');
const { resolveMediafire, tryChain, dlDownload } = require('../lib/downloader');
const { getQuery, firstUrl, react, createGuard, safeFileName, friendlyError } = require('../lib/mediaUtils');

const guard = createGuard();

// Fallback: read the download button straight from the MediaFire page
async function mediafireScrape(url) {
    const res = await axios.get(url, {
        timeout: 30000,
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36' }
    });
    const $ = cheerio.load(res.data);
    const link = $('#downloadButton').attr('href');
    if (!link || !/^https?:\/\//i.test(link)) throw new Error('mediafire scrape: no download link');
    const name = $('.dl-info .promo_ss_file_name').text().trim() || $('.dl-btn-label').attr('title') || 'file';
    const size = $('.dl-info .promo_ss_file_size').text().trim() || '';
    return { link, name, size, provider: 'scrape' };
}

async function mfCommand(sock, from, msg, q) {
    const release = guard.acquire(from, msg);
    if (!release) return;

    try {
        const url = firstUrl(getQuery(msg, q));
        if (!url) {
            await sock.sendMessage(from, { text: '❌ Please provide a MediaFire link.' }, { quoted: msg });
            return;
        }
        if (!/mediafire\.com/i.test(url)) {
            await sock.sendMessage(from, { text: '❌ That is not a MediaFire link.' }, { quoted: msg });
            return;
        }

        await react(sock, from, msg.key, '⏳');

        const file = await tryChain('MediaFire', [
            () => resolveMediafire(url),
            () => mediafireScrape(url)
        ]);

        const fileName = safeFileName(file.name, 'file');
        const caption = `╭━━━〔 𝗠𝗘𝗗𝗜𝗔𝗙𝗜𝗥𝗘 𝗗𝗟 〕━━━┈⊷\n` +
            `┃ 📝 *FILE NAME:* ${fileName}\n` +
            `┃ ⚖️ *FILE SIZE:* ${file.size || 'Unknown'}\n` +
            `╰━━━━━━━━━━━━━━━━━━┈⊷`;

        try {
            // Let WhatsApp stream the file straight from the link (best for big files)
            await sock.sendMessage(from, { document: { url: file.link }, mimetype: 'application/octet-stream', fileName, caption }, { quoted: msg });
        } catch (streamErr) {
            console.error('[MF] direct send failed, using buffer:', streamErr.message);
            const buffer = await dlDownload(file.link, { minBytes: 1, timeout: 300000 });
            await sock.sendMessage(from, { document: buffer, mimetype: 'application/octet-stream', fileName, caption }, { quoted: msg });
        }
        await react(sock, from, msg.key, '✅');
    } catch (e) {
        console.error('MediaFire Error:', e);
        await sock.sendMessage(from, { text: friendlyError(e, 'download this MediaFire file') }, { quoted: msg }).catch(() => {});
        await react(sock, from, msg.key, '❌');
    } finally {
        release();
    }
}

module.exports = mfCommand;
