var TactilePushButton = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // web/leibox/tactile-push-button/TactilePushButtonEngine.js
  var TactilePushButtonEngine_exports = {};
  __export(TactilePushButtonEngine_exports, {
    mountTactilePushButton: () => mountTactilePushButton
  });

  // web/leibox/tactile-push-button/motion-runtime.js
  var fonts = /* @__PURE__ */ new Map();
  function createSurface(target, config, initial = {}) {
    let options = { ...initial };
    let destroyed = false;
    let scale = 1;
    const owner = target.ownerDocument;
    const browser = owner.defaultView;
    const element = owner.createElement("div");
    element.dataset.motionSurface = "";
    element.style.cssText = "display:block;position:relative;width:100%;min-width:0;overflow:hidden;isolation:isolate;";
    target.appendChild(element);
    const root = element.attachShadow({ mode: "open" });
    const style = owner.createElement("style");
    style.textContent = `:host{display:block}[hidden]{display:none!important}*{box-sizing:border-box}.motion-frame{position:relative;transform-origin:top left;overflow:hidden}.motion-body{position:relative;width:100%;min-height:100%;margin:0}.motion-body>.leibox-otp.otp-stage{height:var(--motion-height)}.motion-body>.leibox-share.share-stage{min-height:var(--motion-height)}:host([data-reduced-motion=true]) *{animation-duration:0s!important;animation-iteration-count:1!important;transition-duration:0s!important}` + config.css.replace(/(^|[,\s}>+~])(?:html|body)(?=[\s,{.#:[>])/g, "$1.motion-body").replace(/:root\b/g, ".motion-body").replace(/100(?:s|d|l)?vh/g, "var(--motion-height)").replace(/position\s*:\s*fixed/g, "position:absolute");
    const frame = owner.createElement("div");
    frame.className = "motion-frame";
    const body = owner.createElement("div");
    body.className = "motion-body";
    body.innerHTML = config.markup;
    frame.appendChild(body);
    root.append(style, frame);
    const frames = /* @__PURE__ */ new Set();
    const deferredFrames = /* @__PURE__ */ new Set();
    let painted = false;
    const timeouts = /* @__PURE__ */ new Set();
    const intervals = /* @__PURE__ */ new Set();
    const observers = /* @__PURE__ */ new Set();
    const cleanups = [];
    for (const rule of config.css.matchAll(/@font-face\s*\{([^}]+)\}/g)) {
      const name = rule[1].match(/font-family:\s*["']?([^;"']+)/)?.[1]?.trim();
      const source = rule[1].match(/src:\s*(url\([^)]*\))/)?.[1];
      if (!name || !source) continue;
      const key = `${name}:${source}`;
      let cached = fonts.get(key);
      if (!cached) {
        const face = new FontFace(name, source, { weight: "100 900" });
        owner.fonts.add(face);
        void face.load().catch(() => {
        });
        cached = { face, users: 0 };
        fonts.set(key, cached);
      }
      cached.users++;
      cleanups.push(() => {
        const entry = fonts.get(key);
        if (entry && --entry.users === 0) {
          owner.fonts.delete(entry.face);
          fonts.delete(key);
        }
      });
    }
    const ready = [];
    const listeners = [];
    const on = (target2, type, listener, settings) => {
      target2.addEventListener(type, listener, settings);
      listeners.push({ target: target2, type, listener, options: settings });
    };
    const requestFrame = (callback) => {
      if (destroyed) return 0;
      if (owner.hidden || painted && reduced()) {
        deferredFrames.add(callback);
        return 0;
      }
      const id = browser.requestAnimationFrame((time) => {
        frames.delete(id);
        painted = true;
        if (!destroyed) callback(time);
      });
      frames.add(id);
      return id;
    };
    const cancelFrame = (id) => {
      browser.cancelAnimationFrame(id);
      frames.delete(id);
    };
    const timeout = (callback, ms) => {
      const id = browser.setTimeout(() => {
        timeouts.delete(id);
        if (!destroyed) callback();
      }, ms);
      timeouts.add(id);
      return id;
    };
    const interval = (callback, ms) => {
      const id = browser.setInterval(() => {
        if (!destroyed) callback();
      }, ms);
      intervals.add(id);
      return id;
    };
    const clearTimeout = (id) => {
      browser.clearTimeout(id);
      timeouts.delete(id);
    };
    const clearInterval = (id) => {
      browser.clearInterval(id);
      intervals.delete(id);
    };
    const query = (selector) => selector === "body" || selector === "html" ? body : root.querySelector(selector);
    const document = new Proxy(owner, {
      get(original, key) {
        if (key === "body" || key === "documentElement") return body;
        if (key === "activeElement") return root.activeElement;
        if (key === "getElementById") return (id) => root.getElementById(id);
        if (key === "querySelector") return query;
        if (key === "querySelectorAll") return (selector) => root.querySelectorAll(selector);
        if (key === "addEventListener") return (type, listener, settings) => {
          if (type === "DOMContentLoaded") ready.push(listener);
          else on(owner, type, listener, settings);
        };
        if (key === "removeEventListener") return owner.removeEventListener.bind(owner);
        const value = Reflect.get(original, key, original);
        return typeof value === "function" ? value.bind(original) : value;
      }
    });
    const reduced = () => options.reducedMotion ?? browser.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const resume = () => {
      if (!owner.hidden && !reduced()) {
        const callbacks = [...deferredFrames];
        deferredFrames.clear();
        callbacks.forEach(requestFrame);
      }
    };
    on(owner, "visibilitychange", resume);
    const matchMedia = (query2) => {
      const media = browser.matchMedia(query2);
      return new Proxy(media, { get(original, key) {
        if (key === "matches" && query2.includes("prefers-reduced-motion")) return reduced();
        if (key === "addEventListener") return (type, listener) => on(media, type, listener);
        const value = Reflect.get(original, key, original);
        return typeof value === "function" ? value.bind(original) : value;
      } });
    };
    const window = new Proxy(browser, { get(original, key) {
      if (key === "document") return document;
      if (key === "innerWidth") return frame.offsetWidth;
      if (key === "innerHeight") return config.height;
      if (key === "requestAnimationFrame") return requestFrame;
      if (key === "cancelAnimationFrame") return cancelFrame;
      if (key === "setTimeout") return timeout;
      if (key === "clearTimeout") return clearTimeout;
      if (key === "setInterval") return interval;
      if (key === "clearInterval") return clearInterval;
      if (key === "matchMedia") return matchMedia;
      if (key === "addEventListener") return (type, listener, settings) => on(browser, type, listener, settings);
      const value = Reflect.get(original, key, original);
      return typeof value === "function" ? value.bind(original) : value;
    } });
    const resize = () => {
      const available = element.clientWidth || config.width;
      scale = config.responsive ? 1 : Math.min(1, available / config.width);
      const height = options.height ?? config.height;
      element.style.setProperty("--motion-height", `${height}px`);
      frame.style.width = `${config.responsive ? available : Math.max(config.width, available)}px`;
      frame.style.height = config.responsive ? "auto" : `${height}px`;
      frame.style.minHeight = config.responsive ? `${height}px` : "0";
      frame.style.transform = `scale(${scale})`;
      body.style.minHeight = `${height}px`;
      element.style.height = config.responsive ? "auto" : `${height * scale}px`;
      element.dataset.reducedMotion = String(reduced());
    };
    const resizeObserver = new browser.ResizeObserver(resize);
    resizeObserver.observe(element);
    resize();
    const TrackedResizeObserver = class extends browser.ResizeObserver {
      constructor(callback) {
        super(callback);
        observers.add(this);
      }
    };
    const TrackedIntersectionObserver = class extends browser.IntersectionObserver {
      constructor(callback, init) {
        super(callback, init);
        observers.add(this);
      }
    };
    const controller = {
      element,
      root,
      update(next) {
        if (destroyed) return;
        options = { ...options, ...next };
        resize();
        resume();
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        frames.forEach((id) => browser.cancelAnimationFrame(id));
        timeouts.forEach((id) => browser.clearTimeout(id));
        intervals.forEach((id) => browser.clearInterval(id));
        resizeObserver.disconnect();
        observers.forEach((observer) => observer.disconnect());
        listeners.forEach(({ target: target2, type, listener, options: options2 }) => target2.removeEventListener(type, listener, options2));
        cleanups.reverse().forEach((cleanup) => cleanup());
        root.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
        element.remove();
        frames.clear();
        deferredFrames.clear();
        timeouts.clear();
        intervals.clear();
      }
    };
    return {
      ...controller,
      controller,
      body,
      frame,
      document,
      window,
      on,
      reduced,
      requestAnimationFrame: requestFrame,
      cancelAnimationFrame: cancelFrame,
      setTimeout: timeout,
      clearTimeout,
      setInterval: interval,
      clearInterval,
      ResizeObserver: TrackedResizeObserver,
      IntersectionObserver: TrackedIntersectionObserver,
      matchMedia,
      addCleanup(cleanup) {
        cleanups.push(cleanup);
      },
      ready() {
        ready.splice(0).forEach((listener) => {
          const event = new Event("DOMContentLoaded");
          if (typeof listener === "function") listener.call(document, event);
          else listener.handleEvent(event);
        });
      },
      point(event) {
        const rect = frame.getBoundingClientRect();
        return { x: (event.clientX - rect.x) / scale, y: (event.clientY - rect.y) / scale };
      },
      rect(node) {
        const rect = node.getBoundingClientRect();
        const origin = frame.getBoundingClientRect();
        return { x: (rect.x - origin.x) / scale, y: (rect.y - origin.y) / scale, left: (rect.left - origin.left) / scale, top: (rect.top - origin.top) / scale, right: (rect.right - origin.left) / scale, bottom: (rect.bottom - origin.top) / scale, width: rect.width / scale, height: rect.height / scale };
      }
    };
  }

  // web/leibox/tactile-push-button/TactilePushButtonEngine.js
  function mountTactilePushButton(target, options = {}) {
    const scope = createSurface(target, { "markup": '\r\n<!-- \u6309\u94AE\u6839\u5143\u7D20\uFF1Atype="button" \u7528\u4E8E\u666E\u901A\u70B9\u51FB\u64CD\u4F5C\uFF1BCSS \u53D8\u91CF\u53EF\u5728\u6B64\u5143\u7D20\u4E0A\u8986\u76D6\u3002 -->\r\n<button type="button" class="tactile-button">\r\n  <!-- \u5916\u5C42\u8D1F\u8D23\u8868\u9762\u6295\u5F71\uFF0C\u60AC\u505C\u65F6\u6536\u8D77\u6295\u5F71\u3002 -->\r\n  <span class="button-outer">\r\n    <!-- \u5185\u5C42\u8D1F\u8D23\u8868\u9762\u6E10\u53D8\u3001\u5185\u9634\u5F71\u548C\u6309\u4E0B\u7F29\u653E\u3002 -->\r\n    <span class="button-inner">\r\n      <!-- \u4FEE\u6539\u4E0B\u65B9\u6587\u5B57\u5373\u53EF\uFF1B\u591A\u884C\u5185\u5BB9\u53EF\u76F4\u63A5\u6362\u884C\uFF0C\u4E5F\u53EF\u63D2\u5165 <br>\u3002 -->\r\n      <span>button</span>\r\n    </span>\r\n  </span>\r\n</button>\r\n', "css": '\r\n/*! Tactile Push Button \xB7 Community submission by \u5C11\u8343 (Douyin: \u5B9D\u9F99\u4F53\u80B2\u4F18\u54C1\u5C0F\u94FA). */\r\n/*\r\n * body\u5F00\u5934\u7684\u90E8\u5206\u662F\u6F14\u793A\u9875\u5E03\u5C40\uFF1A\u6309\u94AE\u5728\u6D45\u7070\u8272\u9875\u9762\u4E2D\u6C34\u5E73\u3001\u5782\u76F4\u5C45\u4E2D\u3002\r\n * \u590D\u5236\u5230\u5176\u4ED6\u9875\u9762\u65F6\uFF0C\u7EC4\u4EF6\u6837\u5F0F\u4ECE\u4E0B\u65B9\u7684 .tactile-button \u5F00\u59CB\u3002\r\n */\r\nbody {\r\n  width: 100%;\r\n  height: var(--motion-height, 100vh);\r\n  margin: 0;\r\n  padding: 0;\r\n  display: flex;\r\n  align-items: center;\r\n  justify-content: center;\r\n  font-size: 3rem;\r\n  background-color: rgba(225, 225, 225, 1);\r\n  font-family: "Inter", sans-serif;\r\n  -webkit-font-smoothing: antialiased;\r\n  -moz-osx-font-smoothing: grayscale;\r\n  overflow: hidden;\r\n}\r\n\r\n/*\r\n * \u6309\u94AE\u6839\u5143\u7D20\uFF1A\u53EF\u914D\u7F6E\u53D8\u91CF\u3001\u80F6\u56CA\u5F62\u5E95\u5EA7\u4E0E\u5E95\u5EA7\u6295\u5F71\u3002\r\n * \u53D8\u91CF\u53EF\u901A\u8FC7\u6309\u94AE\u7684 style \u5C5E\u6027\uFF0C\u6216\u5199\u5728\u672C\u6587\u4EF6\u4E4B\u540E\u7684\u4E13\u5C5E\u7C7B\u8986\u76D6\u3002\r\n * \u5185\u8FB9\u8DDD\u3001\u9634\u5F71\u7B49\u4F7F\u7528 em \u5355\u4F4D\uFF0C\u968F\u6309\u94AE\u5B57\u53F7\u6309\u6BD4\u4F8B\u53D8\u5316\u3002\r\n */\r\n.tactile-button {\r\n  /* \u5916\u89C2\u53C2\u6570\uFF1A\u5B57\u53F7\u548C\u5185\u8FB9\u8DDD\u4F7F\u7528\u6709\u6548 CSS \u5C3A\u5BF8\uFF0C\u989C\u8272\u4F7F\u7528\u6709\u6548 CSS \u989C\u8272\u503C\u3002 */\r\n  --button-font-size: 48px; /* \u6309\u94AE\u5B57\u53F7\uFF0C\u4E5F\u662F em \u5C3A\u5BF8\u7684\u7F29\u653E\u57FA\u51C6 */\r\n  --button-padding-x: 1.5em; /* \u6587\u5B57\u5DE6\u53F3\u4E24\u4FA7\u7684\u7559\u767D */\r\n  --button-padding-y: 1em; /* \u6587\u5B57\u4E0A\u4E0B\u4E24\u4FA7\u7684\u7559\u767D */\r\n  --button-surface-start: #e6e6e6; /* \u6309\u94AE\u8868\u9762\u6E10\u53D8\u7684\u8D77\u59CB\u8272\uFF0C\u4F4D\u4E8E\u5DE6\u4E0A\u65B9\u5411 */\r\n  --button-surface-end: #b4b4b4; /* \u6309\u94AE\u8868\u9762\u6E10\u53D8\u7684\u7ED3\u675F\u8272\uFF0C\u4F4D\u4E8E\u53F3\u4E0B\u65B9\u5411 */\r\n  --button-text-start: #191919; /* \u6587\u5B57\u6E10\u53D8\u7684\u8D77\u59CB\u8272 */\r\n  --button-text-end: #4b4b4b; /* \u6587\u5B57\u6E10\u53D8\u7684\u7ED3\u675F\u8272 */\r\n\r\n  /*\r\n   * \u52A8\u753B\u53C2\u6570\uFF1A\u4E24\u9879\u7F29\u653E\u500D\u7387\u5747\u9650\u5236\u5728 0.8\uFF5E1.05\uFF0C\u901F\u5EA6\u500D\u7387\u9650\u5236\u5728 0.25\uFF5E3\u3002\r\n   * \u4F7F\u7528\u53C2\u6570\u65F6\u7531 clamp() \u5C06\u8D8A\u754C\u6570\u503C\u9650\u5236\u5230\u6700\u8FD1\u7684\u7AEF\u70B9\u3002\r\n   * \u901F\u5EA6\u4E3A 1 \u65F6\uFF0C\u9634\u5F71\u8FC7\u6E21\u4E3A 300ms\uFF0C\u88C1\u526A\u4E0E\u7F29\u653E\u8FC7\u6E21\u4E3A 250ms\u3002\r\n   */\r\n  --button-press-scale: 0.93; /* \u6309\u4E0B\u65F6\u6574\u4E2A\u8868\u9762\u5C42\u7684\u7F29\u653E\u500D\u7387\uFF0C\u5305\u542B\u6587\u5B57 */\r\n  --button-hover-text-scale: 0.975; /* \u60AC\u505C\u65F6\u4EC5\u6587\u5B57\u5C42\u7684\u7F29\u653E\u500D\u7387 */\r\n  --button-motion-speed: 1; /* \u52A8\u753B\u901F\u5EA6\u500D\u7387\uFF1B\u6570\u503C\u8D8A\u5927\uFF0C\u8FC7\u6E21\u65F6\u95F4\u8D8A\u77ED */\r\n\r\n  /* \u6E05\u9664\u539F\u751F\u6309\u94AE\u5916\u89C2\uFF0C\u518D\u8BBE\u7F6E\u672C\u7EC4\u4EF6\u7684\u5B57\u4F53\u3001\u5F62\u72B6\u4E0E\u6307\u9488\u6837\u5F0F\u3002 */\r\n  all: unset;\r\n  font-size: var(--button-font-size);\r\n  font-family: "Inter", sans-serif;\r\n  cursor: pointer;\r\n  -webkit-tap-highlight-color: rgba(0, 0, 0, 0);\r\n  position: relative;\r\n  border-radius: 999vw;\r\n  background-color: rgba(0, 0, 0, 0.75);\r\n  box-shadow: -0.15em -0.15em 0.15em -0.075em rgba(5, 5, 5, 0.25),\r\n    0.0375em 0.0375em 0.0675em 0 rgba(5, 5, 5, 0.1);\r\n}\r\n\r\n/*\r\n * \u5E95\u5EA7\u5468\u56F4\u7684\u67D4\u5316\u6697\u8FB9\uFF1A\u5411\u56DB\u5468\u6269\u5C55 0.15em\uFF0C\u5E76\u7528\u6B63\u7247\u53E0\u5E95\u878D\u5165\u9875\u9762\u80CC\u666F\u3002\r\n * \u6B64\u5C42\u4EC5\u8D1F\u8D23\u88C5\u9970\uFF0C\u9F20\u6807\u4E0E\u89E6\u6478\u4E8B\u4EF6\u4EA4\u7531\u6309\u94AE\u63A5\u6536\u3002\r\n */\r\n.tactile-button::after {\r\n  pointer-events: none;\r\n  content: "";\r\n  position: absolute;\r\n  z-index: 0;\r\n  width: calc(100% + 0.3em);\r\n  height: calc(100% + 0.3em);\r\n  top: -0.15em;\r\n  left: -0.15em;\r\n  border-radius: inherit;\r\n  background: linear-gradient(\r\n    -135deg,\r\n    rgba(5, 5, 5, 0.5),\r\n    transparent 20%,\r\n    transparent 100%\r\n  );\r\n  filter: blur(0.0125em);\r\n  opacity: 0.25;\r\n  mix-blend-mode: multiply;\r\n}\r\n\r\n/* \u5916\u5C42\uFF1A\u7528\u8D34\u8FD1\u5E95\u90E8\u7684\u7EC6\u9634\u5F71\u4E0E\u53F3\u4E0B\u65B9\u6295\u5F71\uFF0C\u8868\u73B0\u6309\u94AE\u8868\u9762\u7684\u62AC\u8D77\u9AD8\u5EA6\u3002 */\r\n.tactile-button .button-outer {\r\n  display: block;\r\n  position: relative;\r\n  z-index: 1;\r\n  border-radius: inherit;\r\n  transition: box-shadow calc(300ms / clamp(0.25, var(--button-motion-speed), 3)) ease;\r\n  will-change: box-shadow;\r\n  box-shadow: 0 0.05em 0.05em -0.01em rgba(5, 5, 5, 1),\r\n    0 0.01em 0.01em -0.01em rgba(5, 5, 5, 0.5),\r\n    0.15em 0.3em 0.1em -0.01em rgba(5, 5, 5, 0.25);\r\n}\r\n\r\n/* \u60AC\u505C\u65F6\u5C06\u5916\u5C42\u6295\u5F71\u6536\u81F3\u96F6\uFF0C\u914D\u5408\u5185\u5C42\u6697\u90E8\u5F62\u6210\u4E0B\u6C89\u6548\u679C\u3002 */\r\n.tactile-button:hover .button-outer {\r\n  box-shadow: 0 0 0 0 rgba(5, 5, 5, 1), 0 0 0 0 rgba(5, 5, 5, 0.5),\r\n    0 0 0 0 rgba(5, 5, 5, 0.25);\r\n}\r\n\r\n/* \u5185\u5C42\uFF1A\u627F\u8F7D\u8868\u9762\u6E10\u53D8\u3001\u6587\u5B57\u7559\u767D\u3001\u5185\u9634\u5F71\uFF0C\u4EE5\u53CA\u6309\u4E0B\u65F6\u7684\u6574\u4F53\u7F29\u653E\u3002 */\r\n.tactile-button .button-inner {\r\n  display: block;\r\n  position: relative;\r\n  z-index: 1;\r\n  border-radius: inherit;\r\n  padding: var(--button-padding-y) var(--button-padding-x);\r\n  background-image: linear-gradient(\r\n    135deg,\r\n    var(--button-surface-start),\r\n    var(--button-surface-end)\r\n  );\r\n  transition: box-shadow calc(300ms / clamp(0.25, var(--button-motion-speed), 3)) ease, clip-path calc(250ms / clamp(0.25, var(--button-motion-speed), 3)) ease,\r\n    background-image calc(250ms / clamp(0.25, var(--button-motion-speed), 3)) ease, transform calc(250ms / clamp(0.25, var(--button-motion-speed), 3)) ease;\r\n  will-change: box-shadow, clip-path, background-image, transform;\r\n  overflow: clip;\r\n  /* \u521D\u59CB\u88C1\u526A\u6CBF\u80F6\u56CA\u5916\u7F18\u5C55\u5F00\uFF1B\u60AC\u505C\u65F6\u4ECE\u56DB\u8FB9\u5411\u5185\u6536\u7F29\u3002 */\r\n  clip-path: inset(0 0 0 0 round 999vw);\r\n  /*\r\n   * \u4E03\u5C42\u5185\u9634\u5F71\u5171\u540C\u6784\u6210\u8868\u9762\u8D28\u611F\uFF1B\u60AC\u505C\u524D\u540E\u4FDD\u6301\u76F8\u540C\u7684\u5C42\u6570\u3001\u987A\u5E8F\u548C inset \u7C7B\u578B\uFF0C\r\n   * \u8BA9\u6D4F\u89C8\u5668\u9010\u5C42\u8BA1\u7B97\u9634\u5F71\u8FC7\u6E21\u3002\u521D\u59CB\u5C3A\u5BF8\u4E3A\u96F6\u7684\u5C42\u7528\u4E8E\u8854\u63A5\u60AC\u505C\u65F6\u51FA\u73B0\u7684\u6697\u90E8\u3002\r\n   */\r\n  box-shadow:\r\n        /* \u7B2C\u4E00\u5C42\uFF1A\u5DE6\u4E0A\u8FD1\u7F18\u6697\u90E8\u7684\u521D\u59CB\u96F6\u5C3A\u5BF8 */ 0 0 0 0 inset rgba(5, 5, 5, 0.1),\r\n    /* \u7B2C\u4E8C\u5C42\uFF1A\u53F3\u4E0B\u8FB9\u7F18\u7684\u7EC6\u7A84\u6697\u90E8 */ -0.05em -0.05em 0.05em 0 inset rgba(5, 5, 5, 0.25),\r\n    /* \u7B2C\u4E09\u5C42\uFF1A\u5DE6\u4E0A\u5BBD\u6697\u90E8\u7684\u521D\u59CB\u96F6\u5C3A\u5BF8 */ 0 0 0 0 inset rgba(5, 5, 5, 0.1),\r\n    /* \u7B2C\u56DB\u5C42\uFF1A\u6CBF\u5185\u7F18\u6269\u6563\u7684\u67D4\u548C\u4EAE\u8FB9 */ 0 0 0.05em 0.2em inset rgba(255, 255, 255, 0.25),\r\n    /* \u7B2C\u4E94\u5C42\uFF1A\u5DE6\u4E0A\u8FB9\u7F18\u7684\u660E\u4EAE\u9AD8\u5149 */ 0.025em 0.05em 0.1em 0 inset rgba(255, 255, 255, 1),\r\n    /* \u7B2C\u516D\u5C42\uFF1A\u5DE6\u4E0A\u533A\u57DF\u7684\u67D4\u548C\u8865\u5149 */ 0.12em 0.12em 0.12em inset rgba(255, 255, 255, 0.25),\r\n    /* \u7B2C\u4E03\u5C42\uFF1A\u53F3\u4E0B\u533A\u57DF\u7684\u5BBD\u6697\u90E8 */ -0.075em -0.25em 0.25em 0.1em inset rgba(5, 5, 5, 0.25);\r\n}\r\n\r\n/* \u60AC\u505C\u65F6\u56DB\u8FB9\u5404\u5411\u5185\u88C1\u526A 1\uFF5E2px\uFF0C\u540C\u65F6\u8C03\u6574\u5185\u9634\u5F71\uFF0C\u9732\u51FA\u6DF1\u8272\u5E95\u5EA7\u3002 */\r\n.tactile-button:hover .button-inner {\r\n  clip-path: inset(\r\n    clamp(1px, 0.0625em, 2px) clamp(1px, 0.0625em, 2px)\r\n    clamp(1px, 0.0625em, 2px) clamp(1px, 0.0625em, 2px) round 999vw\r\n  );\r\n\r\n  box-shadow:\r\n    /* \u7B2C\u4E00\u5C42\uFF1A\u589E\u5F3A\u5DE6\u4E0A\u8FD1\u7F18\u6697\u90E8 */ 0.1em 0.15em 0.05em 0 inset rgba(5, 5, 5, 0.75),\r\n    /* \u7B2C\u4E8C\u5C42\uFF1A\u8C03\u6574\u53F3\u4E0B\u7EC6\u6697\u8FB9\u7684\u504F\u79FB\u4E0E\u5BBD\u5EA6 */ -0.025em -0.03em 0.05em 0.025em inset rgba(5, 5, 5, 0.5),\r\n    /* \u7B2C\u4E09\u5C42\uFF1A\u5C55\u5F00\u5DE6\u4E0A\u5BBD\u6697\u90E8\uFF0C\u5F62\u6210\u51F9\u9677\u611F */ 0.25em 0.25em 0.2em 0 inset rgba(5, 5, 5, 0.5),\r\n    /* \u7B2C\u56DB\u5C42\uFF1A\u6269\u5927\u5185\u7F18\u4EAE\u8FB9\u5E76\u964D\u4F4E\u4E0D\u900F\u660E\u5EA6 */ 0 0 0.05em 0.5em inset rgba(255, 255, 255, 0.15),\r\n    /* \u7B2C\u4E94\u5C42\uFF1A\u5C06\u5DE6\u4E0A\u660E\u4EAE\u9AD8\u5149\u6536\u81F3\u96F6 */ 0 0 0 0 inset rgba(255, 255, 255, 1),\r\n    /* \u7B2C\u516D\u5C42\uFF1A\u4FDD\u7559\u5DE6\u4E0A\u67D4\u548C\u8865\u5149 */ 0.12em 0.12em 0.12em inset rgba(255, 255, 255, 0.25),\r\n    /* \u7B2C\u4E03\u5C42\uFF1A\u6536\u7D27\u53F3\u4E0B\u5BBD\u6697\u90E8 */ -0.075em -0.12em 0.2em 0.1em inset rgba(5, 5, 5, 0.25);\r\n}\r\n\r\n/* \u6587\u5B57\u5C42\uFF1A\u5C45\u4E2D\u663E\u793A\u591A\u884C\u5185\u5BB9\uFF0C\u5E76\u5C06\u6E10\u53D8\u80CC\u666F\u88C1\u526A\u6210\u6587\u5B57\u5F62\u72B6\u3002 */\r\n.tactile-button .button-inner span {\r\n  /* \u4FDD\u7559\u6587\u672C\u4E2D\u7684\u6362\u884C\u4E0E\u7A7A\u683C\uFF1B\u53EF\u5728\u6700\u5185\u5C42 span \u4E2D\u76F4\u63A5\u6362\u884C\u6216\u63D2\u5165 <br>\u3002 */\r\n  white-space: pre-wrap;\r\n  text-align: center;\r\n  position: relative;\r\n  z-index: 4;\r\n  font-family: "Inter", sans-serif;\r\n  letter-spacing: -0.05em;\r\n  font-weight: 500;\r\n  /* \u5C06\u5B57\u8272\u8BBE\u4E3A\u900F\u660E\uFF0C\u4F7F\u4E0B\u65B9\u7684\u6587\u5B57\u6E10\u53D8\u53EF\u89C1\u3002 */\r\n  color: rgba(0, 0, 0, 0);\r\n  background-image: linear-gradient(\r\n    135deg,\r\n    var(--button-text-start),\r\n    var(--button-text-end)\r\n  );\r\n  -webkit-background-clip: text;\r\n  background-clip: text;\r\n  transition: transform calc(250ms / clamp(0.25, var(--button-motion-speed), 3)) ease;\r\n  display: block;\r\n  will-change: transform;\r\n  text-shadow: rgba(0, 0, 0, 0.1) 0 0 0.1em;\r\n  -webkit-user-select: none;\r\n  -moz-user-select: none;\r\n  -ms-user-select: none;\r\n  user-select: none;\r\n}\r\n\r\n/* \u60AC\u505C\u65F6\u7F29\u653E\u6587\u5B57\uFF0C\u8868\u9762\u5C42\u7EE7\u7EED\u7531\u5185\u9634\u5F71\u548C\u88C1\u526A\u8868\u73B0\u4E0B\u6C89\u3002 */\r\n.tactile-button:hover .button-inner span {\r\n  transform: scale(clamp(0.8, var(--button-hover-text-scale), 1.05));\r\n}\r\n\r\n/*\r\n * \u6FC0\u6D3B\u671F\u95F4\u7F29\u653E\u6574\u4E2A\u8868\u9762\u5C42\uFF0C\u9ED8\u8BA4\u500D\u7387\u4E3A 0.93\u3002\r\n * \u9F20\u6807\u540C\u65F6\u5904\u4E8E\u60AC\u505C\u72B6\u6001\u65F6\uFF0C\u6587\u5B57\u5C42\u8FD8\u4F1A\u53E0\u52A0\u81EA\u8EAB\u7684\u60AC\u505C\u7F29\u653E\u3002\r\n */\r\n.tactile-button:active .button-inner {\r\n  transform: scale(clamp(0.8, var(--button-press-scale), 1.05));\r\n}\r\n\r\n/* \u663E\u793A\u952E\u76D8\u64CD\u4F5C\u6240\u9700\u7684\u7126\u70B9\u8F6E\u5ED3\uFF0C\u4FBF\u4E8E\u5B9A\u4F4D\u5F53\u524D\u6309\u94AE\u3002 */\r\n.tactile-button:focus-visible {\r\n  outline: 3px solid #23785c;\r\n  outline-offset: 0.2em;\r\n}\r\n\r\n/* \u7CFB\u7EDF\u542F\u7528\u201C\u51CF\u5C11\u52A8\u6001\u6548\u679C\u201D\u65F6\uFF0C\u72B6\u6001\u6837\u5F0F\u7ACB\u5373\u5207\u6362\uFF0C\u5173\u95ED\u8FC7\u6E21\u52A8\u753B\u3002 */\r\n@media (prefers-reduced-motion: reduce) {\r\n  .tactile-button .button-outer,\r\n  .tactile-button .button-inner,\r\n  .tactile-button .button-inner span {\r\n    transition: none;\r\n  }\r\n}\r\n  ', "width": 720, "height": 540, "responsive": false }, options);
    const { document, window, requestAnimationFrame, cancelAnimationFrame, setTimeout, clearTimeout, setInterval, clearInterval, ResizeObserver, IntersectionObserver, matchMedia } = scope;
    scope.ready();
    return scope.controller;
  }
  return __toCommonJS(TactilePushButtonEngine_exports);
})();
