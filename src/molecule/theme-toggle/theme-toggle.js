/*
 * Copyright (C) 2026 Kenneth Westhle Davila (kendavila.me)
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License.
 */

// The page's inline head script reads this same key to set the theme before first paint.
const THEME_STORAGE_KEY = 'web-tools-theme';
const WAVE_DURATION_MS = 600;

const rootElement = document.documentElement;
const themeToggle = document.getElementById('theme-toggle');
const systemPrefersLight = window.matchMedia('(prefers-color-scheme: light)');
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

let isWaveRunning = false;

function applyTheme(theme) {
    rootElement.dataset.theme = theme;
    themeToggle.setAttribute('aria-checked', String(theme === 'dark'));
}

function saveTheme(theme) {
    try {
        localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch (error) {
        console.warn('Theme choice could not be saved; it will apply for this visit.', error);
    }
}

// Grows the new theme out of the toggle until it reaches the farthest corner of the window.
function animateWave() {
    const bounds = themeToggle.getBoundingClientRect();
    const originX = bounds.left + bounds.width / 2;
    const originY = bounds.top + bounds.height / 2;
    const radius = Math.hypot(
        Math.max(originX, window.innerWidth - originX),
        Math.max(originY, window.innerHeight - originY)
    );

    return rootElement.animate(
        { clipPath: [`circle(0px at ${originX}px ${originY}px)`, `circle(${radius}px at ${originX}px ${originY}px)`] },
        { duration: WAVE_DURATION_MS, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' }
    ).finished;
}

async function revealTheme(theme) {
    if (!document.startViewTransition || prefersReducedMotion.matches) {
        applyTheme(theme);
        return;
    }

    isWaveRunning = true;
    rootElement.dataset.themeSwitching = '';
    const transition = document.startViewTransition(() => applyTheme(theme));

    try {
        await transition.ready;
        await animateWave();
    } catch (error) {
        // A hidden tab or interrupted transition cancels the wave; the chosen theme still applies.
        transition.skipTransition();
        applyTheme(theme);
        console.warn('Theme wave was interrupted; applied the theme immediately.', error);
    } finally {
        await transition.finished;
        delete rootElement.dataset.themeSwitching;
        isWaveRunning = false;
    }
}

themeToggle.addEventListener('click', () => {
    if (isWaveRunning) {
        return;
    }
    const nextTheme = rootElement.dataset.theme === 'light' ? 'dark' : 'light';
    saveTheme(nextTheme);
    revealTheme(nextTheme);
});

// Until someone picks a theme, keep following the system.
systemPrefersLight.addEventListener('change', (event) => {
    if (!localStorage.getItem(THEME_STORAGE_KEY)) {
        applyTheme(event.matches ? 'light' : 'dark');
    }
});

applyTheme(rootElement.dataset.theme === 'light' ? 'light' : 'dark');
