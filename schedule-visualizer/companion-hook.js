/*
 * Copyright (C) 2026 Kenneth Westhle Davila (kendavila.me)
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License.
 */

/**
 * PING-PONG :)
 * for this case, the schedule-visualizer is the PING.
 */
import {
    commitSavedSchedules,
    savedSchedules,
    normalizeSchedulePayload,
    renderSavedSchedulesList,
    renderSchedule,
    setStatus,
    updateClasses,
    setPendingFullLoad
} from './script.js';
import { showCompanionStatus, showSyncNotice } from '../src/organism/companion-island/companion-island.js';

const LIVE_SYNC_ID = 'sched-live-autosync';
const MANUAL_EXTRACT_ID = 'saf-manual-extract';

/* 1. Connection Status UI */
const headerPortalContainer = document.getElementById('header-portal-container');
const managerStatusEl = document.getElementById('manager-status');

// Shows a badge beside the page title while the portal is open in another tab
function renderPortalBadge(isPortalOpen) {
    if (!headerPortalContainer) return;
    headerPortalContainer.innerHTML = isPortalOpen
        ? '<span class="portal-connection-badge"><span class="iconify" data-icon="mdi:link-variant"></span> Solar Connection Live</span>'
        : '';
}

/* 2. Handshake & Connection Logic */
let companionHandshakeTimeout = null;

// Initiates the heartbeat handshake with the extension to verify if it is installed and active
function initCompanionHandshake() {
    showCompanionStatus('checking');

    window.postMessage({ type: 'WEB_TOOLS_HEARTBEAT_REQUEST' }, window.location.origin);

    companionHandshakeTimeout = setTimeout(() => {
        showCompanionStatus('not-installed');
    }, 2000);
}

/* 3. Message Bridge (Communication with Extension) */
let lastCompanionPayload = null;

// Any message from the extension proves that it is installed
function showConnection() {
    clearTimeout(companionHandshakeTimeout);
    showCompanionStatus(lastCompanionPayload?.autoSchedEnabled ? 'auto' : 'primed');
}

// Main bridge listener for cross-window messages from the extension's content script
window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data) return;

    if (event.data.type === 'WEB_TOOLS_HEARTBEAT_RESPONSE') {
        lastCompanionPayload = event.data.payload || {};
        showConnection();
        renderPortalBadge(lastCompanionPayload.isPortalOpen);
        renderSavedSchedulesList(lastCompanionPayload);
    }
});

window.addEventListener('NETWORK_PAYLOAD_READY', (event) => {
    const { payload, dataType } = event.detail;
    const source = payload.source || 'auto-plot';
    const isManual = source === 'manual-saf' || dataType === 'SAF_EXTRACT';
    
    try {
        const defaultName = isManual ? 'Extracted Data SAF' : 'Auto Sched Live Sync';
        const normalized = normalizeSchedulePayload(payload, payload.name || defaultName);
        
        normalized.id = payload.id || (isManual ? MANUAL_EXTRACT_ID : LIVE_SYNC_ID);
        normalized.isLiveSync = true;

        const previous = savedSchedules.find((s) => s.id === normalized.id);
        const hasNewData = JSON.stringify(previous?.blocks) !== JSON.stringify(normalized.blocks);

        // Stored right away, because the list promises that its schedules survive a reload
        const isStored = commitSavedSchedules([normalized, ...savedSchedules.filter((s) => s.id !== normalized.id)], normalized.id);
        updateClasses(normalized.blocks.map((b) => ({ ...b })));

        renderSavedSchedulesList(lastCompanionPayload);
        setPendingFullLoad(true);
        renderSchedule();
        
        const statusMsg = isManual ? 'SAF Data Extracted!' : 'Auto Plotter Synced from OSES!';
        
        // Direct Schedule Status Update (The "Schedule Itself")
        if (managerStatusEl && isStored) {
            managerStatusEl.className = 'status-text tone-success';
            managerStatusEl.innerText = statusMsg;
        }

        // Dynamic Island Feedback (The "Island")
        showSyncNotice(isManual ? 'SAF Data Captured' : 'Auto Plot Success', { hasNewData });
        showConnection();

    } catch (err) {
        console.error('[Web Tools] Failed to sync extension schedule:', err);
        setStatus('Failed to sync schedule from extension.', 'error');
    }
});

/* 4. Initialization */
initCompanionHandshake();