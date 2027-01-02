import test from 'node:test';
import assert from 'node:assert/strict';
import { buttonHalf } from '../../src/ui/layout-spot.js';

test('button halves stay positive on a short landscape phone and a wide desktop', () => {
    for (const w of [360, 800, 1280]) {
        assert.ok(buttonHalf('btn-dash', w) > 0);
        assert.ok(buttonHalf('joystick-zone', w) > buttonHalf('btn-dash', w));
    }
});
