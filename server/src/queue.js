// One matchmaking queue per mode (specification 5.6).
import { capOf } from './protocol.js';
import { newCodeRoom } from './room.js';
import { TUNE } from '../../src/data/tune.js';

export const BOTS_OFFER_MS = 45000;

export function rankWindow(waited) {
    return waited < TUNE.matchRank.closeMs ? TUNE.matchRank.close : waited < TUNE.matchRank.wideMs ? TUNE.matchRank.wide : Infinity;
}
// Same widening window for every mode, so a lobby still fills after a wait.
const compatible = (a, b) => !a.members.some(m => b.blocked.includes(m.id)) && !b.members.some(m => a.blocked.includes(m.id));
const rankOf = t => Math.max(...t.members.map(m => m.rank || 1));

// Picks the tickets of the next match, or null. Tickets are sorted by waiting time.
export function findMatch(mode, tickets, now) {
    const cap = capOf(mode);
    for (const first of tickets) {
        const group = [first];
        let size = first.members.length;
        for (const t of tickets) {
            if (t === first || size + t.members.length > cap || !group.every(g => compatible(g, t))) continue;
            if (Math.abs(rankOf(first) - rankOf(t)) > Math.max(rankWindow(now - first.since), rankWindow(now - t.since))) continue;
            // two parties of two can face each other, or a party and two singles
            group.push(t);
            size += t.members.length;
        }
        if (size === cap) return group;
        if (mode === 3 && size >= 3 && now - first.since >= 30000) return group;
    }
    return null;
}
// Team 0 takes slots 0 and 2, team 1 takes slots 1 and 3: a party stays together.
export function assignSlots(mode, group) {
    const slots = Array(8).fill(null);
    if (mode !== 2 && mode !== 4) {
        group.flatMap(t => t.members).forEach((m, i) => (slots[i] = m.id));
        return slots;
    }
    const free =
        mode === 4
            ? [
                  [0, 2, 4, 6],
                  [1, 3, 5, 7]
              ]
            : [
                  [0, 2],
                  [1, 3]
              ];
    for (const t of [...group].sort((a, b) => b.members.length - a.members.length)) {
        const team = free[0].length >= free[1].length ? 0 : 1;
        for (const m of t.members) slots[(free[team].length ? free[team] : free[1 - team]).shift()] = m.id;
    }
    return slots;
}

export class Queue {
    constructor(ctx, env) {
        this.ctx = ctx;
        this.env = env;
    }
    async load() {
        this.tickets ??= (await this.ctx.storage.get('q')) || [];
        return this.tickets;
    }
    async join(ticket) {
        await this.load();
        this.tickets = this.tickets.filter(t => t.leader !== ticket.leader);
        this.tickets.push({ ...ticket, since: Date.now() });
        this.mode = ticket.mode;
        await this.ctx.storage.put('mode', ticket.mode);
        await this.run();
    }
    async fillBots(id) {
        await this.load();
        const ticket = this.tickets.find(t => t.members.some(m => m.id === id));
        if (!ticket || ticket.mode !== 2 || Date.now() - ticket.since < BOTS_OFFER_MS) return false;
        const group = [ticket];
        let size = ticket.members.length;
        for (const t of this.tickets) {
            if (t === ticket || size + t.members.length > 4 || !compatible(ticket, t)) continue;
            group.push(t);
            size += t.members.length;
        }
        this.tickets = this.tickets.filter(t => !group.includes(t));
        const members = group.flatMap(t => t.members);
        const slots = assignSlots(2, group);
        const order = slots.filter(Boolean);
        const host = order[0];
        const code = await newCodeRoom(this.env, { mode: 2, members, host, slots, auto: true });
        await Promise.all(members.map(m => this.env.PLAYERS.getByName(m.id).deliver('match.found', { code, mode: 2, host, order, auto: true, bots: true })));
        await this.ctx.storage.put('q', this.tickets);
        return true;
    }
    async leave(id) {
        await this.load();
        const before = this.tickets.length;
        this.tickets = this.tickets.filter(t => !t.members.some(m => m.id === id));
        if (before !== this.tickets.length) await this.run();
    }
    async run() {
        const mode = (this.mode ??= await this.ctx.storage.get('mode'));
        let group;
        while ((group = findMatch(mode, this.tickets, Date.now()))) {
            this.tickets = this.tickets.filter(t => !group.includes(t));
            const members = group.flatMap(t => t.members);
            const slots = assignSlots(mode, group);
            const order = slots.filter(Boolean);
            const host = order[0];
            const code = await newCodeRoom(this.env, { mode, members, host, slots, auto: true });
            await Promise.all(members.map(m => this.env.PLAYERS.getByName(m.id).deliver('match.found', { code, mode, host, order, auto: true })));
        }
        await this.ctx.storage.put('q', this.tickets);
        for (const t of this.tickets) {
            const view = {
                mode,
                have: this.tickets.reduce((n, x) => n + x.members.length, 0),
                cap: capOf(mode),
                offerBots: mode === 2 && Date.now() - t.since >= BOTS_OFFER_MS
            };
            for (const m of t.members) await this.env.PLAYERS.getByName(m.id).deliver('queue', view);
        }
        if (this.tickets.length) await this.ctx.storage.setAlarm(Date.now() + 3000);
    }
    async alarm() {
        await this.load();
        await this.run();
    }
}
