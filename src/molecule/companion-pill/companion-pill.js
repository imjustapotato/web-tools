/*
 * Copyright (C) 2026 Kenneth Westhle Davila (kendavila.me)
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License.
 */

/**
 * Legacy status pill. No page loads it: src/organism/companion-island replaced it.
 * To use it again in a tool:
 * 1. Put companion-pill.html in place of the page's "companion-status" element.
 * 2. Import companion-pill.css instead of companion-island.css in the page's styles.
 * 3. Import this file instead of companion-island.js in the page's companion-hook.js.
 * 4. It only shows the connection and syncs, so give the page's showNotice and showProgress calls another place, such as a toast.
 */
const companionStatusEl = document.getElementById('companion-status');
const companionStatusTitle = companionStatusEl?.querySelector('.companion-pill-title');
const companionStatusSubtitle = companionStatusEl?.querySelector('.companion-pill-subtitle');

let companionExpansionTimeout = null;
let companionHoverTimeout = null;
let companionRevertTimeout = null;
let shownStatus = 'checking';

// Updates the visual state and messaging of the companion status pill based on connection health
export function showCompanionStatus(state) {
    if (!companionStatusEl) return;
    shownStatus = state;
    // A sync notice is still showing and brings up this status when it ends
    if (companionRevertTimeout) return;

    const companionStatusIcon = companionStatusEl.querySelector('.companion-pill-icon');
    const statusChanged = !companionStatusEl.classList.contains(`status-${state}`);

    // Safely update status class while preserving other classes like .expanded
    const statusClasses = Array.from(companionStatusEl.classList).filter((c) => c.startsWith('status-'));
    statusClasses.forEach((c) => companionStatusEl.classList.remove(c));
    companionStatusEl.classList.add(`status-${state}`);

    if (companionStatusSubtitle) companionStatusSubtitle.style.display = 'block';
    if (statusChanged) triggerCompanionExpansion(state === 'auto');

    if (state === 'not-installed') {
        if (companionStatusIcon) companionStatusIcon.dataset.icon = 'mdi:extension-off';
        if (companionStatusTitle) companionStatusTitle.textContent = 'Companion Not Installed!';
        if (companionStatusSubtitle) companionStatusSubtitle.textContent = 'Click to visit Download Page';
        companionStatusEl.href = '/companion-page/';
        companionStatusEl.classList.add('clickable');
    } else if (state === 'primed') {
        if (companionStatusIcon) companionStatusIcon.dataset.icon = 'mdi:extension';
        if (companionStatusTitle) companionStatusTitle.textContent = 'Companion Primed';
        if (companionStatusSubtitle) companionStatusSubtitle.textContent = 'Ready to Catch Data';
        companionStatusEl.href = '#';
        companionStatusEl.classList.remove('clickable');
    } else if (state === 'auto') {
        if (companionStatusTitle) companionStatusTitle.textContent = 'Auto Plotting';
        if (companionStatusSubtitle) companionStatusSubtitle.textContent = 'Catching Data!';
        companionStatusEl.href = '#';
        companionStatusEl.classList.remove('clickable');
    } else if (state === 'checking') {
        if (companionStatusIcon) companionStatusIcon.dataset.icon = 'mdi:loading';
        if (companionStatusTitle) companionStatusTitle.textContent = 'Checking Connection...';
        if (companionStatusSubtitle) companionStatusSubtitle.style.display = 'none';
        companionStatusEl.href = '#';
        companionStatusEl.classList.remove('clickable');
    }
}

// Triggers the expanded state animation for the status pill to grab user attention
function triggerCompanionExpansion(keepExpanded = false) {
    if (companionExpansionTimeout) clearTimeout(companionExpansionTimeout);
    companionStatusEl.classList.add('expanded');

    if (!keepExpanded) {
        companionExpansionTimeout = setTimeout(() => {
            if (!companionStatusEl.classList.contains('status-auto')) companionStatusEl.classList.remove('expanded');
            companionExpansionTimeout = null;
        }, 5000);
    }
}

// Briefly overrides the pill's text to confirm a sync, then reverts to the steady connection state
export function showSyncNotice(subtitle) {
    if (!companionStatusEl) return;
    if (companionRevertTimeout) clearTimeout(companionRevertTimeout);

    if (companionStatusTitle) companionStatusTitle.textContent = 'Synced!';
    if (companionStatusSubtitle) {
        companionStatusSubtitle.textContent = subtitle;
        companionStatusSubtitle.style.display = 'block';
    }
    triggerCompanionExpansion(false);

    companionRevertTimeout = setTimeout(() => {
        companionRevertTimeout = null;
        showCompanionStatus(shownStatus);
    }, 3500);
}

if (companionStatusEl) {
    companionStatusEl.addEventListener('mouseenter', () => {
        // Clear any pending retraction when re-hovering
        if (companionHoverTimeout) {
            clearTimeout(companionHoverTimeout);
            companionHoverTimeout = null;
        }
        companionStatusEl.classList.add('expanded');
    });

    companionStatusEl.addEventListener('mouseleave', () => {
        // Stagger the retraction: wait 1.5 seconds before closing
        companionHoverTimeout = setTimeout(() => {
            if (!companionExpansionTimeout && !companionStatusEl.classList.contains('status-auto')) {
                companionStatusEl.classList.remove('expanded');
            }
            companionHoverTimeout = null;
        }, 1500);
    });

    companionStatusEl.addEventListener('click', (event) => {
        if (!companionStatusEl.classList.contains('clickable')) event.preventDefault();
    });
}
