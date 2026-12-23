/*
 * Copyright (C) 2026 Kenneth Westhle Davila (kendavila.me)
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License.
 */

import { parseSubjectStateHtml } from './src/core/file-parser.js';
import { getAdjacencyGraph } from './src/core/graph-data.js';
import { showCompanionStatus, showNotice, showSyncNotice } from '../src/organism/companion-island/companion-island.js';

/**
 * Handles communication with the companion extension:
 * connection handshake, status UI updates, incoming curriculum syncs.
 */

const CURRICULUM_CACHE_KEY = 'portal_parser_curriculum_cache';
const CURRICULUM_JUST_SYNCED_KEY = 'portal_parser_curriculum_just_synced';
let hasLoadedFromSync = false;

/* 1. Handshake & Connection Logic */
let companionHandshakeTimeout = null;

// Initiates the heartbeat handshake with the extension to verify if it is installed and active
function initCompanionHandshake() {
    showCompanionStatus('checking');
    window.postMessage({ type: 'WEB_TOOLS_HEARTBEAT_REQUEST' }, window.location.origin);

    companionHandshakeTimeout = setTimeout(() => {
        showCompanionStatus('not-installed');
    }, 2000);
}

// Any message from the extension proves that it is installed
function showConnection() {
    clearTimeout(companionHandshakeTimeout);
    showCompanionStatus('primed');
}

window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data) return;

    if (event.data.type === 'WEB_TOOLS_HEARTBEAT_RESPONSE') {
        showConnection();
    }
});

initCompanionHandshake();

// Initialize from cache — small timeout ensures script.js and Mermaid are ready
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        if (hasLoadedFromSync) return; 

        const cachedData = sessionStorage.getItem(CURRICULUM_CACHE_KEY);
        if (cachedData && typeof window.parseAndRender === 'function') {
            console.log("[Companion Hook] Restoring curriculum from session cache...");
            window.parseAndRender(cachedData).catch(err => {
                console.error("[Companion Hook] Failed to render from cache:", err);
            });

            // The reload that brought us here was itself the sync — confirm it on the island now
            // that we've landed, since the original NETWORK_PAYLOAD_READY flash got cut short.
            const syncResult = sessionStorage.getItem(CURRICULUM_JUST_SYNCED_KEY);
            if (syncResult) {
                sessionStorage.removeItem(CURRICULUM_JUST_SYNCED_KEY);
                showSyncNotice('Curriculum Loaded', { hasNewData: syncResult === 'new' });
                showConnection();
            }
        }
    }, 100);

    // Wire up the reset button to also clear the session cache
    const resetBtn = document.getElementById('reset-btn');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            sessionStorage.removeItem(CURRICULUM_CACHE_KEY);
            console.log("[Companion Hook] Curriculum session cache cleared.");
        });
    }
});

window.addEventListener('NETWORK_PAYLOAD_READY', (event) => {
    const { payload, dataType } = event.detail;

    if (dataType === 'CURRICULUM' && payload) {
        console.log("[Companion Hook] Received curriculum data. Preparing for safe reload...");
        hasLoadedFromSync = true;

        // 1. Buffer the data to session cache
        const hasNewData = sessionStorage.getItem(CURRICULUM_CACHE_KEY) !== payload;
        sessionStorage.setItem(CURRICULUM_CACHE_KEY, payload);
        sessionStorage.setItem(CURRICULUM_JUST_SYNCED_KEY, hasNewData ? 'new' : 'same');

        // 2. Perform a full reload to ensure a clean slate for the parsing engine
        // We use a tiny delay to ensure the ACK message is dispatched first
        setTimeout(() => {
            window.location.reload();
        }, 50);
        return;
    }

    if (dataType === 'SUBJECT_STATE' && payload) {
        // Decorates the graph that's already rendered — no reload, and ephemeral by
        // design: a no-op if nothing is loaded yet (nothing to color), not cached for later.
        if (getAdjacencyGraph().size === 0 || typeof window.applySubjectState !== 'function') {
            console.warn("[Companion Hook] No curriculum loaded yet; ignoring subject state sync.");
            showNotice('Nothing to Sync, Chief', 'Load a curriculum first', { color: 'var(--warning)', holdMilliseconds: 4500 });
            showConnection();
            return;
        }

        console.log("[Companion Hook] Received subject state data. Applying...");
        const hasNewData = window.applySubjectState(parseSubjectStateHtml(payload));
        showSyncNotice('Subject Status Updated', { hasNewData });
        showConnection();
    }
});