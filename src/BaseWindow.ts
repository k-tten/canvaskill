import { Vector2 } from "./Vector2";

interface WindowOptions {
    bar?: {
        icon?: string | HTMLElement;
        title?: string;
        minimize?: boolean;
        maximize?: boolean;
        close?: boolean;
    };
    resizable?: boolean;
    movable?: boolean;
    content?: string | HTMLElement;
}

interface DragState {
    title: boolean;
    r: boolean;
    l: boolean;
    t: boolean;
    b: boolean;
}

interface LastPosition {
    title: { x: number; y: number };
    l: { x: number; y: number; l: number; w: number };
    t: { x: number; y: number; t: number; h: number };
}

class BaseWindow {
    static instances: BaseWindow[] = [];
    static #zIndexCounter = 1;
    static #active: BaseWindow | null = null;
    static #taskbar: HTMLElement | null = null;
    static readonly WINDOW_MIN_WIDTH = 192;
    static readonly WINDOW_MIN_HEIGHT = 24;

    static readonly #LISTENERS = new Map<keyof DocumentEventMap, Map<BaseWindow, EventListener>>();

    static {
        ["click", "mouseleave", "mouseup", "mousemove"].forEach((event) => {
            const listeners = new Map<BaseWindow, EventListener>();

            BaseWindow.#LISTENERS.set(event as keyof DocumentEventMap, listeners);

            document.addEventListener(event, (e) => listeners.forEach((l) => l(e)));
        });
        window.addEventListener("resize", () => {
            BaseWindow.instances.forEach((instance) => {
                if (instance.#restoreBounds) {
                    if (instance.#boundsAnimation) instance.#cancelAnimation();
                    instance.#fillViewport();
                }
            });
        });
    }

    #position!: Vector2;
    #dimensions!: Vector2;
    #hidden!: boolean;
    #container: HTMLElement;
    #taskbarButton: HTMLButtonElement;
    #restoreBounds: { position: Vector2; dimensions: Vector2 } | null = null;
    #minimized = false;
    #closed = false;
    #animation: Animation | null = null;
    #boundsAnimation = false;

    #isDragging: DragState = { title: false, r: false, l: false, t: false, b: false };

    #last: LastPosition = {
        title: { x: 0, y: 0 },
        l: { x: 0, y: 0, l: 0, w: 0 },
        t: { x: 0, y: 0, t: 0, h: 0 },
    };

    constructor(position: Vector2, dimensions: Vector2, options: WindowOptions = {}) {
        this.#container = html<HTMLElement>`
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
        if (options.movable || options.resizable) this.#setupDragListeners();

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

    #setupBar(bar?: WindowOptions["bar"]) {
        const header = this.#qs(".window-header")!;

        if (!bar) return header.remove();

        this.#container.classList.add("window-has-bar");
        const iconEl = this.#qs(".window-icon")!;
        const titleEl = this.#qs<HTMLHeadingElement>(".window-title")!;

        if (bar.icon) iconEl.append(bar.icon instanceof HTMLElement ? bar.icon : bar.icon.toString());
        else iconEl.remove();
        if (bar.title) titleEl.textContent = bar.title;

        const setupButton = (selector: string, enabled: boolean | undefined, action: () => void) => {
            const button = this.#qs<HTMLButtonElement>(selector)!;
            if (enabled) button.addEventListener("click", action);
            else button.remove();
        };
        setupButton(".window-minimize", bar.minimize, () => this.minimize());
        setupButton(".window-maximize", bar.maximize, () => {
            if (this.maximized) this.restore();
            else this.maximize();
        });
        setupButton(".window-close", bar.close, () => this.close());
    }

    #setupContent(content: string | HTMLElement) {
        this.#qs(".window-content")!.append(content instanceof HTMLElement ? content : content.toString());
    }

    #setupMovement(movable: boolean) {
        const header = this.#qs(".window-header");
        if (!movable || !header) return;

        header.classList.add("window-movable");
        header.addEventListener("mousedown", (event) => {
            if (event.button !== 0 || this.maximized || (event.target as Element).closest("button, a, input, select, textarea")) return;
            this.#cancelAnimation();
            this.#isDragging.title = true;
            this.#last.title = { x: event.clientX, y: event.clientY };
        });
    }

    #setupDragListeners() {
        const reset = this.#resetDragging.bind(this);

        BaseWindow.#LISTENERS.get("click")!.set(this, reset);
        BaseWindow.#LISTENERS.get("mouseup")!.set(this, reset);
        BaseWindow.#LISTENERS.get("mouseleave")!.set(this, reset);
        BaseWindow.#LISTENERS.get("mousemove")!.set(this, (e) => this.#drag(e as MouseEvent));
    }

    #setupResize(resizable: boolean) {
        if (!resizable) return this.#all(".trigger").forEach((el) => el.remove());

        const bind = (sel: string, flags: (keyof DragState)[]) =>
            this.#qs(sel)!.addEventListener("mousedown", (event) => {
                if (event.button !== 0 || this.maximized) return;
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

    #drag(e: MouseEvent) {
        if (this.#isDragging.title) {
            const { top, left } = this.#container.getBoundingClientRect();
            this.x = Math.max(left + e.clientX - this.#last.title.x, 0);
            this.y = Math.max(top + e.clientY - this.#last.title.y, 0);

            this.#last.title = { x: e.clientX, y: e.clientY };
        }

        const rect = this.#container.getBoundingClientRect();

        if (this.#isDragging.r) this.width = Math.max(e.clientX - rect.left, BaseWindow.WINDOW_MIN_WIDTH);

        if (this.#isDragging.b) this.height = Math.max(e.clientY - rect.top, this.#minHeight);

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
        if (this.hidden || this.#closed || !BaseWindow.instances.includes(this)) return;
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
        if (this.#minimized || this.hidden || this.#closed) return;
        this.#cancelAnimation();
        const from = this.#container.getBoundingClientRect();
        const target = this.#taskbarButton.getBoundingClientRect();
        const hadFocus = this.#container.contains(document.activeElement);
        this.#minimized = true;
        this.#setHidden(true, true);
        if (hadFocus) this.#taskbarButton.focus();
        this.#animate(this.#towardsRect(from, target), () => {
            this.#container.hidden = true;
        });
    }

    maximize() {
        if (this.maximized || this.#closed) return;
        const from = this.hidden ? null : this.#container.getBoundingClientRect();
        this.#cancelAnimation();
        if (this.hidden) this.#container.hidden = true;
        this.#resetDragging();
        this.#restoreBounds = {
            position: new Vector2(this.x, this.y),
            dimensions: new Vector2(this.hidden ? this.width : this.#container.offsetWidth, this.hidden ? this.height : this.#container.offsetHeight),
        };
        this.#container.classList.add("window-maximized");
        this.#fillViewport();
        this.#updateMaximizeButton();
        if (from) this.#animateBounds(from);
    }

    restore() {
        if (this.#closed) return;
        if (this.#minimized) {
            const from = this.#taskbarButton.getBoundingClientRect();
            this.#setHidden(false);
            const target = this.#container.getBoundingClientRect();
            this.#animate(this.#towardsRect(target, from).reverse());
            return;
        }
        if (!this.#restoreBounds) return;
        const from = this.hidden ? null : this.#container.getBoundingClientRect();
        this.#cancelAnimation();
        const bounds = this.#restoreBounds;
        this.#restoreBounds = null;
        this.#container.classList.remove("window-maximized");
        this.position = bounds.position;
        this.dimensions = bounds.dimensions;
        this.#updateMaximizeButton();
        if (from) this.#animateBounds(from);
    }

    #fillViewport() {
        this.position = new Vector2(0, 0);
        this.dimensions = new Vector2(window.innerWidth, Math.max(0, window.innerHeight - (BaseWindow.#taskbar?.offsetHeight ?? 0)));
    }

    #createTaskbarButton(bar?: WindowOptions["bar"]) {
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
            if (this.#minimized) this.restore();
            else if (this.hidden) this.hidden = false;
            else this.bringToFront();
        });
        BaseWindow.#taskbar.append(button);
        return button;
    }

    #cancelAnimation() {
        this.#animation?.cancel();
        this.#animation = null;
        this.#boundsAnimation = false;
    }

    #animate(keyframes: Keyframe[], onFinish?: () => void) {
        this.#cancelAnimation();
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || typeof this.#container.animate !== "function") {
            onFinish?.();
            return;
        }
        const animation = this.#container.animate(keyframes, { duration: 220, easing: "cubic-bezier(0.2, 0, 0, 1)" });
        this.#animation = animation;
        animation.onfinish = () => {
            if (this.#animation !== animation) return;
            this.#animation = null;
            this.#boundsAnimation = false;
            onFinish?.();
        };
    }

    #towardsRect(from: DOMRect, target: DOMRect): Keyframe[] {
        const x = target.left + target.width / 2 - (from.left + from.width / 2);
        const y = target.top + target.height / 2 - (from.top + from.height / 2);
        const scaleX = target.width / Math.max(from.width, 1);
        const scaleY = target.height / Math.max(from.height, 1);
        return [
            { transform: "none", opacity: 1 },
            { transform: `translate(${x}px, ${y}px) scale(${scaleX}, ${scaleY})`, opacity: 0 },
        ];
    }

    #animateBounds(from: DOMRect) {
        const target = this.#container.getBoundingClientRect();
        this.#animate([
            { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` },
            { left: `${target.left}px`, top: `${target.top}px`, width: `${target.width}px`, height: `${target.height}px` },
        ]);
        this.#boundsAnimation = this.#animation !== null;
    }

    #updateMaximizeButton() {
        const button = this.#qs<HTMLButtonElement>(".window-maximize");
        if (button) button.setAttribute("aria-label", this.maximized ? "Restore" : "Maximize");
    }

    get x() {
        return this.#position.x;
    }

    set x(x: number) {
        this.#position.x = x;
        this.#container.style.left = `${x}px`;
    }

    get y() {
        return this.#position.y;
    }

    set y(y: number) {
        this.#position.y = y;
        this.#container.style.top = `${y}px`;
    }

    get position() {
        return this.#position;
    }

    set position(pos: Vector2) {
        this.#position = pos;
        this.#container.style.left = `${pos.x}px`;
        this.#container.style.top = `${pos.y}px`;
    }

    get width() {
        return this.#dimensions.x;
    }

    set width(w: number) {
        this.#dimensions.x = w;
        this.#container.style.width = `${w}px`;
    }

    get height() {
        return this.#dimensions.y;
    }

    set height(h: number) {
        this.#dimensions.y = h;
        this.#container.style.height = `${h}px`;
    }

    get dimensions() {
        return this.#dimensions;
    }

    set dimensions(d: Vector2) {
        this.#dimensions = d;
        this.#container.style.width = `${d.x}px`;
        this.#container.style.height = `${d.y}px`;
    }

    get hidden() {
        return this.#hidden;
    }

    set hidden(hidden: boolean) {
        if (this.#closed) return;
        this.#setHidden(hidden);
    }

    #setHidden(hidden: boolean, deferDom = false) {
        this.#cancelAnimation();
        this.#hidden = hidden;
        if (!hidden) this.#minimized = false;
        this.#container.hidden = hidden && !deferDom;
        this.#container.inert = hidden;
        this.#container.setAttribute("aria-hidden", String(hidden));
        this.#container.classList.toggle("show-window", !hidden);
        this.#container.classList.toggle("hide-window", hidden && !deferDom);
        if (hidden) {
            this.#resetDragging();
            if (BaseWindow.#active === this) BaseWindow.#activateNext();
        } else {
            this.bringToFront();
        }
    }

    getContainer() {
        return this.#container;
    }

    close() {
        if (this.#closed) return;
        const visible = !this.hidden;
        const hadFocus = this.#container.contains(document.activeElement);
        this.#closed = true;
        this.#setHidden(true, visible);
        this.#taskbarButton.remove();
        if (hadFocus && BaseWindow.#active) BaseWindow.#active.#container.focus();
        if (visible) {
            this.#animate([
                { transform: "none", opacity: 1 },
                { transform: "scale(0.95)", opacity: 0 },
            ], () => this.#destroy());
        } else {
            this.#destroy();
        }
    }

    #destroy() {
        BaseWindow.instances = BaseWindow.instances.filter((w) => w !== this);
        BaseWindow.#LISTENERS.forEach((listeners) => listeners.delete(this));
        this.#container.remove();
        this.#container.replaceChildren();
    }

    #qs<T extends Element = HTMLElement>(sel: string) {
        return this.#container.querySelector<T>(sel);
    }

    #all<T extends Element = HTMLElement>(sel: string) {
        return this.#container.querySelectorAll<T>(sel);
    }
}

function html<T>(strings: TemplateStringsArray, ...values: any[]): T {
    return new DOMParser().parseFromString(String.raw({ raw: strings }, ...values), "text/html").body.firstChild as T;
}

export { BaseWindow, html, WindowOptions };
