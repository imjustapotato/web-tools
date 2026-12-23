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
import { createSchedulePng } from './export-png.js';
import { EXPORT_SHAPES, createExportSheet, fitSheetText } from './export-sheet.js';
import { createScheduleCalendar } from './schedule-calendar.js';
import { endProgress, showNotice, showProgress } from '../../src/organism/companion-island/companion-island.js';

const PREVIEW_MARGIN_PIXELS = 48;

const imageForm = document.getElementById('export-form');
const titleInput = document.getElementById('export-name-input');
const shapeHint = document.getElementById('export-shape-hint');
const downloadButton = document.getElementById('export-download-btn');
const quickShareButton = document.getElementById('export-share-btn');
const previewArea = document.getElementById('export-preview');
const previewFrame = document.getElementById('export-preview-frame');
const previewSize = document.getElementById('export-preview-size');
const previewEmpty = document.getElementById('export-preview-empty');
const calendarForm = document.getElementById('calendar-form');
const termStartInput = document.getElementById('term-start');
const termEndInput = document.getElementById('term-end');
const calendarButton = document.getElementById('calendar-download-btn');

/* Phones can hand the image straight to a chat app; computers copy it instead. */
const canShareFiles = window.matchMedia('(pointer: coarse)').matches
    && Boolean(navigator.canShare?.({ files: [new File([''], 'schedule.png', { type: 'image/png' })] }));
const canCopyImages = Boolean(navigator.clipboard?.write) && 'ClipboardItem' in window;

function readImageSettings() {
    const values = new FormData(imageForm);
    return {
        shape: values.get('shape'),
        theme: values.get('theme'),
        isTrimmed: values.has('trim'),
        showTime: values.has('time'),
        showRoom: values.has('room'),
        showSection: values.has('section')
    };
}

/* Runs the Export view. getClasses and getDefaultTitle read the current schedule each time it is needed. */
export function createExportView({ getClasses, getDefaultTitle, buildFileName, triggerDownload, setStatus }) {
    let isOpen = false;
    let isBusy = false;

    const getTitle = () => titleInput.value.trim() || getDefaultTitle();

    function syncButtons() {
        const isBlocked = isBusy || getClasses().length === 0;
        downloadButton.disabled = isBlocked;
        quickShareButton.disabled = isBlocked;
        calendarButton.disabled = isBlocked;
    }

    function scalePreview() {
        const sheet = previewFrame.firstElementChild;
        if (!sheet || !isOpen) {
            return;
        }
        const scale = Math.min(
            (previewArea.clientWidth - PREVIEW_MARGIN_PIXELS) / sheet.offsetWidth,
            (previewArea.clientHeight - PREVIEW_MARGIN_PIXELS - previewSize.offsetHeight) / sheet.offsetHeight,
            1
        );
        sheet.style.transform = `scale(${scale})`;
        previewFrame.style.width = `${sheet.offsetWidth * scale}px`;
        previewFrame.style.height = `${sheet.offsetHeight * scale}px`;
    }

    function refresh() {
        syncButtons();
        if (!isOpen) {
            return;
        }

        const classes = getClasses();
        const isEmpty = classes.length === 0;
        previewEmpty.hidden = !isEmpty;
        previewFrame.hidden = isEmpty;
        previewSize.hidden = isEmpty;
        titleInput.placeholder = getDefaultTitle();
        if (isEmpty) {
            previewFrame.replaceChildren();
            return;
        }

        const settings = readImageSettings();
        const { hint, pixelRatio } = EXPORT_SHAPES[settings.shape];
        const sheet = createExportSheet(classes, settings, getTitle());
        previewFrame.replaceChildren(sheet);
        fitSheetText(sheet);
        shapeHint.textContent = hint;
        previewSize.textContent = `${sheet.offsetWidth * pixelRatio} x ${sheet.offsetHeight * pixelRatio} PNG`;
        scalePreview();
    }

    async function runImageAction(button, action, { title, nextStep, failure }) {
        const label = button.querySelector('.btn-label');
        const idleText = label.textContent;
        isBusy = true;
        label.textContent = 'Making image...';
        showProgress('Making Image...', 'This takes a moment');
        syncButtons();
        try {
            await action(createSchedulePng(getClasses(), readImageSettings(), getTitle()));
            showNotice(title, nextStep, { sends: 'image' });
        } catch (error) {
            // Closing the share sheet is a choice, not a failure
            if (error.name !== 'AbortError') {
                console.error('Image export failed:', error);
                setStatus(failure, 'error');
            }
        } finally {
            endProgress();
            isBusy = false;
            label.textContent = idleText;
            syncButtons();
        }
    }

    const downloadImage = async (pngPromise) => {
        triggerDownload(buildFileName(getTitle(), 'png'), await pngPromise, 'image/png');
    };
    // Safari only allows the copy if the clipboard is called during the click, so it is handed the unfinished image
    const copyImage = (pngPromise) => navigator.clipboard.write([new ClipboardItem({ 'image/png': pngPromise })]);
    const shareImage = async (pngPromise) => {
        const file = new File([await pngPromise], buildFileName(getTitle(), 'png'), { type: 'image/png' });
        // The image is done here, but the share sheet can stay open for as long as the user likes
        endProgress();
        await navigator.share({ files: [file], title: getTitle() });
    };

    function downloadCalendar() {
        if (termEndInput.value < termStartInput.value) {
            setStatus('The last day of classes must be after the first day.', 'error');
            termEndInput.focus();
            return;
        }

        const classes = getClasses();
        const calendar = createScheduleCalendar(classes, getTitle(), termStartInput.value, termEndInput.value);
        if (calendar.eventCount === 0) {
            setStatus('No class falls between those dates. Check the first and last day.', 'error');
            return;
        }
        triggerDownload(buildFileName(getTitle(), 'ics'), calendar.text, 'text/calendar');
        showNotice('Downloaded!', `Calendar, ${calendar.eventCount} weekly class${calendar.eventCount === 1 ? '' : 'es'}`, { sends: 'file' });
    }

    quickShareButton.hidden = !canShareFiles && !canCopyImages;
    if (canShareFiles) {
        quickShareButton.querySelector('.btn-label').textContent = 'Share image';
        quickShareButton.querySelector('.iconify').dataset.icon = 'mdi:share-variant-outline';
    }

    imageForm.addEventListener('input', refresh);
    imageForm.addEventListener('submit', (event) => {
        event.preventDefault();
        runImageAction(downloadButton, downloadImage, {
            title: 'Image Ready!',
            nextStep: 'Saved to your downloads',
            failure: 'The image could not be created. Try again, or pick another shape.'
        });
    });
    quickShareButton.addEventListener('click', () => {
        if (canShareFiles) {
            runImageAction(quickShareButton, shareImage, {
                title: 'Image Shared!',
                nextStep: 'Sent to the app you chose',
                // A slow first image can outlast the tap that allows sharing; the second try is much faster
                failure: 'The image could not be shared. Tap Share image again, or use Download PNG.'
            });
            return;
        }
        runImageAction(quickShareButton, copyImage, {
            title: 'Image Copied!',
            nextStep: 'Paste it into a chat',
            failure: 'The image could not be copied. Use Download PNG instead.'
        });
    });
    calendarForm.addEventListener('submit', (event) => {
        event.preventDefault();
        downloadCalendar();
    });
    new ResizeObserver(scalePreview).observe(previewArea);
    // Text is measured to decide what fits, so late fonts need a second look
    document.fonts.addEventListener('loadingdone', refresh);

    return {
        refresh,
        setOpen(shouldOpen) {
            isOpen = shouldOpen;
            refresh();
        }
    };
}
