/* 今天中午吃什么？ — 前端交互逻辑 */

const SUGGESTIONS = [
    '黄焖鸡', '麻辣烫', '兰州拉面', '沙县小吃',
    '猪脚饭', '日式咖喱', '汉堡', '沙拉'
];

const ICONS = {
    trash: '<svg viewBox="0 0 24 24"><path d="M4.6 7.2h14.8"/><path d="M9.8 7.2V5.6A1.5 1.5 0 0 1 11.3 4.1h1.4a1.5 1.5 0 0 1 1.5 1.5v1.6"/><path d="M6.9 7.2l.7 11.1a1.9 1.9 0 0 0 1.9 1.8h5a1.9 1.9 0 0 0 1.9-1.8l.7-11.1"/></svg>'
};

const el = {
    input: document.getElementById('new-option-input'),
    groupInput: document.getElementById('new-group-input'),
    groupSuggestions: document.getElementById('group-suggestions'),
    addBtn: document.getElementById('add-btn'),
    addSlot: document.getElementById('add-slot'),
    chips: document.getElementById('suggestion-chips'),
    list: document.getElementById('option-list'),
    empty: document.getElementById('empty-state'),
    groupList: document.getElementById('group-list'),
    groupEmpty: document.getElementById('group-empty'),
    groupCount: document.getElementById('group-count'),
    subtitle: document.getElementById('subtitle'),
    totalProb: document.getElementById('total-prob'),
    decideBtn: document.getElementById('decide-btn'),
    ctaSlot: document.getElementById('cta-slot'),
    modal: document.getElementById('modal'),
    modalCard: document.querySelector('.modal-card'),
    wheel: document.getElementById('wheel'),
    modalTitle: document.getElementById('modal-title'),
    result: document.getElementById('result-text'),
    resultMeta: document.getElementById('result-meta'),
    resultGroup: document.getElementById('result-group'),
    resultGroupDot: document.getElementById('result-group-dot'),
    resultGroupName: document.getElementById('result-group-name'),
    closeModal: document.getElementById('close-modal'),
    againBtn: document.getElementById('again-btn'),
    confirmBtn: document.getElementById('confirm-btn'),
    fx: document.getElementById('fx'),
    toast: document.getElementById('toast')
};

let options = [];
let groups = [];
let inited = false;
let drawing = false;
let wheelSegs = [];
let wheelAngle = 0;
let wheelRaf = null;
let wheelStroke = '#e6ddd4';
let wheelSurface = '#ffffff';
let spinResolve = null;
let toastTimer = null;
let pendingMorph = null;

/* ---------------- boot ---------------- */

if (window.pywebview && window.pywebview.api) {
    document.addEventListener('DOMContentLoaded', init);
} else {
    window.addEventListener('pywebviewready', init);
    // 兜底：某些环境下事件早于脚本注册
    document.addEventListener('DOMContentLoaded', () => {
        if (window.pywebview && window.pywebview.api) init();
        else setTimeout(() => { if (window.pywebview && window.pywebview.api) init(); }, 400);
    });
}

function init() {
    if (inited) return;
    inited = true;
    bindEvents();
    renderChips();
    setupFx();
    const done = () => document.body.classList.add('is-ready');
    Promise.resolve(refresh()).then(done, done);
}

function api() {
    return window.pywebview && window.pywebview.api;
}

/* ---------------- 事件绑定 ---------------- */

/* 列表滚动时从两侧带出细碎粒子，颜色取该行分组色 */
function bindScrollSparks(box, rowSelector) {
    if (!box || box.dataset.sparks === '1') return;
    box.dataset.sparks = '1';
    let last = box.scrollTop;
    let queued = 0;
    box.addEventListener(
        'scroll',
        () => {
            const top = box.scrollTop;
            const delta = top - last;
            last = top;
            if (Math.abs(delta) < 4 || queued) return;
            queued = requestAnimationFrame(() => {
                queued = 0;
                const rect = box.getBoundingClientRect();
                const rows = Array.from(box.querySelectorAll(rowSelector));
                if (!rows.length || rect.height < 40) return;
                const y = Math.min(
                    rect.bottom - 10,
                    Math.max(rect.top + 10, rect.top + rect.height * (0.3 + Math.random() * 0.5))
                );
                const hit =
                    rows.find((li) => {
                        const r = li.getBoundingClientRect();
                        return y >= r.top && y <= r.bottom;
                    }) || rows[rows.length - 1];
                const colors = hit.dataset.group ? groupColors(hit.dataset.group) : paletteColors();
                const dir = delta > 0 ? 1 : -1;
                const n = Math.min(5, 2 + Math.round(Math.abs(delta) / 20));
                spark(rect.right - 7, y, colors, n, dir, 1);
                spark(rect.left + 7, y, colors, n, dir, -1);
            });
        },
        { passive: true }
    );
}

function setAddDisabled(disabled) {    el.addBtn.disabled = disabled;
    if (window.UIKit && el.addSlot) window.UIKit.setPressDisabled(disabled, el.addSlot);
}

function bindEvents() {
    el.addBtn.addEventListener('click', () => addOption(el.input.value));

    el.input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            addOption(el.input.value);
        }
    });

    el.groupInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            el.input.focus();
        }
    });

    el.list.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const idx = Number(btn.dataset.index);
        const opt = options[idx];
        if (!opt) return;
        if (btn.dataset.action === 'lock') {
            burstAt(btn, groupColors(opt.group));
            toggleLock(opt, !opt.locked);
        } else if (btn.dataset.action === 'delete') {
            removeOption(opt, btn.closest('.option-item'));
        } else if (btn.dataset.action === 'edit-prob') {
            startProbEdit(btn, opt);
        } else if (btn.dataset.action === 'edit-name') {
            startNameEdit(btn, opt);
        } else if (btn.dataset.action === 'edit-group') {
            startGroupEdit(btn, opt);
        }
    });

    el.groupList.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-group]');
        if (!btn) {
            // 点分组行的其他位置 = 折叠/展开这一组的候选项
            const row = e.target.closest('.group-item[data-group]');
            if (row) toggleGroupCollapse(row.dataset.group);
            return;
        }
        burstAt(btn, groupColors(btn.dataset.group));
        toggleGroup(btn.dataset.group, !btn.classList.contains('is-on'));
    });

    el.chips.addEventListener('click', (e) => {
        const chip = e.target.closest('button[data-name]');
        if (chip) addOption(chip.dataset.name);
    });

    bindScrollSparks(el.list, '.option-item:not([hidden])');
    bindScrollSparks(el.groupList, '.group-item');

    el.decideBtn.addEventListener('click', decide);

    if (window.UIKit && el.ctaSlot) {
        const ctrl = window.UIKit.mountPress(el.ctaSlot, '帮我决定！', () => decide());
        if (ctrl) {
            document.body.classList.add('has-press-cta');
        } else {
            // 组件没挂起来就退回原生按钮
            document.documentElement.classList.remove('has-js');
        }
    } else {
        document.documentElement.classList.remove('has-js');
    }

    if (window.UIKit && el.addSlot) {
        const addCtrl = window.UIKit.mountPress(el.addSlot, '添加', () => addOption(el.input.value), {
            soft: true
        });
        if (addCtrl) document.body.classList.add('has-press-add');
    }

    el.closeModal.addEventListener('click', closeModal);
    el.confirmBtn.addEventListener('click', closeModal);
    el.againBtn.addEventListener('click', () => {
        closeModal();
        setTimeout(decide, 140);
    });

    el.modal.addEventListener('click', (e) => {
        if (e.target === el.modal) closeModal();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !el.modal.classList.contains('hidden')) closeModal();
    });

    window.addEventListener('resize', () => {
        if (!el.modal.classList.contains('hidden')) drawWheel(wheelAngle);
    });
}

/* ---------------- 数据刷新 ---------------- */

async function refresh() {
    if (!api()) {
        groups = [];
        render([]);
        return;
    }
    try {
        const [opts, grps] = await Promise.all([
            api().get_options(),
            api().get_groups ? api().get_groups() : Promise.resolve([])
        ]);
        groups = Array.isArray(grps) ? grps : [];
        render(Array.isArray(opts) ? opts : []);
    } catch (err) {
        console.error('读取选项失败', err);
        toast('读取数据失败', true);
    }
}

/* ---------------- 分组配色 ---------------- */

const PALETTE = ['--c1', '--c2', '--c3', '--c4', '--c5', '--c6'];
let groupIndex = new Map();

function hashColor(name) {
    let h = 0;
    for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) % 997;
    return h % PALETTE.length;
}

/* 分组顺序决定颜色；未知分组按名字散列，保证同一组颜色稳定 */
function colorOf(group) {
    const key = group || '未分类';
    const idx = groupIndex.has(key) ? groupIndex.get(key) : hashColor(key);
    return PALETTE[idx % PALETTE.length];
}

function groupColors(group) {
    const c = cssVar(colorOf(group), '#ff8a3d');
    return [c, mixColor(c, '#ffffff', 0.5)];
}

function render(list) {
    options = list.map((o) => ({
        name: String(o.name ?? ''),
        locked: !!o.locked,
        probability: Number(o.probability) || 0,
        group: String(o.group || '未分类')
    }));

    const count = options.length;
    const lockedCount = options.filter((o) => o.locked).length;
    const total = options.reduce((sum, o) => sum + o.probability, 0);

    el.subtitle.textContent = count
        ? `共 ${count} 个候选项${lockedCount ? ` · ${lockedCount} 个已锁定` : ''}`
        : '还没有候选项';

    el.totalProb.textContent = `合计 ${(total * 100).toFixed(total > 0.9999 ? 0 : 1)}%`;
    el.decideBtn.disabled = count === 0;
    if (window.UIKit) window.UIKit.setPressDisabled(count === 0, el.ctaSlot);

    el.empty.classList.toggle('hidden', count > 0);
    el.list.innerHTML = '';

    // 先排分组，颜色索引才稳定
    renderGroups();

    options.forEach((opt, i) => el.list.appendChild(buildRow(opt, i)));
    syncCollapse();
    renderChips();

    if (pendingMorph && window.UIKit) {
        const fire = pendingMorph;
        pendingMorph = null;
        window.UIKit.pulseFog(fire.duration);
    }
}

function renderGroups() {
    groupIndex = new Map();
    groups.forEach((g, i) => groupIndex.set(g.name, i));

    el.groupCount.textContent = `${groups.length} 组`;
    el.groupEmpty.classList.toggle('hidden', groups.length > 0);
    el.groupList.innerHTML = '';

    groups.forEach((g) => {
        const li = document.createElement('li');
        li.className = 'group-item' + (g.enabled ? '' : ' is-off');
        li.style.setProperty('--group-color', cssVar(colorOf(g.name), '#ff8a3d'));

        const dot = document.createElement('span');
        dot.className = 'group-dot';

        const name = document.createElement('span');
        name.className = 'group-name';
        name.textContent = g.name;
        name.title = g.name;

        const num = document.createElement('span');
        num.className = 'group-count';
        num.textContent = `${g.count} 项`;

        const chev = document.createElement('span');
        chev.className = 'group-chev';
        chev.setAttribute('aria-hidden', 'true');
        chev.innerHTML =
            '<svg viewBox="0 0 12 12"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'switch group-switch' + (g.enabled ? ' is-on' : '');
        sw.dataset.group = g.name;
        sw.setAttribute('role', 'switch');
        sw.setAttribute('aria-checked', g.enabled ? 'true' : 'false');
        sw.title = g.enabled ? `关闭「${g.name}」这一组` : `开启「${g.name}」这一组`;
        sw.setAttribute('aria-label', sw.title);
        sw.appendChild(document.createElement('span')).className = 'switch-knob';

        li.dataset.group = g.name;
        if (collapsedGroups.has(g.name)) li.classList.add('is-collapsed');
        li.append(dot, name, num, chev, sw);
        el.groupList.appendChild(li);
    });

    // 分组输入框的补全
    el.groupSuggestions.innerHTML = '';
    groups.forEach((g) => {
        const opt = document.createElement('option');
        opt.value = g.name;
        el.groupSuggestions.appendChild(opt);
    });
}

function isGroupOn(group) {
    const hit = groups.find((g) => g.name === group);
    return hit ? !!hit.enabled : true;
}

/* ---- 分组折叠（参考 glass-folder 的扇形展开手感） ---- */
const collapsedGroups = new Set();

function optionRowsOf(group) {
    return Array.from(el.list.querySelectorAll('.option-item')).filter(
        (li) => li.dataset.group === group
    );
}

function groupRowOf(group) {
    return Array.from(el.groupList.querySelectorAll('.group-item')).find(
        (li) => li.dataset.group === group
    );
}

function syncCollapse() {
    collapsedGroups.forEach((name) => {
        optionRowsOf(name).forEach((li) => {
            li.hidden = true;
        });
    });
}

function toggleGroupCollapse(name) {
    const row = groupRowOf(name);
    const rotate = row && row.querySelector('.group-chev');
    const rows = optionRowsOf(name);
    const reduce =
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (collapsedGroups.has(name)) {
        collapsedGroups.delete(name);
        if (row) row.classList.remove('is-collapsed');
        if (rotate) rotate.style.transform = '';
        rows.forEach((li, i) => {
            li.hidden = false;
            if (reduce) return;
            // 展开：从上方以弹簧曲线扇出，逐行递延
            li.animate(
                [
                    { opacity: 0, transform: 'translateY(-10px) scaleY(0.82)' },
                    { opacity: 1, transform: 'translateY(0) scaleY(1)' }
                ],
                {
                    duration: 430,
                    delay: i * 26,
                    easing: 'cubic-bezier(.34,1.36,.5,1)',
                    fill: 'backwards'
                }
            );
        });
        if (row) burstAt(row, groupColors(name), 12);
    } else {
        collapsedGroups.add(name);
        if (row) row.classList.add('is-collapsed');
        if (rotate) rotate.style.transform = 'rotate(-90deg)';
        rows.forEach((li, i) => {
            if (reduce) {
                li.hidden = true;
                return;
            }
            // 收起：向上折回去，收完再真正隐藏
            const anim = li.animate(
                [
                    { opacity: 1, transform: 'translateY(0) scaleY(1)' },
                    { opacity: 0, transform: 'translateY(-8px) scaleY(0.78)' }
                ],
                {
                    duration: 210,
                    delay: i * 16,
                    easing: 'cubic-bezier(.4,0,1,1)',
                    fill: 'forwards'
                }
            );
            anim.finished
                .then(() => {
                    if (collapsedGroups.has(name)) li.hidden = true;
                    anim.cancel();
                })
                .catch(() => {});
        });
    }
}

function buildRow(opt, index) {
    const li = document.createElement('li');
    li.className = 'option-item' + (opt.locked ? ' is-locked' : '');
    if (opt.probability <= 0) li.classList.add('is-zero');
    if (!isGroupOn(opt.group)) li.classList.add('is-off');
    li.dataset.group = opt.group;
    li.dataset.index = String(index);

    const main = document.createElement('div');
    main.className = 'option-main';

    const top = document.createElement('div');
    top.className = 'option-top';

    const color = cssVar(colorOf(opt.group), '#ff8a3d');
    li.style.setProperty('--group-color', color);

    const dot = document.createElement('span');
    dot.className = 'option-dot';
    dot.title = opt.group;

    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'option-name';
    name.dataset.action = 'edit-name';
    name.dataset.index = String(index);
    name.textContent = opt.name;
    name.title = `${opt.name} · ${opt.group}（点一下改名字）`;
    name.setAttribute('aria-label', `修改名称「${opt.name}」`);

    const prob = document.createElement('button');
    prob.type = 'button';
    prob.className = 'option-prob';
    prob.dataset.action = 'edit-prob';
    prob.dataset.index = String(index);
    prob.title = '点一下直接改概率';
    prob.setAttribute('aria-label', `修改「${opt.name}」的概率，当前 ${(opt.probability * 100).toFixed(1)}%`);
    prob.textContent = `${(opt.probability * 100).toFixed(1)}%`;

    const group = document.createElement('button');
    group.type = 'button';
    group.className = 'option-group';
    group.dataset.action = 'edit-group';
    group.dataset.index = String(index);
    group.textContent = opt.group;
    group.title = `所在分组：${opt.group}（点一下改组）`;
    group.setAttribute('aria-label', `修改「${opt.name}」的分组，当前是${opt.group}`);

    top.append(dot, name, group, prob);
    if (opt.locked) {
        const badge = document.createElement('span');
        badge.className = 'option-badge';
        badge.textContent = '已锁定';
        top.insertBefore(badge, prob);
    }

    const track = document.createElement('div');
    track.className = 'prob-track';
    const fill = document.createElement('div');
    fill.className = 'prob-fill';
    fill.style.width = `${Math.max(0, Math.min(1, opt.probability)) * 100}%`;
    // 左→右彩色渐变：组色出发，扫过后面两个色相
    const idx = groupIndex.has(opt.group) ? groupIndex.get(opt.group) : hashColor(opt.group);
    fill.style.setProperty('--bar-a', color);
    fill.style.setProperty('--bar-b', cssVar(PALETTE[(idx + 2) % PALETTE.length], '#f2b01e'));
    fill.style.setProperty('--bar-c', cssVar(PALETTE[(idx + 4) % PALETTE.length], '#2ba6cf'));
    track.appendChild(fill);

    main.appendChild(top);
    main.appendChild(track);

    const actions = document.createElement('div');
    actions.className = 'option-actions';

    /* iOS 风格开关：打开 = 概率锁定 */
    const lockBtn = document.createElement('button');
    lockBtn.type = 'button';
    lockBtn.className = 'switch' + (opt.locked ? ' is-on' : '');
    lockBtn.dataset.action = 'lock';
    lockBtn.dataset.index = String(index);
    lockBtn.setAttribute('role', 'switch');
    lockBtn.setAttribute('aria-checked', opt.locked ? 'true' : 'false');
    lockBtn.title = opt.locked ? '取消锁定概率' : '锁定概率';
    lockBtn.setAttribute('aria-label', lockBtn.title);
    lockBtn.appendChild(document.createElement('span')).className = 'switch-knob';

    actions.appendChild(lockBtn);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'icon-btn delete-btn';
    delBtn.dataset.action = 'delete';
    delBtn.dataset.index = String(index);
    delBtn.title = '删除';
    delBtn.setAttribute('aria-label', '删除');
    delBtn.innerHTML = ICONS.trash;
    actions.appendChild(delBtn);

    li.appendChild(main);
    li.appendChild(actions);
    return li;
}

function renderChips() {
    const existing = new Set(options.map((o) => o.name));
    const remain = SUGGESTIONS.filter((s) => !existing.has(s)).slice(0, 8);
    const surface = cssVar('--surface', '#ffffff');
    const ink = cssVar('--text', '#1c1917');

    el.chips.innerHTML = '';
    remain.forEach((s, i) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip';
        chip.dataset.name = s;
        chip.textContent = s;
        chip.title = `添加「${s}」`;
        const color = cssVar(PALETTE[i % PALETTE.length], '#ff8a3d');
        chip.style.setProperty('--chip-soft', mixColor(color, surface, 0.86));
        chip.style.setProperty('--chip-ink', mixColor(color, ink, 0.3));
        el.chips.appendChild(chip);
    });
}

/* ---------------- 概率「模糊 → 刷新 → 显示」 ---------------- */

/**
 * 把概率数字糊一下，在模糊期间刷新数值，再让新数值浮出来。
 * @param {() => Promise<any>} work 真正的接口调用 + 刷新
 */
async function withProbMorph(work) {
    const cells = Array.from(el.list.querySelectorAll('.option-prob'));
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (window.UIKit) window.UIKit.pulseFog(1100);

    if (!reduced && cells.length) {
        cells.forEach((cell) => cell.classList.add('is-morphing'));
        await sleep(300);
    }

    const out = await work();

    if (!reduced) {
        // 新数值先以模糊状态出现，再慢慢化开
        const fresh = Array.from(el.list.querySelectorAll('.option-prob'));
        fresh.forEach((cell) => cell.classList.add('is-morphing'));
        void el.list.offsetHeight;
        await sleep(180);
        fresh.forEach((cell) => cell.classList.remove('is-morphing'));
    }
    return out;
}

/* ---------------- 增删改 ---------------- */

async function addOption(raw) {
    const name = String(raw ?? '').trim();
    if (!name) {
        el.input.focus();
        return;
    }
    if (name.length > 20) {
        toast('名字太长啦，最多 20 个字', true);
        return;
    }
    if (!api()) {
        toast('界面尚未就绪，请重启程序', true);
        return;
    }

    setAddDisabled(true);
    try {
        const groupRaw = String(el.groupInput.value ?? '').trim();
        const res = await withProbMorph(async () => {
            const r = await api().add_option(name, groupRaw);
            if (r && r.success) {
                el.input.value = '';
                await refresh();
            }
            return r;
        });
        if (res && res.success) {
            burstAt(el.addSlot && el.addSlot.firstChild ? el.addSlot : el.addBtn, paletteColors());
            toast(`已添加「${name}」`);
        } else {
            toast((res && res.msg) || '添加失败', true);
        }
    } catch (err) {
        console.error(err);
        toast('添加失败，请重试', true);
    } finally {
        setAddDisabled(false);
        el.input.focus();
    }
}

async function toggleGroup(name, state) {
    if (!api()) return;
    try {
        const res = await api().toggle_group(name, state);
        if (res && res.success) {
            await refresh();
            toast(state ? `已开启「${name}」` : `已关闭「${name}」，概率重新分配`);
        } else {
            toast((res && res.msg) || '操作失败', true);
        }
    } catch (err) {
        console.error(err);
        toast('操作失败，请重试', true);
    }
}

async function removeOption(opt, rowEl) {
    const colors = [...groupColors(opt.group), cssVar('--c1', '#ff4d79')];
    let tearing = Promise.resolve();

    // 先把这一行撕成两半，等它散开了再让列表重排
    if (rowEl && window.UIKit && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        tearing = window.UIKit.tearRow(rowEl, (rect) => {
            if (!rect) return;
            for (let i = 0; i < 5; i += 1) {
                const x = rect.left + rect.width * (0.14 + 0.18 * i);
                burst(x, rect.top + rect.height / 2, colors, 10);
            }
        });
        rowEl.style.visibility = 'hidden';
    } else if (rowEl) {
        burstAt(rowEl, colors, 24);
    }

    try {
        const res = await api().remove_option(opt.name);
        if (res && res.success) {
            await tearing;
            await refresh();
            toast(`已删除「${opt.name}」`);
        } else {
            if (rowEl) rowEl.style.visibility = '';
            toast((res && res.msg) || '删除失败', true);
        }
    } catch (err) {
        if (rowEl) rowEl.style.visibility = '';
        console.error(err);
        toast('删除失败，请重试', true);
    }
}

/* ---------------- 概率直接编辑 ---------------- */

function startProbEdit(btn, opt) {
    if (!api() || btn.dataset.editing === '1') return;
    btn.dataset.editing = '1';

    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'decimal';
    input.className = 'prob-input';
    input.value = (opt.probability * 100).toFixed(1);
    input.setAttribute('aria-label', `「${opt.name}」的概率百分比`);
    btn.replaceWith(input);
    input.focus();
    input.select();

    let done = false;
    const finish = (commit) => {
        if (done) return;
        done = true;
        const raw = input.value.trim().replace('%', '');
        if (!commit || raw === '') {
            refresh();
            return;
        }
        const num = Number(raw);
        if (!Number.isFinite(num)) {
            toast('概率得是数字，比如 30', true);
            refresh();
            return;
        }
        setProbability(opt, num);
    };

    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            finish(true);
        } else if (e.key === 'Escape') {
            e.preventDefault();
            finish(false);
        }
    });
    input.addEventListener('blur', () => finish(true));
}

async function setProbability(opt, percent) {
    const value = Math.max(0, Math.min(100, percent));
    try {
        const res = await withProbMorph(async () => {
            const r = await api().set_probability(opt.name, value / 100);
            if (r && r.success) await refresh();
            return r;
        });
        if (res && res.success) {
            burstAt(el.list, groupColors(opt.group), 14);
            toast(res.msg || '概率已更新');
        } else {
            toast((res && res.msg) || '改概率失败', true);
            await refresh();
        }
    } catch (err) {
        console.error(err);
        toast('改概率失败，请重试', true);
        await refresh();
    }
}

async function toggleLock(opt, nextState) {    try {
        const res = await api().toggle_lock(opt.name, nextState);
        if (res && res.success) {
            await refresh();
            toast(nextState ? `已锁定「${opt.name}」` : `已取消锁定「${opt.name}」`);
        } else {
            toast((res && res.msg) || '操作失败', true);
        }
    } catch (err) {
        console.error(err);
        toast('操作失败，请重试', true);
    }
}

/* ---------------- 名称 / 分组的就地编辑 ---------------- */

function startTextEdit(btn, opt, opts) {
    if (!api() || btn.dataset.editing === '1') return;
    btn.dataset.editing = '1';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = opts.className;
    input.value = opts.value;
    input.maxLength = opts.maxLength;
    input.setAttribute('aria-label', opts.ariaLabel);
    if (opts.list) input.setAttribute('list', opts.list);
    btn.replaceWith(input);
    input.focus();
    input.select();

    let done = false;
    const finish = (commit) => {
        if (done) return;
        done = true;
        const raw = input.value.trim();
        if (!commit || raw === opts.value) {
            refresh();
            return;
        }
        opts.commit(raw);
    };

    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            finish(true);
        } else if (e.key === 'Escape') {
            e.preventDefault();
            finish(false);
        }
    });
    input.addEventListener('blur', () => finish(true));
}

function startNameEdit(btn, opt) {
    startTextEdit(btn, opt, {
        className: 'inline-input inline-name-input',
        value: opt.name,
        maxLength: 20,
        ariaLabel: `改名字：${opt.name}`,
        commit: (value) => commitRename(opt, value)
    });
}

function startGroupEdit(btn, opt) {
    startTextEdit(btn, opt, {
        className: 'inline-input inline-group-input',
        value: opt.group,
        maxLength: 12,
        list: 'group-suggestions',
        ariaLabel: `改分组：${opt.name}`,
        commit: (value) => commitGroup(opt, value)
    });
}

async function commitRename(opt, value) {
    try {
        const res = await api().rename_option(opt.name, value);
        if (res && res.success) {
            await refresh();
            burstAt(el.list, groupColors(opt.group), 10);
            toast(res.msg || '名字已更新');
        } else {
            toast((res && res.msg) || '改名失败', true);
            await refresh();
        }
    } catch (err) {
        console.error(err);
        toast('改名失败，请重试', true);
        await refresh();
    }
}

async function commitGroup(opt, value) {
    try {
        const res = await withProbMorph(async () => {
            const r = await api().set_group(opt.name, value);
            if (r && r.success) await refresh();
            return r;
        });
        if (res && res.success) {
            burstAt(el.list, groupColors(value || '未分类'), 14);
            toast(res.msg || '分组已更新');
        } else {
            toast((res && res.msg) || '改分组失败', true);
            await refresh();
        }
    } catch (err) {
        console.error(err);
        toast('改分组失败，请重试', true);
        await refresh();
    }
}

/* ---------------- 抽签 ---------------- */

function cssVar(name, fallback) {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
}

function parseColor(color) {
    if (!color) return [0, 0, 0];
    if (color.charAt(0) === '#') {
        let hex = color.slice(1);
        if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
        return [
            parseInt(hex.slice(0, 2), 16),
            parseInt(hex.slice(2, 4), 16),
            parseInt(hex.slice(4, 6), 16)
        ];
    }
    const parts = color.match(/[\d.]+/g);
    return parts ? parts.slice(0, 3).map(Number) : [0, 0, 0];
}

function mixColor(a, b, t) {
    const A = parseColor(a);
    const B = parseColor(b);
    const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
    return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

function rgbaOf(color, alpha) {
    const [r, g, b] = parseColor(color);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function inkOn(fill) {
    const [r, g, b] = parseColor(fill);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? '#1c1917' : '#ffffff';
}

/* HSL → #rrggbb，用来沿圆周铺一条彩虹 */
function hslHex(h, s, l) {
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const hp = ((((h % 360) + 360) % 360) / 60);
    const x = c * (1 - Math.abs((hp % 2) - 1));
    let rgb;
    if (hp < 1) rgb = [c, x, 0];
    else if (hp < 2) rgb = [x, c, 0];
    else if (hp < 3) rgb = [0, c, x];
    else if (hp < 4) rgb = [0, x, c];
    else if (hp < 5) rgb = [x, 0, c];
    else rgb = [c, 0, x];
    const m = l - c / 2;
    const hex = rgb
        .map((v) => Math.round(Math.min(1, Math.max(0, v + m)) * 255).toString(16).padStart(2, '0'))
        .join('');
    return '#' + hex;
}

/* 把当前候选项铺成一圈：面积 = 概率 */
function buildWheel() {
    const pool = options.filter((o) => Number(o.probability) > 0);
    const list = pool.length ? pool : options.map((o) => ({ name: o.name, probability: 1 / Math.max(1, options.length) }));
    const surface = cssVar('--surface', '#ffffff');
    wheelStroke = cssVar('--border', '#e6ddd4');
    wheelSurface = surface;
    const dark = (0.299 * parseColor(surface)[0] + 0.587 * parseColor(surface)[1] + 0.114 * parseColor(surface)[2]) / 255 < 0.3;
    const n = Math.max(1, list.length);

    let cursor = 0;
    wheelSegs = list.map((o, i) => {
        const span = Math.max(0, Number(o.probability) || 0) * Math.PI * 2;
        // 彩色转盘：按经典色序取色，但压到浅色调（和候选项的配色同一档，不刺眼）
        const HUES = [352, 130, 218, 45, 285, 190, 320, 95];
        const hue = HUES[i % HUES.length] + Math.floor(i / HUES.length) * 12;
        const fill = hslHex(hue, dark ? 0.42 : 0.62, dark ? 0.34 : 0.8);
        const seg = {
            name: o.name,
            start: cursor,
            end: cursor + span,
            mid: cursor + span / 2,
            fill,
            ink: inkOn(fill),
            group: o.group
        };
        cursor += span;
        return seg;
    });
}

function drawWheel(angle) {
    const canvas = el.wheel;
    if (!canvas) return;
    const size = canvas.clientWidth || 220;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = Math.round(size * dpr);
    if (canvas.width !== px) {
        canvas.width = px;
        canvas.height = px;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2 - 3;

    wheelSegs.forEach((seg) => {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, seg.start + angle, seg.end + angle);
        ctx.closePath();
        ctx.fillStyle = seg.fill;
        ctx.fill();
    });

    // 分隔线与外圈：用底色描一道白缝，像真正的彩色转盘
    ctx.strokeStyle = wheelSurface;
    ctx.lineWidth = 2;
    wheelSegs.forEach((seg) => {
        const a = seg.start + angle;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        ctx.stroke();
    });
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // 轮毂：一块实心圆 + 细边，盖住扇区尖角
    const hub = Math.max(22, size * 0.12);
    ctx.beginPath();
    ctx.arc(cx, cy, hub, 0, Math.PI * 2);
    ctx.fillStyle = wheelSurface;
    ctx.fill();
    ctx.strokeStyle = wheelStroke;
    ctx.lineWidth = 1;
    ctx.stroke();

    // 名字沿半径排：字号放大 + 系统中黑体加粗，缩略图里也看得清
    const base = Math.max(12.5, Math.round(size * 0.07));
    const outer = r - 10;
    const maxLen = outer - hub - 10;
    const fontOf = (px) => `700 ${px}px "Microsoft YaHei UI", "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Source Han Sans SC", sans-serif`;
    ctx.textBaseline = 'middle';
    wheelSegs.forEach((seg) => {
        const span = seg.end - seg.start;
        if (span < 0.26) return;
        const a = seg.mid + angle;
        let label = seg.name.length > 6 ? `${seg.name.slice(0, 6)}…` : seg.name;
        let px = base;
        ctx.font = fontOf(px);
        while (px > 10.5 && ctx.measureText(label).width > maxLen) {
            px -= 0.5;
            ctx.font = fontOf(px);
        }
        while (label.length > 2 && ctx.measureText(label).width > maxLen) {
            label = `${label.slice(0, -1)}…`;
        }

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a);
        ctx.fillStyle = seg.ink;
        if (Math.cos(a) < 0) {
            ctx.rotate(Math.PI);
            ctx.textAlign = 'left';
            ctx.fillText(label, -outer, 0);
        } else {
            ctx.textAlign = 'right';
            ctx.fillText(label, outer, 0);
        }
        ctx.restore();
    });
}

function spinWheel(index) {
    return new Promise((resolve) => {
        spinResolve = resolve;
        const seg = wheelSegs[index] || wheelSegs[0];
        const start = wheelAngle;
        const target0 = -Math.PI / 2 - seg.mid;
        const turns = 4 + Math.random() * 0.8;
        let target = target0;
        while (target < start + Math.PI * 2 * turns) target += Math.PI * 2;

        const finish = () => {
            spinResolve = null;
            resolve();
        };

        const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduce) {
            wheelAngle = target % (Math.PI * 2);
            drawWheel(wheelAngle);
            finish();
            return;
        }

        const duration = 2600;
        const t0 = performance.now();
        const step = (now) => {
            if (!spinResolve) return;
            const p = Math.min(1, (now - t0) / duration);
            const eased = 1 - Math.pow(1 - p, 4);
            wheelAngle = start + (target - start) * eased;
            drawWheel(wheelAngle);
            if (p < 1) {
                wheelRaf = requestAnimationFrame(step);
            } else {
                wheelRaf = null;
                wheelAngle = target % (Math.PI * 2);
                drawWheel(wheelAngle);
                finish();
            }
        };
        wheelRaf = requestAnimationFrame(step);
    });
}

function stopSpin() {
    if (wheelRaf) {
        cancelAnimationFrame(wheelRaf);
        wheelRaf = null;
    }
    if (spinResolve) {
        const done = spinResolve;
        spinResolve = null;
        done();
    }
}

async function decide() {
    if (drawing) return;
    if (!options.length) {
        toast('先添加几个候选项吧', true);
        return;
    }
    if (!api()) {
        toast('界面尚未就绪，请重启程序', true);
        return;
    }

    drawing = true;
    el.decideBtn.disabled = true;
    openModal();

    let res = null;
    try {
        res = await api().decide();
    } catch (err) {
        console.error(err);
    }

    if (!res || !res.success) {
        closeModal();
        toast((res && res.msg) || '抽取失败，请重试', true);
        drawing = false;
        el.decideBtn.disabled = options.length === 0;
        return;
    }

    let index = wheelSegs.findIndex((s) => s.name === res.choice);
    if (index < 0) index = Math.floor(Math.random() * wheelSegs.length);
    await spinWheel(index);
    settle(res.choice, Number(res.probability) || 0);
    drawing = false;
    el.decideBtn.disabled = options.length === 0;
}

function settle(choice, probability) {
    el.modalCard.classList.remove('is-spinning');
    el.result.textContent = choice;
    el.modalTitle.textContent = '抽签结果';
    const seg = wheelSegs.find((s) => s.name === choice);
    const opt = options.find((o) => o.name === choice);
    const groupName = (opt && opt.group) || '';
    if (groupName) {
        const tint = groupColors(groupName)[0];
        el.resultGroupDot.style.background = tint;
        el.resultGroup.style.background = rgbaOf(tint, 0.16);
        el.resultGroupName.textContent = groupName;
        el.resultGroup.classList.remove('hidden');
    } else {
        el.resultGroup.classList.add('hidden');
    }
    el.resultMeta.textContent = `命中概率 ${(probability * 100).toFixed(1)}% · 从 ${options.length} 个选项里选出`;
    // 落定的一刻放一束彩色粒子（转盘上所有颜色都来一点）
    const wheelColors = wheelSegs.map((s) => s.fill);
    const colors = seg ? [seg.fill, ...wheelColors, ...paletteColors()] : null;
    burstAt(el.result, colors, 56);
}

function openModal() {
    el.modalCard.classList.add('is-spinning');
    el.modalTitle.textContent = '正在抽签…';
    el.result.textContent = '…';
    el.resultGroup.classList.add('hidden');
    el.modal.classList.remove('hidden');
    buildWheel();
    el.resultMeta.textContent = `转盘按概率切分 · 共 ${options.length} 个候选项`;
    wheelAngle = 0;
    drawWheel(wheelAngle);
}

function closeModal() {
    stopSpin();
    el.modalCard.classList.remove('is-spinning');
    el.modal.classList.add('hidden');
}

/* ---------------- 彩色粒子 ---------------- */

const FX = { ctx: null, dpr: 1, w: 0, h: 0, ox: 0, oy: 0, parts: [], raf: 0, last: 0 };
const FX_PALETTE = ['--c1', '--c2', '--c3', '--c4', '--c5', '--c6'];

function setupFx() {
    if (!el.fx) return;
    FX.ctx = el.fx.getContext('2d');
    resizeFx();
    window.addEventListener('resize', resizeFx);
}

function resizeFx() {
    if (!el.fx) return;
    const rect = el.fx.getBoundingClientRect();
    FX.dpr = Math.min(window.devicePixelRatio || 1, 2);
    FX.w = rect.width;
    FX.h = rect.height;
    FX.ox = rect.left;
    FX.oy = rect.top;
    el.fx.width = Math.round(rect.width * FX.dpr);
    el.fx.height = Math.round(rect.height * FX.dpr);
}

function paletteColors() {
    return FX_PALETTE.map((name) => cssVar(name, '#ff8a3d'));
}

function burst(x, y, colors, count) {
    if (!FX.ctx) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ensureFx();
    const palette = colors && colors.length ? colors : paletteColors();
    const n = count || 18;
    const bx = x - FX.ox;
    const by = y - FX.oy;
    for (let i = 0; i < n; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 90 + Math.random() * 300;
        FX.parts.push({
            x: bx,
            y: by,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 90,
            life: 0,
            ttl: 0.8 + Math.random() * 0.7,
            size: 2.6 + Math.random() * 4,
            color: palette[(Math.random() * palette.length) | 0],
            rot: Math.random() * Math.PI,
            vr: (Math.random() - 0.5) * 12
        });
    }
    if (!FX.raf) {
        FX.last = performance.now();
        FX.raf = requestAnimationFrame(stepFx);
    }
}

function burstAt(node, colors, count) {
    if (!node || !node.getBoundingClientRect) return;
    const r = node.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, colors, count);
}

/* 滚动时沿列表边缘带出的细碎粒子：速度跟着滚动方向，颜色跟着那一行的分组 */
function spark(x, y, colors, count, dir, side) {
    if (!FX.ctx) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ensureFx();
    const palette = colors && colors.length ? colors : paletteColors();
    const n = count || 2;
    const bx = x - FX.ox;
    const by = y - FX.oy;
    for (let i = 0; i < n; i += 1) {
        FX.parts.push({
            x: bx + (Math.random() - 0.5) * 10,
            y: by,
            vx: side * (26 + Math.random() * 74) + (Math.random() - 0.5) * 26,
            vy: dir * (50 + Math.random() * 120) - 26,
            life: 0,
            ttl: 0.42 + Math.random() * 0.3,
            size: 2.2 + Math.random() * 2.6,
            color: palette[(Math.random() * palette.length) | 0],
            rot: Math.random() * Math.PI,
            vr: (Math.random() - 0.5) * 10
        });
    }
    if (!FX.raf) {
        FX.last = performance.now();
        FX.raf = requestAnimationFrame(stepFx);
    }
}

/* 窗口尺寸变了（缩放、DPI 变化、设备模拟）就重算画布 */
function ensureFx() {
    if (!el.fx) return;
    const rect = el.fx.getBoundingClientRect();
    if (Math.round(rect.width) !== FX.w || Math.round(rect.height) !== FX.h) {
        resizeFx();
    } else {
        FX.ox = rect.left;
        FX.oy = rect.top;
    }
}

function stepFx(now) {
    const dt = Math.min(0.05, (now - FX.last) / 1000 || 0.016);
    FX.last = now;
    const ctx = FX.ctx;
    const dpr = FX.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, FX.w, FX.h);

    FX.parts = FX.parts.filter((p) => {
        p.life += dt;
        if (p.life >= p.ttl) return false;
        p.vy += 620 * dt;
        p.vx *= 0.985;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;

        const k = 1 - p.life / p.ttl;
        ctx.save();
        ctx.globalAlpha = Math.max(0, k);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.72);
        ctx.restore();
        return true;
    });

    if (FX.parts.length) {
        FX.raf = requestAnimationFrame(stepFx);
    } else {
        FX.raf = 0;
    }
}

/* ---------------- 小组件 ---------------- */

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function toast(message, isError) {
    if (!message) return;
    el.toast.textContent = message;
    el.toast.classList.toggle('is-error', !!isError);
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2000);
}
