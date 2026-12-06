"""今天中午吃什么？ — 桌面版后端（pywebview + 加权随机）"""

import inspect
import json
import os
import random
import shutil
import sys

import webview

APP_NAME = "LunchDecider"


# --------------------------------------------------------------------------- #
# 数据文件位置：优先放在程序旁边（便携），不可写时退回到 %APPDATA%
# --------------------------------------------------------------------------- #
def _is_writable(directory: str) -> bool:
    try:
        os.makedirs(directory, exist_ok=True)
        probe = os.path.join(directory, ".write_probe")
        with open(probe, "w", encoding="utf-8") as fh:
            fh.write("ok")
        os.remove(probe)
        return True
    except Exception:
        return False


def _base_dir() -> str:
    if getattr(sys, "frozen", False):
        return os.path.dirname(sys.executable)
    return os.path.dirname(os.path.abspath(__file__))


def _resolve_data_file() -> str:
    base = _base_dir()
    portable = os.path.join(base, "options.json")
    if _is_writable(base):
        return portable

    fallback_dir = os.path.join(
        os.environ.get("APPDATA") or os.path.expanduser("~"), APP_NAME
    )
    if _is_writable(fallback_dir):
        fallback = os.path.join(fallback_dir, "options.json")
        if not os.path.exists(fallback) and os.path.exists(portable):
            try:
                shutil.copyfile(portable, fallback)
            except Exception:
                pass
        return fallback
    return portable


DATA_FILE = _resolve_data_file()

MAX_NAME_LENGTH = 20
MAX_GROUP_LENGTH = 12
UNGROUPED = "未分类"


class Option:
    def __init__(self, name, locked=False, probability=0.0, group=UNGROUPED, pinned=0.0):
        self.name = name
        self.locked = locked
        self.probability = probability
        self.group = group or UNGROUPED
        self.pinned = pinned

    def to_dict(self):
        return {
            "name": self.name,
            "group": self.group,
            "locked": self.locked,
            "probability": self.probability,
            "pinned": self.pinned,
        }

    @staticmethod
    def from_dict(data):
        return Option(
            str(data.get("name", "")),
            bool(data.get("locked", False)),
            float(data.get("probability", 0.0) or 0.0),
            str(data.get("group") or UNGROUPED),
            float(data.get("pinned", 0.0) or 0.0),
        )


class LunchManager:
    def __init__(self):
        self.options = []
        self.groups = {}
        self.load_options()

    # ---------------------------------------------------------------- 持久化
    def load_options(self):
        if os.path.exists(DATA_FILE):
            try:
                with open(DATA_FILE, "r", encoding="utf-8") as fh:
                    data = json.load(fh)
                if isinstance(data, dict):
                    self.options = [
                        Option.from_dict(item)
                        for item in (data.get("options") or [])
                        if isinstance(item, dict)
                    ]
                    stored = data.get("groups")
                    if isinstance(stored, dict):
                        self.groups = {str(k): bool(v) for k, v in stored.items()}
                elif isinstance(data, list):
                    # v1：没有分组的纯列表
                    self.options = [
                        Option.from_dict(item) for item in data if isinstance(item, dict)
                    ]
            except Exception:
                self.options = []
                self.groups = {}

        for option in self.options:
            self.register_group(option.group)

        if self.options:
            self.prune_groups()
            self.recalculate_probabilities()
            self.save_options()

    def save_options(self):
        try:
            self.prune_groups()
            payload = {
                "version": 2,
                "groups": self.groups,
                "options": [o.to_dict() for o in self.options],
            }
            tmp = DATA_FILE + ".tmp"
            with open(tmp, "w", encoding="utf-8") as fh:
                json.dump(payload, fh, ensure_ascii=False, indent=2)
            os.replace(tmp, DATA_FILE)
        except Exception:
            pass

    # ---------------------------------------------------------------- 分组
    def register_group(self, name, enabled=True):
        name = name or UNGROUPED
        if name not in self.groups:
            self.groups[name] = bool(enabled)
        return name

    def prune_groups(self):
        used = []
        for option in self.options:
            self.register_group(option.group)
            if option.group not in used:
                used.append(option.group)
        self.groups = {name: on for name, on in self.groups.items() if name in used}

    def is_group_enabled(self, name):
        return bool(self.groups.get(name, True))

    def get_groups(self):
        counts = {}
        for option in self.options:
            counts[option.group] = counts.get(option.group, 0) + 1
        return [
            {"name": name, "enabled": bool(on), "count": counts.get(name, 0)}
            for name, on in self.groups.items()
        ]

    def toggle_group(self, name, enabled):
        if name not in self.groups:
            return False, "分组不存在"
        self.groups[name] = bool(enabled)
        self.recalculate_probabilities()
        self.save_options()
        return True, "已开启该分组" if enabled else "已关闭该分组"

    def set_group_by_name(self, name, group):
        option = next((o for o in self.options if o.name == name), None)
        if not option:
            return False, "选项不存在"

        target = (group or "").strip() or UNGROUPED
        if len(target) > MAX_GROUP_LENGTH:
            return False, f"分组名最多 {MAX_GROUP_LENGTH} 个字"

        option.group = target
        self.register_group(target)
        self.recalculate_probabilities()
        self.save_options()
        return True, f"已移到「{target}」组"

    def rename_option(self, name, new_name):
        option = next((o for o in self.options if o.name == name), None)
        if not option:
            return False, "选项不存在"

        new_name = (new_name or "").strip()
        if not new_name:
            return False, "名称不能为空"
        if len(new_name) > MAX_NAME_LENGTH:
            return False, f"名称最多 {MAX_NAME_LENGTH} 个字"
        if new_name == option.name:
            return True, "名称没有变化"
        if any(o is not option and o.name == new_name for o in self.options):
            return False, f"已经有「{new_name}」了"

        option.name = new_name
        self.save_options()
        return True, f"已改名为「{new_name}」"

    # ---------------------------------------------------------------- 概率
    def recalculate_probabilities(self):
        """pinned > 0 的项保持自己的值，其余项平分剩下的概率。

        注意 pinned 与 locked 是两件事：
        - locked 只表示「不要再被平均」，改锁定状态本身不改变任何数值；
        - pinned 记录「这一项当前的固定份额」，手动输入概率也会写入 pinned。
        """
        active = [o for o in self.options if self.is_group_enabled(o.group)]
        for option in self.options:
            if option not in active:
                option.probability = 0.0

        fixed = [o for o in active if o.pinned > 0]
        free = [o for o in active if o.pinned <= 0]

        total_fixed = sum(o.pinned for o in fixed)
        if total_fixed > 1.0:
            for option in fixed:
                option.pinned /= total_fixed
            total_fixed = 1.0

        for option in fixed:
            option.probability = option.pinned

        if free:
            share = max(0.0, 1.0 - total_fixed) / len(free)
            for option in free:
                option.probability = share
        elif fixed and total_fixed > 0:
            for option in fixed:
                option.probability = option.pinned / total_fixed

    def _release_free_pins(self):
        """结构调整（增/删）后，未锁定的项重新回到平均分配。"""
        for option in self.options:
            if not option.locked:
                option.pinned = 0.0

    # ---------------------------------------------------------------- 增删锁
    def add_option(self, name, group=None):
        name = (name or "").strip()
        if not name:
            return False, "名称不能为空"
        if len(name) > MAX_NAME_LENGTH:
            return False, f"名称最多 {MAX_NAME_LENGTH} 个字"

        existing = next((o for o in self.options if o.name == name), None)
        if existing:
            return False, f"该选项已存在（在「{existing.group}」组里）"

        target = (group or "").strip() or UNGROUPED
        if len(target) > MAX_GROUP_LENGTH:
            return False, f"分组名最多 {MAX_GROUP_LENGTH} 个字"

        self.register_group(target)
        self.options.append(
            Option(name, locked=False, probability=0.0, group=target)
        )
        self._release_free_pins()
        self.recalculate_probabilities()
        self.save_options()

        new_option = self.options[-1]
        if not self.is_group_enabled(target):
            return True, f"添加成功，但「{target}」组已关闭（0%）"
        if new_option.probability <= 0:
            return True, "添加成功，但概率已被其他项占满（0%）"
        return True, "添加成功"

    # ---------------------------------------------------------------- 改概率
    def set_probability(self, name, value):
        """手动给某一项指定概率（0~1），其余项平分剩下的概率。

        不会自动锁定：锁定只是界面上的一个开关。
        """
        option = next((o for o in self.options if o.name == name), None)
        if not option:
            return False, "选项不存在"
        if not self.is_group_enabled(option.group):
            return False, f"「{option.group}」组已关闭，先开启分组再改概率"

        try:
            target = float(value)
        except (TypeError, ValueError):
            return False, "概率必须是数字"
        if target < 0 or target > 1:
            return False, "概率要在 0% 到 100% 之间"

        other_pinned = sum(
            o.pinned
            for o in self.options
            if o is not option and o.pinned > 0 and self.is_group_enabled(o.group)
        )
        if other_pinned + target > 1.000001:
            return False, f"其他项已占 {other_pinned * 100:.0f}%，最多只能给到 {(1 - other_pinned) * 100:.0f}%"

        option.pinned = target
        self.recalculate_probabilities()
        self.save_options()

        if target <= 0:
            return True, "已设为 0%，这项不会被抽到"
        return True, f"已改为 {target * 100:.0f}%，其余项重新分配"

    def remove_option_by_name(self, name):
        option = next((o for o in self.options if o.name == name), None)
        if not option:
            return False, "选项不存在"
        if option.locked:
            return False, "请先解除锁定再删除"

        self.options.remove(option)
        self._release_free_pins()
        self.recalculate_probabilities()
        self.save_options()
        return True, "删除成功"

    def toggle_lock_by_name(self, name, lock_state):
        """只切换锁定开关，不重新分配概率。"""
        option = next((o for o in self.options if o.name == name), None)
        if not option:
            return False, "选项不存在"

        if lock_state:
            if not self.is_group_enabled(option.group):
                return False, "该分组已关闭，先开启分组再锁定"
            if option.pinned <= 0:
                option.pinned = option.probability
            option.locked = True
            self.save_options()
            return True, f"已锁定「{option.name}」，概率保持不变"

        option.locked = False
        option.pinned = 0.0
        self.save_options()
        return True, f"已取消锁定「{option.name}」，概率保持不变"
        self.recalculate_probabilities()
        self.save_options()
        return True, "操作成功"

    # ---------------------------------------------------------------- 抽签
    def get_random_choice(self):
        if not self.options:
            return False, "请先添加选项"

        weights = [o.probability for o in self.options]
        if sum(weights) <= 0:
            if not any(self.is_group_enabled(o.group) for o in self.options):
                return False, "所有分组都关闭了，至少开启一个分组"
            return False, "总概率为 0，无法选择"

        choice = random.choices(self.options, weights=weights, k=1)[0]
        return True, choice.name


class Api:
    def __init__(self):
        self.manager = LunchManager()

    def get_options(self):
        return [o.to_dict() for o in self.manager.options]

    def get_groups(self):
        return self.manager.get_groups()

    def add_option(self, name, group=""):
        success, msg = self.manager.add_option(name, group)
        return {"success": success, "msg": msg}

    def set_group(self, name, group):
        success, msg = self.manager.set_group_by_name(name, group)
        return {"success": success, "msg": msg}

    def rename_option(self, name, new_name):
        success, msg = self.manager.rename_option(name, new_name)
        return {"success": success, "msg": msg}

    def toggle_group(self, group, state):
        success, msg = self.manager.toggle_group(group, bool(state))
        return {"success": success, "msg": msg}

    def remove_option(self, name):
        success, msg = self.manager.remove_option_by_name(name)
        return {"success": success, "msg": msg}

    def toggle_lock(self, name, state):
        success, msg = self.manager.toggle_lock_by_name(name, bool(state))
        return {"success": success, "msg": msg}

    def set_probability(self, name, value):
        success, msg = self.manager.set_probability(name, value)
        return {"success": success, "msg": msg}

    def decide(self):
        success, result = self.manager.get_random_choice()
        if not success:
            return {"success": False, "msg": result}
        picked = next((o for o in self.manager.options if o.name == result), None)
        return {
            "success": True,
            "choice": result,
            "probability": picked.probability if picked else 0.0,
        }

    def get_info(self):
        return {"data_file": DATA_FILE, "count": len(self.manager.options)}


# --------------------------------------------------------------------------- #
# 启动
# --------------------------------------------------------------------------- #
def _web_dir() -> str:
    if getattr(sys, "frozen", False):
        return os.path.join(sys._MEIPASS, "web")
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")


def _create_window(url, api):
    kwargs = {
        "width": 560,
        "height": 764,
        "min_size": (440, 620),
        "resizable": True,
        "background_color": "#F7F6F5",
    }
    try:
        supported = inspect.signature(webview.create_window).parameters
        kwargs = {k: v for k, v in kwargs.items() if k in supported}
    except (TypeError, ValueError):
        kwargs = {"width": 560, "height": 764, "resizable": True}
    return webview.create_window("今天中午吃什么？", url=url, js_api=api, **kwargs)


def main():
    try:
        if sys.platform == "win32":
            import ctypes

            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(
                "LunchDecider.App.1"
            )
    except Exception:
        pass

    index_path = os.path.join(_web_dir(), "index.html")
    if not os.path.exists(index_path):
        try:
            import ctypes

            ctypes.windll.user32.MessageBoxW(
                0, "界面文件缺失，请重新安装程序。", "今天中午吃什么？", 0x10
            )
        except Exception:
            print("界面文件缺失:", index_path)
        return

    api = Api()
    _create_window(index_path, api)
    webview.start(debug=False)


def selftest() -> int:
    """无窗口自检：检查界面资源是否完整、核心逻辑是否可用。

    结果写入 selftest.log（程序目录不可写时写到临时目录），并作为进程退出码返回。
    """
    import tempfile

    global DATA_FILE

    lines = []
    ok = True

    for rel in ("index.html", "style.css", "script.js"):
        path = os.path.join(_web_dir(), rel)
        exists = os.path.isfile(path)
        ok = ok and exists
        lines.append(f"[{'OK ' if exists else 'MISS'}] web/{rel}")

    DATA_FILE = os.path.join(tempfile.mkdtemp(prefix="lunch_selftest_"), "options.json")

    api = Api()
    for name in ("测试A", "测试B"):
        result = api.add_option(name)
        ok = ok and result["success"]
        lines.append(f"[{'OK ' if result['success'] else 'FAIL'}] add_option({name}) -> {result['msg']}")

    options = api.get_options()
    total = sum(o["probability"] for o in options)
    total_ok = abs(total - 1.0) < 1e-6
    ok = ok and total_ok
    lines.append(f"[{'OK ' if total_ok else 'FAIL'}] probability total = {total:.4f}")

    decision = api.decide()
    ok = ok and decision["success"]
    lines.append(
        f"[{'OK ' if decision['success'] else 'FAIL'}] decide -> "
        f"{decision.get('choice')} ({decision.get('probability', 0) * 100:.1f}%)"
    )

    # 分组：关掉一组 -> 该组全部 0%，其余组重新分配
    api.add_option("测试C", "乙组")
    groups = api.get_groups()
    has_group = any(g["name"] == "乙组" and g["count"] == 1 for g in groups)
    ok = ok and has_group
    lines.append(f"[{'OK ' if has_group else 'FAIL'}] 分组 -> {[g['name'] for g in groups]}")

    api.toggle_group("乙组", False)
    options = api.get_options()
    off_zero = all(
        o["probability"] == 0 for o in options if o["group"] == "乙组"
    )
    total_off = sum(o["probability"] for o in options)
    ok = ok and off_zero and abs(total_off - 1.0) < 1e-6
    lines.append(
        f"[{'OK ' if off_zero and abs(total_off - 1.0) < 1e-6 else 'FAIL'}] "
        f"关闭乙组 -> 组内 0% / 总计 {total_off:.4f}"
    )

    api.toggle_group("乙组", True)
    total_on = sum(o["probability"] for o in api.get_options())
    ok = ok and abs(total_on - 1.0) < 1e-6
    lines.append(f"[{'OK ' if abs(total_on - 1.0) < 1e-6 else 'FAIL'}] 重开乙组 -> 总计 {total_on:.4f}")

    lines.append("RESULT: " + ("PASS" if ok else "FAIL"))
    payload = "\n".join(lines) + "\n"

    for target in (
        os.path.join(_base_dir(), "selftest.log"),
        os.path.join(tempfile.gettempdir(), "LunchDecider-selftest.log"),
    ):
        try:
            with open(target, "w", encoding="utf-8") as fh:
                fh.write(payload)
            break
        except Exception:
            continue

    try:
        print(payload)
    except Exception:
        pass

    return 0 if ok else 1


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        sys.exit(selftest())
    main()
