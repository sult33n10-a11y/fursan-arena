import { $ } from '../core/storage.js';
import { capOf } from '../match/state.js';
import { allOpen, net } from './common.js';
import { enterRoom, mm } from './lobby.js';
import { MQTT_BROKERS, MiniMqtt, dec8, utf8 } from './mqtt.js';
import { ping } from './rtc.js';

export let NS, SELF_ID, netTransport, MqttRoom;

export function setup1() {
    // ---------- محوّل الغرف فوق MQTT ----------
    NS = 'cva1/arena';
    SELF_ID = 'cva' + Math.random().toString(16).slice(2, 14);
    netTransport = {
        client: null,
        room: null,
        openRooms: new Map(),
        openInfo: null,
        onPeersCb: null,
        onPeersErr: null,
        openT: 0,
        apiReady: false,
        async connect() {
            if (!this.client) {
                this.client = new MiniMqtt(MQTT_BROKERS);
                this.client.onMessage((t, p) => this.dispatch(t, p));
                this.client.onStatus(s => {
                    if (s === 'on' && this.onPeersCb) this.onPeersCb();
                });
                await this.client.connect();
                await this.client.subscribe(NS + '/+/open');
                this.apiReady = true;
            }
            return this;
        },
        api() {
            return {
                join: name => this.join(name),
                peers: () =>
                    [...this.openRooms.values()]
                        .filter(o => performance.now() - o.seen < 6500)
                        .map(o => ({ peer: 'open:' + o.code, kind: 'viewer', sameTab: false, presence: { open: o.open } })),
                onPeers: (cb, err) => {
                    this.onPeersCb = cb;
                    this.onPeersErr = err;
                },
                presence: o => {
                    this.setOpen(o);
                    return Promise.resolve();
                }
            };
        },
        async join(name) {
            await this.connect();
            const code = name.replace('arena-', '');
            if (this.room) await this.room.leave();
            this.room = new MqttRoom(this, code);
            await this.room.enter();
            return this.room;
        },
        setOpen(o) {
            if (o && o.open) {
                this.openInfo = o.open;
                this.lastOpenCode = o.open.code;
            } else {
                this.openInfo = null;
            }
            this.pubOpen();
        },
        clearOpen(code) {
            if (this.openInfo && this.openInfo.code === code) this.openInfo = null;
            if (this.client && this.client.ok) this.client.publish(NS + '/' + code + '/open', new Uint8Array(0));
        },
        pubOpen() {
            const o = this.openInfo;
            if (!o) return;
            const t = NS + '/' + o.code + '/open';
            if (this.client && this.client.ok) this.client.publish(t, utf8(JSON.stringify(o)));
        },
        mmRoute(parts, payload) {
            const mode = +parts[2],
                kind = parts[3];
            if (mode !== mm.mode || !mm.active) return;
            if (kind === 'seek') {
                let o = null;
                try {
                    const t = dec8(payload);
                    if (t) o = JSON.parse(t);
                } catch (e) {
                    o = null;
                }
                if (o && o.peer && o.peer !== SELF_ID) mm.peers.set(o.peer, { peer: o.peer, name: o.name, t: o.t || Date.now(), seen: Date.now() });
            } else if (kind === 'room') {
                let o = null;
                try {
                    const t = dec8(payload);
                    if (t) o = JSON.parse(t);
                } catch (e) {
                    o = null;
                }
                if (!o || !o.code || !Array.isArray(o.order) || o.live) return;
                if (o.order.includes(SELF_ID) || o.order.length < capOf(o.mode || mode)) {
                    mm.active = false;
                    clearInterval(mm.timer);
                    mm.timer = 0;
                    mm.room = o.code;
                    $('net-mm-area').classList.add('hidden');
                    enterRoom(o.code, false, { mode: o.mode || mode, random: true });
                }
            }
        },
        dispatch(topic, payload) {
            const parts = topic.split('/');
            if (parts[0] !== 'cva1') return;
            if (parts[1] === 'mm') return this.mmRoute(parts, payload);
            if (parts[1] !== 'arena') return;
            const code = parts[2],
                kind = parts[3];
            if (kind === 'open') {
                let o = null;
                try {
                    const txt = dec8(payload);
                    if (txt) o = JSON.parse(txt);
                } catch (e) {
                    o = null;
                }
                if (o && /^\d{4}$/.test(o.code)) this.openRooms.set(o.code, { code: o.code, open: o, seen: performance.now() });
                else this.openRooms.delete(code);
                if (this.onPeersCb) this.onPeersCb();
            } else if (kind === 'p') {
                const id = parts[4];
                if (this.room && this.room.code === code) this.room.onPeerMessage(id, payload);
            } else if (kind === 'v') {
                const id = parts[4];
                if (this.room && this.room.code === code) this.room.onVoiceMessage(id, payload);
            } else if (kind === 's') {
                const id = parts[4];
                if (this.room && this.room.code === code) ping.onMsg(id, payload);
            }
        }
    };
    MqttRoom = class MqttRoom {
        constructor(transport, code) {
            this.t = transport;
            this.code = code;
            this.prefix = NS + '/' + code;
            this.topic = this.prefix + '/#';
            this.selfId = SELF_ID;
            this.peerMap = new Map();
            this.cb = null;
            this.err = null;
            this.voiceCb = null;
            this.state = {};
            this.dirty = true;
            this.last = 0;
            this.timers = [];
        }
        async enter() {
            this.t.client.onMessage((t, p) => this.t.dispatch(t, p));
            await this.t.client.subscribe(this.topic);
            this.publish();
            let announced = false;
            this.timers.push(
                setInterval(() => {
                    const now = performance.now();
                    if (!announced) {
                        announced = true;
                        this.emit([], [], []);
                    }
                    let changed = false;
                    for (const [id, p] of [...this.peerMap])
                        if (now - p.seen > 3500) {
                            this.peerMap.delete(id);
                            changed = true;
                        }
                    if (changed) this.emit([], [], [...this.peerMap.keys()]);
                    if (this.dirty || now - this.last > (net.live && allOpen() ? 1500 : 700)) {
                        this.dirty = false;
                        this.publish();
                    }
                }, 50)
            );
        }
        onPeerMessage(id, payload) {
            if (id === this.selfId) return;
            if (!payload || payload.length === 0) {
                if (this.peerMap.delete(id)) this.emit([], [], [id]);
                return;
            }
            let o = {};
            try {
                const txt = dec8(payload);
                if (txt) o = JSON.parse(txt);
            } catch (e) {
                o = {};
            }
            const known = this.peerMap.has(id);
            const now = performance.now();
            this.peerMap.set(id, { peer: id, kind: 'viewer', sameTab: false, presence: o, seen: now });
            this.emit(known ? [] : [id], known ? [id] : []);
        }
        emit(joined, updated, left) {
            if (!this.cb) return;
            const peers = this.list();
            this.cb({ peers, joined: joined.map(id => this.peerMap.get(id)), updated: updated.map(id => this.peerMap.get(id)), left });
        }
        list() {
            return [{ peer: this.selfId, kind: 'viewer', sameTab: true, presence: this.state }].concat([...this.peerMap.values()]);
        }
        peers() {
            return this.list();
        }
        onPeers(cb, err) {
            this.cb = cb;
            this.err = err;
            return () => {
                this.cb = null;
            };
        }
        onVoiceMessage(id, payload) {
            if (id === this.selfId) return;
            const cb = this.voiceCb;
            if (cb) cb(id, payload);
        }
        onVoice(cb) {
            this.voiceCb = cb;
            return () => {
                this.voiceCb = null;
            };
        }
        publishVoice(payload) {
            this.t.client.publish(this.prefix + '/v/' + this.selfId, payload);
        }
        presence(o) {
            if (!o) return Promise.resolve();
            Object.assign(this.state, o);
            this.dirty = true;
            return Promise.resolve();
        }
        publish() {
            this.last = performance.now();
            const payload = utf8(JSON.stringify(this.state));
            this.t.client.publish(this.prefix + '/p/' + this.selfId, payload);
        }
        async leave() {
            this.timers.forEach(clearInterval);
            this.timers = [];
            this.t.room = null;
            this.t.client.publish(this.prefix + '/p/' + this.selfId, new Uint8Array(0));
        }
    };
}

// وضع السيرفر: معرّف اللاعب هو معرّف حسابه
export function setSelfId(id) {
    SELF_ID = id;
}
