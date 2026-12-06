"""生成仅用于截图的预览页：在真实 index.html 中注入 window.pywebview 的 mock。

用法（项目根目录）：
    python tools/make_preview.py            # 普通数据
    python tools/make_preview.py --empty    # 空列表状态
产物：web/_shot_preview.html（请勿打包、请勿发布）
"""

import io
import os
import sys

import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "web", "index.html")
DST = os.path.join(ROOT, "web", "_shot_preview.html")

MOCK = """
    <script>
      (function () {
        var EMPTY = __EMPTY__;
        var groups = EMPTY ? [] : [
          { name: '主食', enabled: true, count: 3 },
          { name: '面食', enabled: true, count: 1 },
          { name: '轻食', enabled: false, count: 1 }
        ];
        var opts = EMPTY ? [] : [
          { name: '黄焖鸡米饭', locked: false, probability: 0.3, pinned: 0, group: '主食' },
          { name: '麻辣烫', locked: false, probability: 0.3, pinned: 0, group: '主食' },
          { name: '兰州拉面', locked: true, probability: 0.4, pinned: 0.4, group: '面食' },
          { name: '沙县小吃', locked: false, probability: 0.0, pinned: 0, group: '主食' },
          { name: '日式咖喱', locked: false, probability: 0.0, pinned: 0, group: '轻食' }
        ];
        window.pywebview = {
          api: {
            get_options: function () {
              return Promise.resolve(JSON.parse(JSON.stringify(opts)));
            },
            get_groups: function () {
              return Promise.resolve(JSON.parse(JSON.stringify(groups)));
            },
            add_option: function () {
              return Promise.resolve({ success: true, msg: '添加成功' });
            },
            remove_option: function () {
              return Promise.resolve({ success: true, msg: '已删除' });
            },
            toggle_lock: function () {
              return Promise.resolve({ success: true, msg: '已锁定' });
            },
            toggle_group: function () {
              return Promise.resolve({ success: true, msg: '已切换' });
            },
            set_probability: function (name, value) {
              var hit = null;
              for (var i = 0; i < opts.length; i += 1) {
                if (opts[i].name === name) hit = opts[i];
              }
              if (!hit) return Promise.resolve({ success: false, msg: '没有这个候选项' });
              // 改概率不锁定，只钉住这一项的份额
              var fixed = 0;
              for (var j = 0; j < opts.length; j += 1) {
                if (opts[j] !== hit && opts[j].pinned > 0) fixed += opts[j].pinned;
              }
              if (value + fixed > 1.0001) {
                return Promise.resolve({ success: false, msg: '其他项已经占满了' });
              }
              hit.pinned = value;
              hit.probability = value;
              var free = 0;
              for (var k = 0; k < opts.length; k += 1) {
                if (opts[k] !== hit && !(opts[k].pinned > 0)) free += 1;
              }
              var left = 1 - value - fixed;
              for (var m = 0; m < opts.length; m += 1) {
                if (opts[m] !== hit && !(opts[m].pinned > 0)) {
                  opts[m].probability = free ? left / free : 0;
                }
              }
              return Promise.resolve({ success: true, msg: '已改为 ' + (value * 100).toFixed(0) + '%，其余项重新分配' });
            },
            rename_option: function (name, newName) {
              var hit = null;
              for (var i = 0; i < opts.length; i += 1) {
                if (opts[i].name === name) hit = opts[i];
                if (opts[i].name === newName && opts[i] !== hit) {
                  return Promise.resolve({ success: false, msg: '已经有「' + newName + '」了' });
                }
              }
              if (!hit) return Promise.resolve({ success: false, msg: '没有这个候选项' });
              if (!String(newName || '').trim()) return Promise.resolve({ success: false, msg: '名称不能为空' });
              hit.name = String(newName).trim();
              return Promise.resolve({ success: true, msg: '已改名为「' + hit.name + '」' });
            },
            set_group: function (name, group) {
              var hit = null;
              for (var i = 0; i < opts.length; i += 1) {
                if (opts[i].name === name) hit = opts[i];
              }
              if (!hit) return Promise.resolve({ success: false, msg: '没有这个候选项' });
              hit.group = String(group || '').trim() || '未分类';
              return Promise.resolve({ success: true, msg: '已移到「' + hit.group + '」组' });
            },
            decide: function () {
              return Promise.resolve({
                success: true,
                choice: '麻辣烫',
                probability: 0.3
              });
            }
          }
        };
      })();
    </script>
"""


def main() -> int:
    empty = "--empty" in sys.argv
    with io.open(SRC, encoding="utf-8") as fh:
        html = fh.read()

    mock = MOCK.replace("__EMPTY__", "true" if empty else "false")
    pattern = re.compile(r'(\n[ \t]*<script src="script\.js"></script>)')
    if not pattern.search(html):
        print("ERROR: 未找到 script.js 引入位置")
        return 1

    out = pattern.sub(lambda m: mock + m.group(1), html, count=1)
    with io.open(DST, "w", encoding="utf-8") as fh:
        fh.write(out)
    print("written:", DST, "| empty =", empty)
    return 0


if __name__ == "__main__":
    sys.exit(main())
