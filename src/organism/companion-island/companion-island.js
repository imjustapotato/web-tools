/*
 * Copyright (C) 2026 Kenneth Westhle Davila (kendavila.me)
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License.
 */

/**
 * Shows the Companion extension's connection and syncs on the Dynamic Island.
 * Shared by the tools that talk to the extension. Each page holds an element with the id "companion-status".
 */
import { DynamicIsland } from '../dynamic-island-v2/dynamic-island';
import islandStyles from '../dynamic-island-v2/dynamic-island.css?inline';

const STATUS_HOLD_MILLISECONDS = 5000;
const SYNC_HOLD_MILLISECONDS = 3500;

const COMPANION_STATUSES = {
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

const SYNC_COLOR = 'var(--success)';
const DATA_ARRIVES_ICON = '<path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 20h14" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/>';

const island = new DynamicIsland({ position: 'top-center' });
island.injectStyles(islandStyles);
island.mount(document.getElementById('companion-status'));

let shownStatus = null;

/** Shows the connection until it changes. A repeat of the same status does not open the island again. */
export function showCompanionStatus(status) {
    if (status === shownStatus) return;
    shownStatus = status;

    const { restsAsIcon = false, interactivity, ...look } = COMPANION_STATUSES[status];
    // A touch screen has no hover to open the icon again, so there the text stays visible
    const shrinksToIcon = restsAsIcon && !window.matchMedia('(hover: none)').matches;

    island.setState({
        ...look,
        id: 'companion-status',
        persist: true,
        alwaysSentry: shrinksToIcon,
        displayDuration: STATUS_HOLD_MILLISECONDS,
        interactivity: shrinksToIcon ? { ...interactivity, onHover: [{ type: 'expand' }] } : interactivity
    });
}

/** Data flies into the island and is confirmed for a moment, then the island returns to the connection status. */
export function showSyncNotice(subtitle) {
    island.setState({
        id: 'companion-sync',
        title: 'Synced!',
        subtitle,
        color: SYNC_COLOR,
        displayDuration: SYNC_HOLD_MILLISECONDS
    });
    island.fireParticle({ direction: 'inbound', type: 'icon', content: DATA_ARRIVES_ICON, color: SYNC_COLOR });
}
