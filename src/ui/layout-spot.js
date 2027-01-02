// Shared control sizes and the centre of the screen that buttons must not cover.
export const CONTROL_DANGER = { x0: 0.3, x1: 0.7, y0: 0.25, y1: 0.66 };

export function buttonHalf(id, screenW) {
    const w = screenW || 0;
    if (id === 'joystick-zone') {
        if (w <= 380) return 42;
        if (w >= 900) return 75;
        if (w <= 720) return 48;
        return 61;
    }
    if (w <= 380) return 26;
    if (w <= 480) return 27;
    if (w >= 900) return 41;
    const sm = w >= 640;
    const px = {
        'btn-swap-lock': sm ? 64 : 56,
        'btn-bandage': sm ? 68 : 58,
        'btn-overhead': sm ? 68 : 58,
        'btn-side-slash': sm ? 72 : 62,
        'btn-thrust': sm ? 72 : 62,
        'btn-parry': sm ? 70 : 60,
        'btn-dash': sm ? 64 : 56,
        'btn-crouch': sm ? 64 : 56
    };
    return (px[id] || 60) / 2;
}
