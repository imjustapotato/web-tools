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
import { applyBlockColor } from '../block-colors.js';
import { splitCourseName } from '../course-name.js';

export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WATERMARK_TEXT = 'Schedule Creator Tool by Ken';
const FULL_DAY_RANGE = { startHour: 7, endHour: 22 };

/* Sizes are CSS pixels; pixelRatio turns them into the size of the finished image. */
export const EXPORT_SHAPES = {
    fit: { pixelRatio: 2, hint: 'Full size, with room for every detail.' },
    phone: { pixelRatio: 2, width: 540, height: 1200, hasShortTimes: true, hint: 'Wallpaper with room for the lock screen clock.' },
    desktop: { pixelRatio: 2, width: 1920, height: 1080, hint: 'Wallpaper with room for the taskbar.' },
    paper: { pixelRatio: 3, width: 794, height: 1123, hint: 'A4 portrait. The light theme uses less ink.' }
};

const FIT_AXIS_WIDTH = 88;
const FIT_DAY_WIDTH = 189;
const FIT_HOUR_HEIGHT = 96;
const FIT_MINIMUM_WIDTH = 560;
const TITLE_MAXIMUM_LINES = 2;

function toHours(time) {
    const [hours, minutes] = time.split(':').map(Number);
    return hours + minutes / 60;
}

function formatTwelveHour(time) {
    const [hours, minutes] = time.split(':');
    return `${Number(hours) % 12 || 12}:${minutes}`;
}

export function formatClockTime(time) {
    return `${formatTwelveHour(time)}\u00a0${Number(time.split(':')[0]) >= 12 ? 'PM' : 'AM'}`;
}

/* Narrow shapes leave out AM and PM, which the hour column shows anyway. */
function formatTimeRange({ start, end }, hasShortTimes) {
    const [startText, endText] = [start, end].map(hasShortTimes ? formatTwelveHour : formatClockTime);
    return `${startText}\u00a0- ${endText}`;
}

/* Trimming only cuts from the edges, so a free day between two class days stays visible as free. */
function getVisibleRange(classes, isTrimmed) {
    const startHour = Math.floor(Math.min(...classes.map((entry) => toHours(entry.start))));
    const endHour = Math.ceil(Math.max(...classes.map((entry) => toHours(entry.end))));
    if (!isTrimmed) {
        return {
            startHour: Math.min(startHour, FULL_DAY_RANGE.startHour),
            endHour: Math.max(endHour, FULL_DAY_RANGE.endHour),
            firstDay: 0,
            lastDay: DAY_NAMES.length - 1
        };
    }

    const days = classes.map((entry) => entry.day);
    return { startHour, endHour, firstDay: Math.min(...days), lastDay: Math.max(...days) };
}

/* Text pasted from a PDF can hide control characters, and one of them makes the whole image fail. */
function createElement(className, text = '') {
    const element = document.createElement('div');
    element.className = className;
    element.textContent = text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
    return element;
}

function createDaysHeader(range) {
    const header = createElement('export-days');
    header.append(...DAY_NAMES.slice(range.firstDay, range.lastDay + 1).map((name) => createElement('export-day', name)));
    return header;
}

function createTimeAxis(range) {
    const axis = createElement('export-axis');
    for (let hour = range.startHour; hour < range.endHour; hour += 1) {
        const label = createElement('export-hour');
        label.append(
            createElement('export-hour-main', `${String(hour).padStart(2, '0')}:00`),
            createElement('export-hour-meridiem', `${hour % 12 || 12} ${hour >= 12 ? 'PM' : 'AM'}`)
        );
        axis.append(label);
    }
    return axis;
}

function createBlock(entry, range, settings) {
    const hourCount = range.endHour - range.startHour;
    const dayCount = range.lastDay - range.firstDay + 1;
    const { code, title } = splitCourseName(entry.name);
    const tags = [settings.showRoom && entry.room, settings.showSection && entry.section].filter(Boolean);

    const block = createElement('export-block');
    applyBlockColor(block, entry.color);
    block.style.top = `${((toHours(entry.start) - range.startHour) / hourCount) * 100}%`;
    block.style.height = `${((toHours(entry.end) - toHours(entry.start)) / hourCount) * 100}%`;
    block.style.left = `${((entry.day - range.firstDay) / dayCount) * 100}%`;
    block.style.width = `${100 / dayCount}%`;

    block.append(createElement('export-block-code', code));
    if (title) {
        block.append(createElement('export-block-title', title));
    }
    if (settings.showTime) {
        block.append(createElement('export-block-time', formatTimeRange(entry, EXPORT_SHAPES[settings.shape].hasShortTimes)));
    }
    if (tags.length > 0) {
        const tagRow = createElement('export-block-tags');
        tagRow.append(...tags.map((tag) => createElement('export-block-tag', tag)));
        block.append(tagRow);
    }
    return block;
}

function createTimetable(classes, range, settings) {
    const grid = createElement('export-grid');
    grid.append(...classes.map((entry) => createBlock(entry, range, settings)));

    const timetable = createElement('export-timetable');
    timetable.style.setProperty('--export-hours', range.endHour - range.startHour);
    timetable.style.setProperty('--export-days', range.lastDay - range.firstDay + 1);
    timetable.append(createDaysHeader(range), createTimeAxis(range), grid);
    return timetable;
}

/* Builds the image as page elements. The preview shows this same sheet scaled down, so both always match. */
export function createExportSheet(classes, settings, title) {
    const shape = EXPORT_SHAPES[settings.shape];
    const range = getVisibleRange(classes, settings.isTrimmed);
    const sheet = createElement('export-sheet');
    sheet.dataset.shape = settings.shape;
    if (settings.theme !== 'app') {
        sheet.dataset.theme = settings.theme;
    }

    if (shape.width) {
        sheet.style.width = `${shape.width}px`;
        sheet.style.height = `${shape.height}px`;
    } else {
        const dayCount = range.lastDay - range.firstDay + 1;
        sheet.style.width = `${Math.max(FIT_MINIMUM_WIDTH, FIT_AXIS_WIDTH + dayCount * FIT_DAY_WIDTH)}px`;
        sheet.style.setProperty('--export-hour-height', `${FIT_HOUR_HEIGHT}px`);
    }

    sheet.append(
        createElement('export-watermark', WATERMARK_TEXT),
        createElement('export-title', title),
        createTimetable(classes, range, settings)
    );
    return sheet;
}

function countLines(element) {
    return Math.round(element.offsetHeight / Number.parseFloat(getComputedStyle(element).lineHeight));
}

/* Keeps as much text as fits and ends it in an ellipsis. CSS line-clamp would show the same in the preview,
   but it does not survive the copy into the image. */
function shortenText(element, isTooLong) {
    if (!isTooLong()) {
        return;
    }

    const characters = Array.from(element.textContent);
    const showCharacters = (count) => {
        element.textContent = `${characters.slice(0, count).join('').trimEnd()}\u2026`;
    };
    let fittingCount = 1;
    let excessCount = characters.length;
    while (excessCount - fittingCount > 1) {
        const middleCount = Math.floor((fittingCount + excessCount) / 2);
        showCharacters(middleCount);
        if (isTooLong()) {
            excessCount = middleCount;
        } else {
            fittingCount = middleCount;
        }
    }
    showCharacters(fittingCount);
}

/* Short classes give up details in this order until the rest fits, so no line is cut in half.
   Needs the sheet to be on the page, because it measures. */
export function fitSheetText(sheet) {
    const title = sheet.querySelector('.export-title');
    shortenText(title, () => countLines(title) > TITLE_MAXIMUM_LINES);

    const isOverflowing = (block) => block.scrollHeight > block.clientHeight;
    sheet.querySelectorAll('.export-block').forEach((block) => {
        if (isOverflowing(block)) {
            block.classList.add('is-compact');
        }
        ['.export-block-title', '.export-block-tag + .export-block-tag', '.export-block-tags', '.export-block-time'].forEach((selector) => {
            if (isOverflowing(block)) {
                block.querySelector(selector)?.remove();
            }
        });
        // A name typed without a code can be too long on its own
        const code = block.querySelector('.export-block-code');
        shortenText(code, () => isOverflowing(block) && countLines(code) > 1);
    });
}
