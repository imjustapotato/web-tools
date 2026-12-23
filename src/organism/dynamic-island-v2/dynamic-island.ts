/*
 * Copyright (C) 2026 Kenneth Westhle Davila (kendavila.me)
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License.
 */
import type { InteractivityConfig, IslandConfig, IslandState, ParticleCommand } from './types';
import { AnimEngine } from './animation-engine';
import type { IslandMotion } from './animation-engine';

const EDGE_GAP = 24;
const DEFAULT_HOLD_MILLISECONDS = 3000;

/** A state as the island shows it. The flag marks a persistent state that has shrunk to its icon. */
type ShownState = IslandState & { isSentryRestoration?: boolean };

const toIcon = (state: IslandState): ShownState => ({
    ...state,
    title: '',
    subtitle: '',
    description: '',
    isSentryRestoration: true
});

const RESTING_ICON = toIcon({ id: 'resting', title: '', subtitle: '', persist: true });

/**
 * Dynamic Island v2.0 - Core Organism
 * Now with Shadow DOM isolation and Priority Queueing.
 */
export class DynamicIsland {
    public config: IslandConfig;
    public root!: ShadowRoot | HTMLDivElement;

    // Core Elements (Now inside Shadow DOM)
    public container!: HTMLDivElement;
    public pill!: HTMLDivElement;
    public pillBg!: HTMLDivElement; // The GPU proxy layer
    public content!: HTMLDivElement; // The layout boundary

    public indicatorWrapper!: HTMLDivElement;
    public particleLayer!: HTMLDivElement;
    public textWrapper!: HTMLDivElement;
    public titleEl!: HTMLDivElement;
    public subtitleEl!: HTMLDivElement;
    public descEl!: HTMLDivElement;
    private announcer!: HTMLDivElement;

    // Shared with the animation engine
    public motion: IslandMotion = AnimEngine.createMotion();
    public interactivity?: InteractivityConfig;
    public isDestroyed: boolean = false;

    private stateQueue: IslandState[] = [];
    private isProcessing: boolean = false;
    private isPeeking: boolean = false; // Opened from its icon by hover, focus or click
    public currentState: ShownState | null = null;
    private activePersistentState: IslandState | null = null;
    private currentProcessId: number = 0;
    private holdTimer?: ReturnType<typeof setTimeout>;
    private restartHold?: () => void; // Set while a temporary notice is held

    constructor(config: IslandConfig) {
        this.config = {
            useShadowDOM: true,
            debug: false,
            ...config
        };

        this.buildDOM();
        this.applyAnchoring();
        this.bindInteractivity();
        AnimEngine.listenForInput(this);

        this.log('Initialized with config:', this.config);
    }

    public mount(parent: HTMLElement = document.body) {
        parent.appendChild(this.container);
        this.log('Mounted to:', parent);
    }

    /** Stops every timer and animation and removes the island. It cannot be used again afterwards. */
    public destroy() {
        this.isDestroyed = true;
        this.stateQueue = [];
        this.currentProcessId++;
        clearTimeout(this.holdTimer);
        AnimEngine.stopEverything(this);
        this.container.remove();
    }

    private log(message: string, ...details: unknown[]) {
        if (this.config.debug) console.log(`[Dynamic Island] ${message}`, ...details);
    }

    private buildDOM() {
        // 1. Create Host Container
        this.container = document.createElement('div');
        this.container.className = 'di-container-host';

        // 2. Initialize Shadow DOM if enabled
        this.root = this.config.useShadowDOM
            ? this.container.attachShadow({ mode: 'open' })
            : this.container;

        const createElement = (className: string) => {
            const element = document.createElement('div');
            element.className = className;
            return element;
        };

        // 3. Particle Layer (Fixed viewport-matching layer inside Shadow DOM)
        this.particleLayer = createElement('di-particle-layer');

        // Screen readers hear each state from here, because the visible text is split up while it animates
        this.announcer = createElement('di-announcer');
        this.announcer.setAttribute('role', 'status');

        // 4. Inner Container (Real styling target)
        const innerContainer = createElement('di-container');
        this.pill = createElement('di-pill');
        this.pillBg = createElement('di-pill-bg');
        this.pillBg.setAttribute('data-surface', 'none');
        // Cuts off the content while the pill is smaller than its text, without cutting off the glows
        const clipLayer = createElement('di-clip');
        this.content = createElement('di-content mode-sentry');
        this.indicatorWrapper = createElement('di-indicator-wrapper');
        this.textWrapper = createElement('di-text-wrapper');
        this.titleEl = createElement('di-title');
        this.subtitleEl = createElement('di-subtitle');
        this.descEl = createElement('di-description');

        // Assemble
        this.textWrapper.append(this.titleEl, this.subtitleEl);
        this.content.append(this.indicatorWrapper, this.textWrapper, this.descEl);
        clipLayer.append(this.content);
        this.pill.append(this.pillBg, clipLayer);
        innerContainer.append(this.pill);
        this.root.append(this.particleLayer, this.announcer, innerContainer);

        // Initial State Defaults
        this.syncDefaults();
    }

    public injectStyles(css: string) {
        const styleId = 'di-v2-styles';
        let style = this.root.querySelector<HTMLStyleElement>(`#${styleId}`);

        if (!style) {
            style = document.createElement('style');
            style.id = styleId;
            this.root.appendChild(style);
        }

        style.textContent = css;
    }

    private syncDefaults() {
        const { defaultTitle = '', defaultSubtitle = '', defaultColor, defaultIcon = '', defaultPulse } = this.config;

        this.titleEl.textContent = defaultTitle;
        this.subtitleEl.textContent = defaultSubtitle;
        this.motion.mode = AnimEngine.getMode({ title: defaultTitle, subtitle: defaultSubtitle });
        this.content.className = `di-content mode-${this.motion.mode}`;
        AnimEngine.renderIndicator(this, defaultIcon, defaultPulse);

        if (defaultColor) {
            this.motion.themeColor = defaultColor;
            this.pill.style.setProperty('--di-color', defaultColor);
        }
    }

    private bindInteractivity(state?: IslandState) {
        const { interactive, interactivity, onClick, defaultTitle } = this.config;
        const legacyInteractivity: InteractivityConfig | undefined = interactive || onClick ? {
            onHover: interactive ? [] : undefined,
            onClick: onClick ? [{ type: 'callback', handler: onClick }] : undefined
        } : undefined;

        const label = state?.title || this.activePersistentState?.title || defaultTitle || 'Notifications';
        AnimEngine.bindInteractivity(this, state?.interactivity || interactivity || legacyInteractivity, label);
    }

    private applyAnchoring() {
        const { position, offsetX = 0, offsetY = 0 } = this.config;
        const style = this.container.style;

        style.position = 'fixed';
        style.zIndex = '999999';
        style.pointerEvents = 'none';
        style.display = 'flex';
        style.flexDirection = 'column';

        // A centered axis spans the whole screen instead of using a transform,
        // which would make the particle layer move together with the pill
        if (position.startsWith('top')) {
            style.top = `${EDGE_GAP + offsetY}px`;
        } else if (position.startsWith('bottom')) {
            style.bottom = `${EDGE_GAP + offsetY}px`;
        } else {
            style.top = `${offsetY}px`;
            style.bottom = `${-offsetY}px`;
            style.justifyContent = 'center';
        }

        if (position.endsWith('left')) {
            style.left = `${EDGE_GAP + offsetX}px`;
            style.alignItems = 'flex-start';
        } else if (position.endsWith('right')) {
            style.right = `${EDGE_GAP + offsetX}px`;
            style.alignItems = 'flex-end';
        } else {
            style.left = `${offsetX}px`;
            style.right = `${-offsetX}px`;
            style.alignItems = 'center';
        }

        // Room the pill must leave free, so a nudged island still fits a narrow screen
        const isCentered = position.endsWith('center');
        const nudgeRoom = isCentered ? 2 * Math.abs(offsetX) : Math.max(0, offsetX);
        style.setProperty('--di-reserved-width', `${2 * EDGE_GAP + nudgeRoom}px`);
    }

    public setState(state: IslandState) {
        if (this.isDestroyed) return;
        this.log('Queuing state:', state.id, state);

        if (state.priority === 1 || state.skipQueue) {
            this.log('High priority interrupt triggered.');
            this.stateQueue = [];
            this.currentProcessId++;
            clearTimeout(this.holdTimer);
            this.isProcessing = false;
        } else if (this.isAlreadyShown(state)) {
            this.adoptCallbacks(state);
            this.restartHold?.();
            return;
        } else {
            this.dropOutdatedStates(state);
        }

        this.stateQueue.push(state);
        void this.processQueue();
    }

    /** Changes what the island rests on without opening it. A notice that still shows finishes first. */
    public setBackground(state: IslandState) {
        if (this.isDestroyed) return;
        this.activePersistentState = state;
        // A persistent state still waiting is older and would replace this one
        this.stateQueue = this.stateQueue.filter((waiting) => !waiting.persist);
        const isShowingNotice = this.isProcessing && !this.currentState?.persist;
        if (isShowingNotice) return;

        this.currentProcessId++;
        clearTimeout(this.holdTimer);
        this.isProcessing = false;
        if (this.stateQueue.length > 0) void this.processQueue();
        else this.returnToRest();
    }

    private isAlreadyShown(state: IslandState) {
        if (this.stateQueue.length > 0) return false;
        const shownState = this.currentState?.isSentryRestoration ? this.activePersistentState : this.currentState;
        return shownState?.id === state.id && JSON.stringify(shownState) === JSON.stringify(state);
    }

    /** A repeat looks the same but can carry new callbacks, which the comparison cannot see. */
    private adoptCallbacks(state: IslandState) {
        if (state.persist) this.activePersistentState = state;
        this.currentState = this.currentState?.isSentryRestoration ? toIcon(state) : state;
        this.bindInteractivity(this.currentState);
    }

    private dropOutdatedStates(state: IslandState) {
        if (this.stateQueue.at(-1)?.id === state.id) this.stateQueue.pop();

        // Animations stand still in a hidden tab, so only the newest notice waits instead of all of them replaying later
        if (document.hidden) {
            this.stateQueue = this.stateQueue.filter((waiting) => !!waiting.persist !== !!state.persist);
        }
    }

    private async processQueue() {
        if (this.isProcessing) return;
        this.isProcessing = true;
        this.isPeeking = false;
        clearTimeout(this.holdTimer);
        this.restartHold = undefined;
        const processId = ++this.currentProcessId;

        while (this.stateQueue.length > 0) {
            const nextState = this.stateQueue.shift()!;
            const previousPersistentState = this.activePersistentState;
            if (nextState.persist) this.activePersistentState = nextState;

            try {
                this.announce(nextState);
                await this.show(nextState);
            } catch (error) {
                // One broken state must not block the ones behind it
                console.error('[Dynamic Island] Could not show state:', nextState.id, error);
                if (processId !== this.currentProcessId) return;
                this.activePersistentState = previousPersistentState;
                continue;
            }
            if (processId !== this.currentProcessId) return;

            if (nextState.persist) {
                if (this.stateQueue.length > 0) continue;
                this.isProcessing = false;
                this.log('State persistent. Waiting for next push.');
                if (this.restsAsIcon(nextState)) {
                    this.holdTimer = setTimeout(() => this.shrinkToIcon(), nextState.displayDuration || DEFAULT_HOLD_MILLISECONDS);
                }
                return;
            }

            await this.hold(nextState);
            this.restartHold = undefined;
            if (processId !== this.currentProcessId) return;
        }

        this.isProcessing = false;
        this.log('Queue exhausted. Returning to the resting state.');
        this.returnToRest();
    }

    private returnToRest() {
        this.announcer.textContent = '';
        this.currentState = this.getRestingState();
        this.bindInteractivity(this.currentState);

        // Someone still pointing at the icon was reading the state behind it before the notice came
        const background = this.activePersistentState;
        this.isPeeking = !!background && !!this.currentState.isSentryRestoration && this.isBeingRead();
        this.config.onShow?.(this.currentState);
        void AnimEngine.morphToState(this, this.isPeeking && background ? background : this.currentState);
    }

    private isBeingRead() {
        return this.motion.isHovered && !!this.interactivity?.onHover?.some(({ type }) => type === 'expand');
    }

    private show(state: ShownState) {
        this.currentState = state;
        this.bindInteractivity(state);
        this.config.onShow?.(state);
        return AnimEngine.morphToState(this, state);
    }

    private hold(state: IslandState) {
        return new Promise<void>((resolve) => {
            this.restartHold = () => {
                clearTimeout(this.holdTimer);
                this.holdTimer = setTimeout(resolve, state.displayDuration || DEFAULT_HOLD_MILLISECONDS);
            };
            this.restartHold();
        });
    }

    private announce(state: IslandState) {
        this.announcer.setAttribute('aria-live', state.priority === 1 ? 'assertive' : 'polite');
        this.announcer.textContent = [state.title, state.subtitle, state.description].filter(Boolean).join('. ');
    }

    private restsAsIcon(state: IslandState) {
        return state.alwaysSentry ?? this.config.alwaysSentry ?? false;
    }

    private getRestingState(): ShownState {
        const background = this.activePersistentState;
        if (!background) return RESTING_ICON;
        return this.restsAsIcon(background) ? toIcon(background) : background;
    }

    private shrinkToIcon() {
        this.currentState = this.getRestingState();
        if (this.isBeingRead()) {
            this.isPeeking = true;
            return;
        }
        void AnimEngine.morphToState(this, this.currentState);
    }

    /** Opens a persistent state that rests as an icon. Waiting notices keep their place in the queue. */
    public expandPersistentState() {
        if (this.isDestroyed || this.isPeeking || this.isProcessing) return;
        if (!this.currentState?.isSentryRestoration || !this.activePersistentState) return;
        this.isPeeking = true;
        void AnimEngine.morphToState(this, this.activePersistentState);
    }

    public collapsePersistentState() {
        if (this.isDestroyed || !this.isPeeking || !this.currentState) return;
        this.isPeeking = false;
        void AnimEngine.morphToState(this, this.currentState);
    }

    public fireParticle(command: ParticleCommand) {
        this.log('Firing particle:', command);
        AnimEngine.triggerWaterDroplet(this, command);
    }
}
