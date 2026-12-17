'use strict';

const { toAudio } = require('./converter');

const BRAND = '> *Downloaded by 𝐈𝐁𝐑𝐀𝐇𝐈𝐌 𝐌𝐃 𝐁𝐎𝐓🚀*';
const MAX_VIDEO_BYTES = 64 * 1024 * 1024; // above this, send as document
const MAX_AUDIO_BYTES = 30 * 1024 * 1024;
const FALLBACK_THUMB = 'https://i.postimg.cc/y6GV9P3H/file-000000004c307206bc366893b817568c-(1).png';

// Full text of a message, including captions and wrapped (ephemeral / view-once) messages
function getMessageText(message) {
  const m = message?.message?.ephemeralMessage?.message
    || message?.message?.viewOnceMessage?.message
    || message?.message?.viewOnceMessageV2?.message
    || message?.message
    || {};
  return (m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.videoMessage?.caption || '').trim();
}

// Uses q when the dispatcher passes it, otherwise strips the command word from the message
function getQuery(message, q) {
  if (typeof q === 'string') return q.trim();
  return getMessageText(message).replace(/^\S+\s*/, '').trim();
}

function firstUrl(text) {
  const m = String(text || '').match(/https?:\/\/[^\s<>"']+/i);
  return m ? m[0] : '';
}

function safeFileName(title, fallback = 'file') {
  const clean = String(title || '').replace(/[\\/:*?"<>|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  return clean || fallback;
}

function formatDuration(d) {
  if (d == null || d === '') return 'N/A';
  const n = Number(d);
  if (Number.isFinite(n) && String(d).trim() !== '' && !String(d).includes(':')) {
    if (n <= 0) return 'N/A';
    const h = Math.floor(n / 3600);
    const m = Math.floor((n % 3600) / 60);
    const s = Math.floor(n % 60);
    const pad = x => String(x).padStart(2, '0');
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  }
  return String(d);
}

async function react(sock, chatId, key, emoji) {
  try { await sock.sendMessage(chatId, { react: { text: emoji, key } }); } catch {}
}

// Prevents the same message from being processed twice (spam loop guard)
function createGuard() {
  const active = new Set();
  return {
    acquire(chatId, message) {
      const key = `${chatId}:${message?.key?.id || Date.now()}`;
      if (active.has(key)) return null;
      active.add(key);
      return () => setTimeout(() => active.delete(key), 30000);
    }
  };
}

function detectAudioExt(buf) {
  const head4 = buf.toString('ascii', 0, 4);
  if (buf.slice(4, 8).toString('ascii') === 'ftyp') return 'm4a';
  if (head4 === 'OggS') return 'ogg';
  if (head4 === 'RIFF') return 'wav';
  if (head4 === 'fLaC') return 'flac';
  if (head4 === 'EBML') return 'webm';
  return 'mp3';
}

// Returns an MP3 when possible; falls back to the original audio if ffmpeg conversion fails
async function prepareAudio(buffer) {
  const ext = detectAudioExt(buffer);
  if (ext === 'mp3') return { buffer, mimetype: 'audio/mpeg', ext: 'mp3' };
  try {
    const out = await toAudio(buffer, ext);
    if (out && out.length > 1000) return { buffer: out, mimetype: 'audio/mpeg', ext: 'mp3' };
  } catch (e) {
    console.error('[MEDIA] audio conversion failed:', e.message);
  }
  if (ext === 'm4a') return { buffer, mimetype: 'audio/mp4', ext: 'm4a' };
  return { buffer, mimetype: 'audio/mpeg', ext };
}

async function sendAudio(sock, chatId, message, buffer, title) {
  const audio = await prepareAudio(buffer);
  const fileName = `${safeFileName(title, 'audio')}.${audio.ext}`;
  if (audio.buffer.length > MAX_AUDIO_BYTES) {
    return sock.sendMessage(chatId, { document: audio.buffer, mimetype: audio.mimetype, fileName }, { quoted: message });
  }
  return sock.sendMessage(chatId, { audio: audio.buffer, mimetype: audio.mimetype, fileName, ptt: false }, { quoted: message });
}

async function sendVideo(sock, chatId, message, buffer, { caption = '', title = 'video' } = {}) {
  const fileName = `${safeFileName(title, 'video')}.mp4`;
  if (buffer.length > MAX_VIDEO_BYTES) {
    return sock.sendMessage(chatId, { document: buffer, mimetype: 'video/mp4', fileName, caption }, { quoted: message });
  }
  return sock.sendMessage(chatId, { video: buffer, mimetype: 'video/mp4', fileName, caption }, { quoted: message });
}

// Short, user-friendly error text. The full error always goes to the console.
function friendlyError(err, what = 'download') {
  const msg = String(err?.message || err || '');
  if (/too large/i.test(msg)) return `❌ That file is too large to send on WhatsApp.`;
  if (/private|login|not available|unavailable|removed|deleted/i.test(msg)) return `❌ Could not ${what} this. It may be private, removed or restricted.`;
  return `❌ Could not ${what} right now. All servers failed or are busy - please try again in a moment.`;
}

module.exports = {
  BRAND,
  FALLBACK_THUMB,
  getMessageText,
  getQuery,
  firstUrl,
  safeFileName,
  formatDuration,
  react,
  createGuard,
  detectAudioExt,
  prepareAudio,
  sendAudio,
  sendVideo,
  friendlyError
};
