// Shared protocol pieces. Channel messages: {v, t, id, d}.
export const VERSION = 1;
export const MAX_MESSAGE = 4096;
export const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export const ERRORS = {
    version_mismatch: 'حدّث اللعبة',
    unauthorized: 'تعذر التحقق من الحساب',
    not_found: 'غير موجود',
    room_full: 'الغرفة ممتلئة',
    room_live: 'المباراة جارية',
    blocked: 'لا يمكن ذلك مع هذا اللاعب',
    rate_limited: 'محاولات كثيرة، انتظر قليلاً',
    expired: 'انتهت صلاحية الدعوة',
    limit_reached: 'بلغت الحد الأقصى'
};

export class Fail extends Error {
    constructor(code) {
        super(code);
        this.code = code;
    }
}

const ID = /^FRS-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/;
export const isId = v => typeof v === 'string' && ID.test(v);
export const isCode = v => typeof v === 'string' && /^\d{4}$/.test(v);
export const isMode = v => v === 1 || v === 2 || v === 3 || v === 4;
export const capOf = mode => (mode === 3 ? 6 : mode === 4 ? 8 : mode * 2);

// Control characters and invisible direction marks are removed from names.
export function cleanName(v) {
    if (typeof v !== 'string') return '';
    const s = v
        .replace(/[\p{Cc}\p{Cf}]/gu, '')
        .replace(/\s+/g, ' ')
        .trim();
    return [...s].slice(0, 14).join('');
}

export function randomText(length, alphabet = ALPHABET) {
    const out = [],
        limit = 256 - (256 % alphabet.length),
        buf = new Uint8Array(length * 2);
    while (out.length < length) {
        crypto.getRandomValues(buf);
        for (const b of buf) if (b < limit && out.length < length) out.push(alphabet[b % alphabet.length]);
    }
    return out.join('');
}
export const newId = () => `FRS-${randomText(4)}-${randomText(4)}`;
export const newKey = () => [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
export const newRecovery = () => randomText(16).replace(/(.{4})(?=.)/g, '$1-');
export async function sha256(text) {
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
