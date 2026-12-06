/*
 * LeiBox 组件接入层 —— 让 LeiBox 组件服务于午饭决定器：
 *   tactile-push-button   → 底部「帮我决定」（立体按压）
 *   transfer-glow         → 添加 / 改概率时的光雾（只借它的光雾底，不用它的卡片）
 * 删除时的「撕开→消散」参考 matcha-powder-reveal 的做法自行实现，只保留粒子离场。
 * 组件版权归 LeiBox 社区作者所有，本文件只做尺寸、配色与文案适配。
 */
(function () {
    'use strict';

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));

    function rootOf(ctrl) {
        if (!ctrl) return null;
        const holder = ctrl.root || ctrl.element || null;
        if (holder && holder.shadowRoot) return holder.shadowRoot;
        if (holder && holder.querySelector) {
            const surface = holder.querySelector('[data-motion-surface]');
            if (surface && surface.shadowRoot) return surface.shadowRoot;
        }
        return holder;
    }

    function injectStyle(root, css) {
        if (!root) return;
        let style = root.querySelector('style[data-uikit]');
        if (!style) {
            style = document.createElement('style');
            style.setAttribute('data-uikit', '');
            root.appendChild(style);
        }
        style.textContent = css;
    }

    function isDark() {
        return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }

    /* ---------------- 立体按压按钮 ---------------- */

    const PRESS_CSS = `
.motion-frame { width: 100% !important; height: auto !important; transform: none !important; overflow: visible !important; }
.motion-body { height: auto !important; min-height: 0 !important; padding: 0 !important; background: transparent !important;
    display: block !important; font-size: 15px !important; }
.tactile-button { display: block !important; width: 100% !important; padding: 0 !important;
    background-color: transparent !important; box-shadow: none !important;
    --button-font-size: 15px; --button-padding-x: 2.4em; --button-padding-y: 0.84em;
    --button-surface-start: #ff7a52; --button-surface-end: #ee3f74;
    --button-text-start: #ffffff; --button-text-end: #fff1ea;
    --button-press-scale: 0.965; }
/* 组件默认靠一层黑色底座和硬阴影撑立体感，在彩色按钮上会变成一圈黑边 —— 换成同色的柔光 */
.tactile-button::after { display: none !important; }
.tactile-button .button-outer {
    box-shadow: 0 0.3em 0.62em -0.16em rgba(214, 58, 96, 0.45),
        0 0.06em 0.12em rgba(120, 40, 20, 0.12) !important; }
.tactile-button:hover .button-outer {
    box-shadow: 0 0.16em 0.34em -0.12em rgba(214, 58, 96, 0.34),
        0 0.04em 0.1em rgba(120, 40, 20, 0.1) !important; }
.button-outer, .button-inner { width: 100% !important; }
.button-inner { font-weight: 600 !important; letter-spacing: 0.02em !important; }
`;

    const PRESS_SOFT_CSS = `
.tactile-button { --button-font-size: 14px; --button-padding-x: 1.3em; --button-padding-y: 0.42em;
    --button-surface-start: #ffffff; --button-surface-end: #ffe6da;
    --button-text-start: #b23c17; --button-text-end: #8d2a0d; }
.tactile-button .button-outer {
    box-shadow: 0 0.24em 0.5em -0.16em rgba(214, 128, 90, 0.4),
        0 0.05em 0.1em rgba(120, 60, 30, 0.1) !important; }
.button-inner { font-weight: 600 !important; letter-spacing: 0 !important; }
`;

    const presses = new Map();

    function pressEntry(slot) {
        return presses.get(slot) || null;
    }

    function mountPress(slot, label, onPress, opts) {
        if (!slot || !window.TactilePushButton) return null;
        const soft = opts && opts.soft;
        slot.innerHTML = '';
        const ctrl = window.TactilePushButton.mountTactilePushButton(slot, {});
        const root = rootOf(ctrl);
        injectStyle(root, PRESS_CSS + (soft ? PRESS_SOFT_CSS : ''));
        const text = root && root.querySelector('.button-inner > span');
        if (text) text.textContent = label;
        const btn = root && root.querySelector('.tactile-button');
        if (btn) {
            btn.disabled = false;
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                if (btn.disabled) return;
                onPress();
            });
        }
        presses.set(slot, { ctrl, root, btn, text });
        return ctrl;
    }

    function setPressLabel(label, slot) {
        const entry = pressEntry(slot);
        if (entry && entry.text) entry.text.textContent = label;
    }

    function setPressDisabled(disabled, slot) {
        const entry = pressEntry(slot);
        if (!entry || !entry.btn) return;
        entry.btn.disabled = !!disabled;
        entry.btn.style.opacity = disabled ? '.45' : '';
        entry.btn.style.pointerEvents = disabled ? 'none' : '';
    }

    /* ---------------- 转账光雾（只要光雾，不要卡片） ---------------- */

    const FOG_CSS = `
.motion-body { background: transparent !important; min-height: 0 !important; }
.tg-scene { background: transparent !important; }
.tg-dashboard, .tg-white-veil, .tg-modal-wrap, .tg-close, .tg-close-btn { display: none !important; }
`;

    let fogLayer = null;
    let fogCtrl = null;
    let fogTimer = 0;

    function ensureFogLayer() {
        if (!fogLayer) {
            fogLayer = document.createElement('div');
            fogLayer.className = 'effect-layer glow-layer';
            fogLayer.innerHTML = '<div class="effect-slot glow-slot"></div>';
            document.body.appendChild(fogLayer);
        }
        return fogLayer;
    }

    /** 亮一下光雾，不弹任何卡片；返回的 Promise 在光雾最亮时 resolve */
    async function pulseFog(duration) {
        if (!window.TransferGlow || reduced.matches) return;
        const layer = ensureFogLayer();
        const slot = layer.querySelector('.glow-slot');
        clearTimeout(fogTimer);
        if (fogCtrl && fogCtrl.destroy) fogCtrl.destroy();
        slot.innerHTML = '';
        layer.classList.add('is-on');
        fogCtrl = window.TransferGlow.mountTransferGlow(slot, {
            open: true,
            amount: '',
            account: '',
            recipient: '',
            receivedAmount: '',
            duration: duration || 1200
        });
        injectStyle(rootOf(fogCtrl), FOG_CSS);
        await wait(duration ? duration * 0.45 : 520);
        fogTimer = setTimeout(() => {
            layer.classList.remove('is-on');
            setTimeout(() => {
                slot.innerHTML = '';
                if (fogCtrl && fogCtrl.destroy) fogCtrl.destroy();
                fogCtrl = null;
            }, 260);
        }, (duration || 1200) * 0.55);
    }

    /* ---------------- 撕开 → 粒子消散（自己实现） ---------------- */

    const TEAR_LEFT = 'polygon(0 0, 51% 0, 49% 13%, 52% 27%, 47% 41%, 51% 56%, 46% 72%, 50% 86%, 48% 100%, 0 100%)';
    const TEAR_RIGHT = 'polygon(51% 0, 100% 0, 100% 100%, 48% 100%, 50% 86%, 46% 72%, 51% 56%, 47% 41%, 52% 27%, 49% 13%)';

    /**
     * 把一行“撕成两半”并向两侧散开、淡出。
     * @param {Element} rowEl 要撕的行
     * @param {(rect: DOMRect) => void} onTear 撕开的瞬间回调（用来喷粒子）
     */
    function tearRow(rowEl, onTear) {
        if (!rowEl || reduced.matches) {
            if (onTear) {
                try {
                    onTear(rowEl ? rowEl.getBoundingClientRect() : null);
                } catch (err) {
                    /* 忽略 */
                }
            }
            return Promise.resolve();
        }

        const rect = rowEl.getBoundingClientRect();
        const layer = document.createElement('div');
        layer.className = 'tear-layer';

        const half = (side, clip) => {
            const wrap = document.createElement('div');
            wrap.className = 'tear-half';
            wrap.style.cssText =
                'position:fixed;overflow:hidden;pointer-events:none;z-index:1;' +
                `left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;` +
                `-webkit-clip-path:${clip};clip-path:${clip};`;
            const clone = rowEl.cloneNode(true);
            clone.removeAttribute('data-index');
            clone.style.cssText =
                `position:absolute;left:0;top:0;margin:0;width:${rect.width}px;height:${rect.height}px;` +
                'animation:none;transition:none;';
            wrap.appendChild(clone);
            // 撕口的一道光
            const edge = document.createElement('i');
            edge.className = 'tear-edge';
            edge.style.cssText =
                'position:absolute;top:0;bottom:0;width:2px;background:rgba(255,255,255,.9);' +
                'box-shadow:0 0 12px rgba(255,150,110,.9);opacity:0;' +
                `left:${side === 'left' ? 'calc(100% - 1px)' : '0'};`;
            wrap.appendChild(edge);
            layer.appendChild(wrap);
            return { wrap, edge };
        };

        const left = half('left', TEAR_LEFT);
        const right = half('right', TEAR_RIGHT);
        document.body.appendChild(layer);

        const dur = 620;
        const ease = 'cubic-bezier(.3,.7,.2,1)';
        const drift = 34;

        left.wrap.animate(
            [
                { transform: 'translate(0,0) rotate(0deg)', opacity: 1, offset: 0 },
                { transform: `translate(${-drift * 0.5}px,-6px) rotate(-1.4deg)`, opacity: 0.95, offset: 0.4 },
                {
                    transform: `translate(${-drift}px,-12px) rotate(-3deg) scale(.96)`,
                    opacity: 0,
                    offset: 1
                }
            ],
            { duration: dur, easing: ease, fill: 'forwards' }
        );
        right.wrap.animate(
            [
                { transform: 'translate(0,0) rotate(0deg)', opacity: 1, offset: 0 },
                { transform: `translate(${drift * 0.5}px,6px) rotate(1.4deg)`, opacity: 0.95, offset: 0.4 },
                {
                    transform: `translate(${drift}px,12px) rotate(3deg) scale(.96)`,
                    opacity: 0,
                    offset: 1
                }
            ],
            { duration: dur, easing: ease, fill: 'forwards' }
        );
        [left.edge, right.edge].forEach((edge) => {
            edge.animate([{ opacity: 0.9 }, { opacity: 0 }], {
                duration: 320,
                easing: 'ease-out',
                fill: 'forwards'
            });
        });

        if (onTear) {
            try {
                onTear(rect);
            } catch (err) {
                /* 忽略 */
            }
        }

        return wait(dur + 40).then(() => {
            layer.remove();
        });
    }

    window.UIKit = {
        mountPress,
        setPressLabel,
        setPressDisabled,
        pulseFog,
        tearRow
    };
})();
