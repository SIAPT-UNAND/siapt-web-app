import 'dotenv/config';

export const COOKIE_NAME = 'siapt_token';
export const SESSION_HOURS = 2;

// Kunci parameter pada tabel konfigurasi_sistem
export const KUNCI_CHATBOT_AKTIF = 'chatbot_aktif';
export const KUNCI_CHATBOT_PANJANG = 'chatbot_panjang_maks';
export const PANJANG_PESAN_DEFAULT = 300;

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET belum diatur atau kurang dari 32 karakter di backend/app/.env');
  }
  return secret;
}

export function isProduction() {
  return process.env.NODE_ENV === 'production';
}

// Nomor WhatsApp Pustakawan/Admin dari WA_NUMBER di backend/app/.env (hanya digit dengan kode negara).
let sudahPeringatWa = false;
export function getWhatsAppNumber() {
  let nomor = String(process.env.WA_NUMBER || '').replace(/\D/g, '');
  // wa.me hanya menerima format internasional: 0812xxxx atau 812xxxx diubah menjadi 62812xxxx
  if (nomor.startsWith('0')) nomor = `62${nomor.slice(1)}`;
  else if (nomor.startsWith('8')) nomor = `62${nomor}`;
  if (!nomor && !sudahPeringatWa) {
    sudahPeringatWa = true;
    console.warn('[chatbot] WA_NUMBER kosong: tombol WhatsApp Pustakawan tidak akan muncul.');
  }
  return nomor;
}

export function getGeminiConfig() {
  return {
    apiKey: process.env.GEMINI_API_KEY || '',
    model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  };
}