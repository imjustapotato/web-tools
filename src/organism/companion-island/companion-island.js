/*
 * Copyright (C) 2026 Kenneth Westhle Davila (kendavila.me)
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License.
 */

/**
 * The Dynamic Island of a tool. It rests on the Companion extension's connection and shows syncs,
 * slow work and short confirmations on top of it. Errors stay out of it, because they need longer to read.
 * Each page holds an element with the id "companion-status".
 */
import { DynamicIsland } from '../dynamic-island-v2/dynamic-island';
import islandStyles from '../dynamic-island-v2/dynamic-island.css?inline';

const CONNECTION_ID = 'companion-status';
const SUCCESS_COLOR = 'var(--success)';

const island = new DynamicIsland({ position: 'top-center', onShow: keepNoticeInView });
island.injectStyles(islandStyles);
island.mount(document.getElementById('companion-status'));

/* 1. Connection */
const CONNECTION_HOLD_MILLISECONDS = 5000;

const CONNECTION_LOOKS = {
    checking: {
        title: 'Checking Connection...',
        subtitle: '',
        color: 'var(--text-tertiary)',
        surfaceAnimation: 'pulse',
        pulse: { speed: 1, count: 1, gap: 0.2 }
    },
    'not-installed': {
        title: 'Companion Not Installed!',
        subtitle: 'Click to visit Download Page',
        color: 'var(--danger)',
        surfaceAnimation: 'pulse',
        interactivity: { onClick: [{ type: 'link', url: '/companion-page/' }] },
        restsAsIcon: true
    },
    primed: {
        title: 'Companion Primed',
        subtitle: 'Ready to Catch Data',
        color: 'var(--warning)',
        surfaceAnimation: 'pulse',
        pulse: { speed: 2.5, count: 1, gap: 0 },
        restsAsIcon: true
    },
    auto: {
        title: 'Auto Plotting',
        subtitle: 'Catching Data!',
        color: 'var(--accent-secondary)',
        surfaceAnimation: 'wiping',
        pulse: { speed: 1.5, count: 2, gap: 0 }
    }
};

let connectionStatus = null;

/** Shows the connection until it changes. A repeat of the same status does not open the island again. */
export function showCompanionStatus(status) {
    if (status === connectionStatus) return;
    connectionStatus = status;
    // Work in progress stays visible, and the new status shows once it is done
    if (!progressState) island.setState(createConnectionState());
}

function createConnectionState() {
    // A notice can come before the first status is known
    const { restsAsIcon = false, interactivity, ...look } = CONNECTION_LOOKS[connectionStatus ?? 'checking'];
    // A touch screen has no hover to open the icon again, so there the text stays visible
    const shrinksToIcon = restsAsIcon && !window.matchMedia('(hover: none)').matches;

    return {
        ...look,
        id: CONNECTION_ID,
        persist: true,
        alwaysSentry: shrinksToIcon,
        displayDuration: CONNECTION_HOLD_MILLISECONDS,
        interactivity: shrinksToIcon ? { ...interactivity, onHover: [{ type: 'expand' }] } : interactivity
    };
}

/* 2. Notices */
const SYNC_HOLD_MILLISECONDS = 3500;
const NOTICE_HOLD_MILLISECONDS = 2500;

const drawOutline = (path) => `<path d="${path}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/>`;
const PARTICLE_ICONS = {
    arrival: drawOutline('M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 20h14'),
    image: drawOutline('M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9h.01'),
    file: drawOutline('M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5')
};

const fireIcon = (direction, icon) => island.fireParticle({ direction, type: 'icon', content: PARTICLE_ICONS[icon], color: SUCCESS_COLOR });

/** Confirms a sync, then the island returns to the connection. Only new data flies in, because a reload sends the old data again. */
export function showSyncNotice(subtitle, { hasNewData }) {
    island.setState({
        id: 'companion-sync',
        title: 'Synced!',
        subtitle,
        color: SUCCESS_COLOR,
        displayDuration: SYNC_HOLD_MILLISECONDS
    });
    if (hasNewData) fireIcon('inbound', 'arrival');
}

/** Confirms something the user just did, so it does not wait behind older notices. "sends" names the icon that flies out with a file. */
export function showNotice(title, subtitle, { sends, color = SUCCESS_COLOR, holdMilliseconds = NOTICE_HOLD_MILLISECONDS } = {}) {
    island.setState({ id: 'notice', title, subtitle, color, displayDuration: holdMilliseconds, skipQueue: true });
    // Skipping the queue also drops a connection change that was still waiting in it
    island.setBackground(progressState ?? createConnectionState());
    if (sends) fireIcon('outbound', sends);
}

/* 3. Work in Progress */
const QUICK_WORK_MILLISECONDS = 300;
const READABLE_AFTER_MILLISECONDS = 450;

let progressState = null;
let progressTimer = null;

/**
 * Shows that the tool is working until endProgress(). Quick work never shows it, because it would only flash.
 * Work that is known to be slow can freeze the page, so there it shows at once and the result resolves when it can be read.
 */
export function showProgress(title, subtitle, { isKnownSlow = false } = {}) {
    clearTimeout(progressTimer);
    const show = () => {
        progressState = {
            id: 'progress',
            title,
            subtitle,
            color: 'var(--accent-secondary)',
            surfaceAnimation: 'shimmer',
            pulse: { speed: 1, count: 1, gap: 0 },
            persist: true
        };
        island.setState({ ...progressState, skipQueue: true });
    };

    if (!isKnownSlow) {
        progressTimer = setTimeout(show, QUICK_WORK_MILLISECONDS);
        return Promise.resolve();
    }
    show();
    return new Promise((resolve) => setTimeout(resolve, READABLE_AFTER_MILLISECONDS));
}

export function endProgress() {
    clearTimeout(progressTimer);
    if (!progressState) return;
    progressState = null;
    island.setBackground(createConnectionState());
}

/* 4. Phones: the island scrolls away with the header or is hidden, so there a notice comes into view and leaves again */
const HEADER_HEIGHT_PIXELS = 72;
const ENTRANCE_MILLISECONDS = 250;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

let noticeEntrance = null;

function keepNoticeInView({ id }) {
    const { container } = island;
    const isNotice = id !== CONNECTION_ID;
    noticeEntrance?.cancel();
    noticeEntrance = null;
    if (isNotice === container.classList.contains('is-notice')) return;

    // Read without the class, because a notice is always pinned to the screen
    container.classList.remove('is-notice');
    const { position, visibility } = getComputedStyle(container);
    const isHidden = visibility === 'hidden';
    const scrolledPixels = position === 'absolute' ? Math.min(window.scrollY, HEADER_HEIGHT_PIXELS) : 0;
    const isOutOfView = isHidden || scrolledPixels > 0;
    container.classList.toggle('is-notice', isNotice || isOutOfView);
    if (!isOutOfView) return;

    // A slide starts and ends where the page has scrolled the island to, so it never jumps
    noticeEntrance = container.animate(
        isHidden ? { opacity: [0, 1] } : { marginTop: [`${-scrolledPixels}px`, '0px'] },
        { duration: reducedMotion.matches ? 0 : ENTRANCE_MILLISECONDS, easing: 'ease-out', direction: isNotice ? 'normal' : 'reverse' }
    );
    if (!isNotice) noticeEntrance.onfinish = () => container.classList.remove('is-notice');
}
