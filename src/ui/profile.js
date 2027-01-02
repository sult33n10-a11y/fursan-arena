// Rank, statistics and the last 50 matches (specification 6.8).
import { $ } from '../core/storage.js';
import { accuracy, publicProfile } from '../data/progression.js';
import { RANKS } from '../data/ranks.js';
import { WEAPONS } from '../data/weapons.js';
import { localProfile } from '../net/profile.js';
import { api, enabled, hasAccount } from '../net/server/client.js';

const RESULT = { win: 'فوز', loss: 'هزيمة', draw: 'تعادل', uncounted: 'غير محتسبة' };
const MODE = { 1: '1 ضد 1', 2: '2 ضد 2', 3: 'حر للجميع' };
const STAT = {
    slash: 'ضربات جانبية',
    overhead: 'علوية',
    thrust: 'طعنات',
    hits: 'إصابات',
    dealt: 'ضرر ألحقته',
    taken: 'ضرر تلقيته',
    blocked: 'ضرر مرّ عبر صدّك',
    blocks: 'صدّات عادية',
    perfect: 'صدّات مثالية',
    riposteHits: 'مرتدة أصابت',
    counters: 'هجمات مضادة',
    morphs: 'تبديل ضربة',
    morphHits: 'إصابات بعد التبديل',
    dodges: 'تفادي ناجح',
    takedowns: 'إسقاطات',
    bandages: 'ضمادات'
};
let filter = 'all',
    server = null;

// an original drawing: chevrons for the lower ranks, stars for officers, never a real insignia
export function emblem(rank) {
    if (rank <= 7) return '▲'.repeat(Math.min(3, Math.ceil(rank / 2)));
    return rank <= 10 ? '✦'.repeat(rank - 7) : rank <= 14 ? '♛' + '✦'.repeat(rank - 11) : '⚜';
}
const el = (tag, text, cls) => {
    const e = document.createElement(tag);
    e.textContent = text;
    if (cls) e.className = cls;
    return e;
};
function details(m) {
    const box = document.createElement('details');
    box.append(
        el(
            'summary',
            `${m.title ? m.title + ' · ' : ''}${RESULT[m.result] || m.result} · ${MODE[m.mode] || ''} · ${m.online ? 'أونلاين' : 'ضد الآلي'} · ${new Date(m.date).toLocaleDateString('ar')}`
        )
    );
    const lines = [
        `المدة: ${Math.floor(m.duration / 60)}:${String(m.duration % 60).padStart(2, '0')}${m.forfeit ? ' · انتهت بانسحاب' : ''}`,
        `السلاح: ${WEAPONS[m.loadout?.weapon]?.name || '—'}`,
        `الدقة: ${m.stats.active ? Math.round((m.stats.reached / m.stats.active) * 100) : 0}%`,
        ...Object.entries(STAT).map(([k, name]) => `${name}: ${m.stats[k] || 0}`),
        ...(m.players || []).map(p => `مشارك: ${p.name || p.id || '—'}${p.rank ? ' · ' + RANKS[p.rank - 1].name : ''}`)
    ];
    box.append(...lines.map(t => el('p', t)));
    const people = (m.players || []).filter(p => p.stats && Object.keys(p.stats).length);
    if (people.length) {
        const table = document.createElement('table');
        table.className = 'compare';
        const keys = [
            ['hits', 'إصابات'],
            ['dealt', 'ضرر'],
            ['taken', 'ضرر عليه'],
            ['perfect', 'صد مثالي'],
            ['blocks', 'صد'],
            ['dodges', 'تفادي']
        ];
        const head = document.createElement('tr');
        head.append(el('th', 'مقارنة'), ...people.map(p => el('th', p.name || p.id || '—')));
        table.append(head);
        for (const [key, name] of keys) {
            const row = document.createElement('tr');
            row.append(el('th', name), ...people.map(p => el('td', String(p.stats[key] || 0))));
            table.append(row);
        }
        box.append(table);
    }
    return box;
}
function draw() {
    const local = localProfile(),
        p = server ? { ...local, ...server.me } : publicProfile(local),
        list = (server ? server.list : local.history).filter(m => filter === 'all' || (filter === 'online') === !!m.online);
    const rank = p.rank || 1;
    $('rank-name').textContent = `${emblem(rank)} ${RANKS[rank - 1].name} · ${RANKS[rank - 1].crest}`;
    const next = RANKS[rank];
    $('rank-next').textContent = next
        ? `التالية «${next.name}»: الانتصارات ${p.wins}/${next.wins}${next.need ? ` · ${next.need.text} ${p.progress?.need?.have ?? 0}/${next.need.value}` : ''}`
        : 'وصلت أعلى رتبة.';
    const total = p.wins + p.losses + p.draws;
    $('rank-stats').replaceChildren(
        ...[
            `الفوز ${p.wins} · الخسارة ${p.losses} · التعادل ${p.draws}`,
            `نسبة الفوز ${total ? Math.round((p.wins / total) * 100) : 0}% · الدقة (آخر 20) ${accuracy(p.recent || [])}%`,
            `أطول سلسلة ${p.longest} · الحالية ${p.streak}`,
            `أفضل سلاح: ${WEAPONS[p.bestWeapon]?.name || '—'} · وقت اللعب ${Math.round((p.time || 0) / 60)} دقيقة`,
            `الذهب ${p.gold} · ألقاب البطولة ${p.titles || 0}${p.lastTitle ? ' · ' + p.lastTitle : ''}`
        ].map(t => el('p', t))
    );
    $('history-list').replaceChildren(...(list.length ? list.map(details) : [el('p', 'لا توجد مباريات بعد.')]));
    for (const b of document.querySelectorAll('[data-history]')) b.setAttribute('aria-pressed', b.dataset.history === filter);
}
async function fromServer() {
    if (!enabled() || !hasAccount()) return null;
    const me = await api('GET', '/v1/me');
    let list = [],
        cursor = 0;
    while (cursor !== null && list.length < 50) {
        const page = await api('GET', '/v1/matches?cursor=' + cursor);
        list = list.concat(page.list);
        cursor = page.next;
    }
    return { me, list };
}
export function setup1() {
    $('btn-profile').addEventListener('click', () => {
        server = null;
        $('profile').classList.remove('hidden');
        draw();
        // with a server its record is the real one; the local copy is shown until it arrives
        fromServer()
            .then(s => {
                server = s;
                draw();
            })
            .catch(() => {});
    });
    $('profile-close').addEventListener('click', () => $('profile').classList.add('hidden'));
    for (const b of document.querySelectorAll('[data-history]'))
        b.addEventListener('click', () => {
            filter = b.dataset.history;
            draw();
        });
}
