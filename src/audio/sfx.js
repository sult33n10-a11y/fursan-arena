import { Vector3 } from '../core/vec.js';
import { camera } from '../scene/renderer.js';

export let VOWELS, SoundFX, sfx;

// Sounds must not draw from Math.random. Combat, the bots and the replay seed share that stream,
// and a wall-clock gate (effort voices) would otherwise skip a different number of draws each run.
let audioState = 0x6d2b79f5;
function audioRand() {
    audioState = (Math.imul(audioState, 1664525) + 1013904223) >>> 0;
    return audioState / 4294967296;
}

export function setup1() {
    // ============================================================
    // 4. KNIGHT FACTORY (4. Subdivision Surface, 5. Feather Groom, 6. IK, 11. Quaternions)
    // ============================================================
    // معظم الأصوات مولّدة برمجياً (Web Audio)؛ أصوات الجهد عند الضرب مسجّلة (CC0)
    VOWELS = { a: [760, 1150, 2500], o: [520, 860, 2400], e: [560, 1750, 2550], u: [360, 720, 2250] };
    SoundFX = class SoundFX {
        constructor() {
            this.ctx = null;
            this.muted = false;
            this.volume = 0.8;
            this.live = false;
            this.efforts = null;
            this.lastEffortAt = 0;
        }
        init() {
            if (this.muted) return;
            if (!this.ctx) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                this.setup(new AudioCtx());
            }
            if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        }
        setup(ctx) {
            this.ctx = ctx;
            const rate = ctx.sampleRate;
            this.master = ctx.createGain();
            this.master.gain.value = this.volume;
            const comp = ctx.createDynamicsCompressor();
            comp.threshold.value = -14;
            comp.ratio.value = 6;
            comp.attack.value = 0.002;
            comp.release.value = 0.16;
            this.master.connect(comp);
            comp.connect(ctx.destination);
            this.noiseBuf = ctx.createBuffer(1, rate * 2, rate);
            const n = this.noiseBuf.getChannelData(0);
            for (let i = 0; i < n.length; i++) n[i] = audioRand() * 2 - 1;
            // صدى الحلبة
            const ir = ctx.createBuffer(2, Math.floor(rate * 1.3), rate);
            for (let c = 0; c < 2; c++) {
                const d = ir.getChannelData(c);
                for (let i = 0; i < d.length; i++) d[i] = (audioRand() * 2 - 1) * Math.pow(1 - i / d.length, 3.4);
            }
            this.reverb = ctx.createConvolver();
            this.reverb.buffer = ir;
            this.reverb.connect(this.master);
            // همهمة الجمهور
            this.crowd = ctx.createGain();
            this.crowd.gain.value = 0;
            this.crowd.connect(this.master);
            [
                [420, 1.1, 0.23],
                [900, 1.6, 0.37],
                [1700, 2, 0.51]
            ].forEach(([f, q, lfo], i) => {
                const s = ctx.createBufferSource();
                s.buffer = this.noiseBuf;
                s.loop = true;
                s.playbackRate.value = 0.7 + i * 0.17;
                const b = ctx.createBiquadFilter();
                b.type = 'bandpass';
                b.frequency.value = f;
                b.Q.value = q;
                const g = ctx.createGain();
                g.gain.value = 0.6 / (i + 1);
                const o = ctx.createOscillator(),
                    og = ctx.createGain();
                o.frequency.value = lfo * 3;
                og.gain.value = 0.22 / (i + 1);
                o.connect(og);
                og.connect(g.gain);
                o.start();
                s.connect(b);
                b.connect(g);
                g.connect(this.crowd);
                s.start();
            });
            this.loadEfforts();
        }
        // تحميل أصوات الجهد المسجّلة (CC0) من Internet Archive — بلا أي نطق مولّد
        loadEfforts() {
            const files = ['sounds/effort-1.mp3', 'sounds/effort-2.mp3', 'sounds/effort-3.mp3', 'sounds/effort-4.mp3'];
            Promise.all(
                files.map(async f => {
                    const r = await fetch(f);
                    if (!r.ok) throw new Error(f + ' ' + r.status);
                    return this.ctx.decodeAudioData(await r.arrayBuffer());
                })
            )
                .then(bufs => {
                    this.efforts = bufs.filter(Boolean);
                })
                .catch(() => {
                    this.efforts = null;
                });
        }
        setVolume(v) {
            this.volume = v;
            if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
        }
        setLive(on) {
            this.live = on;
            if (this.ctx) this.crowd.gain.setTargetAtTime(on ? 0.05 : 0, this.ctx.currentTime, 0.5);
            if (!on) {
                this.stopBed();
                this.stopScore();
            }
        }
        stopBed() {
            if (!this.bed) return;
            try {
                this.bed.src.stop();
            } catch (e) {}
            this.bed = null;
            this.bedKind = '';
        }
        setAmbience(kind) {
            if (!this.ctx || !this.live || this.muted) return this.stopBed();
            if (this.bed && this.bedKind === kind) return;
            this.stopBed();
            const ctx = this.ctx,
                src = ctx.createBufferSource(),
                filter = ctx.createBiquadFilter(),
                gain = ctx.createGain();
            src.buffer = this.noiseBuf;
            src.loop = true;
            const tone = { crowd: [700, 0.035], birds: [1800, 0.02], wind: [420, 0.05], lava: [180, 0.055], market: [900, 0.03] }[kind] || [600, 0.03];
            filter.type = kind === 'lava' ? 'lowpass' : 'bandpass';
            filter.frequency.value = tone[0];
            filter.Q.value = 0.7;
            gain.gain.value = tone[1];
            src.connect(filter);
            filter.connect(gain);
            gain.connect(this.master);
            src.start();
            this.bed = { src, gain };
            this.bedKind = kind;
        }
        stopScore() {
            if (!this.score) return;
            this.score.forEach(n => {
                try {
                    n.stop();
                } catch (e) {}
            });
            this.score = null;
        }
        startScore() {
            if (!this.ok || this.score) return;
            const ctx = this.ctx,
                t = ctx.currentTime,
                gain = ctx.createGain();
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.linearRampToValueAtTime(0.045, t + 1.2);
            gain.connect(this.master);
            this.score = [110, 164.8, 196].map((f, i) => {
                const o = ctx.createOscillator(),
                    g = ctx.createGain();
                o.type = i ? 'triangle' : 'sine';
                o.frequency.value = f;
                g.gain.value = i ? 0.35 : 0.7;
                o.connect(g);
                g.connect(gain);
                o.start(t);
                return o;
            });
            this.scoreGain = gain;
        }
        get ok() {
            return this.ctx && this.live && !this.muted;
        }
        // مخرج موضعي: يمين/يسار وبُعد حسب مكان الصوت من الكاميرا
        out(pos, gain = 1, wet = 0.2) {
            const ctx = this.ctx,
                g = ctx.createGain();
            let pan = 0,
                att = 1;
            if (pos) {
                camera.updateMatrixWorld();
                const v = new Vector3().copy(pos).applyMatrix4(camera.matrixWorldInverse);
                const d = v.length() || 1;
                pan = Math.max(-0.8, Math.min(0.8, (v.x / d) * 1.2));
                att = 1 / (1 + Math.max(0, d - 5) * 0.16);
            }
            g.gain.value = gain * att * (pos ? 3.2 : 1);
            if (ctx.createStereoPanner) {
                const p = ctx.createStereoPanner();
                p.pan.value = pan;
                g.connect(p);
                p.connect(this.master);
            } else g.connect(this.master);
            const w = ctx.createGain();
            w.gain.value = wet;
            g.connect(w);
            w.connect(this.reverb);
            return g;
        }
        env(g, t, a, dur, peak) {
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(peak, t + a);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        }
        noise(out, { at = 0, dur, type = 'bandpass', f0, f1 = f0, q = 1, g, a = 0.003 }) {
            const t = this.ctx.currentTime + at,
                s = this.ctx.createBufferSource(),
                f = this.ctx.createBiquadFilter(),
                v = this.ctx.createGain();
            s.buffer = this.noiseBuf;
            f.type = type;
            f.Q.value = q;
            f.frequency.setValueAtTime(f0, t);
            f.frequency.exponentialRampToValueAtTime(f1, t + dur);
            this.env(v, t, a, dur, g);
            s.connect(f);
            f.connect(v);
            v.connect(out);
            s.start(t, audioRand() * 1.2, dur + 0.05);
        }
        tone(out, { at = 0, dur, type = 'sine', f0, f1 = f0, g, a = 0.003 }) {
            const t = this.ctx.currentTime + at,
                o = this.ctx.createOscillator(),
                v = this.ctx.createGain();
            o.type = type;
            o.frequency.setValueAtTime(f0, t);
            o.frequency.exponentialRampToValueAtTime(f1, t + dur);
            this.env(v, t, a, dur, g);
            o.connect(v);
            v.connect(out);
            o.start(t);
            o.stop(t + dur + 0.03);
        }
        // حنجرة بشرية تقريبية: منشار + مرشحات رنين (Formants) + خشونة
        voice(pos, { from, to, dur, g, v0 = 'a', v1 = v0, rough = 0.4, body = 1, at = 0 }) {
            if (!this.ok) return;
            const ctx = this.ctx,
                t = ctx.currentTime + at,
                out = this.out(pos, g * 0.55, 0.3),
                v = ctx.createGain(),
                src = ctx.createGain();
            v.gain.setValueAtTime(0.0001, t);
            v.gain.linearRampToValueAtTime(1, t + Math.min(0.06, dur * 0.2));
            v.gain.setValueAtTime(1, t + dur * 0.55);
            v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            [1, 1.012].forEach(m => {
                const o = ctx.createOscillator();
                o.type = 'sawtooth';
                const f = o.frequency;
                f.setValueAtTime(from * body * m * 0.88, t);
                f.linearRampToValueAtTime(from * body * m, t + dur * 0.18);
                f.exponentialRampToValueAtTime(to * body * m, t + dur);
                o.connect(src);
                o.start(t);
                o.stop(t + dur + 0.05);
            });
            const br = ctx.createBufferSource(),
                bg = ctx.createGain();
            br.buffer = this.noiseBuf;
            bg.gain.value = 0.35 + rough * 0.5;
            br.connect(bg);
            bg.connect(src);
            br.start(t, audioRand(), dur + 0.05);
            const growl = ctx.createGain(),
                lfo = ctx.createOscillator(),
                lg = ctx.createGain();
            growl.gain.value = 1 - rough * 0.4;
            lfo.type = 'square';
            lfo.frequency.value = 38 + audioRand() * 22;
            lg.gain.value = rough * 0.4;
            lfo.connect(lg);
            lg.connect(growl.gain);
            lfo.start(t);
            lfo.stop(t + dur + 0.05);
            src.connect(growl);
            VOWELS[v0].forEach((f, i) => {
                const b = ctx.createBiquadFilter(),
                    bv = ctx.createGain();
                b.type = 'bandpass';
                b.Q.value = 5 + i * 2.5;
                b.frequency.setValueAtTime(f, t);
                b.frequency.linearRampToValueAtTime(VOWELS[v1][i], t + dur * 0.7);
                bv.gain.value = [1.5, 1, 0.5][i];
                growl.connect(b);
                b.connect(bv);
                bv.connect(v);
            });
            v.connect(out);
        }
        metal(pos, bright, g) {
            const out = this.out(pos, g, bright ? 0.42 : 0.25),
                base = (bright ? 640 : 430) * (0.9 + audioRand() * 0.2);
            [1, 1.483, 2.117, 2.93, 3.88, 5.21, 6.74].forEach((r, i) => {
                const dur = (bright ? 1.25 : 0.42) / (1 + i * 0.32);
                this.tone(out, { f0: base * r, f1: base * r * 0.994, dur, g: 0.2 / (1 + i * 0.35), a: 0.001 });
                this.tone(out, { f0: base * r * 1.007, dur: dur * 0.8, g: 0.12 / (1 + i * 0.35), a: 0.001 });
            });
            this.noise(out, { dur: 0.035, type: 'highpass', f0: 3200, g: 0.7, a: 0.001 });
            this.noise(out, { dur: 0.12, f0: 2600, f1: 900, q: 0.8, g: 0.32 });
            this.tone(out, { type: 'triangle', f0: 190, f1: 80, dur: 0.09, g: 0.4 });
        }
        playWhoosh(pitch = 1, pos = null) {
            if (!this.ok) return;
            const heavy = pitch < 1,
                out = this.out(pos, heavy ? 0.6 : 0.42, 0.1),
                dur = heavy ? 0.32 : 0.21;
            this.noise(out, { dur, f0: 380 * pitch, f1: 1500 * pitch, q: 1.3, g: 0.7, a: dur * 0.45 });
            this.noise(out, { dur: dur * 0.7, at: 0.03, type: 'highpass', f0: 3800, g: 0.09, a: dur * 0.3 });
        }
        playSurge(pos = null) {
            if (!this.ok) return;
            const out = this.out(pos, 0.55, 0.05);
            this.tone(out, { type: 'square', f0: 140, f1: 70, dur: 0.16, g: 0.28 });
        }
        playScrape(pos = null) {
            if (!this.ctx) return;
            const out = this.out(pos, 0.7, 0.1);
            this.noise(out, { dur: 0.13, type: 'bandpass', f0: 3800, f1: 1700, q: 6, g: 0.5, a: 0.01 });
        }
        playParryClang(perfect = false, pos = null) {
            if (this.ok) {
                this.metal(pos, perfect, perfect ? 0.62 : 0.5);
                if (perfect) this.noise(this.out(pos, 0.25, 0.5), { dur: 0.5, f0: 5200, f1: 7800, q: 6, g: 0.5, a: 0.02 });
            }
        }
        playSwordClash(pos = null) {
            if (!this.ok) return;
            this.metal(pos, true, 0.62);
            this.metal(pos, false, 0.4);
        }
        playArmorHit(heavy = false, pos = null) {
            if (!this.ok) return;
            this.metal(pos, !!heavy, heavy ? 0.78 : 0.5);
            this.playHitThud(heavy, pos);
        }
        playHitThud(heavy = false, pos = null) {
            if (!this.ok) return;
            const out = this.out(pos, heavy ? 0.95 : 0.7, 0.14);
            this.tone(out, { f0: heavy ? 125 : 160, f1: 42, dur: heavy ? 0.26 : 0.17, g: 0.9 });
            this.noise(out, { dur: heavy ? 0.16 : 0.1, type: 'lowpass', f0: 1700, f1: 260, g: 0.85, a: 0.002 });
            this.noise(out, { at: 0.025, dur: 0.13, f0: 760, f1: 330, q: 2.6, g: 0.5 });
            [1310, 2090, 3170].forEach(f => this.tone(out, { f0: f * (0.95 + audioRand() * 0.1), dur: 0.1, g: 0.07, a: 0.001 }));
        }
        playKick(pos = null) {
            if (!this.ok) return;
            const out = this.out(pos, 0.8, 0.12);
            this.tone(out, { f0: 170, f1: 48, dur: 0.19, g: 0.9 });
            this.noise(out, { dur: 0.07, type: 'lowpass', f0: 1100, f1: 300, g: 0.6 });
        }
        // each shield size has its own sound: the larger, the deeper
        playShieldBlock(size, pos = null) {
            if (!this.ok) return;
            const f = { buckler: 300, small: 260, medium: 190, large: 130, tower: 100 }[size] || 200,
                o = this.out(pos, 0.8, 0.12);
            this.tone(o, { f0: f, f1: f * 0.45, dur: 0.16, g: 0.9 });
            this.noise(o, { dur: 0.09, type: 'lowpass', f0: f * 9, f1: f * 2, g: 0.7, a: 0.002 });
            this.tone(o, { f0: f * 7, dur: 0.07, g: 0.1, a: 0.001 });
            this.metal(pos, size === 'small', size === 'large' ? 0.62 : 0.48);
        }
        // short pieces of each map's surroundings, played now and then
        playAmbient(kind) {
            if (!this.ok) return;
            const o = this.out(null, 0.22, 0.3),
                r = audioRand;
            if (kind === 'birds') for (let i = 0; i < 3; i++) this.tone(o, { at: i * 0.11, f0: 2400 + r() * 1800, f1: 2000 + r() * 2200, dur: 0.08, g: 0.25 });
            else if (kind === 'wind' || kind === 'gust') this.noise(o, { dur: 2.2, f0: 320, f1: 900, q: 0.8, g: kind === 'gust' ? 0.9 : 0.4, a: 0.9 });
            else if (kind === 'lava') this.noise(o, { dur: 1.4, type: 'lowpass', f0: 220, f1: 90, g: 1, a: 0.3 });
            else if (kind === 'sizzle') this.noise(o, { dur: 0.6, type: 'highpass', f0: 3200, g: 0.8, a: 0.02 });
            else if (kind === 'market') {
                this.tone(o, { f0: 1760, dur: 0.5, g: 0.12, a: 0.002 });
                this.noise(o, { dur: 1.2, f0: 700, f1: 500, q: 2, g: 0.35, a: 0.4 });
            } else this.noise(o, { dur: 1.8, f0: 520, f1: 760, q: 1.4, g: 0.45, a: 0.7 });
        }
        playShieldBreak(size, pos = null) {
            if (!this.ok) return;
            const wood = size === 'buckler' || size === 'small' || size === 'medium';
            const o = this.out(pos, 0.85, 0.28);
            this.noise(o, { dur: 0.28, type: 'lowpass', f0: wood ? 1400 : 2600, f1: 180, g: 0.85 });
            this.tone(o, { f0: wood ? 140 : 220, f1: 40, dur: 0.32, g: 0.7 });
            if (!wood) this.metal(pos, false, 0.55);
        }
        playHelmetOff(pos = null) {
            if (!this.ok) return;
            this.metal(pos, true, 0.4);
            const o = this.out(pos, 0.55, 0.2);
            this.tone(o, { f0: 480, f1: 160, dur: 0.18, g: 0.45 });
        }
        playGuardBreak(pos) {
            if (!this.ok) return;
            this.metal(pos, false, 0.45);
            const o = this.out(pos, 0.7, 0.3);
            this.noise(o, { dur: 0.3, type: 'lowpass', f0: 2400, f1: 200, g: 0.7 });
            this.tone(o, { f0: 90, f1: 34, dur: 0.4, g: 0.8 });
        }
        playStep(pos, g = 1) {
            if (!this.ok) return;
            const o = this.out(pos, 0.3 * g, 0.03);
            this.noise(o, { dur: 0.09, type: 'lowpass', f0: 900, f1: 260, g: 0.9, a: 0.012 });
            this.noise(o, { at: 0.02, dur: 0.05, f0: 5200, q: 3, g: 0.22 });
        }
        playEffort(k, heavy) {
            if (!this.ok || !this.efforts || !this.efforts.length) return; // دون عيّنة: يبقى صوت النصل فقط
            const now = performance.now();
            if (now - this.lastEffortAt < 240) return; // لا تتراكب الأصوات فوق بعضها
            this.lastEffortAt = now;
            const buf = this.efforts[(audioRand() * this.efforts.length) | 0];
            const src = this.ctx.createBufferSource();
            src.buffer = buf;
            src.playbackRate.value = 0.9 + audioRand() * 0.2;
            const out = this.out(k.pos, heavy ? 0.62 : 0.46, 0.14);
            src.connect(out);
            src.start();
        }
        playPain(k, kind = 'light') {
            const skin = { plate: 1, black: 0.86, great: 0.92, brigandine: 1.06, chain: 1.12 }[k.knightId] || 1;
            if (this.ok && this.efforts && this.efforts.length) {
                let idx = (audioRand() * this.efforts.length) | 0;
                if (idx === this.lastPain) idx = (idx + 1) % this.efforts.length;
                this.lastPain = idx;
                const src = this.ctx.createBufferSource();
                src.buffer = this.efforts[idx];
                src.playbackRate.value = skin * (kind === 'surge' ? 0.78 : kind === 'heavy' ? 0.88 : 1.05) * (0.96 + audioRand() * 0.08);
                const out = this.out(k.pos, kind === 'light' ? 0.38 : 0.62, 0.12);
                src.connect(out);
                src.start();
                return;
            }
            const hi = audioRand() < 0.5;
            this.voice(k.pos, {
                from: (hi ? 250 : 205) * skin,
                to: 115 * skin,
                dur: kind === 'surge' ? 0.5 : 0.3,
                g: 0.34,
                v0: hi ? 'a' : 'o',
                v1: 'u',
                rough: 0.55,
                body: k.body
            });
        }
        playDeath(k) {
            this.playPain(k, 'surge');
            this.voice(k.pos, { from: 330, to: 85, dur: 1.25, g: 0.42, v0: 'a', v1: 'o', rough: 0.6, body: k.body });
            if (this.ok) {
                const o = this.out(k.pos, 0.7, 0.2);
                this.noise(o, { at: 0.62, dur: 0.22, type: 'lowpass', f0: 900, f1: 180, g: 0.8 });
                [900, 1530, 2380].forEach((f, i) => this.tone(o, { at: 0.63 + i * 0.05, f0: f, dur: 0.18, g: 0.1 }));
            }
        }
        playBandage(pos) {
            if (!this.ok) return;
            const o = this.out(pos, 0.4, 0.05);
            [0, 0.42, 0.8, 1.25].forEach(t => this.noise(o, { at: t, dur: 0.24, f0: 2300, f1: 3600, q: 1.4, g: 0.5, a: 0.08 }));
        }
        drum(at = 0, g = 1) {
            const o = this.out(null, 0.85 * g, 0.35);
            this.tone(o, { at, f0: 118, f1: 46, dur: 0.42, g: 0.95 });
            this.noise(o, { at, dur: 0.07, type: 'lowpass', f0: 1300, f1: 250, g: 0.45 });
        }
        playDrums() {
            if (this.ok) [0, 0.34, 0.68, 0.85, 1.02].forEach((t, i) => this.drum(t, i > 2 ? 0.7 : 1));
        }
        playHeart() {
            if (!this.ok) return;
            const o = this.out(null, 0.55, 0);
            this.tone(o, { f0: 62, f1: 38, dur: 0.14, g: 0.9 });
            this.tone(o, { at: 0.2, f0: 54, f1: 34, dur: 0.14, g: 0.65 });
        }
        playHorn(victory = true) {
            if (!this.ok) return;
            const ctx = this.ctx,
                notes = victory
                    ? [
                          [147, 0, 0.45],
                          [196, 0.42, 0.4],
                          [220, 0.8, 1.3]
                      ]
                    : [
                          [147, 0, 0.7],
                          [131, 0.65, 0.7],
                          [98, 1.3, 1.2]
                      ];
            notes.forEach(([n, at, dur]) => {
                const t = ctx.currentTime + at,
                    out = this.out(null, 0.3, 0.5),
                    f = ctx.createBiquadFilter(),
                    v = ctx.createGain();
                f.type = 'lowpass';
                f.Q.value = 2;
                f.frequency.setValueAtTime(280, t);
                f.frequency.linearRampToValueAtTime(1250, t + 0.16);
                f.frequency.linearRampToValueAtTime(500, t + dur);
                v.gain.setValueAtTime(0.0001, t);
                v.gain.linearRampToValueAtTime(0.5, t + 0.09);
                v.gain.setValueAtTime(0.5, t + dur * 0.6);
                v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
                [0.996, 1.004, 1.5].forEach((m, i) => {
                    const o = ctx.createOscillator(),
                        og = ctx.createGain();
                    o.type = 'sawtooth';
                    o.frequency.value = n * m;
                    og.gain.value = i === 2 ? 0.25 : 1;
                    o.connect(og);
                    og.connect(f);
                    o.start(t);
                    o.stop(t + dur + 0.05);
                });
                f.connect(v);
                v.connect(out);
            });
        }
        cheer(big = false) {
            if (!this.ok) return;
            const g = this.crowd.gain,
                t = this.ctx.currentTime;
            g.cancelScheduledValues(t);
            g.setTargetAtTime(big ? 0.34 : 0.16, t, 0.12);
            g.setTargetAtTime(0.05, t + (big ? 1.7 : 0.6), 0.7);
            for (let i = 0; i < (big ? 7 : 2); i++)
                this.voice(
                    { x: camera.position.x + audioRand() * 24 - 12, y: 4, z: camera.position.z + audioRand() * 24 - 12 },
                    {
                        at: audioRand() * 0.4,
                        from: 200 + audioRand() * 150,
                        to: 170 + audioRand() * 90,
                        dur: 0.7 + audioRand() * 0.7,
                        g: 0.11,
                        v0: 'e',
                        v1: 'a',
                        rough: 0.3
                    }
                );
        }
    };
    sfx = new SoundFX();
}
