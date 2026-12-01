/**
 * Satu-satunya titik impor middleware autentikasi untuk route Admin dan Dashboard.
 * Identitas dibaca dari cookie sesi hasil login.
 */
export { requireAuth, requireRole } from '../modules/auth-chatbot/auth.middleware.mjs';
