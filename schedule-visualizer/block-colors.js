/*
 * Copyright (C) 2026 Kenneth Westhle Davila (kendavila.me)
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License.
 */

/* A block color is either a class from this palette or a #rrggbb value.
   The classes stay because saved schedules and the companion extension already use them. */
const PALETTE = [
    { name: 'Emerald', color: 'bg-emerald-600' },
    { name: 'Cyan', color: 'bg-cyan-600' },
    { name: 'Indigo', color: 'bg-indigo-600' },
    { name: 'Purple', color: 'bg-purple-600' },
    { name: 'Rose', color: 'bg-rose-600' },
    { name: 'Amber', color: 'bg-amber-600' },
    { name: 'Sky', color: 'bg-sky-600' },
    { name: 'Lime', color: 'bg-lime-600' },
    { name: 'Pink', color: 'bg-pink-600' },
    { name: 'Teal', color: 'bg-teal-600' },
    { name: 'Blue', color: 'bg-blue-600' },
    { name: 'Red', color: '#b91c1c' },
    { name: 'Orange', color: '#fb923c' },
    { name: 'Yellow', color: '#facc15' },
    { name: 'Mint', color: '#86efac' },
    { name: 'Brown', color: '#7c2d12' },
    { name: 'Slate', color: '#475569' }
];
const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/;
const INITIAL_CUSTOM_COLOR = '#f472b6';

export const DEFAULT_BLOCK_COLOR = 'bg-emerald-600';

/* Imported colors reach class names and styles, so anything else falls back to the default. */
export function normalizeBlockColor(color) {
    const candidate = String(color ?? '').toLowerCase();
    const isAllowed = HEX_COLOR_PATTERN.test(candidate) || PALETTE.some((entry) => entry.color === candidate);
    return isAllowed ? candidate : DEFAULT_BLOCK_COLOR;
}

export function hexToChannels(hexColor) {
    return [1, 3, 5].map((start) => Number.parseInt(hexColor.slice(start, start + 2), 16));
}

/* White or black, whichever contrasts more (WCAG relative luminance). One of them always reaches 4.5:1. */
function needsDarkInk(hexColor) {
    const [red, green, blue] = hexToChannels(hexColor).map((channel) => {
        const value = channel / 255;
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    return (luminance + 0.05) / 0.05 > 1.05 / (luminance + 0.05);
}

export function applyBlockColor(element, color) {
    const safeColor = normalizeBlockColor(color);
    if (!safeColor.startsWith('#')) {
        element.classList.add(safeColor);
        return;
    }
    element.style.backgroundColor = safeColor;
    element.classList.toggle('has-dark-ink', needsDarkInk(safeColor));
}

function createSwatch({ name, color }) {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'color-btn';
    swatch.dataset.color = color;
    swatch.title = name;
    swatch.setAttribute('aria-label', name);
    applyBlockColor(swatch, color);
    return swatch;
}

function createCustomSwatch() {
    const wrapper = document.createElement('span');
    wrapper.className = 'color-custom';
    wrapper.innerHTML = `
        <input type="color" class="color-btn" title="Custom color" aria-label="Custom color"
            value="${INITIAL_CUSTOM_COLOR}" data-color="${INITIAL_CUSTOM_COLOR}">
        <span class="iconify" data-icon="mdi:eyedropper-variant" aria-hidden="true"></span>`;
    return wrapper;
}

/* Fills a picker and returns select(color), which marks and returns the matching swatch.
   onPick(color, swatch, isDragging) runs on every choice, and repeatedly while a custom color is dragged. */
export function createColorPicker(container, onPick) {
    const customSwatch = createCustomSwatch();
    const customInput = customSwatch.querySelector('input');
    container.append(...PALETTE.map(createSwatch), customSwatch);
    const swatches = Array.from(container.querySelectorAll('.color-btn'));

    function setCustomColor(color) {
        customInput.value = color;
        customInput.dataset.color = color;
        customSwatch.classList.add('has-color');
        customSwatch.classList.toggle('has-dark-ink', needsDarkInk(color));
    }

    function select(color) {
        const safeColor = normalizeBlockColor(color);
        const presetSwatch = swatches.find((swatch) => swatch !== customInput && swatch.dataset.color === safeColor);
        if (!presetSwatch) {
            setCustomColor(safeColor);
        }

        const activeSwatch = presetSwatch || customInput;
        swatches.forEach((swatch) => {
            swatch.classList.toggle('is-selected', swatch === activeSwatch);
            if (swatch !== customInput) {
                swatch.setAttribute('aria-pressed', String(swatch === activeSwatch));
            }
        });
        return activeSwatch;
    }

    container.addEventListener('click', (event) => {
        const swatch = event.target.closest('.color-btn');
        // The first click on the custom swatch only opens the picker, so cancelling it keeps the current color
        const isUnsetCustomSwatch = swatch === customInput && !customSwatch.classList.contains('has-color');
        if (!swatch || isUnsetCustomSwatch) {
            return;
        }
        onPick(swatch.dataset.color, select(swatch.dataset.color), false);
    });

    customInput.addEventListener('input', () => {
        // Kept in step here because select() leaves this swatch alone when the picked color equals a preset
        setCustomColor(customInput.value);
        onPick(customInput.value, select(customInput.value), true);
    });

    return { select };
}
