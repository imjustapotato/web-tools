/*
 * Copyright (C) 2026 Kenneth Westhle Davila (kendavila.me)
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License.
 */
import { gsap } from 'gsap';
import type { DynamicIsland } from './dynamic-island';
import type { InteractivityAction, InteractivityConfig, IslandState, ParticleCommand, PulseConfig, TextAnimation } from './types';

/**
 * Dynamic Island v2.0 - Animation & Physics Engine
 *
 * Each animated property has one owner, so effects cannot leave each other half finished:
 * - pill: width and height (morph), scale and y (hover, impact), box-shadow (impact), --di-color (theme)
 * - pillBg: scaleX and scaleY (squish), scale, box-shadow and border-color (breathing)
 * - indicatorWrapper: scale and rotation (icon swap)
 * - textWrapper: x and y (slides to its new place while the pill resizes)
 */

export const PHYSICS = {
    spring: 'power4.out',
    bounce: 'back.out(1.5)',
    snap: 'expo.out',
    drop: 'power2.in',
    squish: 'elastic.out(1.2, 0.75)'
};

const MORPH_SECONDS = 0.6;
const SQUISH_SECONDS = 0.8;
const HOVER_SCALE = 1.03;
const PARTICLE_SIZE = 36;
// How far a near particle's middle is from the edge of the pill
const NEAR_MIN = 48;
const NEAR_MAX = 140;
const FALLBACK_COLOR = '#f8fafc';

// Written with the same parts as the glows, so GSAP can blend between them
const NO_GLOW = '0px 0px 0px 0px rgba(0, 0, 0, 0), 0px 0px 0px 0px rgba(0, 0, 0, 0)';
const RESTING_BORDER = 'rgba(255, 255, 255, 0.1)';

const buildGlow = (color: string, blur: number) => `0px 0px ${blur}px 0px ${color}, 0px 0px 0px 2px ${color}`;

/** GSAP can only blend real colors, so a variable such as var(--warning) is looked up first. */
const resolveColor = (element: HTMLElement, color: string) => {
    const variable = /^var\((--[\w-]+)\)$/.exec(color)?.[1];
    return variable ? getComputedStyle(element).getPropertyValue(variable).trim() || FALLBACK_COLOR : color;
};

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type Point = { x: number, y: number };

type IslandMode = 'sentry' | 'compact' | 'expanded';

/** Everything the engine must be able to stop when the state changes or the island is destroyed. */
export interface IslandMotion {
    mode: IslandMode;
    themeColor: string;
    shownIndicator: string;
    isHovered: boolean;
    isLifted: boolean;
    morphEnd?: gsap.core.Tween;
    resize?: gsap.core.Tween;
    textSlide?: gsap.core.Tween;
    textSwaps: Map<HTMLElement, gsap.core.Timeline>;
    breathing?: gsap.core.Timeline;
    pulse?: gsap.core.Timeline;
    impact?: gsap.core.Timeline;
    colorFade?: gsap.core.Tween;
    colorFlash?: gsap.core.Tween;
}

const measurePill = (pill: HTMLElement) => {
    // Computed size, because getBoundingClientRect would include the hover scale
    const { width, height } = getComputedStyle(pill);
    return { width: parseFloat(width) || 0, height: parseFloat(height) || 0 };
};

const measureText = ({ textWrapper }: DynamicIsland) => ({
    x: textWrapper.offsetLeft + Number(gsap.getProperty(textWrapper, 'x')),
    y: textWrapper.offsetTop + Number(gsap.getProperty(textWrapper, 'y'))
});

const isSafeLink = (url: string) => URL.canParse(url, location.href)
    && ['http:', 'https:', 'mailto:'].includes(new URL(url, location.href).protocol);

/** Identifies what the indicator shows, so an unchanged dot or icon stays in place between states. */
const describeIndicator = (icon: string, pulse?: PulseConfig) => icon || `dot ${JSON.stringify(pulse ?? null)}`;

const canExpand = (actions?: InteractivityAction[]) => !!actions?.some(({ type }) => type === 'expand');

export const AnimEngine = {
    createMotion: (): IslandMotion => ({
        mode: 'sentry',
        themeColor: FALLBACK_COLOR,
        shownIndicator: '',
        isHovered: false,
        isLifted: false,
        textSwaps: new Map()
    }),

    /** Start or replace the breathing glow. A delay keeps it from fighting the squish of a morph. */
    startBreathing: (island: DynamicIsland, options: { color?: string, speed?: number, scale?: number, glow?: number, delay?: number } = {}) => {
        const { pillBg, motion } = island;
        AnimEngine.endBreathing(island);
        if (prefersReducedMotion()) return;

        const { scale = 1.03, glow = 30, delay = 0 } = options;
        const color = resolveColor(pillBg, options.color ?? motion.themeColor);
        const secondsPerBreath = options.speed && options.speed > 0 ? options.speed : 3;
        // The beaming and pulse surfaces paint over this glow, so they take its color from here
        pillBg.style.setProperty('--di-glow-color', color);

        motion.breathing = gsap.timeline({ repeat: -1, yoyo: true, delay }).to(pillBg, {
            scale,
            boxShadow: buildGlow(color, glow),
            borderColor: color,
            duration: secondsPerBreath / 2,
            ease: 'sine.inOut'
        });
    },

    stopBreathing: (island: DynamicIsland) => {
        AnimEngine.endBreathing(island);
        gsap.to(island.pillBg, { scale: 1, duration: 0.25, ease: 'power2.out' });
    },

    endBreathing: ({ pillBg, motion }: DynamicIsland) => {
        motion.breathing?.kill();
        motion.breathing = undefined;
        pillBg.style.removeProperty('--di-glow-color');
        gsap.killTweensOf(pillBg);
        // Without a glow to remove, this would only hide the page's own border and shadow for a moment
        if (!pillBg.style.boxShadow && !pillBg.style.borderColor) return;
        gsap.to(pillBg, {
            boxShadow: NO_GLOW,
            borderColor: RESTING_BORDER,
            duration: 0.25,
            ease: 'power2.out',
            clearProps: 'boxShadow,borderColor'
        });
    },

    /** Listens once per island. The handlers read the current state's actions, so an old state's actions can never run. */
    listenForInput: (island: DynamicIsland) => {
        const { pill, motion } = island;
        let hasPointer = false;
        let hasKeyboardFocus = false;

        const handleEnter = () => {
            if (!island.interactivity) return;
            AnimEngine.liftPill(island, true);
            AnimEngine.executeActions(island, island.interactivity.onHover);
        };

        const handleLeave = () => {
            AnimEngine.liftPill(island, false);
            AnimEngine.executeActions(island, island.interactivity?.onLeave);
            island.collapsePersistentState();
        };

        // Keyboard focus reveals what a mouse reveals by hovering, and it stays open until both are gone
        const updateHover = () => {
            const isHovered = hasPointer || hasKeyboardFocus;
            if (island.isDestroyed || motion.isHovered === isHovered) return;
            motion.isHovered = isHovered;
            if (isHovered) handleEnter();
            else handleLeave();
        };

        const setPointer = (isInside: boolean) => {
            hasPointer = isInside;
            updateHover();
        };

        const setKeyboardFocus = (isFocused: boolean) => {
            hasKeyboardFocus = isFocused;
            updateHover();
        };

        const handleClick = (event: Event) => {
            if (!island.interactivity) return;
            event.stopPropagation();
            AnimEngine.triggerImpactGlow(island, '#ffffff');
            AnimEngine.executeActions(island, island.interactivity.onClick);
        };

        const handleKeydown = (event: KeyboardEvent) => {
            if (!island.interactivity || (event.key !== 'Enter' && event.key !== ' ')) return;
            event.preventDefault();
            pill.click();
        };

        pill.addEventListener('mouseenter', () => setPointer(true));
        pill.addEventListener('mouseleave', () => setPointer(false));
        pill.addEventListener('click', handleClick);
        pill.addEventListener('keydown', handleKeydown);
        pill.addEventListener('focus', () => setKeyboardFocus(pill.matches(':focus-visible')));
        pill.addEventListener('blur', () => setKeyboardFocus(false));
    },

    /** Applies as soon as a state starts to show, so clicks always match what is on screen. */
    bindInteractivity: (island: DynamicIsland, interactivity: InteractivityConfig | undefined, label: string) => {
        const { pill, motion } = island;
        const isInteractive = !!interactivity && Object.keys(interactivity).length > 0;
        const isButton = isInteractive && (!!interactivity.onClick?.length || canExpand(interactivity.onHover));

        island.interactivity = isInteractive ? interactivity : undefined;
        pill.style.cursor = isInteractive ? 'pointer' : 'default';
        AnimEngine.liftPill(island, isInteractive && motion.isHovered);

        if (!isButton) {
            ['role', 'aria-label'].forEach((name) => pill.removeAttribute(name));
            // Not removed, because that would drop the keyboard focus while a notice is passing by
            pill.setAttribute('tabindex', '-1');
            return;
        }
        pill.setAttribute('role', 'button');
        pill.setAttribute('tabindex', '0');
        pill.setAttribute('aria-label', label);
    },

    liftPill: ({ pill, motion }: DynamicIsland, isLifted: boolean) => {
        if (motion.isLifted === isLifted) return;
        motion.isLifted = isLifted;
        if (prefersReducedMotion()) {
            gsap.set(pill, { scale: 1, y: 0, overwrite: 'auto' });
            return;
        }
        gsap.to(pill, {
            scale: isLifted ? HOVER_SCALE : 1,
            y: isLifted ? -2 : 0,
            duration: 0.3,
            ease: isLifted ? PHYSICS.bounce : 'power2.out',
            overwrite: 'auto'
        });
    },

    executeActions: (island: DynamicIsland, actions: InteractivityAction[] = []) => {
        actions.forEach((action) => {
            // An earlier action in the list can destroy the island
            if (island.isDestroyed) return;
            switch (action.type) {
                case 'link':
                    if (action.url && isSafeLink(action.url)) window.open(action.url, '_blank', 'noopener');
                    break;
                case 'particle':
                    if (action.particleCommand) island.fireParticle(action.particleCommand);
                    break;
                case 'payload':
                    if (action.payload) island.setState(action.payload);
                    break;
                case 'animation':
                    if (action.animation === 'breathe') {
                        AnimEngine.startBreathing(island, { color: action.value ? String(action.value) : undefined });
                    } else if (action.animation === 'color' && action.value) {
                        AnimEngine.applyDynamicColor(island, String(action.value));
                    } else if (action.animation === 'squish') {
                        AnimEngine.triggerImpactGlow(island, String(action.value || '#ffffff'));
                    }
                    break;
                case 'expand':
                    island.expandPersistentState();
                    break;
                case 'callback':
                    action.handler?.();
                    break;
            }
        });
    },

    getMode: ({ title, subtitle, description }: Pick<IslandState, 'title' | 'subtitle' | 'description'>): IslandMode => {
        if (description) return 'expanded';
        return title || subtitle ? 'compact' : 'sentry';
    },

    /**
     * Resolves once the state is fully shown. A newer morph takes over from wherever this one is,
     * and the promise of the replaced morph never resolves, so its caller cannot continue.
     */
    morphToState: (island: DynamicIsland, state: IslandState) => new Promise<void>((resolve) => {
        const { config, content, motion, pill, pillBg, textWrapper } = island;
        const isReduced = prefersReducedMotion();
        const mode = AnimEngine.getMode(state);
        const slidesText = motion.mode !== 'sentry' && mode !== 'sentry';
        const fromSize = measurePill(pill);
        const fromText = measureText(island);

        // Stopped as whole tweens, because stopping them by property name leaves
        // the pill at a wrong size when two states arrive within one frame
        [motion.morphEnd, motion.resize, motion.textSlide].forEach((tween) => tween?.kill());
        gsap.set(textWrapper, { clearProps: 'transform' });
        gsap.set([pill, content], { clearProps: 'width,height' });

        motion.mode = mode;
        content.className = `di-content mode-${mode}`;
        AnimEngine.applyDynamicColor(island, state.color || config.defaultColor);
        AnimEngine.applySurfaceAnimation(pillBg, state.surfaceAnimation);
        const textSeconds = AnimEngine.swapTexts(island, state, isReduced);
        AnimEngine.morphIndicator(island, state);

        if (isReduced) {
            AnimEngine.endBreathing(island);
            gsap.set(pillBg, { scale: 1 });
            motion.morphEnd = gsap.delayedCall(0, resolve);
            return;
        }

        const toSize = measurePill(pill);
        // The content keeps its final layout while the pill opens around it, so text does not rewrap on every frame
        gsap.set(content, toSize);
        motion.resize = gsap.fromTo(pill, fromSize, {
            ...toSize,
            duration: MORPH_SECONDS,
            ease: PHYSICS.spring,
            onComplete: () => { gsap.set([pill, content], { clearProps: 'width,height' }); }
        });

        if (slidesText) {
            const toText = measureText(island);
            motion.textSlide = gsap.fromTo(textWrapper,
                { x: fromText.x - toText.x, y: fromText.y - toText.y },
                { x: 0, y: 0, duration: MORPH_SECONDS, ease: PHYSICS.spring, clearProps: 'transform' }
            );
        }

        AnimEngine.endBreathing(island);
        if (state.breathe) {
            AnimEngine.startBreathing(island, {
                color: state.breatheColor || state.color || config.defaultColor,
                speed: state.breatheSpeed,
                delay: SQUISH_SECONDS
            });
        }
        gsap.fromTo(pillBg,
            { scaleX: 1.15, scaleY: 0.85, transformOrigin: 'center center' },
            { scaleX: 1, scaleY: 1, duration: SQUISH_SECONDS, ease: PHYSICS.squish }
        );

        motion.morphEnd = gsap.delayedCall(Math.max(MORPH_SECONDS, textSeconds), resolve);
    }),

    applySurfaceAnimation: (pillBg: HTMLElement, surfaceType: string = 'none') => {
        pillBg.setAttribute('data-surface', surfaceType);
    },

    /** Swaps the icon or dot. The expanded mode has no indicator, so there it only shrinks away. */
    morphIndicator: (island: DynamicIsland, state: IslandState) => {
        const { config, indicatorWrapper: wrapper, motion } = island;
        const isHidden = motion.mode === 'expanded';
        const icon = state.icon || (!state.pulse && config.defaultIcon) || '';
        const pulse = state.pulse ?? config.defaultPulse;

        gsap.killTweensOf(wrapper);
        if (prefersReducedMotion()) {
            AnimEngine.renderIndicator(island, icon);
            gsap.set(wrapper, { scale: isHidden ? 0 : 1, rotation: 0 });
            return;
        }
        if (!isHidden && describeIndicator(icon, pulse) === motion.shownIndicator) {
            gsap.to(wrapper, { scale: 1, rotation: 0, duration: 0.2, ease: PHYSICS.spring });
            return;
        }

        gsap.to(wrapper, {
            scale: 0,
            rotation: -15,
            // Quicker in expanded mode, where the text slides over this spot
            duration: isHidden ? 0.1 : 0.2,
            ease: PHYSICS.drop,
            onComplete: () => {
                AnimEngine.renderIndicator(island, icon, isHidden ? undefined : pulse);
                if (isHidden) return;
                gsap.fromTo(wrapper,
                    { scale: 0, rotation: 15 },
                    { scale: 1, rotation: 0, duration: 0.4, ease: PHYSICS.spring }
                );
            }
        });
    },

    /** Icons are inserted as markup, so they must come from the app itself and never from outside data. */
    renderIndicator: ({ indicatorWrapper, motion }: DynamicIsland, icon: string, pulse?: PulseConfig) => {
        motion.pulse?.kill();
        motion.pulse = undefined;
        motion.shownIndicator = describeIndicator(icon, pulse);
        if (icon) {
            indicatorWrapper.innerHTML = icon;
            return;
        }

        const dot = document.createElement('div');
        dot.className = 'di-pulse-dot';
        indicatorWrapper.replaceChildren(dot);
        if (pulse && !prefersReducedMotion()) motion.pulse = AnimEngine.buildPulseTimeline(dot, pulse);
    },

    buildPulseTimeline: (dot: HTMLElement, { speed, count, gap }: PulseConfig) => {
        // An endless timeline without a length would keep GSAP busy for nothing
        if (!(speed > 0) || !(count >= 1)) return undefined;

        const timeline = gsap.timeline({ repeat: -1, repeatDelay: gap || 0 });
        for (let index = 0; index < count; index++) {
            const ripple = document.createElement('div');
            ripple.className = 'di-pulse-ripple';
            dot.appendChild(ripple);
            timeline.fromTo(ripple,
                { scale: 1, opacity: 0.8 },
                { scale: 3.5, opacity: 0, duration: speed, ease: 'power2.out' },
                index * speed * 0.4
            );
        }
        return timeline;
    },

    applyDynamicColor: ({ pill, motion }: DynamicIsland, color: string = FALLBACK_COLOR) => {
        motion.themeColor = color;
        motion.colorFlash?.kill();
        motion.colorFade?.kill();
        // Fading a variable to itself would hold on to the old theme's color while the page changes its theme
        if (pill.style.getPropertyValue('--di-color') === color) return;
        motion.colorFade = gsap.to(pill, {
            '--di-color': resolveColor(pill, color),
            duration: 0.3,
            ease: PHYSICS.snap,
            // Puts a variable back, so the color keeps following the page's theme
            onComplete: () => pill.style.setProperty('--di-color', color)
        });
    },

    /** Shows a color briefly, then returns to whatever the theme color is by then. */
    flashColor: (island: DynamicIsland, color: string, seconds: number) => {
        const { pill, motion } = island;
        motion.colorFlash?.kill();
        motion.colorFade?.kill();
        pill.style.setProperty('--di-color', color);
        motion.colorFlash = gsap.delayedCall(seconds, () => AnimEngine.applyDynamicColor(island, motion.themeColor));
    },

    /** Returns how many seconds the longest text swap takes. */
    swapTexts: ({ titleEl, subtitleEl, descEl, motion }: DynamicIsland, state: IslandState, isReduced: boolean) => {
        const visible = state.textAnimation || 'slide-up';
        const milliseconds = state.textDuration ?? 400;
        // Hidden text is replaced at once, so it cannot slide out the next time it is shown
        const headingAnimation = isReduced || motion.mode === 'sentry' ? 'none' : visible;
        const descriptionAnimation = isReduced || motion.mode !== 'expanded' ? 'none' : visible;

        return Math.max(
            AnimEngine.transitionText(motion, titleEl, state.title || '', headingAnimation, milliseconds),
            AnimEngine.transitionText(motion, subtitleEl, state.subtitle || '', headingAnimation, milliseconds),
            AnimEngine.transitionText(motion, descEl, state.description || '', descriptionAnimation, milliseconds)
        );
    },

    /** Returns how many seconds are left until the text is fully shown. */
    transitionText: ({ textSwaps }: IslandMotion, container: HTMLElement, newText: string, animation: TextAnimation = 'slide-up', duration: number = 400) => {
        const interrupted = container.querySelector<HTMLElement>('.di-text-incoming');
        const shownText = (interrupted ?? container).textContent ?? '';
        const shownOpacity = interrupted ? Number(getComputedStyle(interrupted).opacity) : 1;
        const isAnimated = animation !== 'none' && duration > 0;
        const seconds = duration / 1000;
        const runningSwap = textSwaps.get(container);

        if (shownText === newText && !interrupted) return 0;
        if (shownText === newText && isAnimated && runningSwap) {
            // Already on its way in, so it only speeds up when the new state wants it sooner
            const secondsLeft = runningSwap.duration() - runningSwap.time();
            runningSwap.timeScale(Math.max(runningSwap.timeScale(), secondsLeft / seconds));
            return secondsLeft / runningSwap.timeScale();
        }

        runningSwap?.kill();
        textSwaps.delete(container);
        if (!isAnimated) {
            container.textContent = newText;
            return 0;
        }

        const outgoing = document.createElement('div');
        outgoing.className = 'di-text-outgoing';
        outgoing.textContent = shownText;

        const incoming = document.createElement('div');
        incoming.className = 'di-text-incoming';
        incoming.style.opacity = '0';
        incoming.textContent = newText;

        container.replaceChildren(outgoing, incoming);

        const timeline = gsap.timeline({
            onComplete: () => {
                container.textContent = newText;
                textSwaps.delete(container);
            }
        });
        textSwaps.set(container, timeline);

        switch (animation) {
            case 'fade':
                timeline.fromTo(outgoing, { opacity: shownOpacity }, { opacity: 0, duration: seconds });
                timeline.fromTo(incoming, { opacity: 0 }, { opacity: 1, duration: seconds }, 0);
                break;
            case 'slide-up':
            case 'slide-down': {
                // Both texts travel together by the taller one's height, so they never cover each other
                const travel = Math.max(outgoing.offsetHeight, incoming.offsetHeight) * (animation === 'slide-up' ? 1 : -1);
                const slide = { duration: seconds, ease: 'power2.inOut' };
                timeline.fromTo(outgoing, { y: 0, opacity: shownOpacity }, { y: -travel, opacity: 0, ...slide });
                timeline.fromTo(incoming, { y: travel, opacity: 0 }, { y: 0, opacity: 1, ...slide }, 0);
                break;
            }
            case 'blur':
                timeline.fromTo(outgoing, { filter: 'blur(0px)', opacity: shownOpacity }, { filter: 'blur(10px)', opacity: 0, duration: seconds });
                timeline.fromTo(incoming, { filter: 'blur(10px)', opacity: 0 }, { filter: 'blur(0px)', opacity: 1, duration: seconds }, seconds * 0.1);
                break;
            case 'scale':
                timeline.fromTo(outgoing, { scale: 1, opacity: shownOpacity }, { scale: 0.8, opacity: 0, duration: seconds, ease: 'back.in(1.7)' });
                timeline.fromTo(incoming, { scale: 1.2, opacity: 0 }, { scale: 1, opacity: 1, duration: seconds, ease: 'back.out(1.7)' }, seconds * 0.2);
                break;
        }
        return timeline.duration();
    },

    triggerImpactGlow: ({ pill, motion }: DynamicIsland, color: string, duration: number = 1.2) => {
        const restingScale = motion.isLifted ? HOVER_SCALE : 1;
        motion.impact?.kill();
        motion.impact = gsap.timeline().fromTo(pill,
            { boxShadow: buildGlow(resolveColor(pill, color), 35) },
            { boxShadow: NO_GLOW, duration, ease: PHYSICS.snap, clearProps: 'boxShadow' }
        );
        if (prefersReducedMotion()) return;
        motion.impact.fromTo(pill,
            { scale: restingScale + 0.04 },
            { scale: restingScale, duration: 0.5, ease: PHYSICS.spring, overwrite: 'auto' },
            0
        );
    },

    applyParticleImpact: (island: DynamicIsland, command: ParticleCommand) => {
        const seconds = (command.impactDuration || 1200) / 1000;
        AnimEngine.triggerImpactGlow(island, command.impactColor || command.color, seconds);
        if (command.pillColor) AnimEngine.applyDynamicColor(island, command.pillColor);
        if (command.impactColor) AnimEngine.flashColor(island, command.impactColor, seconds);
    },

    triggerWaterDroplet: (island: DynamicIsland, command: ParticleCommand, reach: 'near' | 'far' = 'near') => {
        if (island.isDestroyed) return;
        if (prefersReducedMotion()) {
            AnimEngine.applyParticleImpact(island, command);
            return;
        }

        const { particleLayer } = island;
        // Animations stand still in a hidden tab, so only one particle waits instead of all of them flying at once later
        if (document.hidden && particleLayer.childElementCount > 0) return;
        const particle = document.createElement('div');
        particle.className = `di-particle type-${command.type}`;
        particle.style.top = '0';
        particle.style.left = '0';
        particle.style.setProperty('--di-particle-color', command.color);
        if (command.type === 'icon') {
            particle.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${command.content}</svg>`;
        } else {
            const emoji = document.createElement('span');
            emoji.className = 'di-particle-emoji';
            emoji.textContent = command.content;
            particle.appendChild(emoji);
        }
        particleLayer.appendChild(particle);

        // Measured instead of using the window, because a transformed ancestor can make the layer smaller
        const layerRect = particleLayer.getBoundingClientRect();
        // Read again for every step, because the island can move or resize while a particle is in the air
        const getHub = () => {
            const target = island.motion.mode === 'expanded' ? island.pill : island.indicatorWrapper;
            const { left, top, width, height } = target.getBoundingClientRect();
            return { x: left + width / 2 - layerRect.left, y: top + height / 2 - layerRect.top };
        };

        const hub = getHub();
        const spot = reach === 'near' ? AnimEngine.pickNearSpot(island, layerRect, hub) : AnimEngine.pickFarSpot(layerRect, hub);
        const timeline = gsap.timeline({ onComplete: () => particle.remove() });

        if (command.direction === 'outbound') {
            gsap.set(particle, { ...hub, xPercent: -50, yPercent: -50, scale: 0.1, opacity: 0 });
            AnimEngine.applyParticleImpact(island, command);

            // Leaves fast and slows down at its spot, so it is mostly seen clear of the pill
            timeline.to(particle, { ...spot, duration: 0.9, ease: 'power3.out' });
            timeline.to(particle, { scale: 1, opacity: 1, duration: 0.25, ease: 'power2.out' }, 0);
            timeline.to(particle, { scale: 0.4, opacity: 0, duration: 0.4, ease: 'power2.in' }, '-=0.1');
            return;
        }

        gsap.set(particle, { ...spot, xPercent: -50, yPercent: -50, scale: 0.4, opacity: 0 });
        // Appears where it starts and only then sets off, otherwise it would first be visible next to the island
        timeline.to(particle, { scale: 1, opacity: 1, duration: 0.3, ease: 'power2.out' });
        timeline.to(particle, { x: () => getHub().x, y: () => getHub().y, duration: 0.6, ease: 'power2.in' });
        timeline.to(particle, { x: () => getHub().x, y: () => getHub().y, scale: 0, opacity: 0, duration: 0.2 });
        timeline.call(() => {
            if (!island.isDestroyed) AnimEngine.applyParticleImpact(island, command);
        });
    },

    /** A random spot next to the pill, on the side that faces the page, so it never covers the pill. */
    pickNearSpot: ({ config, content, pill }: DynamicIsland, layerRect: DOMRect, hub: Point): Point => {
        const { position } = config;
        const pillRect = pill.getBoundingClientRect();
        // The content already has its final height while the pill is still opening
        const height = Math.max(pillRect.height, content.offsetHeight);
        const growth = height - pillRect.height;

        let top = pillRect.top - layerRect.top;
        if (position.startsWith('bottom')) top -= growth;
        if (position.startsWith('center')) top -= growth / 2;

        const isAbove = position.startsWith('bottom') || (position.startsWith('center') && Math.random() < 0.5);
        const distance = gsap.utils.random(NEAR_MIN, NEAR_MAX);
        return {
            x: gsap.utils.clamp(PARTICLE_SIZE, layerRect.width - PARTICLE_SIZE, hub.x + gsap.utils.random(-NEAR_MAX, NEAR_MAX)),
            y: gsap.utils.clamp(PARTICLE_SIZE, layerRect.height - PARTICLE_SIZE, isAbove ? top - distance : top + height + distance)
        };
    },

    /** The farthest of three random spots on the page, so it is rarely close to the pill. */
    pickFarSpot: ({ width, height }: DOMRect, hub: Point): Point => {
        const distanceToHub = (spot: Point) => Math.hypot(spot.x - hub.x, spot.y - hub.y);
        const spots = Array.from({ length: 3 }, () => ({
            x: gsap.utils.random(PARTICLE_SIZE, width - PARTICLE_SIZE),
            y: gsap.utils.random(PARTICLE_SIZE, height - PARTICLE_SIZE)
        }));
        return spots.reduce((farthest, spot) => distanceToHub(spot) > distanceToHub(farthest) ? spot : farthest);
    },

    /** Half of the burst stays near the pill and the other half spreads over the page. */
    triggerEmojiBurst: (island: DynamicIsland, emoji: string = '❤️', count: number = 8, color: string = '#fb7185', pillColor?: string) => {
        for (let index = 0; index < count; index++) {
            gsap.delayedCall(index * 0.1, () => AnimEngine.triggerWaterDroplet(island, {
                direction: 'outbound',
                type: 'emoji',
                content: emoji,
                color,
                pillColor
            }, index % 2 === 0 ? 'near' : 'far'));
        }
    },

    /** Endless timelines keep running on removed elements, so a destroyed island has to stop them itself. */
    stopEverything: ({ indicatorWrapper, motion, particleLayer, pill, pillBg, textWrapper }: DynamicIsland) => {
        motion.morphEnd?.kill();
        motion.breathing?.kill();
        motion.pulse?.kill();
        motion.impact?.kill();
        motion.colorFlash?.kill();
        motion.textSwaps.forEach((timeline) => timeline.kill());
        gsap.killTweensOf([pill, pillBg, textWrapper, indicatorWrapper, ...particleLayer.children]);
    }
};
