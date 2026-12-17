const { resolveSpotify, mediaBuffer } = require('../lib/downloader');
const { getQuery, react, createGuard, sendAudio, friendlyError, BRAND } = require('../lib/mediaUtils');

const guard = createGuard();

module.exports = async function spotifyCommand(sock, chatId, msg, q) {
    const release = guard.acquire(chatId, msg);
    if (!release) return;

    try {
        const input = getQuery(msg, q);
        if (!input) {
            await sock.sendMessage(chatId, { text: '⚠️ Usage: .spotify <song name or Spotify track link>' }, { quoted: msg });
            return;
        }
        if (/open\.spotify\.com\/(playlist|album|artist|show|episode)/i.test(input)) {
            await sock.sendMessage(chatId, { text: '⚠️ Only single Spotify *track* links or song names are supported.' }, { quoted: msg });
            return;
        }

        await react(sock, chatId, msg.key, '⏳');

        const media = await resolveSpotify(input);
        const caption = `*🎶 Spotify Downloader*\n\n🎵 *Title:* ${media.title}\n` +
            (media.artist ? `👤 *Artist:* ${media.artist}\n` : '') + `\n${BRAND}`;

        if (media.thumbnail) {
            await sock.sendMessage(chatId, { image: { url: media.thumbnail }, caption }, { quoted: msg }).catch(() => {});
        } else {
            await sock.sendMessage(chatId, { text: caption }, { quoted: msg }).catch(() => {});
        }

        const buffer = await mediaBuffer(media, { minBytes: 1000 });
        await sendAudio(sock, chatId, msg, buffer, media.artist ? `${media.artist} - ${media.title}` : media.title);
        await react(sock, chatId, msg.key, '✅');
    } catch (e) {
        console.error('Spotify Error:', e);
        await sock.sendMessage(chatId, { text: friendlyError(e, 'download this track') }, { quoted: msg }).catch(() => {});
        await react(sock, chatId, msg.key, '❌');
    } finally {
        release();
    }
};
