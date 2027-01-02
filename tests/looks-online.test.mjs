import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openPlayer, createRoom, joinRoom, startMatch, closeAll } from './harness.mjs';

const profile = extra =>
    JSON.stringify({
        rank: 1,
        gold: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        bought: [],
        kept: [],
        look: { skin: 'guard', cloth: null, cloth2: null, metal: null, knight: 'plate', plume: 'crimson' },
        loadout: { weapon: 'longsword', shield: 'none' },
        ...extra
    });

test('online players see the other knight body, plume and map skin', { timeout: 180000 }, async () => {
    const srv = await startServer();
    const host = await openPlayer(srv, {
        storage: {
            'arena-quality': '0',
            'arena-profile': profile({
                rank: 14,
                bought: ['skin:desert'],
                look: { skin: 'desert', cloth: null, cloth2: null, metal: 'bronze', knight: 'black', plume: 'gold' }
            })
        }
    });
    const guest = await openPlayer(srv);
    try {
        const code = await createRoom(host, 1);
        await joinRoom(guest, code);
        await host.until('net.roster.slots.filter(Boolean).length === 2');
        await startMatch([host, guest]);
        const seen = await guest.t(`(() => {
            const foe = fighters.find(f => f !== player);
            return { skin: foe.lookKey, knight: foe.knightId, rank: foe.rank, cape: !!foe.cape, plume: foe.plume?.scale?.x || 0 };
        })()`);
        assert.match(seen.skin, /desert/);
        assert.match(seen.skin, /black/);
        assert.match(seen.skin, /gold/);
        assert.equal(seen.knight, 'black');
        assert.equal(seen.cape, false);
        assert.equal(seen.rank, 14);
        assert.ok(seen.plume >= 1.45, 'colonel plume');
        assert.deepEqual(host.errors.concat(guest.errors), []);
    } finally {
        await closeAll([host, guest]);
        srv.close();
    }
});
