const videoCommand = require('./video');

// .youtube / .yt - downloads a YouTube video from a link or search query
module.exports = async function youtubeCommand(sock, chatId, msg, q) {
    return videoCommand(sock, chatId, msg, q, { usage: '⚠️ Usage: .youtube <search query or YouTube link>' });
};
