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
/* The schools this tool serves are in the Philippines, which has no daylight saving time. */
const TIME_ZONE_ID = 'Asia/Manila';
const TIME_ZONE_LINES = [
    'BEGIN:VTIMEZONE',
    `TZID:${TIME_ZONE_ID}`,
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0800',
    'TZOFFSETTO:+0800',
    'END:STANDARD',
    'END:VTIMEZONE'
];
const MAX_LINE_BYTES = 75;

function escapeCalendarText(value) {
    return String(value)
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\r\n|\r|\n/g, '\\n');
}

/* The format caps lines at 75 bytes; a longer one continues on the next line after a space. */
function foldLine(line) {
    const encoder = new TextEncoder();
    let folded = '';
    let lineBytes = 0;
    for (const character of line) {
        const characterBytes = encoder.encode(character).length;
        if (lineBytes + characterBytes > MAX_LINE_BYTES) {
            folded += '\r\n ';
            lineBytes = 1;
        }
        folded += character;
        lineBytes += characterBytes;
    }
    return folded;
}

/* Dates are handled as UTC midnights so the device's own time zone can never shift the day. */
function parseDate(isoDate) {
    return new Date(`${isoDate}T00:00:00Z`);
}

function toCompactDate(date) {
    return date.toISOString().slice(0, 10).replace(/-/g, '');
}

function toCompactTime(time) {
    const [hours, minutes] = time.split(':');
    return `${hours.padStart(2, '0')}${minutes}00`;
}

/* Class days count from Monday as 0, JavaScript weekdays from Sunday as 0. */
function getFirstClassDate(termStart, classDay) {
    const date = parseDate(termStart);
    const daysUntilClass = (classDay + 1 - date.getUTCDay() + 7) % 7;
    date.setUTCDate(date.getUTCDate() + daysUntilClass);
    return date;
}

/* The same class always gets the same id, so importing again updates it where the calendar app supports that. */
function createEventId(entry, firstDate) {
    return `${entry.name}-${entry.day}-${toCompactTime(entry.start)}-${toCompactDate(firstDate)}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
}

function createEventLines(entry, eventId, firstDate, termEnd, createdAt) {
    const day = toCompactDate(firstDate);
    const lines = [
        'BEGIN:VEVENT',
        `UID:${eventId}@schedule-visualizer`,
        `DTSTAMP:${createdAt}`,
        `DTSTART;TZID=${TIME_ZONE_ID}:${day}T${toCompactTime(entry.start)}`,
        `DTEND;TZID=${TIME_ZONE_ID}:${day}T${toCompactTime(entry.end)}`,
        // 15:59:59 UTC is the last second of the day in Manila
        `RRULE:FREQ=WEEKLY;UNTIL=${toCompactDate(parseDate(termEnd))}T155959Z`,
        `SUMMARY:${escapeCalendarText(entry.name)}`
    ];
    if (entry.room) {
        lines.push(`LOCATION:${escapeCalendarText(entry.room)}`);
    }
    if (entry.section) {
        lines.push(`DESCRIPTION:${escapeCalendarText(`Section ${entry.section}`)}`);
    }
    lines.push('END:VEVENT');
    return lines;
}

/* Returns the .ics text with one weekly event per class, and how many classes fall inside the term. */
export function createScheduleCalendar(classes, calendarName, termStart, termEnd) {
    const createdAt = `${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
    const lastDate = parseDate(termEnd);
    const idCounts = new Map();
    const events = classes
        .map((entry) => ({ entry, firstDate: getFirstClassDate(termStart, entry.day) }))
        .filter(({ firstDate }) => firstDate <= lastDate)
        .map(({ entry, firstDate }) => {
            // Overlapping classes can end up with equal ids, and a calendar app would keep only one of them
            const eventId = createEventId(entry, firstDate);
            const idCount = (idCounts.get(eventId) || 0) + 1;
            idCounts.set(eventId, idCount);
            return createEventLines(entry, `${eventId}-${idCount}`, firstDate, termEnd, createdAt);
        });

    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Web Tools//Schedule Visualizer//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        `X-WR-CALNAME:${escapeCalendarText(calendarName)}`,
        `X-WR-TIMEZONE:${TIME_ZONE_ID}`,
        ...TIME_ZONE_LINES,
        ...events.flat(),
        'END:VCALENDAR'
    ];
    return { text: `${lines.map(foldLine).join('\r\n')}\r\n`, eventCount: events.length };
}
