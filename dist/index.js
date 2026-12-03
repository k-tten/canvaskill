/******/ (() => { // webpackBootstrap
/******/ 	"use strict";
/******/ 	var __webpack_modules__ = ({

/***/ "./src/BaseWindow.ts":
/*!***************************!*\
  !*** ./src/BaseWindow.ts ***!
  \***************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   BaseWindow: () => (/* binding */ BaseWindow),
/* harmony export */   html: () => (/* binding */ html)
/* harmony export */ });
/* harmony import */ var _Vector2__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! ./Vector2 */ "./src/Vector2.ts");

class BaseWindow {
    static instances = [];
    static #zIndexCounter = 1;
    static #active = null;
    static #taskbar = null;
    static WINDOW_MIN_WIDTH = 192;
    static WINDOW_MIN_HEIGHT = 24;
    static #LISTENERS = new Map();
    static {
        ["click", "mouseleave", "mouseup", "mousemove"].forEach((event) => {
            const listeners = new Map();
            BaseWindow.#LISTENERS.set(event, listeners);
            document.addEventListener(event, (e) => listeners.forEach((l) => l(e)));
        });
        window.addEventListener("resize", () => {
            BaseWindow.instances.forEach((instance) => {
                if (instance.#restoreBounds) {
                    if (instance.#boundsAnimation)
                        instance.#cancelAnimation();
                    instance.#fillViewport();
                }
            });
        });
    }
    #position;
    #dimensions;
    #hidden;
    #container;
    #taskbarButton;
    #restoreBounds = null;
    #minimized = false;
    #closed = false;
    #animation = null;
    #boundsAnimation = false;
    #isDragging = { title: false, r: false, l: false, t: false, b: false };
    #last = {
        title: { x: 0, y: 0 },
        l: { x: 0, y: 0, l: 0, w: 0 },
        t: { x: 0, y: 0, t: 0, h: 0 },
    };
    constructor(position, dimensions, options = {}) {
        this.#container = html `
            <div class="window" tabindex="-1">
                <article class="window-container">
                    <header class="window-header">
                        <i class="window-icon"></i>
                        <h4 class="window-title"></h4>
                        <div class="window-controls">
                            <button type="button" class="window-control window-minimize" aria-label="Minimize"><span aria-hidden="true"></span></button>
                            <button type="button" class="window-control window-maximize" aria-label="Maximize"><span aria-hidden="true"></span></button>
                            <button type="button" class="window-control window-close" aria-label="Close"><span aria-hidden="true"></span></button>
                        </div>
                    </header>
                    <main class="window-content"></main>
                </article>
                ${["r", "l", "t", "b", "tr", "tl", "br", "bl"].map((d) => `<div class="trigger ${d}"></div>`).join("")}
            </div>
        `;
        this.#taskbarButton = this.#createTaskbarButton(options.bar);
        this.#setupBar(options.bar);
        this.#setupContent(options.content ?? "");
        this.#setupMovement(options.movable ?? false);
        this.#setupResize(options.resizable ?? false);
        if (options.movable || options.resizable)
            this.#setupDragListeners();
        this.position = position;
        this.dimensions = dimensions;
        this.hidden = false;
        ["mousedown", "touchstart", "pointerdown", "focusin", "click"].forEach((evt) => {
            this.#container.addEventListener(evt, () => this.bringToFront());
        });
        document.body.appendChild(this.#container);
        BaseWindow.instances.push(this);
        this.bringToFront();
    }
    #setupBar(bar) {
        const header = this.#qs(".window-header");
        if (!bar)
            return header.remove();
        this.#container.classList.add("window-has-bar");
        const iconEl = this.#qs(".window-icon");
        const titleEl = this.#qs(".window-title");
        if (bar.icon)
            iconEl.append(bar.icon instanceof HTMLElement ? bar.icon : bar.icon.toString());
        else
            iconEl.remove();
        if (bar.title)
            titleEl.textContent = bar.title;
        const setupButton = (selector, enabled, action) => {
            const button = this.#qs(selector);
            if (enabled)
                button.addEventListener("click", action);
            else
                button.remove();
        };
        setupButton(".window-minimize", bar.minimize, () => this.minimize());
        setupButton(".window-maximize", bar.maximize, () => {
            if (this.maximized)
                this.restore();
            else
                this.maximize();
        });
        setupButton(".window-close", bar.close, () => this.close());
    }
    #setupContent(content) {
        this.#qs(".window-content").append(content instanceof HTMLElement ? content : content.toString());
    }
    #setupMovement(movable) {
        const header = this.#qs(".window-header");
        if (!movable || !header)
            return;
        header.classList.add("window-movable");
        header.addEventListener("mousedown", (event) => {
            if (event.button !== 0 || this.maximized || event.target.closest("button, a, input, select, textarea"))
                return;
            this.#cancelAnimation();
            this.#isDragging.title = true;
            this.#last.title = { x: event.clientX, y: event.clientY };
        });
    }
    #setupDragListeners() {
        const reset = this.#resetDragging.bind(this);
        BaseWindow.#LISTENERS.get("click").set(this, reset);
        BaseWindow.#LISTENERS.get("mouseup").set(this, reset);
        BaseWindow.#LISTENERS.get("mouseleave").set(this, reset);
        BaseWindow.#LISTENERS.get("mousemove").set(this, (e) => this.#drag(e));
    }
    #setupResize(resizable) {
        if (!resizable)
            return this.#all(".trigger").forEach((el) => el.remove());
        const bind = (sel, flags) => this.#qs(sel).addEventListener("mousedown", (event) => {
            if (event.button !== 0 || this.maximized)
                return;
            this.#cancelAnimation();
            flags.forEach((f) => (this.#isDragging[f] = true));
        });
        bind(".trigger.r", ["r"]);
        bind(".trigger.l", ["l"]);
        bind(".trigger.t", ["t"]);
        bind(".trigger.b", ["b"]);
        bind(".trigger.tr", ["t", "r"]);
        bind(".trigger.tl", ["t", "l"]);
        bind(".trigger.br", ["b", "r"]);
        bind(".trigger.bl", ["b", "l"]);
    }
    #drag(e) {
        if (this.#isDragging.title) {
            const { top, left } = this.#container.getBoundingClientRect();
            this.x = Math.max(left + e.clientX - this.#last.title.x, 0);
            this.y = Math.max(top + e.clientY - this.#last.title.y, 0);
            this.#last.title = { x: e.clientX, y: e.clientY };
        }
        const rect = this.#container.getBoundingClientRect();
        if (this.#isDragging.r)
            this.width = Math.max(e.clientX - rect.left, BaseWindow.WINDOW_MIN_WIDTH);
        if (this.#isDragging.b)
            this.height = Math.max(e.clientY - rect.top, this.#minHeight);
        if (this.#isDragging.l) {
            if (!this.#last.l.x)
                Object.assign(this.#last.l, {
                    x: e.clientX,
                    y: e.clientY,
                    l: rect.left,
                    w: parseInt(window.getComputedStyle(this.#container).width),
                });
            const l = Math.max(rect.left + e.clientX - this.#last.l.x, 0);
            const w = Math.max(this.#last.l.l + this.#last.l.w - l, BaseWindow.WINDOW_MIN_WIDTH);
            if (l < l + w - BaseWindow.WINDOW_MIN_WIDTH) {
                this.#last.l.x = e.clientX;
                this.#last.l.y = e.clientY;
                this.x = l;
                this.width = w;
            }
        }
        if (this.#isDragging.t) {
            if (!this.#last.t.x)
                Object.assign(this.#last.t, {
                    x: e.clientX,
                    y: e.clientY,
                    t: rect.top,
                    h: parseInt(window.getComputedStyle(this.#container).height),
                });
            const t = Math.max(rect.top + e.clientY - this.#last.t.y, 0);
            const h = Math.max(this.#last.t.t + this.#last.t.h - t, this.#minHeight);
            if (t < t + h - this.#minHeight) {
                this.#last.t.x = e.clientX;
                this.#last.t.y = e.clientY;
                this.y = t;
                this.height = h;
            }
        }
    }
    get #minHeight() {
        return this.#container.classList.contains("window-has-bar") ? 34 : BaseWindow.WINDOW_MIN_HEIGHT;
    }
    #resetDragging() {
        this.#isDragging = { title: false, r: false, l: false, t: false, b: false };
        this.#last = {
            title: { x: 0, y: 0 },
            l: { x: 0, y: 0, l: 0, w: 0 },
            t: { x: 0, y: 0, t: 0, h: 0 },
        };
    }
    bringToFront() {
        if (this.hidden || this.#closed || !BaseWindow.instances.includes(this))
            return;
        if (BaseWindow.#active) {
            BaseWindow.#active.#container.classList.remove("window-active");
            BaseWindow.#active.#taskbarButton.setAttribute("aria-pressed", "false");
        }
        BaseWindow.#active = this;
        this.#container.classList.add("window-active");
        this.#taskbarButton.setAttribute("aria-pressed", "true");
        BaseWindow.#zIndexCounter++;
        this.#container.style.zIndex = String(BaseWindow.#zIndexCounter);
    }
    static #activateNext() {
        if (BaseWindow.#active) {
            BaseWindow.#active.#container.classList.remove("window-active");
            BaseWindow.#active.#taskbarButton.setAttribute("aria-pressed", "false");
        }
        BaseWindow.#active = null;
        const next = BaseWindow.instances
            .filter((instance) => !instance.hidden)
            .sort((a, b) => Number(b.#container.style.zIndex) - Number(a.#container.style.zIndex))[0];
        next?.bringToFront();
    }
    get minimized() {
        return this.#minimized;
    }
    get maximized() {
        return this.#restoreBounds !== null;
    }
    minimize() {
        if (this.#minimized || this.hidden || this.#closed)
            return;
        this.#cancelAnimation();
        const from = this.#container.getBoundingClientRect();
        const target = this.#taskbarButton.getBoundingClientRect();
        const hadFocus = this.#container.contains(document.activeElement);
        this.#minimized = true;
        this.#setHidden(true, true);
        if (hadFocus)
            this.#taskbarButton.focus();
        this.#animate(this.#towardsRect(from, target), () => {
            this.#container.hidden = true;
        });
    }
    maximize() {
        if (this.maximized || this.#closed)
            return;
        const from = this.hidden ? null : this.#container.getBoundingClientRect();
        this.#cancelAnimation();
        if (this.hidden)
            this.#container.hidden = true;
        this.#resetDragging();
        this.#restoreBounds = {
            position: new _Vector2__WEBPACK_IMPORTED_MODULE_0__.Vector2(this.x, this.y),
            dimensions: new _Vector2__WEBPACK_IMPORTED_MODULE_0__.Vector2(this.hidden ? this.width : this.#container.offsetWidth, this.hidden ? this.height : this.#container.offsetHeight),
        };
        this.#container.classList.add("window-maximized");
        this.#fillViewport();
        this.#updateMaximizeButton();
        if (from)
            this.#animateBounds(from);
    }
    restore() {
        if (this.#closed)
            return;
        if (this.#minimized) {
            const from = this.#taskbarButton.getBoundingClientRect();
            this.#setHidden(false);
            const target = this.#container.getBoundingClientRect();
            this.#animate(this.#towardsRect(target, from).reverse());
            return;
        }
        if (!this.#restoreBounds)
            return;
        const from = this.hidden ? null : this.#container.getBoundingClientRect();
        this.#cancelAnimation();
        const bounds = this.#restoreBounds;
        this.#restoreBounds = null;
        this.#container.classList.remove("window-maximized");
        this.position = bounds.position;
        this.dimensions = bounds.dimensions;
        this.#updateMaximizeButton();
        if (from)
            this.#animateBounds(from);
    }
    #fillViewport() {
        this.position = new _Vector2__WEBPACK_IMPORTED_MODULE_0__.Vector2(0, 0);
        this.dimensions = new _Vector2__WEBPACK_IMPORTED_MODULE_0__.Vector2(window.innerWidth, Math.max(0, window.innerHeight - (BaseWindow.#taskbar?.offsetHeight ?? 0)));
    }
    #createTaskbarButton(bar) {
        if (!BaseWindow.#taskbar) {
            const taskbar = document.createElement("nav");
            taskbar.className = "taskbar";
            taskbar.setAttribute("aria-label", "Open windows");
            document.body.appendChild(taskbar);
            BaseWindow.#taskbar = taskbar;
        }
        const button = document.createElement("button");
        button.type = "button";
        button.className = "taskbar-window";
        button.setAttribute("aria-pressed", "false");
        if (bar?.icon) {
            const icon = document.createElement("span");
            icon.className = "taskbar-icon";
            icon.setAttribute("aria-hidden", "true");
            icon.append(bar.icon instanceof HTMLElement ? bar.icon.cloneNode(true) : bar.icon);
            button.append(icon);
        }
        const title = document.createElement("span");
        title.className = "taskbar-title";
        title.textContent = bar?.title || "Window";
        button.append(title);
        button.addEventListener("click", () => {
            if (this.#minimized)
                this.restore();
            else if (this.hidden)
                this.hidden = false;
            else
                this.bringToFront();
        });
        BaseWindow.#taskbar.append(button);
        return button;
    }
    #cancelAnimation() {
        this.#animation?.cancel();
        this.#animation = null;
        this.#boundsAnimation = false;
    }
    #animate(keyframes, onFinish) {
        this.#cancelAnimation();
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || typeof this.#container.animate !== "function") {
            onFinish?.();
            return;
        }
        const animation = this.#container.animate(keyframes, { duration: 220, easing: "cubic-bezier(0.2, 0, 0, 1)" });
        this.#animation = animation;
        animation.onfinish = () => {
            if (this.#animation !== animation)
                return;
            this.#animation = null;
            this.#boundsAnimation = false;
            onFinish?.();
        };
    }
    #towardsRect(from, target) {
        const x = target.left + target.width / 2 - (from.left + from.width / 2);
        const y = target.top + target.height / 2 - (from.top + from.height / 2);
        const scaleX = target.width / Math.max(from.width, 1);
        const scaleY = target.height / Math.max(from.height, 1);
        return [
            { transform: "none", opacity: 1 },
            { transform: `translate(${x}px, ${y}px) scale(${scaleX}, ${scaleY})`, opacity: 0 },
        ];
    }
    #animateBounds(from) {
        const target = this.#container.getBoundingClientRect();
        this.#animate([
            { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` },
            { left: `${target.left}px`, top: `${target.top}px`, width: `${target.width}px`, height: `${target.height}px` },
        ]);
        this.#boundsAnimation = this.#animation !== null;
    }
    #updateMaximizeButton() {
        const button = this.#qs(".window-maximize");
        if (button)
            button.setAttribute("aria-label", this.maximized ? "Restore" : "Maximize");
    }
    get x() {
        return this.#position.x;
    }
    set x(x) {
        this.#position.x = x;
        this.#container.style.left = `${x}px`;
    }
    get y() {
        return this.#position.y;
    }
    set y(y) {
        this.#position.y = y;
        this.#container.style.top = `${y}px`;
    }
    get position() {
        return this.#position;
    }
    set position(pos) {
        this.#position = pos;
        this.#container.style.left = `${pos.x}px`;
        this.#container.style.top = `${pos.y}px`;
    }
    get width() {
        return this.#dimensions.x;
    }
    set width(w) {
        this.#dimensions.x = w;
        this.#container.style.width = `${w}px`;
    }
    get height() {
        return this.#dimensions.y;
    }
    set height(h) {
        this.#dimensions.y = h;
        this.#container.style.height = `${h}px`;
    }
    get dimensions() {
        return this.#dimensions;
    }
    set dimensions(d) {
        this.#dimensions = d;
        this.#container.style.width = `${d.x}px`;
        this.#container.style.height = `${d.y}px`;
    }
    get hidden() {
        return this.#hidden;
    }
    set hidden(hidden) {
        if (this.#closed)
            return;
        this.#setHidden(hidden);
    }
    #setHidden(hidden, deferDom = false) {
        this.#cancelAnimation();
        this.#hidden = hidden;
        if (!hidden)
            this.#minimized = false;
        this.#container.hidden = hidden && !deferDom;
        this.#container.inert = hidden;
        this.#container.setAttribute("aria-hidden", String(hidden));
        this.#container.classList.toggle("show-window", !hidden);
        this.#container.classList.toggle("hide-window", hidden && !deferDom);
        if (hidden) {
            this.#resetDragging();
            if (BaseWindow.#active === this)
                BaseWindow.#activateNext();
        }
        else {
            this.bringToFront();
        }
    }
    getContainer() {
        return this.#container;
    }
    close() {
        if (this.#closed)
            return;
        const visible = !this.hidden;
        const hadFocus = this.#container.contains(document.activeElement);
        this.#closed = true;
        this.#setHidden(true, visible);
        this.#taskbarButton.remove();
        if (hadFocus && BaseWindow.#active)
            BaseWindow.#active.#container.focus();
        if (visible) {
            this.#animate([
                { transform: "none", opacity: 1 },
                { transform: "scale(0.95)", opacity: 0 },
            ], () => this.#destroy());
        }
        else {
            this.#destroy();
        }
    }
    #destroy() {
        BaseWindow.instances = BaseWindow.instances.filter((w) => w !== this);
        BaseWindow.#LISTENERS.forEach((listeners) => listeners.delete(this));
        this.#container.remove();
        this.#container.replaceChildren();
    }
    #qs(sel) {
        return this.#container.querySelector(sel);
    }
    #all(sel) {
        return this.#container.querySelectorAll(sel);
    }
}
function html(strings, ...values) {
    return new DOMParser().parseFromString(String.raw({ raw: strings }, ...values), "text/html").body.firstChild;
}



/***/ }),

/***/ "./src/Vector2.ts":
/*!************************!*\
  !*** ./src/Vector2.ts ***!
  \************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   Vector2: () => (/* binding */ Vector2)
/* harmony export */ });
class Vector2 {
    static ORDER = 2;
    #coords;
    constructor(x, y) {
        this.#coords = [x ?? 0, y ?? 0];
    }
    *[Symbol.iterator]() {
        yield* this.#coords;
    }
    add(x, y) {
        if (Vector2.isVector2(x)) {
            this.x += x.x;
            this.y += x.y;
        }
        else {
            this.x += x;
            this.y += y ?? x;
        }
        return this;
    }
    subtract(x, y) {
        if (Vector2.isVector2(x)) {
            this.x -= x.x;
            this.y -= x.y;
        }
        else {
            this.x -= x;
            this.y -= y ?? x;
        }
        return this;
    }
    multiply(x, y) {
        if (Vector2.isVector2(x)) {
            this.x *= x.x;
            this.y *= x.y;
        }
        else {
            this.x *= x;
            this.y *= y ?? x;
        }
        return this;
    }
    divide(x, y) {
        if (Vector2.isVector2(x)) {
            this.x /= x.x;
            this.y /= x.y;
        }
        else {
            this.x /= x;
            this.y /= y ?? x;
        }
        return this;
    }
    negate() {
        return this.multiply(-1);
    }
    angleTo(vector) {
        return Math.acos((this.dot(vector) / this.magnitude) * vector.magnitude);
    }
    dot(vector) {
        return this.x * vector.x + this.y * vector.y;
    }
    get min() {
        return Math.min(...this.#coords);
    }
    get max() {
        return Math.max(...this.#coords);
    }
    normalize() {
        return this.divide(this.magnitude);
    }
    equals(vector) {
        return vector.x === this.x && vector.y === this.y;
    }
    toString() {
        return `Vector2 (${this.#coords.join(", ")})`;
    }
    clone() {
        return new Vector2(...this.#coords);
    }
    toArray() {
        return [...this.#coords];
    }
    toPoint() {
        const { x, y } = this;
        return { x, y };
    }
    get magnitude() {
        return Math.sqrt(this.x * this.x + this.y * this.y);
    }
    get length() {
        return this.magnitude;
    }
    get x() {
        return this.#coords[0];
    }
    set x(v) {
        this.#coords[0] = v;
    }
    get y() {
        return this.#coords[1];
    }
    set y(v) {
        this.#coords[1] = v;
    }
    get 0() {
        return this.#coords[0];
    }
    set 0(v) {
        this.#coords[0] = v;
    }
    get 1() {
        return this.#coords[1];
    }
    set 1(v) {
        this.#coords[1] = v;
    }
    static get zero() {
        return new Vector2(0, 0);
    }
    static get origin() {
        return new Vector2(0, 0);
    }
    static get up() {
        return new Vector2(0, 1);
    }
    static get down() {
        return new Vector2(0, -1);
    }
    static get left() {
        return new Vector2(-1, 0);
    }
    static get right() {
        return new Vector2(1, 0);
    }
    static lerp(a, b, t) {
        if (t < 0 || t > 1)
            throw new RangeError("t in lerp(a, b, t) is between 0 and 1 inclusive");
        const lerp = (a, b, t) => (1 - t) * a + t * b;
        return new Vector2(lerp(a.x, b.x, t), lerp(a.y, b.y, t));
    }
    static add(a, b) {
        return a.clone().add(b);
    }
    static subtract(a, b) {
        return a.clone().subtract(b);
    }
    static multiply(a, b) {
        return a.clone().multiply(b);
    }
    static divide(a, b) {
        return a.clone().divide(b);
    }
    static negate(vector) {
        return vector.clone().negate();
    }
    static angleTo(a, b) {
        return a.angleTo(b);
    }
    static normalize(vector) {
        return vector.clone().normalize();
    }
    static isVector2(v) {
        return v instanceof Vector2;
    }
}


/***/ })

/******/ 	});
/************************************************************************/
/******/ 	// The module cache
/******/ 	var __webpack_module_cache__ = {};
/******/ 	
/******/ 	// The require function
/******/ 	function __webpack_require__(moduleId) {
/******/ 		// Check if module is in cache
/******/ 		var cachedModule = __webpack_module_cache__[moduleId];
/******/ 		if (cachedModule !== undefined) {
/******/ 			return cachedModule.exports;
/******/ 		}
/******/ 		// Create a new module (and put it into the cache)
/******/ 		var module = __webpack_module_cache__[moduleId] = {
/******/ 			// no module.id needed
/******/ 			// no module.loaded needed
/******/ 			exports: {}
/******/ 		};
/******/ 	
/******/ 		// Execute the module function
/******/ 		__webpack_modules__[moduleId](module, module.exports, __webpack_require__);
/******/ 	
/******/ 		// Return the exports of the module
/******/ 		return module.exports;
/******/ 	}
/******/ 	
/************************************************************************/
/******/ 	/* webpack/runtime/define property getters */
/******/ 	(() => {
/******/ 		// define getter functions for harmony exports
/******/ 		__webpack_require__.d = (exports, definition) => {
/******/ 			for(var key in definition) {
/******/ 				if(__webpack_require__.o(definition, key) && !__webpack_require__.o(exports, key)) {
/******/ 					Object.defineProperty(exports, key, { enumerable: true, get: definition[key] });
/******/ 				}
/******/ 			}
/******/ 		};
/******/ 	})();
/******/ 	
/******/ 	/* webpack/runtime/hasOwnProperty shorthand */
/******/ 	(() => {
/******/ 		__webpack_require__.o = (obj, prop) => (Object.prototype.hasOwnProperty.call(obj, prop))
/******/ 	})();
/******/ 	
/******/ 	/* webpack/runtime/make namespace object */
/******/ 	(() => {
/******/ 		// define __esModule on exports
/******/ 		__webpack_require__.r = (exports) => {
/******/ 			if(typeof Symbol !== 'undefined' && Symbol.toStringTag) {
/******/ 				Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
/******/ 			}
/******/ 			Object.defineProperty(exports, '__esModule', { value: true });
/******/ 		};
/******/ 	})();
/******/ 	
/************************************************************************/
var __webpack_exports__ = {};
// This entry needs to be wrapped in an IIFE because it needs to be isolated against other modules in the chunk.
(() => {
/*!**********************!*\
  !*** ./src/index.ts ***!
  \**********************/
__webpack_require__.r(__webpack_exports__);
/* harmony import */ var _BaseWindow__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! ./BaseWindow */ "./src/BaseWindow.ts");
/* harmony import */ var _Vector2__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! ./Vector2 */ "./src/Vector2.ts");


new _BaseWindow__WEBPACK_IMPORTED_MODULE_0__.BaseWindow(new _Vector2__WEBPACK_IMPORTED_MODULE_1__.Vector2(window.innerWidth / 2 - 300 / 2, window.innerHeight / 2 - 200 / 2), new _Vector2__WEBPACK_IMPORTED_MODULE_1__.Vector2(300, 200), {
    bar: { icon: "🌟", title: "canvaskill", minimize: true, maximize: true, close: true },
    movable: true,
    resizable: true,
    content: "This is a simple window example.",
});

})();

/******/ })()
;
//# sourceMappingURL=data:application/json;charset=utf-8;base64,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LEVBQUUsRUFBRSxJQUFJLEVBQUUsSUFBSSxFQUFFLEtBQUssRUFBRSxZQUFZLEVBQUUsUUFBUSxFQUFFLElBQUksRUFBRSxRQUFRLEVBQUUsSUFBSSxFQUFFLEtBQUssRUFBRSxJQUFJLEVBQUU7SUFDckYsT0FBTyxFQUFFLElBQUk7SUFDYixTQUFTLEVBQUUsSUFBSTtJQUNmLE9BQU8sRUFBRSxrQ0FBa0M7Q0FDOUMsQ0FBQyxDQUFDIiwic291cmNlcyI6WyJ3ZWJwYWNrOi8vY2FudmFza2lsbC8uL3NyYy9CYXNlV2luZG93LnRzIiwid2VicGFjazovL2NhbnZhc2tpbGwvLi9zcmMvVmVjdG9yMi50cyIsIndlYnBhY2s6Ly9jYW52YXNraWxsL3dlYnBhY2svYm9vdHN0cmFwIiwid2VicGFjazovL2NhbnZhc2tpbGwvd2VicGFjay9ydW50aW1lL2RlZmluZSBwcm9wZXJ0eSBnZXR0ZXJzIiwid2VicGFjazovL2NhbnZhc2tpbGwvd2VicGFjay9ydW50aW1lL2hhc093blByb3BlcnR5IHNob3J0aGFuZCIsIndlYnBhY2s6Ly9jYW52YXNraWxsL3dlYnBhY2svcnVudGltZS9tYWtlIG5hbWVzcGFjZSBvYmplY3QiLCJ3ZWJwYWNrOi8vY2FudmFza2lsbC8uL3NyYy9pbmRleC50cyJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBWZWN0b3IyIH0gZnJvbSBcIi4vVmVjdG9yMlwiO1xyXG5cclxuaW50ZXJmYWNlIFdpbmRvd09wdGlvbnMge1xyXG4gICAgYmFyPzoge1xyXG4gICAgICAgIGljb24/OiBzdHJpbmcgfCBIVE1MRWxlbWVudDtcclxuICAgICAgICB0aXRsZT86IHN0cmluZztcclxuICAgICAgICBtaW5pbWl6ZT86IGJvb2xlYW47XHJcbiAgICAgICAgbWF4aW1pemU/OiBib29sZWFuO1xyXG4gICAgICAgIGNsb3NlPzogYm9vbGVhbjtcclxuICAgIH07XHJcbiAgICByZXNpemFibGU/OiBib29sZWFuO1xyXG4gICAgbW92YWJsZT86IGJvb2xlYW47XHJcbiAgICBjb250ZW50Pzogc3RyaW5nIHwgSFRNTEVsZW1lbnQ7XHJcbn1cclxuXHJcbmludGVyZmFjZSBEcmFnU3RhdGUge1xyXG4gICAgdGl0bGU6IGJvb2xlYW47XHJcbiAgICByOiBib29sZWFuO1xyXG4gICAgbDogYm9vbGVhbjtcclxuICAgIHQ6IGJvb2xlYW47XHJcbiAgICBiOiBib29sZWFuO1xyXG59XHJcblxyXG5pbnRlcmZhY2UgTGFzdFBvc2l0aW9uIHtcclxuICAgIHRpdGxlOiB7IHg6IG51bWJlcjsgeTogbnVtYmVyIH07XHJcbiAgICBsOiB7IHg6IG51bWJlcjsgeTogbnVtYmVyOyBsOiBudW1iZXI7IHc6IG51bWJlciB9O1xyXG4gICAgdDogeyB4OiBudW1iZXI7IHk6IG51bWJlcjsgdDogbnVtYmVyOyBoOiBudW1iZXIgfTtcclxufVxyXG5cclxuY2xhc3MgQmFzZVdpbmRvdyB7XHJcbiAgICBzdGF0aWMgaW5zdGFuY2VzOiBCYXNlV2luZG93W10gPSBbXTtcclxuICAgIHN0YXRpYyAjekluZGV4Q291bnRlciA9IDE7XHJcbiAgICBzdGF0aWMgI2FjdGl2ZTogQmFzZVdpbmRvdyB8IG51bGwgPSBudWxsO1xyXG4gICAgc3RhdGljICN0YXNrYmFyOiBIVE1MRWxlbWVudCB8IG51bGwgPSBudWxsO1xyXG4gICAgc3RhdGljIHJlYWRvbmx5IFdJTkRPV19NSU5fV0lEVEggPSAxOTI7XHJcbiAgICBzdGF0aWMgcmVhZG9ubHkgV0lORE9XX01JTl9IRUlHSFQgPSAyNDtcclxuXHJcbiAgICBzdGF0aWMgcmVhZG9ubHkgI0xJU1RFTkVSUyA9IG5ldyBNYXA8a2V5b2YgRG9jdW1lbnRFdmVudE1hcCwgTWFwPEJhc2VXaW5kb3csIEV2ZW50TGlzdGVuZXI+PigpO1xyXG5cclxuICAgIHN0YXRpYyB7XHJcbiAgICAgICAgW1wiY2xpY2tcIiwgXCJtb3VzZWxlYXZlXCIsIFwibW91c2V1cFwiLCBcIm1vdXNlbW92ZVwiXS5mb3JFYWNoKChldmVudCkgPT4ge1xyXG4gICAgICAgICAgICBjb25zdCBsaXN0ZW5lcnMgPSBuZXcgTWFwPEJhc2VXaW5kb3csIEV2ZW50TGlzdGVuZXI+KCk7XHJcblxyXG4gICAgICAgICAgICBCYXNlV2luZG93LiNMSVNURU5FUlMuc2V0KGV2ZW50IGFzIGtleW9mIERvY3VtZW50RXZlbnRNYXAsIGxpc3RlbmVycyk7XHJcblxyXG4gICAgICAgICAgICBkb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKGV2ZW50LCAoZSkgPT4gbGlzdGVuZXJzLmZvckVhY2goKGwpID0+IGwoZSkpKTtcclxuICAgICAgICB9KTtcclxuICAgICAgICB3aW5kb3cuYWRkRXZlbnRMaXN0ZW5lcihcInJlc2l6ZVwiLCAoKSA9PiB7XHJcbiAgICAgICAgICAgIEJhc2VXaW5kb3cuaW5zdGFuY2VzLmZvckVhY2goKGluc3RhbmNlKSA9PiB7XHJcbiAgICAgICAgICAgICAgICBpZiAoaW5zdGFuY2UuI3Jlc3RvcmVCb3VuZHMpIHtcclxuICAgICAgICAgICAgICAgICAgICBpZiAoaW5zdGFuY2UuI2JvdW5kc0FuaW1hdGlvbikgaW5zdGFuY2UuI2NhbmNlbEFuaW1hdGlvbigpO1xyXG4gICAgICAgICAgICAgICAgICAgIGluc3RhbmNlLiNmaWxsVmlld3BvcnQoKTtcclxuICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgfSk7XHJcbiAgICAgICAgfSk7XHJcbiAgICB9XHJcblxyXG4gICAgI3Bvc2l0aW9uITogVmVjdG9yMjtcclxuICAgICNkaW1lbnNpb25zITogVmVjdG9yMjtcclxuICAgICNoaWRkZW4hOiBib29sZWFuO1xyXG4gICAgI2NvbnRhaW5lcjogSFRNTEVsZW1lbnQ7XHJcbiAgICAjdGFza2JhckJ1dHRvbjogSFRNTEJ1dHRvbkVsZW1lbnQ7XHJcbiAgICAjcmVzdG9yZUJvdW5kczogeyBwb3NpdGlvbjogVmVjdG9yMjsgZGltZW5zaW9uczogVmVjdG9yMiB9IHwgbnVsbCA9IG51bGw7XHJcbiAgICAjbWluaW1pemVkID0gZmFsc2U7XHJcbiAgICAjY2xvc2VkID0gZmFsc2U7XHJcbiAgICAjYW5pbWF0aW9uOiBBbmltYXRpb24gfCBudWxsID0gbnVsbDtcclxuICAgICNib3VuZHNBbmltYXRpb24gPSBmYWxzZTtcclxuXHJcbiAgICAjaXNEcmFnZ2luZzogRHJhZ1N0YXRlID0geyB0aXRsZTogZmFsc2UsIHI6IGZhbHNlLCBsOiBmYWxzZSwgdDogZmFsc2UsIGI6IGZhbHNlIH07XHJcblxyXG4gICAgI2xhc3Q6IExhc3RQb3NpdGlvbiA9IHtcclxuICAgICAgICB0aXRsZTogeyB4OiAwLCB5OiAwIH0sXHJcbiAgICAgICAgbDogeyB4OiAwLCB5OiAwLCBsOiAwLCB3OiAwIH0sXHJcbiAgICAgICAgdDogeyB4OiAwLCB5OiAwLCB0OiAwLCBoOiAwIH0sXHJcbiAgICB9O1xyXG5cclxuICAgIGNvbnN0cnVjdG9yKHBvc2l0aW9uOiBWZWN0b3IyLCBkaW1lbnNpb25zOiBWZWN0b3IyLCBvcHRpb25zOiBXaW5kb3dPcHRpb25zID0ge30pIHtcclxuICAgICAgICB0aGlzLiNjb250YWluZXIgPSBodG1sPEhUTUxFbGVtZW50PmBcclxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cIndpbmRvd1wiIHRhYmluZGV4PVwiLTFcIj5cclxuICAgICAgICAgICAgICAgIDxhcnRpY2xlIGNsYXNzPVwid2luZG93LWNvbnRhaW5lclwiPlxyXG4gICAgICAgICAgICAgICAgICAgIDxoZWFkZXIgY2xhc3M9XCJ3aW5kb3ctaGVhZGVyXCI+XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIDxpIGNsYXNzPVwid2luZG93LWljb25cIj48L2k+XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIDxoNCBjbGFzcz1cIndpbmRvdy10aXRsZVwiPjwvaDQ+XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ3aW5kb3ctY29udHJvbHNcIj5cclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxidXR0b24gdHlwZT1cImJ1dHRvblwiIGNsYXNzPVwid2luZG93LWNvbnRyb2wgd2luZG93LW1pbmltaXplXCIgYXJpYS1sYWJlbD1cIk1pbmltaXplXCI+PHNwYW4gYXJpYS1oaWRkZW49XCJ0cnVlXCI+PC9zcGFuPjwvYnV0dG9uPlxyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgY2xhc3M9XCJ3aW5kb3ctY29udHJvbCB3aW5kb3ctbWF4aW1pemVcIiBhcmlhLWxhYmVsPVwiTWF4aW1pemVcIj48c3BhbiBhcmlhLWhpZGRlbj1cInRydWVcIj48L3NwYW4+PC9idXR0b24+XHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiBjbGFzcz1cIndpbmRvdy1jb250cm9sIHdpbmRvdy1jbG9zZVwiIGFyaWEtbGFiZWw9XCJDbG9zZVwiPjxzcGFuIGFyaWEtaGlkZGVuPVwidHJ1ZVwiPjwvc3Bhbj48L2J1dHRvbj5cclxuICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XHJcbiAgICAgICAgICAgICAgICAgICAgPC9oZWFkZXI+XHJcbiAgICAgICAgICAgICAgICAgICAgPG1haW4gY2xhc3M9XCJ3aW5kb3ctY29udGVudFwiPjwvbWFpbj5cclxuICAgICAgICAgICAgICAgIDwvYXJ0aWNsZT5cclxuICAgICAgICAgICAgICAgICR7W1wiclwiLCBcImxcIiwgXCJ0XCIsIFwiYlwiLCBcInRyXCIsIFwidGxcIiwgXCJiclwiLCBcImJsXCJdLm1hcCgoZCkgPT4gYDxkaXYgY2xhc3M9XCJ0cmlnZ2VyICR7ZH1cIj48L2Rpdj5gKS5qb2luKFwiXCIpfVxyXG4gICAgICAgICAgICA8L2Rpdj5cclxuICAgICAgICBgO1xyXG5cclxuICAgICAgICB0aGlzLiN0YXNrYmFyQnV0dG9uID0gdGhpcy4jY3JlYXRlVGFza2JhckJ1dHRvbihvcHRpb25zLmJhcik7XHJcbiAgICAgICAgdGhpcy4jc2V0dXBCYXIob3B0aW9ucy5iYXIpO1xyXG4gICAgICAgIHRoaXMuI3NldHVwQ29udGVudChvcHRpb25zLmNvbnRlbnQgPz8gXCJcIik7XHJcbiAgICAgICAgdGhpcy4jc2V0dXBNb3ZlbWVudChvcHRpb25zLm1vdmFibGUgPz8gZmFsc2UpO1xyXG4gICAgICAgIHRoaXMuI3NldHVwUmVzaXplKG9wdGlvbnMucmVzaXphYmxlID8/IGZhbHNlKTtcclxuICAgICAgICBpZiAob3B0aW9ucy5tb3ZhYmxlIHx8IG9wdGlvbnMucmVzaXphYmxlKSB0aGlzLiNzZXR1cERyYWdMaXN0ZW5lcnMoKTtcclxuXHJcbiAgICAgICAgdGhpcy5wb3NpdGlvbiA9IHBvc2l0aW9uO1xyXG4gICAgICAgIHRoaXMuZGltZW5zaW9ucyA9IGRpbWVuc2lvbnM7XHJcbiAgICAgICAgdGhpcy5oaWRkZW4gPSBmYWxzZTtcclxuXHJcbiAgICAgICAgW1wibW91c2Vkb3duXCIsIFwidG91Y2hzdGFydFwiLCBcInBvaW50ZXJkb3duXCIsIFwiZm9jdXNpblwiLCBcImNsaWNrXCJdLmZvckVhY2goKGV2dCkgPT4ge1xyXG4gICAgICAgICAgICB0aGlzLiNjb250YWluZXIuYWRkRXZlbnRMaXN0ZW5lcihldnQsICgpID0+IHRoaXMuYnJpbmdUb0Zyb250KCkpO1xyXG4gICAgICAgIH0pO1xyXG5cclxuICAgICAgICBkb2N1bWVudC5ib2R5LmFwcGVuZENoaWxkKHRoaXMuI2NvbnRhaW5lcik7XHJcbiAgICAgICAgQmFzZVdpbmRvdy5pbnN0YW5jZXMucHVzaCh0aGlzKTtcclxuICAgICAgICB0aGlzLmJyaW5nVG9Gcm9udCgpO1xyXG4gICAgfVxyXG5cclxuICAgICNzZXR1cEJhcihiYXI/OiBXaW5kb3dPcHRpb25zW1wiYmFyXCJdKSB7XHJcbiAgICAgICAgY29uc3QgaGVhZGVyID0gdGhpcy4jcXMoXCIud2luZG93LWhlYWRlclwiKSE7XHJcblxyXG4gICAgICAgIGlmICghYmFyKSByZXR1cm4gaGVhZGVyLnJlbW92ZSgpO1xyXG5cclxuICAgICAgICB0aGlzLiNjb250YWluZXIuY2xhc3NMaXN0LmFkZChcIndpbmRvdy1oYXMtYmFyXCIpO1xyXG4gICAgICAgIGNvbnN0IGljb25FbCA9IHRoaXMuI3FzKFwiLndpbmRvdy1pY29uXCIpITtcclxuICAgICAgICBjb25zdCB0aXRsZUVsID0gdGhpcy4jcXM8SFRNTEhlYWRpbmdFbGVtZW50PihcIi53aW5kb3ctdGl0bGVcIikhO1xyXG5cclxuICAgICAgICBpZiAoYmFyLmljb24pIGljb25FbC5hcHBlbmQoYmFyLmljb24gaW5zdGFuY2VvZiBIVE1MRWxlbWVudCA/IGJhci5pY29uIDogYmFyLmljb24udG9TdHJpbmcoKSk7XHJcbiAgICAgICAgZWxzZSBpY29uRWwucmVtb3ZlKCk7XHJcbiAgICAgICAgaWYgKGJhci50aXRsZSkgdGl0bGVFbC50ZXh0Q29udGVudCA9IGJhci50aXRsZTtcclxuXHJcbiAgICAgICAgY29uc3Qgc2V0dXBCdXR0b24gPSAoc2VsZWN0b3I6IHN0cmluZywgZW5hYmxlZDogYm9vbGVhbiB8IHVuZGVmaW5lZCwgYWN0aW9uOiAoKSA9PiB2b2lkKSA9PiB7XHJcbiAgICAgICAgICAgIGNvbnN0IGJ1dHRvbiA9IHRoaXMuI3FzPEhUTUxCdXR0b25FbGVtZW50PihzZWxlY3RvcikhO1xyXG4gICAgICAgICAgICBpZiAoZW5hYmxlZCkgYnV0dG9uLmFkZEV2ZW50TGlzdGVuZXIoXCJjbGlja1wiLCBhY3Rpb24pO1xyXG4gICAgICAgICAgICBlbHNlIGJ1dHRvbi5yZW1vdmUoKTtcclxuICAgICAgICB9O1xyXG4gICAgICAgIHNldHVwQnV0dG9uKFwiLndpbmRvdy1taW5pbWl6ZVwiLCBiYXIubWluaW1pemUsICgpID0+IHRoaXMubWluaW1pemUoKSk7XHJcbiAgICAgICAgc2V0dXBCdXR0b24oXCIud2luZG93LW1heGltaXplXCIsIGJhci5tYXhpbWl6ZSwgKCkgPT4ge1xyXG4gICAgICAgICAgICBpZiAodGhpcy5tYXhpbWl6ZWQpIHRoaXMucmVzdG9yZSgpO1xyXG4gICAgICAgICAgICBlbHNlIHRoaXMubWF4aW1pemUoKTtcclxuICAgICAgICB9KTtcclxuICAgICAgICBzZXR1cEJ1dHRvbihcIi53aW5kb3ctY2xvc2VcIiwgYmFyLmNsb3NlLCAoKSA9PiB0aGlzLmNsb3NlKCkpO1xyXG4gICAgfVxyXG5cclxuICAgICNzZXR1cENvbnRlbnQoY29udGVudDogc3RyaW5nIHwgSFRNTEVsZW1lbnQpIHtcclxuICAgICAgICB0aGlzLiNxcyhcIi53aW5kb3ctY29udGVudFwiKSEuYXBwZW5kKGNvbnRlbnQgaW5zdGFuY2VvZiBIVE1MRWxlbWVudCA/IGNvbnRlbnQgOiBjb250ZW50LnRvU3RyaW5nKCkpO1xyXG4gICAgfVxyXG5cclxuICAgICNzZXR1cE1vdmVtZW50KG1vdmFibGU6IGJvb2xlYW4pIHtcclxuICAgICAgICBjb25zdCBoZWFkZXIgPSB0aGlzLiNxcyhcIi53aW5kb3ctaGVhZGVyXCIpO1xyXG4gICAgICAgIGlmICghbW92YWJsZSB8fCAhaGVhZGVyKSByZXR1cm47XHJcblxyXG4gICAgICAgIGhlYWRlci5jbGFzc0xpc3QuYWRkKFwid2luZG93LW1vdmFibGVcIik7XHJcbiAgICAgICAgaGVhZGVyLmFkZEV2ZW50TGlzdGVuZXIoXCJtb3VzZWRvd25cIiwgKGV2ZW50KSA9PiB7XHJcbiAgICAgICAgICAgIGlmIChldmVudC5idXR0b24gIT09IDAgfHwgdGhpcy5tYXhpbWl6ZWQgfHwgKGV2ZW50LnRhcmdldCBhcyBFbGVtZW50KS5jbG9zZXN0KFwiYnV0dG9uLCBhLCBpbnB1dCwgc2VsZWN0LCB0ZXh0YXJlYVwiKSkgcmV0dXJuO1xyXG4gICAgICAgICAgICB0aGlzLiNjYW5jZWxBbmltYXRpb24oKTtcclxuICAgICAgICAgICAgdGhpcy4jaXNEcmFnZ2luZy50aXRsZSA9IHRydWU7XHJcbiAgICAgICAgICAgIHRoaXMuI2xhc3QudGl0bGUgPSB7IHg6IGV2ZW50LmNsaWVudFgsIHk6IGV2ZW50LmNsaWVudFkgfTtcclxuICAgICAgICB9KTtcclxuICAgIH1cclxuXHJcbiAgICAjc2V0dXBEcmFnTGlzdGVuZXJzKCkge1xyXG4gICAgICAgIGNvbnN0IHJlc2V0ID0gdGhpcy4jcmVzZXREcmFnZ2luZy5iaW5kKHRoaXMpO1xyXG5cclxuICAgICAgICBCYXNlV2luZG93LiNMSVNURU5FUlMuZ2V0KFwiY2xpY2tcIikhLnNldCh0aGlzLCByZXNldCk7XHJcbiAgICAgICAgQmFzZVdpbmRvdy4jTElTVEVORVJTLmdldChcIm1vdXNldXBcIikhLnNldCh0aGlzLCByZXNldCk7XHJcbiAgICAgICAgQmFzZVdpbmRvdy4jTElTVEVORVJTLmdldChcIm1vdXNlbGVhdmVcIikhLnNldCh0aGlzLCByZXNldCk7XHJcbiAgICAgICAgQmFzZVdpbmRvdy4jTElTVEVORVJTLmdldChcIm1vdXNlbW92ZVwiKSEuc2V0KHRoaXMsIChlKSA9PiB0aGlzLiNkcmFnKGUgYXMgTW91c2VFdmVudCkpO1xyXG4gICAgfVxyXG5cclxuICAgICNzZXR1cFJlc2l6ZShyZXNpemFibGU6IGJvb2xlYW4pIHtcclxuICAgICAgICBpZiAoIXJlc2l6YWJsZSkgcmV0dXJuIHRoaXMuI2FsbChcIi50cmlnZ2VyXCIpLmZvckVhY2goKGVsKSA9PiBlbC5yZW1vdmUoKSk7XHJcblxyXG4gICAgICAgIGNvbnN0IGJpbmQgPSAoc2VsOiBzdHJpbmcsIGZsYWdzOiAoa2V5b2YgRHJhZ1N0YXRlKVtdKSA9PlxyXG4gICAgICAgICAgICB0aGlzLiNxcyhzZWwpIS5hZGRFdmVudExpc3RlbmVyKFwibW91c2Vkb3duXCIsIChldmVudCkgPT4ge1xyXG4gICAgICAgICAgICAgICAgaWYgKGV2ZW50LmJ1dHRvbiAhPT0gMCB8fCB0aGlzLm1heGltaXplZCkgcmV0dXJuO1xyXG4gICAgICAgICAgICAgICAgdGhpcy4jY2FuY2VsQW5pbWF0aW9uKCk7XHJcbiAgICAgICAgICAgICAgICBmbGFncy5mb3JFYWNoKChmKSA9PiAodGhpcy4jaXNEcmFnZ2luZ1tmXSA9IHRydWUpKTtcclxuICAgICAgICAgICAgfSk7XHJcblxyXG4gICAgICAgIGJpbmQoXCIudHJpZ2dlci5yXCIsIFtcInJcIl0pO1xyXG4gICAgICAgIGJpbmQoXCIudHJpZ2dlci5sXCIsIFtcImxcIl0pO1xyXG4gICAgICAgIGJpbmQoXCIudHJpZ2dlci50XCIsIFtcInRcIl0pO1xyXG4gICAgICAgIGJpbmQoXCIudHJpZ2dlci5iXCIsIFtcImJcIl0pO1xyXG4gICAgICAgIGJpbmQoXCIudHJpZ2dlci50clwiLCBbXCJ0XCIsIFwiclwiXSk7XHJcbiAgICAgICAgYmluZChcIi50cmlnZ2VyLnRsXCIsIFtcInRcIiwgXCJsXCJdKTtcclxuICAgICAgICBiaW5kKFwiLnRyaWdnZXIuYnJcIiwgW1wiYlwiLCBcInJcIl0pO1xyXG4gICAgICAgIGJpbmQoXCIudHJpZ2dlci5ibFwiLCBbXCJiXCIsIFwibFwiXSk7XHJcbiAgICB9XHJcblxyXG4gICAgI2RyYWcoZTogTW91c2VFdmVudCkge1xyXG4gICAgICAgIGlmICh0aGlzLiNpc0RyYWdnaW5nLnRpdGxlKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IHsgdG9wLCBsZWZ0IH0gPSB0aGlzLiNjb250YWluZXIuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XHJcbiAgICAgICAgICAgIHRoaXMueCA9IE1hdGgubWF4KGxlZnQgKyBlLmNsaWVudFggLSB0aGlzLiNsYXN0LnRpdGxlLngsIDApO1xyXG4gICAgICAgICAgICB0aGlzLnkgPSBNYXRoLm1heCh0b3AgKyBlLmNsaWVudFkgLSB0aGlzLiNsYXN0LnRpdGxlLnksIDApO1xyXG5cclxuICAgICAgICAgICAgdGhpcy4jbGFzdC50aXRsZSA9IHsgeDogZS5jbGllbnRYLCB5OiBlLmNsaWVudFkgfTtcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IHJlY3QgPSB0aGlzLiNjb250YWluZXIuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XHJcblxyXG4gICAgICAgIGlmICh0aGlzLiNpc0RyYWdnaW5nLnIpIHRoaXMud2lkdGggPSBNYXRoLm1heChlLmNsaWVudFggLSByZWN0LmxlZnQsIEJhc2VXaW5kb3cuV0lORE9XX01JTl9XSURUSCk7XHJcblxyXG4gICAgICAgIGlmICh0aGlzLiNpc0RyYWdnaW5nLmIpIHRoaXMuaGVpZ2h0ID0gTWF0aC5tYXgoZS5jbGllbnRZIC0gcmVjdC50b3AsIHRoaXMuI21pbkhlaWdodCk7XHJcblxyXG4gICAgICAgIGlmICh0aGlzLiNpc0RyYWdnaW5nLmwpIHtcclxuICAgICAgICAgICAgaWYgKCF0aGlzLiNsYXN0LmwueClcclxuICAgICAgICAgICAgICAgIE9iamVjdC5hc3NpZ24odGhpcy4jbGFzdC5sLCB7XHJcbiAgICAgICAgICAgICAgICAgICAgeDogZS5jbGllbnRYLFxyXG4gICAgICAgICAgICAgICAgICAgIHk6IGUuY2xpZW50WSxcclxuICAgICAgICAgICAgICAgICAgICBsOiByZWN0LmxlZnQsXHJcbiAgICAgICAgICAgICAgICAgICAgdzogcGFyc2VJbnQod2luZG93LmdldENvbXB1dGVkU3R5bGUodGhpcy4jY29udGFpbmVyKS53aWR0aCksXHJcbiAgICAgICAgICAgICAgICB9KTtcclxuXHJcbiAgICAgICAgICAgIGNvbnN0IGwgPSBNYXRoLm1heChyZWN0LmxlZnQgKyBlLmNsaWVudFggLSB0aGlzLiNsYXN0LmwueCwgMCk7XHJcbiAgICAgICAgICAgIGNvbnN0IHcgPSBNYXRoLm1heCh0aGlzLiNsYXN0LmwubCArIHRoaXMuI2xhc3QubC53IC0gbCwgQmFzZVdpbmRvdy5XSU5ET1dfTUlOX1dJRFRIKTtcclxuXHJcbiAgICAgICAgICAgIGlmIChsIDwgbCArIHcgLSBCYXNlV2luZG93LldJTkRPV19NSU5fV0lEVEgpIHtcclxuICAgICAgICAgICAgICAgIHRoaXMuI2xhc3QubC54ID0gZS5jbGllbnRYO1xyXG4gICAgICAgICAgICAgICAgdGhpcy4jbGFzdC5sLnkgPSBlLmNsaWVudFk7XHJcbiAgICAgICAgICAgICAgICB0aGlzLnggPSBsO1xyXG4gICAgICAgICAgICAgICAgdGhpcy53aWR0aCA9IHc7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICh0aGlzLiNpc0RyYWdnaW5nLnQpIHtcclxuICAgICAgICAgICAgaWYgKCF0aGlzLiNsYXN0LnQueClcclxuICAgICAgICAgICAgICAgIE9iamVjdC5hc3NpZ24odGhpcy4jbGFzdC50LCB7XHJcbiAgICAgICAgICAgICAgICAgICAgeDogZS5jbGllbnRYLFxyXG4gICAgICAgICAgICAgICAgICAgIHk6IGUuY2xpZW50WSxcclxuICAgICAgICAgICAgICAgICAgICB0OiByZWN0LnRvcCxcclxuICAgICAgICAgICAgICAgICAgICBoOiBwYXJzZUludCh3aW5kb3cuZ2V0Q29tcHV0ZWRTdHlsZSh0aGlzLiNjb250YWluZXIpLmhlaWdodCksXHJcbiAgICAgICAgICAgICAgICB9KTtcclxuXHJcbiAgICAgICAgICAgIGNvbnN0IHQgPSBNYXRoLm1heChyZWN0LnRvcCArIGUuY2xpZW50WSAtIHRoaXMuI2xhc3QudC55LCAwKTtcclxuICAgICAgICAgICAgY29uc3QgaCA9IE1hdGgubWF4KHRoaXMuI2xhc3QudC50ICsgdGhpcy4jbGFzdC50LmggLSB0LCB0aGlzLiNtaW5IZWlnaHQpO1xyXG5cclxuICAgICAgICAgICAgaWYgKHQgPCB0ICsgaCAtIHRoaXMuI21pbkhlaWdodCkge1xyXG4gICAgICAgICAgICAgICAgdGhpcy4jbGFzdC50LnggPSBlLmNsaWVudFg7XHJcbiAgICAgICAgICAgICAgICB0aGlzLiNsYXN0LnQueSA9IGUuY2xpZW50WTtcclxuICAgICAgICAgICAgICAgIHRoaXMueSA9IHQ7XHJcbiAgICAgICAgICAgICAgICB0aGlzLmhlaWdodCA9IGg7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcbiAgICB9XHJcblxyXG4gICAgZ2V0ICNtaW5IZWlnaHQoKSB7XHJcbiAgICAgICAgcmV0dXJuIHRoaXMuI2NvbnRhaW5lci5jbGFzc0xpc3QuY29udGFpbnMoXCJ3aW5kb3ctaGFzLWJhclwiKSA/IDM0IDogQmFzZVdpbmRvdy5XSU5ET1dfTUlOX0hFSUdIVDtcclxuICAgIH1cclxuXHJcbiAgICAjcmVzZXREcmFnZ2luZygpIHtcclxuICAgICAgICB0aGlzLiNpc0RyYWdnaW5nID0geyB0aXRsZTogZmFsc2UsIHI6IGZhbHNlLCBsOiBmYWxzZSwgdDogZmFsc2UsIGI6IGZhbHNlIH07XHJcbiAgICAgICAgdGhpcy4jbGFzdCA9IHtcclxuICAgICAgICAgICAgdGl0bGU6IHsgeDogMCwgeTogMCB9LFxyXG4gICAgICAgICAgICBsOiB7IHg6IDAsIHk6IDAsIGw6IDAsIHc6IDAgfSxcclxuICAgICAgICAgICAgdDogeyB4OiAwLCB5OiAwLCB0OiAwLCBoOiAwIH0sXHJcbiAgICAgICAgfTtcclxuICAgIH1cclxuXHJcbiAgICBicmluZ1RvRnJvbnQoKSB7XHJcbiAgICAgICAgaWYgKHRoaXMuaGlkZGVuIHx8IHRoaXMuI2Nsb3NlZCB8fCAhQmFzZVdpbmRvdy5pbnN0YW5jZXMuaW5jbHVkZXModGhpcykpIHJldHVybjtcclxuICAgICAgICBpZiAoQmFzZVdpbmRvdy4jYWN0aXZlKSB7XHJcbiAgICAgICAgICAgIEJhc2VXaW5kb3cuI2FjdGl2ZS4jY29udGFpbmVyLmNsYXNzTGlzdC5yZW1vdmUoXCJ3aW5kb3ctYWN0aXZlXCIpO1xyXG4gICAgICAgICAgICBCYXNlV2luZG93LiNhY3RpdmUuI3Rhc2tiYXJCdXR0b24uc2V0QXR0cmlidXRlKFwiYXJpYS1wcmVzc2VkXCIsIFwiZmFsc2VcIik7XHJcbiAgICAgICAgfVxyXG4gICAgICAgIEJhc2VXaW5kb3cuI2FjdGl2ZSA9IHRoaXM7XHJcbiAgICAgICAgdGhpcy4jY29udGFpbmVyLmNsYXNzTGlzdC5hZGQoXCJ3aW5kb3ctYWN0aXZlXCIpO1xyXG4gICAgICAgIHRoaXMuI3Rhc2tiYXJCdXR0b24uc2V0QXR0cmlidXRlKFwiYXJpYS1wcmVzc2VkXCIsIFwidHJ1ZVwiKTtcclxuICAgICAgICBCYXNlV2luZG93LiN6SW5kZXhDb3VudGVyKys7XHJcbiAgICAgICAgdGhpcy4jY29udGFpbmVyLnN0eWxlLnpJbmRleCA9IFN0cmluZyhCYXNlV2luZG93LiN6SW5kZXhDb3VudGVyKTtcclxuICAgIH1cclxuXHJcbiAgICBzdGF0aWMgI2FjdGl2YXRlTmV4dCgpIHtcclxuICAgICAgICBpZiAoQmFzZVdpbmRvdy4jYWN0aXZlKSB7XHJcbiAgICAgICAgICAgIEJhc2VXaW5kb3cuI2FjdGl2ZS4jY29udGFpbmVyLmNsYXNzTGlzdC5yZW1vdmUoXCJ3aW5kb3ctYWN0aXZlXCIpO1xyXG4gICAgICAgICAgICBCYXNlV2luZG93LiNhY3RpdmUuI3Rhc2tiYXJCdXR0b24uc2V0QXR0cmlidXRlKFwiYXJpYS1wcmVzc2VkXCIsIFwiZmFsc2VcIik7XHJcbiAgICAgICAgfVxyXG4gICAgICAgIEJhc2VXaW5kb3cuI2FjdGl2ZSA9IG51bGw7XHJcbiAgICAgICAgY29uc3QgbmV4dCA9IEJhc2VXaW5kb3cuaW5zdGFuY2VzXHJcbiAgICAgICAgICAgIC5maWx0ZXIoKGluc3RhbmNlKSA9PiAhaW5zdGFuY2UuaGlkZGVuKVxyXG4gICAgICAgICAgICAuc29ydCgoYSwgYikgPT4gTnVtYmVyKGIuI2NvbnRhaW5lci5zdHlsZS56SW5kZXgpIC0gTnVtYmVyKGEuI2NvbnRhaW5lci5zdHlsZS56SW5kZXgpKVswXTtcclxuICAgICAgICBuZXh0Py5icmluZ1RvRnJvbnQoKTtcclxuICAgIH1cclxuXHJcbiAgICBnZXQgbWluaW1pemVkKCkge1xyXG4gICAgICAgIHJldHVybiB0aGlzLiNtaW5pbWl6ZWQ7XHJcbiAgICB9XHJcblxyXG4gICAgZ2V0IG1heGltaXplZCgpIHtcclxuICAgICAgICByZXR1cm4gdGhpcy4jcmVzdG9yZUJvdW5kcyAhPT0gbnVsbDtcclxuICAgIH1cclxuXHJcbiAgICBtaW5pbWl6ZSgpIHtcclxuICAgICAgICBpZiAodGhpcy4jbWluaW1pemVkIHx8IHRoaXMuaGlkZGVuIHx8IHRoaXMuI2Nsb3NlZCkgcmV0dXJuO1xyXG4gICAgICAgIHRoaXMuI2NhbmNlbEFuaW1hdGlvbigpO1xyXG4gICAgICAgIGNvbnN0IGZyb20gPSB0aGlzLiNjb250YWluZXIuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XHJcbiAgICAgICAgY29uc3QgdGFyZ2V0ID0gdGhpcy4jdGFza2JhckJ1dHRvbi5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcclxuICAgICAgICBjb25zdCBoYWRGb2N1cyA9IHRoaXMuI2NvbnRhaW5lci5jb250YWlucyhkb2N1bWVudC5hY3RpdmVFbGVtZW50KTtcclxuICAgICAgICB0aGlzLiNtaW5pbWl6ZWQgPSB0cnVlO1xyXG4gICAgICAgIHRoaXMuI3NldEhpZGRlbih0cnVlLCB0cnVlKTtcclxuICAgICAgICBpZiAoaGFkRm9jdXMpIHRoaXMuI3Rhc2tiYXJCdXR0b24uZm9jdXMoKTtcclxuICAgICAgICB0aGlzLiNhbmltYXRlKHRoaXMuI3Rvd2FyZHNSZWN0KGZyb20sIHRhcmdldCksICgpID0+IHtcclxuICAgICAgICAgICAgdGhpcy4jY29udGFpbmVyLmhpZGRlbiA9IHRydWU7XHJcbiAgICAgICAgfSk7XHJcbiAgICB9XHJcblxyXG4gICAgbWF4aW1pemUoKSB7XHJcbiAgICAgICAgaWYgKHRoaXMubWF4aW1pemVkIHx8IHRoaXMuI2Nsb3NlZCkgcmV0dXJuO1xyXG4gICAgICAgIGNvbnN0IGZyb20gPSB0aGlzLmhpZGRlbiA/IG51bGwgOiB0aGlzLiNjb250YWluZXIuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XHJcbiAgICAgICAgdGhpcy4jY2FuY2VsQW5pbWF0aW9uKCk7XHJcbiAgICAgICAgaWYgKHRoaXMuaGlkZGVuKSB0aGlzLiNjb250YWluZXIuaGlkZGVuID0gdHJ1ZTtcclxuICAgICAgICB0aGlzLiNyZXNldERyYWdnaW5nKCk7XHJcbiAgICAgICAgdGhpcy4jcmVzdG9yZUJvdW5kcyA9IHtcclxuICAgICAgICAgICAgcG9zaXRpb246IG5ldyBWZWN0b3IyKHRoaXMueCwgdGhpcy55KSxcclxuICAgICAgICAgICAgZGltZW5zaW9uczogbmV3IFZlY3RvcjIodGhpcy5oaWRkZW4gPyB0aGlzLndpZHRoIDogdGhpcy4jY29udGFpbmVyLm9mZnNldFdpZHRoLCB0aGlzLmhpZGRlbiA/IHRoaXMuaGVpZ2h0IDogdGhpcy4jY29udGFpbmVyLm9mZnNldEhlaWdodCksXHJcbiAgICAgICAgfTtcclxuICAgICAgICB0aGlzLiNjb250YWluZXIuY2xhc3NMaXN0LmFkZChcIndpbmRvdy1tYXhpbWl6ZWRcIik7XHJcbiAgICAgICAgdGhpcy4jZmlsbFZpZXdwb3J0KCk7XHJcbiAgICAgICAgdGhpcy4jdXBkYXRlTWF4aW1pemVCdXR0b24oKTtcclxuICAgICAgICBpZiAoZnJvbSkgdGhpcy4jYW5pbWF0ZUJvdW5kcyhmcm9tKTtcclxuICAgIH1cclxuXHJcbiAgICByZXN0b3JlKCkge1xyXG4gICAgICAgIGlmICh0aGlzLiNjbG9zZWQpIHJldHVybjtcclxuICAgICAgICBpZiAodGhpcy4jbWluaW1pemVkKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IGZyb20gPSB0aGlzLiN0YXNrYmFyQnV0dG9uLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xyXG4gICAgICAgICAgICB0aGlzLiNzZXRIaWRkZW4oZmFsc2UpO1xyXG4gICAgICAgICAgICBjb25zdCB0YXJnZXQgPSB0aGlzLiNjb250YWluZXIuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XHJcbiAgICAgICAgICAgIHRoaXMuI2FuaW1hdGUodGhpcy4jdG93YXJkc1JlY3QodGFyZ2V0LCBmcm9tKS5yZXZlcnNlKCkpO1xyXG4gICAgICAgICAgICByZXR1cm47XHJcbiAgICAgICAgfVxyXG4gICAgICAgIGlmICghdGhpcy4jcmVzdG9yZUJvdW5kcykgcmV0dXJuO1xyXG4gICAgICAgIGNvbnN0IGZyb20gPSB0aGlzLmhpZGRlbiA/IG51bGwgOiB0aGlzLiNjb250YWluZXIuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XHJcbiAgICAgICAgdGhpcy4jY2FuY2VsQW5pbWF0aW9uKCk7XHJcbiAgICAgICAgY29uc3QgYm91bmRzID0gdGhpcy4jcmVzdG9yZUJvdW5kcztcclxuICAgICAgICB0aGlzLiNyZXN0b3JlQm91bmRzID0gbnVsbDtcclxuICAgICAgICB0aGlzLiNjb250YWluZXIuY2xhc3NMaXN0LnJlbW92ZShcIndpbmRvdy1tYXhpbWl6ZWRcIik7XHJcbiAgICAgICAgdGhpcy5wb3NpdGlvbiA9IGJvdW5kcy5wb3NpdGlvbjtcclxuICAgICAgICB0aGlzLmRpbWVuc2lvbnMgPSBib3VuZHMuZGltZW5zaW9ucztcclxuICAgICAgICB0aGlzLiN1cGRhdGVNYXhpbWl6ZUJ1dHRvbigpO1xyXG4gICAgICAgIGlmIChmcm9tKSB0aGlzLiNhbmltYXRlQm91bmRzKGZyb20pO1xyXG4gICAgfVxyXG5cclxuICAgICNmaWxsVmlld3BvcnQoKSB7XHJcbiAgICAgICAgdGhpcy5wb3NpdGlvbiA9IG5ldyBWZWN0b3IyKDAsIDApO1xyXG4gICAgICAgIHRoaXMuZGltZW5zaW9ucyA9IG5ldyBWZWN0b3IyKHdpbmRvdy5pbm5lcldpZHRoLCBNYXRoLm1heCgwLCB3aW5kb3cuaW5uZXJIZWlnaHQgLSAoQmFzZVdpbmRvdy4jdGFza2Jhcj8ub2Zmc2V0SGVpZ2h0ID8/IDApKSk7XHJcbiAgICB9XHJcblxyXG4gICAgI2NyZWF0ZVRhc2tiYXJCdXR0b24oYmFyPzogV2luZG93T3B0aW9uc1tcImJhclwiXSkge1xyXG4gICAgICAgIGlmICghQmFzZVdpbmRvdy4jdGFza2Jhcikge1xyXG4gICAgICAgICAgICBjb25zdCB0YXNrYmFyID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudChcIm5hdlwiKTtcclxuICAgICAgICAgICAgdGFza2Jhci5jbGFzc05hbWUgPSBcInRhc2tiYXJcIjtcclxuICAgICAgICAgICAgdGFza2Jhci5zZXRBdHRyaWJ1dGUoXCJhcmlhLWxhYmVsXCIsIFwiT3BlbiB3aW5kb3dzXCIpO1xyXG4gICAgICAgICAgICBkb2N1bWVudC5ib2R5LmFwcGVuZENoaWxkKHRhc2tiYXIpO1xyXG4gICAgICAgICAgICBCYXNlV2luZG93LiN0YXNrYmFyID0gdGFza2JhcjtcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IGJ1dHRvbiA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJidXR0b25cIik7XHJcbiAgICAgICAgYnV0dG9uLnR5cGUgPSBcImJ1dHRvblwiO1xyXG4gICAgICAgIGJ1dHRvbi5jbGFzc05hbWUgPSBcInRhc2tiYXItd2luZG93XCI7XHJcbiAgICAgICAgYnV0dG9uLnNldEF0dHJpYnV0ZShcImFyaWEtcHJlc3NlZFwiLCBcImZhbHNlXCIpO1xyXG4gICAgICAgIGlmIChiYXI/Lmljb24pIHtcclxuICAgICAgICAgICAgY29uc3QgaWNvbiA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJzcGFuXCIpO1xyXG4gICAgICAgICAgICBpY29uLmNsYXNzTmFtZSA9IFwidGFza2Jhci1pY29uXCI7XHJcbiAgICAgICAgICAgIGljb24uc2V0QXR0cmlidXRlKFwiYXJpYS1oaWRkZW5cIiwgXCJ0cnVlXCIpO1xyXG4gICAgICAgICAgICBpY29uLmFwcGVuZChiYXIuaWNvbiBpbnN0YW5jZW9mIEhUTUxFbGVtZW50ID8gYmFyLmljb24uY2xvbmVOb2RlKHRydWUpIDogYmFyLmljb24pO1xyXG4gICAgICAgICAgICBidXR0b24uYXBwZW5kKGljb24pO1xyXG4gICAgICAgIH1cclxuICAgICAgICBjb25zdCB0aXRsZSA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoXCJzcGFuXCIpO1xyXG4gICAgICAgIHRpdGxlLmNsYXNzTmFtZSA9IFwidGFza2Jhci10aXRsZVwiO1xyXG4gICAgICAgIHRpdGxlLnRleHRDb250ZW50ID0gYmFyPy50aXRsZSB8fCBcIldpbmRvd1wiO1xyXG4gICAgICAgIGJ1dHRvbi5hcHBlbmQodGl0bGUpO1xyXG4gICAgICAgIGJ1dHRvbi5hZGRFdmVudExpc3RlbmVyKFwiY2xpY2tcIiwgKCkgPT4ge1xyXG4gICAgICAgICAgICBpZiAodGhpcy4jbWluaW1pemVkKSB0aGlzLnJlc3RvcmUoKTtcclxuICAgICAgICAgICAgZWxzZSBpZiAodGhpcy5oaWRkZW4pIHRoaXMuaGlkZGVuID0gZmFsc2U7XHJcbiAgICAgICAgICAgIGVsc2UgdGhpcy5icmluZ1RvRnJvbnQoKTtcclxuICAgICAgICB9KTtcclxuICAgICAgICBCYXNlV2luZG93LiN0YXNrYmFyLmFwcGVuZChidXR0b24pO1xyXG4gICAgICAgIHJldHVybiBidXR0b247XHJcbiAgICB9XHJcblxyXG4gICAgI2NhbmNlbEFuaW1hdGlvbigpIHtcclxuICAgICAgICB0aGlzLiNhbmltYXRpb24/LmNhbmNlbCgpO1xyXG4gICAgICAgIHRoaXMuI2FuaW1hdGlvbiA9IG51bGw7XHJcbiAgICAgICAgdGhpcy4jYm91bmRzQW5pbWF0aW9uID0gZmFsc2U7XHJcbiAgICB9XHJcblxyXG4gICAgI2FuaW1hdGUoa2V5ZnJhbWVzOiBLZXlmcmFtZVtdLCBvbkZpbmlzaD86ICgpID0+IHZvaWQpIHtcclxuICAgICAgICB0aGlzLiNjYW5jZWxBbmltYXRpb24oKTtcclxuICAgICAgICBpZiAod2luZG93Lm1hdGNoTWVkaWEoXCIocHJlZmVycy1yZWR1Y2VkLW1vdGlvbjogcmVkdWNlKVwiKS5tYXRjaGVzIHx8IHR5cGVvZiB0aGlzLiNjb250YWluZXIuYW5pbWF0ZSAhPT0gXCJmdW5jdGlvblwiKSB7XHJcbiAgICAgICAgICAgIG9uRmluaXNoPy4oKTtcclxuICAgICAgICAgICAgcmV0dXJuO1xyXG4gICAgICAgIH1cclxuICAgICAgICBjb25zdCBhbmltYXRpb24gPSB0aGlzLiNjb250YWluZXIuYW5pbWF0ZShrZXlmcmFtZXMsIHsgZHVyYXRpb246IDIyMCwgZWFzaW5nOiBcImN1YmljLWJlemllcigwLjIsIDAsIDAsIDEpXCIgfSk7XHJcbiAgICAgICAgdGhpcy4jYW5pbWF0aW9uID0gYW5pbWF0aW9uO1xyXG4gICAgICAgIGFuaW1hdGlvbi5vbmZpbmlzaCA9ICgpID0+IHtcclxuICAgICAgICAgICAgaWYgKHRoaXMuI2FuaW1hdGlvbiAhPT0gYW5pbWF0aW9uKSByZXR1cm47XHJcbiAgICAgICAgICAgIHRoaXMuI2FuaW1hdGlvbiA9IG51bGw7XHJcbiAgICAgICAgICAgIHRoaXMuI2JvdW5kc0FuaW1hdGlvbiA9IGZhbHNlO1xyXG4gICAgICAgICAgICBvbkZpbmlzaD8uKCk7XHJcbiAgICAgICAgfTtcclxuICAgIH1cclxuXHJcbiAgICAjdG93YXJkc1JlY3QoZnJvbTogRE9NUmVjdCwgdGFyZ2V0OiBET01SZWN0KTogS2V5ZnJhbWVbXSB7XHJcbiAgICAgICAgY29uc3QgeCA9IHRhcmdldC5sZWZ0ICsgdGFyZ2V0LndpZHRoIC8gMiAtIChmcm9tLmxlZnQgKyBmcm9tLndpZHRoIC8gMik7XHJcbiAgICAgICAgY29uc3QgeSA9IHRhcmdldC50b3AgKyB0YXJnZXQuaGVpZ2h0IC8gMiAtIChmcm9tLnRvcCArIGZyb20uaGVpZ2h0IC8gMik7XHJcbiAgICAgICAgY29uc3Qgc2NhbGVYID0gdGFyZ2V0LndpZHRoIC8gTWF0aC5tYXgoZnJvbS53aWR0aCwgMSk7XHJcbiAgICAgICAgY29uc3Qgc2NhbGVZID0gdGFyZ2V0LmhlaWdodCAvIE1hdGgubWF4KGZyb20uaGVpZ2h0LCAxKTtcclxuICAgICAgICByZXR1cm4gW1xyXG4gICAgICAgICAgICB7IHRyYW5zZm9ybTogXCJub25lXCIsIG9wYWNpdHk6IDEgfSxcclxuICAgICAgICAgICAgeyB0cmFuc2Zvcm06IGB0cmFuc2xhdGUoJHt4fXB4LCAke3l9cHgpIHNjYWxlKCR7c2NhbGVYfSwgJHtzY2FsZVl9KWAsIG9wYWNpdHk6IDAgfSxcclxuICAgICAgICBdO1xyXG4gICAgfVxyXG5cclxuICAgICNhbmltYXRlQm91bmRzKGZyb206IERPTVJlY3QpIHtcclxuICAgICAgICBjb25zdCB0YXJnZXQgPSB0aGlzLiNjb250YWluZXIuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XHJcbiAgICAgICAgdGhpcy4jYW5pbWF0ZShbXHJcbiAgICAgICAgICAgIHsgbGVmdDogYCR7ZnJvbS5sZWZ0fXB4YCwgdG9wOiBgJHtmcm9tLnRvcH1weGAsIHdpZHRoOiBgJHtmcm9tLndpZHRofXB4YCwgaGVpZ2h0OiBgJHtmcm9tLmhlaWdodH1weGAgfSxcclxuICAgICAgICAgICAgeyBsZWZ0OiBgJHt0YXJnZXQubGVmdH1weGAsIHRvcDogYCR7dGFyZ2V0LnRvcH1weGAsIHdpZHRoOiBgJHt0YXJnZXQud2lkdGh9cHhgLCBoZWlnaHQ6IGAke3RhcmdldC5oZWlnaHR9cHhgIH0sXHJcbiAgICAgICAgXSk7XHJcbiAgICAgICAgdGhpcy4jYm91bmRzQW5pbWF0aW9uID0gdGhpcy4jYW5pbWF0aW9uICE9PSBudWxsO1xyXG4gICAgfVxyXG5cclxuICAgICN1cGRhdGVNYXhpbWl6ZUJ1dHRvbigpIHtcclxuICAgICAgICBjb25zdCBidXR0b24gPSB0aGlzLiNxczxIVE1MQnV0dG9uRWxlbWVudD4oXCIud2luZG93LW1heGltaXplXCIpO1xyXG4gICAgICAgIGlmIChidXR0b24pIGJ1dHRvbi5zZXRBdHRyaWJ1dGUoXCJhcmlhLWxhYmVsXCIsIHRoaXMubWF4aW1pemVkID8gXCJSZXN0b3JlXCIgOiBcIk1heGltaXplXCIpO1xyXG4gICAgfVxyXG5cclxuICAgIGdldCB4KCkge1xyXG4gICAgICAgIHJldHVybiB0aGlzLiNwb3NpdGlvbi54O1xyXG4gICAgfVxyXG5cclxuICAgIHNldCB4KHg6IG51bWJlcikge1xyXG4gICAgICAgIHRoaXMuI3Bvc2l0aW9uLnggPSB4O1xyXG4gICAgICAgIHRoaXMuI2NvbnRhaW5lci5zdHlsZS5sZWZ0ID0gYCR7eH1weGA7XHJcbiAgICB9XHJcblxyXG4gICAgZ2V0IHkoKSB7XHJcbiAgICAgICAgcmV0dXJuIHRoaXMuI3Bvc2l0aW9uLnk7XHJcbiAgICB9XHJcblxyXG4gICAgc2V0IHkoeTogbnVtYmVyKSB7XHJcbiAgICAgICAgdGhpcy4jcG9zaXRpb24ueSA9IHk7XHJcbiAgICAgICAgdGhpcy4jY29udGFpbmVyLnN0eWxlLnRvcCA9IGAke3l9cHhgO1xyXG4gICAgfVxyXG5cclxuICAgIGdldCBwb3NpdGlvbigpIHtcclxuICAgICAgICByZXR1cm4gdGhpcy4jcG9zaXRpb247XHJcbiAgICB9XHJcblxyXG4gICAgc2V0IHBvc2l0aW9uKHBvczogVmVjdG9yMikge1xyXG4gICAgICAgIHRoaXMuI3Bvc2l0aW9uID0gcG9zO1xyXG4gICAgICAgIHRoaXMuI2NvbnRhaW5lci5zdHlsZS5sZWZ0ID0gYCR7cG9zLnh9cHhgO1xyXG4gICAgICAgIHRoaXMuI2NvbnRhaW5lci5zdHlsZS50b3AgPSBgJHtwb3MueX1weGA7XHJcbiAgICB9XHJcblxyXG4gICAgZ2V0IHdpZHRoKCkge1xyXG4gICAgICAgIHJldHVybiB0aGlzLiNkaW1lbnNpb25zLng7XHJcbiAgICB9XHJcblxyXG4gICAgc2V0IHdpZHRoKHc6IG51bWJlcikge1xyXG4gICAgICAgIHRoaXMuI2RpbWVuc2lvbnMueCA9IHc7XHJcbiAgICAgICAgdGhpcy4jY29udGFpbmVyLnN0eWxlLndpZHRoID0gYCR7d31weGA7XHJcbiAgICB9XHJcblxyXG4gICAgZ2V0IGhlaWdodCgpIHtcclxuICAgICAgICByZXR1cm4gdGhpcy4jZGltZW5zaW9ucy55O1xyXG4gICAgfVxyXG5cclxuICAgIHNldCBoZWlnaHQoaDogbnVtYmVyKSB7XHJcbiAgICAgICAgdGhpcy4jZGltZW5zaW9ucy55ID0gaDtcclxuICAgICAgICB0aGlzLiNjb250YWluZXIuc3R5bGUuaGVpZ2h0ID0gYCR7aH1weGA7XHJcbiAgICB9XHJcblxyXG4gICAgZ2V0IGRpbWVuc2lvbnMoKSB7XHJcbiAgICAgICAgcmV0dXJuIHRoaXMuI2RpbWVuc2lvbnM7XHJcbiAgICB9XHJcblxyXG4gICAgc2V0IGRpbWVuc2lvbnMoZDogVmVjdG9yMikge1xyXG4gICAgICAgIHRoaXMuI2RpbWVuc2lvbnMgPSBkO1xyXG4gICAgICAgIHRoaXMuI2NvbnRhaW5lci5zdHlsZS53aWR0aCA9IGAke2QueH1weGA7XHJcbiAgICAgICAgdGhpcy4jY29udGFpbmVyLnN0eWxlLmhlaWdodCA9IGAke2QueX1weGA7XHJcbiAgICB9XHJcblxyXG4gICAgZ2V0IGhpZGRlbigpIHtcclxuICAgICAgICByZXR1cm4gdGhpcy4jaGlkZGVuO1xyXG4gICAgfVxyXG5cclxuICAgIHNldCBoaWRkZW4oaGlkZGVuOiBib29sZWFuKSB7XHJcbiAgICAgICAgaWYgKHRoaXMuI2Nsb3NlZCkgcmV0dXJuO1xyXG4gICAgICAgIHRoaXMuI3NldEhpZGRlbihoaWRkZW4pO1xyXG4gICAgfVxyXG5cclxuICAgICNzZXRIaWRkZW4oaGlkZGVuOiBib29sZWFuLCBkZWZlckRvbSA9IGZhbHNlKSB7XHJcbiAgICAgICAgdGhpcy4jY2FuY2VsQW5pbWF0aW9uKCk7XHJcbiAgICAgICAgdGhpcy4jaGlkZGVuID0gaGlkZGVuO1xyXG4gICAgICAgIGlmICghaGlkZGVuKSB0aGlzLiNtaW5pbWl6ZWQgPSBmYWxzZTtcclxuICAgICAgICB0aGlzLiNjb250YWluZXIuaGlkZGVuID0gaGlkZGVuICYmICFkZWZlckRvbTtcclxuICAgICAgICB0aGlzLiNjb250YWluZXIuaW5lcnQgPSBoaWRkZW47XHJcbiAgICAgICAgdGhpcy4jY29udGFpbmVyLnNldEF0dHJpYnV0ZShcImFyaWEtaGlkZGVuXCIsIFN0cmluZyhoaWRkZW4pKTtcclxuICAgICAgICB0aGlzLiNjb250YWluZXIuY2xhc3NMaXN0LnRvZ2dsZShcInNob3ctd2luZG93XCIsICFoaWRkZW4pO1xyXG4gICAgICAgIHRoaXMuI2NvbnRhaW5lci5jbGFzc0xpc3QudG9nZ2xlKFwiaGlkZS13aW5kb3dcIiwgaGlkZGVuICYmICFkZWZlckRvbSk7XHJcbiAgICAgICAgaWYgKGhpZGRlbikge1xyXG4gICAgICAgICAgICB0aGlzLiNyZXNldERyYWdnaW5nKCk7XHJcbiAgICAgICAgICAgIGlmIChCYXNlV2luZG93LiNhY3RpdmUgPT09IHRoaXMpIEJhc2VXaW5kb3cuI2FjdGl2YXRlTmV4dCgpO1xyXG4gICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgIHRoaXMuYnJpbmdUb0Zyb250KCk7XHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG5cclxuICAgIGdldENvbnRhaW5lcigpIHtcclxuICAgICAgICByZXR1cm4gdGhpcy4jY29udGFpbmVyO1xyXG4gICAgfVxyXG5cclxuICAgIGNsb3NlKCkge1xyXG4gICAgICAgIGlmICh0aGlzLiNjbG9zZWQpIHJldHVybjtcclxuICAgICAgICBjb25zdCB2aXNpYmxlID0gIXRoaXMuaGlkZGVuO1xyXG4gICAgICAgIGNvbnN0IGhhZEZvY3VzID0gdGhpcy4jY29udGFpbmVyLmNvbnRhaW5zKGRvY3VtZW50LmFjdGl2ZUVsZW1lbnQpO1xyXG4gICAgICAgIHRoaXMuI2Nsb3NlZCA9IHRydWU7XHJcbiAgICAgICAgdGhpcy4jc2V0SGlkZGVuKHRydWUsIHZpc2libGUpO1xyXG4gICAgICAgIHRoaXMuI3Rhc2tiYXJCdXR0b24ucmVtb3ZlKCk7XHJcbiAgICAgICAgaWYgKGhhZEZvY3VzICYmIEJhc2VXaW5kb3cuI2FjdGl2ZSkgQmFzZVdpbmRvdy4jYWN0aXZlLiNjb250YWluZXIuZm9jdXMoKTtcclxuICAgICAgICBpZiAodmlzaWJsZSkge1xyXG4gICAgICAgICAgICB0aGlzLiNhbmltYXRlKFtcclxuICAgICAgICAgICAgICAgIHsgdHJhbnNmb3JtOiBcIm5vbmVcIiwgb3BhY2l0eTogMSB9LFxyXG4gICAgICAgICAgICAgICAgeyB0cmFuc2Zvcm06IFwic2NhbGUoMC45NSlcIiwgb3BhY2l0eTogMCB9LFxyXG4gICAgICAgICAgICBdLCAoKSA9PiB0aGlzLiNkZXN0cm95KCkpO1xyXG4gICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgIHRoaXMuI2Rlc3Ryb3koKTtcclxuICAgICAgICB9XHJcbiAgICB9XHJcblxyXG4gICAgI2Rlc3Ryb3koKSB7XHJcbiAgICAgICAgQmFzZVdpbmRvdy5pbnN0YW5jZXMgPSBCYXNlV2luZG93Lmluc3RhbmNlcy5maWx0ZXIoKHcpID0+IHcgIT09IHRoaXMpO1xyXG4gICAgICAgIEJhc2VXaW5kb3cuI0xJU1RFTkVSUy5mb3JFYWNoKChsaXN0ZW5lcnMpID0+IGxpc3RlbmVycy5kZWxldGUodGhpcykpO1xyXG4gICAgICAgIHRoaXMuI2NvbnRhaW5lci5yZW1vdmUoKTtcclxuICAgICAgICB0aGlzLiNjb250YWluZXIucmVwbGFjZUNoaWxkcmVuKCk7XHJcbiAgICB9XHJcblxyXG4gICAgI3FzPFQgZXh0ZW5kcyBFbGVtZW50ID0gSFRNTEVsZW1lbnQ+KHNlbDogc3RyaW5nKSB7XHJcbiAgICAgICAgcmV0dXJuIHRoaXMuI2NvbnRhaW5lci5xdWVyeVNlbGVjdG9yPFQ+KHNlbCk7XHJcbiAgICB9XHJcblxyXG4gICAgI2FsbDxUIGV4dGVuZHMgRWxlbWVudCA9IEhUTUxFbGVtZW50PihzZWw6IHN0cmluZykge1xyXG4gICAgICAgIHJldHVybiB0aGlzLiNjb250YWluZXIucXVlcnlTZWxlY3RvckFsbDxUPihzZWwpO1xyXG4gICAgfVxyXG59XHJcblxyXG5mdW5jdGlvbiBodG1sPFQ+KHN0cmluZ3M6IFRlbXBsYXRlU3RyaW5nc0FycmF5LCAuLi52YWx1ZXM6IGFueVtdKTogVCB7XHJcbiAgICByZXR1cm4gbmV3IERPTVBhcnNlcigpLnBhcnNlRnJvbVN0cmluZyhTdHJpbmcucmF3KHsgcmF3OiBzdHJpbmdzIH0sIC4uLnZhbHVlcyksIFwidGV4dC9odG1sXCIpLmJvZHkuZmlyc3RDaGlsZCBhcyBUO1xyXG59XHJcblxyXG5leHBvcnQgeyBCYXNlV2luZG93LCBodG1sLCBXaW5kb3dPcHRpb25zIH07XHJcbiIsImV4cG9ydCBjbGFzcyBWZWN0b3IyIHtcclxuICAgIHN0YXRpYyBPUkRFUiA9IDI7XHJcblxyXG4gICAgI2Nvb3JkczogW251bWJlciwgbnVtYmVyXTtcclxuXHJcbiAgICBjb25zdHJ1Y3Rvcih4PzogbnVtYmVyLCB5PzogbnVtYmVyKSB7XHJcbiAgICAgICAgdGhpcy4jY29vcmRzID0gW3ggPz8gMCwgeSA/PyAwXTtcclxuICAgIH1cclxuXHJcbiAgICAqW1N5bWJvbC5pdGVyYXRvcl0oKTogSXRlcmFibGVJdGVyYXRvcjxudW1iZXI+IHtcclxuICAgICAgICB5aWVsZCogdGhpcy4jY29vcmRzO1xyXG4gICAgfVxyXG5cclxuICAgIGFkZCh2OiBWZWN0b3IyKTogVmVjdG9yMjtcclxuICAgIGFkZCh4OiBudW1iZXIsIHk/OiBudW1iZXIpOiBWZWN0b3IyO1xyXG4gICAgYWRkKHg6IFZlY3RvcjIgfCBudW1iZXIsIHk/OiBudW1iZXIpOiBWZWN0b3IyIHtcclxuICAgICAgICBpZiAoVmVjdG9yMi5pc1ZlY3RvcjIoeCkpIHtcclxuICAgICAgICAgICAgdGhpcy54ICs9IHgueDtcclxuICAgICAgICAgICAgdGhpcy55ICs9IHgueTtcclxuICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICB0aGlzLnggKz0geDtcclxuICAgICAgICAgICAgdGhpcy55ICs9IHkgPz8geDtcclxuICAgICAgICB9XHJcbiAgICAgICAgcmV0dXJuIHRoaXM7XHJcbiAgICB9XHJcblxyXG4gICAgc3VidHJhY3QodjogVmVjdG9yMik6IFZlY3RvcjI7XHJcbiAgICBzdWJ0cmFjdCh4OiBudW1iZXIsIHk/OiBudW1iZXIpOiBWZWN0b3IyO1xyXG4gICAgc3VidHJhY3QoeDogVmVjdG9yMiB8IG51bWJlciwgeT86IG51bWJlcik6IFZlY3RvcjIge1xyXG4gICAgICAgIGlmIChWZWN0b3IyLmlzVmVjdG9yMih4KSkge1xyXG4gICAgICAgICAgICB0aGlzLnggLT0geC54O1xyXG4gICAgICAgICAgICB0aGlzLnkgLT0geC55O1xyXG4gICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgIHRoaXMueCAtPSB4O1xyXG4gICAgICAgICAgICB0aGlzLnkgLT0geSA/PyB4O1xyXG4gICAgICAgIH1cclxuICAgICAgICByZXR1cm4gdGhpcztcclxuICAgIH1cclxuXHJcbiAgICBtdWx0aXBseSh2OiBWZWN0b3IyKTogVmVjdG9yMjtcclxuICAgIG11bHRpcGx5KHg6IG51bWJlciwgeT86IG51bWJlcik6IFZlY3RvcjI7XHJcbiAgICBtdWx0aXBseSh4OiBWZWN0b3IyIHwgbnVtYmVyLCB5PzogbnVtYmVyKTogVmVjdG9yMiB7XHJcbiAgICAgICAgaWYgKFZlY3RvcjIuaXNWZWN0b3IyKHgpKSB7XHJcbiAgICAgICAgICAgIHRoaXMueCAqPSB4Lng7XHJcbiAgICAgICAgICAgIHRoaXMueSAqPSB4Lnk7XHJcbiAgICAgICAgfSBlbHNlIHtcclxuICAgICAgICAgICAgdGhpcy54ICo9IHg7XHJcbiAgICAgICAgICAgIHRoaXMueSAqPSB5ID8/IHg7XHJcbiAgICAgICAgfVxyXG4gICAgICAgIHJldHVybiB0aGlzO1xyXG4gICAgfVxyXG5cclxuICAgIGRpdmlkZSh2OiBWZWN0b3IyKTogVmVjdG9yMjtcclxuICAgIGRpdmlkZSh4OiBudW1iZXIsIHk/OiBudW1iZXIpOiBWZWN0b3IyO1xyXG4gICAgZGl2aWRlKHg6IFZlY3RvcjIgfCBudW1iZXIsIHk/OiBudW1iZXIpOiBWZWN0b3IyIHtcclxuICAgICAgICBpZiAoVmVjdG9yMi5pc1ZlY3RvcjIoeCkpIHtcclxuICAgICAgICAgICAgdGhpcy54IC89IHgueDtcclxuICAgICAgICAgICAgdGhpcy55IC89IHgueTtcclxuICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICB0aGlzLnggLz0geDtcclxuICAgICAgICAgICAgdGhpcy55IC89IHkgPz8geDtcclxuICAgICAgICB9XHJcbiAgICAgICAgcmV0dXJuIHRoaXM7XHJcbiAgICB9XHJcblxyXG4gICAgbmVnYXRlKCk6IFZlY3RvcjIge1xyXG4gICAgICAgIHJldHVybiB0aGlzLm11bHRpcGx5KC0xKTtcclxuICAgIH1cclxuXHJcbiAgICBhbmdsZVRvKHZlY3RvcjogVmVjdG9yMik6IG51bWJlciB7XHJcbiAgICAgICAgcmV0dXJuIE1hdGguYWNvcygodGhpcy5kb3QodmVjdG9yKSAvIHRoaXMubWFnbml0dWRlKSAqIHZlY3Rvci5tYWduaXR1ZGUpO1xyXG4gICAgfVxyXG5cclxuICAgIGRvdCh2ZWN0b3I6IFZlY3RvcjIpOiBudW1iZXIge1xyXG4gICAgICAgIHJldHVybiB0aGlzLnggKiB2ZWN0b3IueCArIHRoaXMueSAqIHZlY3Rvci55O1xyXG4gICAgfVxyXG5cclxuICAgIGdldCBtaW4oKTogbnVtYmVyIHtcclxuICAgICAgICByZXR1cm4gTWF0aC5taW4oLi4udGhpcy4jY29vcmRzKTtcclxuICAgIH1cclxuXHJcbiAgICBnZXQgbWF4KCk6IG51bWJlciB7XHJcbiAgICAgICAgcmV0dXJuIE1hdGgubWF4KC4uLnRoaXMuI2Nvb3Jkcyk7XHJcbiAgICB9XHJcblxyXG4gICAgbm9ybWFsaXplKCk6IFZlY3RvcjIge1xyXG4gICAgICAgIHJldHVybiB0aGlzLmRpdmlkZSh0aGlzLm1hZ25pdHVkZSk7XHJcbiAgICB9XHJcblxyXG4gICAgZXF1YWxzKHZlY3RvcjogVmVjdG9yMik6IGJvb2xlYW4ge1xyXG4gICAgICAgIHJldHVybiB2ZWN0b3IueCA9PT0gdGhpcy54ICYmIHZlY3Rvci55ID09PSB0aGlzLnk7XHJcbiAgICB9XHJcblxyXG4gICAgdG9TdHJpbmcoKTogc3RyaW5nIHtcclxuICAgICAgICByZXR1cm4gYFZlY3RvcjIgKCR7dGhpcy4jY29vcmRzLmpvaW4oXCIsIFwiKX0pYDtcclxuICAgIH1cclxuXHJcbiAgICBjbG9uZSgpOiBWZWN0b3IyIHtcclxuICAgICAgICByZXR1cm4gbmV3IFZlY3RvcjIoLi4udGhpcy4jY29vcmRzKTtcclxuICAgIH1cclxuXHJcbiAgICB0b0FycmF5KCk6IFtudW1iZXIsIG51bWJlcl0ge1xyXG4gICAgICAgIHJldHVybiBbLi4udGhpcy4jY29vcmRzXTtcclxuICAgIH1cclxuXHJcbiAgICB0b1BvaW50KCk6IHsgeDogbnVtYmVyOyB5OiBudW1iZXIgfSB7XHJcbiAgICAgICAgY29uc3QgeyB4LCB5IH0gPSB0aGlzO1xyXG4gICAgICAgIHJldHVybiB7IHgsIHkgfTtcclxuICAgIH1cclxuXHJcbiAgICBnZXQgbWFnbml0dWRlKCk6IG51bWJlciB7XHJcbiAgICAgICAgcmV0dXJuIE1hdGguc3FydCh0aGlzLnggKiB0aGlzLnggKyB0aGlzLnkgKiB0aGlzLnkpO1xyXG4gICAgfVxyXG5cclxuICAgIGdldCBsZW5ndGgoKTogbnVtYmVyIHtcclxuICAgICAgICByZXR1cm4gdGhpcy5tYWduaXR1ZGU7XHJcbiAgICB9XHJcblxyXG4gICAgZ2V0IHgoKTogbnVtYmVyIHtcclxuICAgICAgICByZXR1cm4gdGhpcy4jY29vcmRzWzBdO1xyXG4gICAgfVxyXG5cclxuICAgIHNldCB4KHY6IG51bWJlcikge1xyXG4gICAgICAgIHRoaXMuI2Nvb3Jkc1swXSA9IHY7XHJcbiAgICB9XHJcblxyXG4gICAgZ2V0IHkoKTogbnVtYmVyIHtcclxuICAgICAgICByZXR1cm4gdGhpcy4jY29vcmRzWzFdO1xyXG4gICAgfVxyXG5cclxuICAgIHNldCB5KHY6IG51bWJlcikge1xyXG4gICAgICAgIHRoaXMuI2Nvb3Jkc1sxXSA9IHY7XHJcbiAgICB9XHJcblxyXG4gICAgZ2V0IDAoKTogbnVtYmVyIHtcclxuICAgICAgICByZXR1cm4gdGhpcy4jY29vcmRzWzBdO1xyXG4gICAgfVxyXG5cclxuICAgIHNldCAwKHY6IG51bWJlcikge1xyXG4gICAgICAgIHRoaXMuI2Nvb3Jkc1swXSA9IHY7XHJcbiAgICB9XHJcblxyXG4gICAgZ2V0IDEoKTogbnVtYmVyIHtcclxuICAgICAgICByZXR1cm4gdGhpcy4jY29vcmRzWzFdO1xyXG4gICAgfVxyXG5cclxuICAgIHNldCAxKHY6IG51bWJlcikge1xyXG4gICAgICAgIHRoaXMuI2Nvb3Jkc1sxXSA9IHY7XHJcbiAgICB9XHJcblxyXG4gICAgc3RhdGljIGdldCB6ZXJvKCk6IFZlY3RvcjIge1xyXG4gICAgICAgIHJldHVybiBuZXcgVmVjdG9yMigwLCAwKTtcclxuICAgIH1cclxuXHJcbiAgICBzdGF0aWMgZ2V0IG9yaWdpbigpOiBWZWN0b3IyIHtcclxuICAgICAgICByZXR1cm4gbmV3IFZlY3RvcjIoMCwgMCk7XHJcbiAgICB9XHJcblxyXG4gICAgc3RhdGljIGdldCB1cCgpOiBWZWN0b3IyIHtcclxuICAgICAgICByZXR1cm4gbmV3IFZlY3RvcjIoMCwgMSk7XHJcbiAgICB9XHJcblxyXG4gICAgc3RhdGljIGdldCBkb3duKCk6IFZlY3RvcjIge1xyXG4gICAgICAgIHJldHVybiBuZXcgVmVjdG9yMigwLCAtMSk7XHJcbiAgICB9XHJcblxyXG4gICAgc3RhdGljIGdldCBsZWZ0KCk6IFZlY3RvcjIge1xyXG4gICAgICAgIHJldHVybiBuZXcgVmVjdG9yMigtMSwgMCk7XHJcbiAgICB9XHJcblxyXG4gICAgc3RhdGljIGdldCByaWdodCgpOiBWZWN0b3IyIHtcclxuICAgICAgICByZXR1cm4gbmV3IFZlY3RvcjIoMSwgMCk7XHJcbiAgICB9XHJcblxyXG4gICAgc3RhdGljIGxlcnAoYTogVmVjdG9yMiwgYjogVmVjdG9yMiwgdDogbnVtYmVyKTogVmVjdG9yMiB7XHJcbiAgICAgICAgaWYgKHQgPCAwIHx8IHQgPiAxKSB0aHJvdyBuZXcgUmFuZ2VFcnJvcihcInQgaW4gbGVycChhLCBiLCB0KSBpcyBiZXR3ZWVuIDAgYW5kIDEgaW5jbHVzaXZlXCIpO1xyXG5cclxuICAgICAgICBjb25zdCBsZXJwID0gKGE6IG51bWJlciwgYjogbnVtYmVyLCB0OiBudW1iZXIpID0+ICgxIC0gdCkgKiBhICsgdCAqIGI7XHJcblxyXG4gICAgICAgIHJldHVybiBuZXcgVmVjdG9yMihsZXJwKGEueCwgYi54LCB0KSwgbGVycChhLnksIGIueSwgdCkpO1xyXG4gICAgfVxyXG5cclxuICAgIHN0YXRpYyBhZGQoYTogVmVjdG9yMiwgYjogVmVjdG9yMik6IFZlY3RvcjIge1xyXG4gICAgICAgIHJldHVybiBhLmNsb25lKCkuYWRkKGIpO1xyXG4gICAgfVxyXG5cclxuICAgIHN0YXRpYyBzdWJ0cmFjdChhOiBWZWN0b3IyLCBiOiBWZWN0b3IyKTogVmVjdG9yMiB7XHJcbiAgICAgICAgcmV0dXJuIGEuY2xvbmUoKS5zdWJ0cmFjdChiKTtcclxuICAgIH1cclxuXHJcbiAgICBzdGF0aWMgbXVsdGlwbHkoYTogVmVjdG9yMiwgYjogVmVjdG9yMik6IFZlY3RvcjIge1xyXG4gICAgICAgIHJldHVybiBhLmNsb25lKCkubXVsdGlwbHkoYik7XHJcbiAgICB9XHJcblxyXG4gICAgc3RhdGljIGRpdmlkZShhOiBWZWN0b3IyLCBiOiBWZWN0b3IyKTogVmVjdG9yMiB7XHJcbiAgICAgICAgcmV0dXJuIGEuY2xvbmUoKS5kaXZpZGUoYik7XHJcbiAgICB9XHJcblxyXG4gICAgc3RhdGljIG5lZ2F0ZSh2ZWN0b3I6IFZlY3RvcjIpOiBWZWN0b3IyIHtcclxuICAgICAgICByZXR1cm4gdmVjdG9yLmNsb25lKCkubmVnYXRlKCk7XHJcbiAgICB9XHJcblxyXG4gICAgc3RhdGljIGFuZ2xlVG8oYTogVmVjdG9yMiwgYjogVmVjdG9yMik6IG51bWJlciB7XHJcbiAgICAgICAgcmV0dXJuIGEuYW5nbGVUbyhiKTtcclxuICAgIH1cclxuXHJcbiAgICBzdGF0aWMgbm9ybWFsaXplKHZlY3RvcjogVmVjdG9yMik6IFZlY3RvcjIge1xyXG4gICAgICAgIHJldHVybiB2ZWN0b3IuY2xvbmUoKS5ub3JtYWxpemUoKTtcclxuICAgIH1cclxuXHJcbiAgICBzdGF0aWMgaXNWZWN0b3IyKHY6IHVua25vd24pOiB2IGlzIFZlY3RvcjIge1xyXG4gICAgICAgIHJldHVybiB2IGluc3RhbmNlb2YgVmVjdG9yMjtcclxuICAgIH1cclxufVxyXG4iLCIvLyBUaGUgbW9kdWxlIGNhY2hlXG52YXIgX193ZWJwYWNrX21vZHVsZV9jYWNoZV9fID0ge307XG5cbi8vIFRoZSByZXF1aXJlIGZ1bmN0aW9uXG5mdW5jdGlvbiBfX3dlYnBhY2tfcmVxdWlyZV9fKG1vZHVsZUlkKSB7XG5cdC8vIENoZWNrIGlmIG1vZHVsZSBpcyBpbiBjYWNoZVxuXHR2YXIgY2FjaGVkTW9kdWxlID0gX193ZWJwYWNrX21vZHVsZV9jYWNoZV9fW21vZHVsZUlkXTtcblx0aWYgKGNhY2hlZE1vZHVsZSAhPT0gdW5kZWZpbmVkKSB7XG5cdFx0cmV0dXJuIGNhY2hlZE1vZHVsZS5leHBvcnRzO1xuXHR9XG5cdC8vIENyZWF0ZSBhIG5ldyBtb2R1bGUgKGFuZCBwdXQgaXQgaW50byB0aGUgY2FjaGUpXG5cdHZhciBtb2R1bGUgPSBfX3dlYnBhY2tfbW9kdWxlX2NhY2hlX19bbW9kdWxlSWRdID0ge1xuXHRcdC8vIG5vIG1vZHVsZS5pZCBuZWVkZWRcblx0XHQvLyBubyBtb2R1bGUubG9hZGVkIG5lZWRlZFxuXHRcdGV4cG9ydHM6IHt9XG5cdH07XG5cblx0Ly8gRXhlY3V0ZSB0aGUgbW9kdWxlIGZ1bmN0aW9uXG5cdF9fd2VicGFja19tb2R1bGVzX19bbW9kdWxlSWRdKG1vZHVsZSwgbW9kdWxlLmV4cG9ydHMsIF9fd2VicGFja19yZXF1aXJlX18pO1xuXG5cdC8vIFJldHVybiB0aGUgZXhwb3J0cyBvZiB0aGUgbW9kdWxlXG5cdHJldHVybiBtb2R1bGUuZXhwb3J0cztcbn1cblxuIiwiLy8gZGVmaW5lIGdldHRlciBmdW5jdGlvbnMgZm9yIGhhcm1vbnkgZXhwb3J0c1xuX193ZWJwYWNrX3JlcXVpcmVfXy5kID0gKGV4cG9ydHMsIGRlZmluaXRpb24pID0+IHtcblx0Zm9yKHZhciBrZXkgaW4gZGVmaW5pdGlvbikge1xuXHRcdGlmKF9fd2VicGFja19yZXF1aXJlX18ubyhkZWZpbml0aW9uLCBrZXkpICYmICFfX3dlYnBhY2tfcmVxdWlyZV9fLm8oZXhwb3J0cywga2V5KSkge1xuXHRcdFx0T2JqZWN0LmRlZmluZVByb3BlcnR5KGV4cG9ydHMsIGtleSwgeyBlbnVtZXJhYmxlOiB0cnVlLCBnZXQ6IGRlZmluaXRpb25ba2V5XSB9KTtcblx0XHR9XG5cdH1cbn07IiwiX193ZWJwYWNrX3JlcXVpcmVfXy5vID0gKG9iaiwgcHJvcCkgPT4gKE9iamVjdC5wcm90b3R5cGUuaGFzT3duUHJvcGVydHkuY2FsbChvYmosIHByb3ApKSIsIi8vIGRlZmluZSBfX2VzTW9kdWxlIG9uIGV4cG9ydHNcbl9fd2VicGFja19yZXF1aXJlX18uciA9IChleHBvcnRzKSA9PiB7XG5cdGlmKHR5cGVvZiBTeW1ib2wgIT09ICd1bmRlZmluZWQnICYmIFN5bWJvbC50b1N0cmluZ1RhZykge1xuXHRcdE9iamVjdC5kZWZpbmVQcm9wZXJ0eShleHBvcnRzLCBTeW1ib2wudG9TdHJpbmdUYWcsIHsgdmFsdWU6ICdNb2R1bGUnIH0pO1xuXHR9XG5cdE9iamVjdC5kZWZpbmVQcm9wZXJ0eShleHBvcnRzLCAnX19lc01vZHVsZScsIHsgdmFsdWU6IHRydWUgfSk7XG59OyIsImltcG9ydCB7IEJhc2VXaW5kb3cgfSBmcm9tIFwiLi9CYXNlV2luZG93XCI7XHJcbmltcG9ydCB7IFZlY3RvcjIgfSBmcm9tIFwiLi9WZWN0b3IyXCI7XHJcblxyXG5uZXcgQmFzZVdpbmRvdyhuZXcgVmVjdG9yMih3aW5kb3cuaW5uZXJXaWR0aCAvIDIgLSAzMDAgLyAyLCB3aW5kb3cuaW5uZXJIZWlnaHQgLyAyIC0gMjAwIC8gMiksIG5ldyBWZWN0b3IyKDMwMCwgMjAwKSwge1xyXG4gICAgYmFyOiB7IGljb246IFwi8J+Mn1wiLCB0aXRsZTogXCJjYW52YXNraWxsXCIsIG1pbmltaXplOiB0cnVlLCBtYXhpbWl6ZTogdHJ1ZSwgY2xvc2U6IHRydWUgfSxcclxuICAgIG1vdmFibGU6IHRydWUsXHJcbiAgICByZXNpemFibGU6IHRydWUsXHJcbiAgICBjb250ZW50OiBcIlRoaXMgaXMgYSBzaW1wbGUgd2luZG93IGV4YW1wbGUuXCIsXHJcbn0pO1xyXG4iXSwibmFtZXMiOltdLCJzb3VyY2VSb290IjoiIn0=