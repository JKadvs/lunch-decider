/* 抽签等待态：LeiBox「点阵加载」(ai-generating) 的紧凑版。
 * 组件源码来自 LeiBox (https://leibox.pantoria.cn)，保留其源码声明；
 * 这里只做尺寸与配色的收敛，让它嵌进 384px 宽的弹窗。 */
(function () {
    'use strict';

    var host = document.getElementById('spin-loader');
    if (!host || !window.LeiBoxAiGenerating) return;

    var controller = window.LeiBoxAiGenerating.mountAiImageGeneration(host);
    var surface = host.querySelector('[data-motion-surface]');
    var root = surface && surface.shadowRoot;
    if (!root) return;

    var style = document.createElement('style');
    style.textContent = [
        '.container { gap: 0 !important; background: transparent !important; }',
        '.title { display: none !important; }',
        '.motion-frame { width: 140px !important; height: 140px !important; transform: none !important; }',
        '.motion-body { height: 140px !important; min-height: 0 !important; background: transparent !important; }',
        '.card { width: 140px !important; height: 140px !important; background: transparent !important;',
        '  border-radius: 0 !important; box-shadow: none !important; }',
        '.grid { grid-template-columns: repeat(20, 7px) !important; grid-template-rows: repeat(20, 7px) !important;',
        '  -webkit-mask-image: radial-gradient(closest-side, #000 70%, transparent 100%);',
        '  mask-image: radial-gradient(closest-side, #000 70%, transparent 100%); }',
        '.dot { width: 4px !important; height: 4px !important; }',
        '.motion-body { --dot-base: #ddc7b8; }',
        '.motion-body.motion-body--dark { --dot-base: #3a2f28; }'
    ].join('\n');
    root.appendChild(style);

    // 深色模式下换一套点阵底色
    var media = window.matchMedia('(prefers-color-scheme: dark)');
    var body = root.querySelector('.motion-body');
    var sync = function () {
        if (!body) return;
        body.classList.toggle('motion-body--dark', media.matches);
    };
    sync();
    if (media.addEventListener) media.addEventListener('change', sync);

    window.addEventListener('beforeunload', function () {
        if (controller && controller.destroy) controller.destroy();
    });
})();
