# 今天中午吃什么？

一个帮你决定午饭吃什么的 Windows 小工具：把想吃的都列进去，按概率抽签。单文件 exe，双击即用，不需要安装 Python。

![主界面](docs/images/01-main.png)

## 它能做什么

- **随便抽** —— 点「帮我决定！」，弹出一个按概率切分的转盘，转盘停下就是答案。
- **概率看得见** —— 每个候选项一条概率条，长度、颜色、百分比一起表达「今晚有多少戏」。
- **锁定 / 改概率** —— 拨动右侧开关锁定某项的概率；直接点百分比数字就能手动输入，剩下的自动平分给其他项。
- **分组** —— 给候选项填个组名（不填就是「未分类」），一个开关关掉整组，那组就不参与抽签；分组行可以折叠。
- **名字、分组、概率都能就地改** —— 点一下那一格就变成输入框，Enter 保存，Esc 取消。
- **有反馈** —— 增删、锁定、落签会撒彩色纸屑；删除时那一行会撕开散成粒子；改概率时光雾一闪，数字重算完再清晰显示。
- **深色模式** —— 跟随系统，浅色暖白 / 深色近黑两套配色。

| 抽签结果 | 空列表 |
| --- | --- |
| ![结果](docs/images/02-result.png) | ![空状态](docs/images/03-empty.png) |

![深色](docs/images/04-dark.png)

## 直接使用

到 [Releases](../../releases) 或 `dist/` 下载 `LunchDecider.exe`，双击运行。

- 单文件即可，界面资源已打进 exe；候选项列表首次添加时自动生成在 exe 旁边（目录不可写时退到 `%APPDATA%\LunchDecider\options.json`）。
- 需要 WebView2 运行时：Windows 11 自带，Windows 10 通常随 Edge 已安装。
- 首次运行若被 SmartScreen 拦下，点「更多信息 → 仍要运行」。

详细说明见 [使用说明.md](使用说明.md)。

## 从源码运行

```bash
pip install pywebview
python lunch_app.py
```

需要 Python 3.9+ 与 pywebview。

## 打包成 exe

```bash
pip install pyinstaller
pyinstaller LunchDecider.spec --noconfirm --clean
```

产物在 `dist/LunchDecider.exe`。打包前记得删掉 `web/_shot_preview.html` 之类的临时文件，`datas` 会把整个 `web/` 目录塞进包里。

## 自检与测试

```bash
# 无窗口自检：检查界面资源是否打全、概率是否归一、分组开关是否生效
dist\LunchDecider.exe --selftest      # 结果写入同目录 selftest.log，退出码 0 = 通过

# 逻辑单元测试
python -m unittest test_logic -v
```

## 项目结构

```
lunch_app.py            pywebview 后端 + 概率/分组逻辑 + Api + --selftest
test_logic.py           15 个 unittest 用例
LunchDecider.spec       PyInstaller 打包配置（onefile）
version_info.txt        exe 版本信息
web/
  index.html            单页界面
  style.css             设计令牌 + 深色模式 + 动效
  script.js             渲染、概率编辑、转盘、粒子
  leibox/               用到的第三方交互组件（已打包为 IIFE，离线可用）
     ai-generating/     转盘转动时的点阵加载
     tactile-push-button/ 立体按压按钮
     transfer-glow/     改概率时的光雾
     ui-kit.js          组件挂载与样式覆盖
assets/                 应用图标（png / ico）
docs/images/            使用说明里的截图
使用说明.md              给最终用户的手册
```

## 第三方组件

`web/leibox/` 下的交互组件来自 [LeiBox](https://leibox.pantoria.cn)，按各组件自带许可使用；已用 esbuild 转成 IIFE bundle，以适配 pywebview 的 `file://` 环境。

---

A tiny Windows tool that decides your lunch by weighted lottery. Single-file exe, pywebview front-end, Python back-end. Supports groups, per-item probability, inline editing, dark mode and a spinning wheel with confetti.
