/*
 * Copyright (C) 2026 Kenneth Westhle Davila (kendavila.me)
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License.
 */

/* Class names read "CODE - Title". Only a hyphen next to a space separates the two,
   so "CS-101" and "Pre-Calculus" stay whole. */
export function splitCourseName(name) {
    const separator = name.match(/\s+-\s*|-\s+/);
    if (!separator?.index) {
        return { code: name.trim(), title: '' };
    }
    return {
        code: name.slice(0, separator.index).trim(),
        title: name.slice(separator.index + separator[0].length).trim()
    };
}
