/*
 * Web Tools
 * Copyright (C) 2026 Kenneth Westhle A. Davila
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */
import { getFontEmbedCSS, toBlob } from 'html-to-image';
import { EXPORT_SHAPES, createExportSheet, fitSheetText } from './export-sheet.js';

let embeddedFontCss = '';

/* html-to-image adds its font rules to the page each time it prepares them, so that is done once and reused.
   An empty result means the fonts could not be reached, and the next export tries again. */
async function getEmbeddedFontCss(sheet) {
    embeddedFontCss ||= await getFontEmbedCSS(sheet);
    return embeddedFontCss;
}

function createOffscreenHost() {
    const host = document.createElement('div');
    host.className = 'export-offscreen';
    host.setAttribute('aria-hidden', 'true');
    document.body.append(host);
    return host;
}

/* Draws the sheet at full size, off screen, and returns it as a PNG blob. */
export async function createSchedulePng(classes, settings, title) {
    const host = createOffscreenHost();
    try {
        await document.fonts.ready;
        const sheet = createExportSheet(classes, settings, title);
        host.append(sheet);
        fitSheetText(sheet);

        const blob = await toBlob(sheet, {
            pixelRatio: EXPORT_SHAPES[settings.shape].pixelRatio,
            fontEmbedCSS: await getEmbeddedFontCss(sheet)
        });
        if (!blob) {
            throw new Error('The browser returned no image data.');
        }
        return blob;
    } finally {
        host.remove();
    }
}
