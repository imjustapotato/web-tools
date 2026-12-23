/*
 * Copyright (C) 2026 Kenneth Westhle Davila (kendavila.me)
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License.
 */

/**
 * The pulse of the selected subject, for both engines.
 *
 * It looks like the shape growing, but only opacity moves: a slightly larger copy fades in and out
 * over it. The browser runs that without redrawing the graph. Scaling the shape itself redraws
 * everything around it on every frame, which phones cannot keep up with.
 */

import gsap from 'gsap';

const PULSE_CLASS = 'selection-pulse';
const PULSE_SCALE = 1.07;

export function startSelectionPulse(shape) {
    const pulse = shape.cloneNode();
    pulse.classList.add(PULSE_CLASS);
    pulse.style.filter = 'none'; // two glows would add up to a brighter one
    // After the shape, because the rest of the code finds a subject's shape as its first one
    shape.after(pulse);
    gsap.set(pulse, { scale: PULSE_SCALE, transformOrigin: '50% 50%' });
}

export function stopSelectionPulse(svgElement) {
    svgElement.querySelectorAll(`.${PULSE_CLASS}`).forEach((pulse) => pulse.remove());
}
