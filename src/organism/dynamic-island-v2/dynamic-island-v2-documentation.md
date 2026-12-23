# Dynamic Island v2.0: Developer Documentation

Welcome to the **Dynamic Island v2.0**, a state-of-the-art, API-driven UI organism designed for **Extreme Reusability**. This module decouples logic from presentation, using **TypeScript/GSAP** as the physics engine and **Vanilla CSS** as the painter.

---

## 🏗️ Core Architecture

The organism is split into four distinct layers to ensure zero-collision animations and maximum flexibility:

| File | Responsibility |
| :--- | :--- |
| `types.ts` | **The API Contract**: Strict definitions for states, configs, and commands. |
| `dynamic-island.ts` | **The Controller**: DOM scaffolding, 8-point anchoring, and the Spotlight Queue. |
| `animation-engine.ts` | **The Physics Engine**: GSAP orchestration for morphing, layout, and particle math. |
| `dynamic-island.css` | **The Painter**: Backdrop filters, border-radius, and surface animation shaders. |

---

## 🚀 Getting Started

### 1. Initialization & Mounting
To use the Dynamic Island, instantiate the `DynamicIsland` class with a configuration object and mount it to the DOM.

```typescript
import { DynamicIsland } from './dynamic-island-v2/dynamic-island';
import islandStyles from './dynamic-island-v2/dynamic-island.css?inline';

const island = new DynamicIsland({
    position: 'top-center', // Options: top-left, top-center, top-right, etc.
    offsetX: 0,
    offsetY: 10, // Added to the 24px gap to the screen edge; pushes the island away from that edge
    defaultColor: '#3b82f6', // Initial theme color
    defaultTitle: 'System Ready',
    defaultSubtitle: 'Dynamic Island v2.0 Active'
});

// The island lives in a Shadow DOM, so it needs its own copy of the styles
island.injectStyles(islandStyles);

// Mount to the body or a specific container
island.mount(document.body);
```

Call `island.destroy()` when you no longer need it. It stops every timer and animation and removes the island from the page.

---

## 📝 State Management (The Spotlight Queue)

The Dynamic Island uses an **internal queue**. If you push multiple states at once, it will spotlight them one by one based on the `displayDuration`.

* An identical repeat of the shown state does not animate again, so a heartbeat can push the same state safely. A temporary notice stays its full time again.
* A newer state with the same `id` replaces the one still waiting at the end of the queue.
* `priority: 1` or `skipQueue: true` empties the queue and shows the state at once.
* While the browser tab is hidden, only the newest notice waits.

### Updating the UI
Use `setState()` to push new data to the island.

```typescript
island.setState({
    id: 'sync-active',
    title: 'Auto-Sync Active',
    subtitle: 'Monitoring Portal...',
    color: '#22d3ee', // Dynamic color injection
    surfaceAnimation: 'wiping', // Options: wiping, shimmer, scanline, beaming, pulse
    pulse: { speed: 0.6, count: 2, gap: 1.5 },
    displayDuration: 5000 // Spotlight for 5 seconds
});
```

### What Stays After a Notice
When the queue is empty, the island returns to the last state that had `persist: true`. Without one, it shrinks to a resting icon.

* `persist: true`: the state stays, and comes back after temporary notices.
* `alwaysSentry: true` together with `persist`: the state shrinks to its icon after `displayDuration`. An `expand` action on `onHover` or `onClick` opens it again.
* `displayDuration: 0` means the default of 3 seconds. It does not keep a state open.

`setBackground(state)` changes what the island returns to without opening it. Use it to end a state that shows work in progress, or to keep a persistent state that was still waiting when `skipQueue` emptied the queue. A notice that still shows finishes first, and persistent states still waiting are dropped because they are older.

`onShow` in the config is called with each state as it takes over the pill, also when the island returns to rest. `companion-island.js` uses it to bring notices into view on phones, where its island scrolls away with the page or is hidden.

### Expanded Mode
If a `description` is provided, the island will gracefully retract the indicator and expand its width to show more data.

```typescript
island.setState({
    id: 'detailed-alert',
    title: 'Security Alert',
    subtitle: 'Unauthorized Access',
    description: 'A login attempt was detected from a new IP address in FEU Alabang.',
    color: '#ef4444' // Error red
});
```

---

## 🌊 Particle Firing Engine (Water Droplets)

Particles are **independent** of the state queue. You can fire them at any time (e.g., during a data sync) without interrupting the current text display.

### Omni-Directional Beam Physics
* `outbound`: flies from the indicator to a random spot next to the island and fades out there.
* `inbound`: appears at a random spot next to the island, then flies into the indicator.
* In a hidden tab only one particle waits, so a user who comes back does not see all of them at once.
* An emoji burst sends half of its particles next to the island and the other half across the page.

```typescript
// From particle-firing-api.ts

// 1. Sending an Inbound Emoji (e.g., Reward System)
island.fireParticle({
    direction: 'inbound',
    type: 'emoji',
    content: '💙',
    color: '#3b82f6'
});

// 2. Sending an Outbound Sync Request (e.g., Data Packet)
island.fireParticle({
    direction: 'outbound',
    type: 'icon',
    content: '<path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>', // Drawn on a 24 by 24 canvas
    color: '#10b981'
});
```

> [!TIP]
> You can call `.fireParticle()` rapidly to create a "chaotic flurry" of independent water droplets. Each one takes its own path, and the pill stays interactive underneath.

---

> [!WARNING]
> Icons are inserted as markup: `icon` and `defaultIcon` take a full `<svg>` or an emoji, and an icon particle takes only the shapes inside it, such as a `<path>`. Only pass markup written in your own code, never text from a user or another site. Titles, descriptions and emoji particles are always shown as plain text.

---

## 🎨 Visual Customization

### Theme
The island is dark by default. Set these variables on any element around it to change that; they reach into the Shadow DOM.

| Variable | Changes |
| :--- | :--- |
| `--di-surface` | Background of the pill and of icon particles |
| `--di-border` | Pill border |
| `--di-shadow` | Shadow under the pill (none by default) |
| `--di-text` | Title |
| `--di-text-soft` | Description |
| `--di-sheen` | Light of the `wiping` and `shimmer` surfaces. Use a dark color on a light pill. |
| `--di-font` | Font family |
| `--di-title-size`, `--di-subtitle-size` | Text sizes, for example smaller ones on phones |

A state's `color` can also be a variable of your page, such as `var(--warning)`, that holds a plain color like a hex value. It then changes together with the page's theme, without showing the state again. Glows and particle impacts use the color it had when they started.

See `src/organism/companion-island` for an example: it gives the island the theme of the Schedule Visualizer and the Pre-Requisite Mapping, and shows the Companion extension's status on it.

### Surface Animations
The `surfaceAnimation` property on the `IslandState` allows you to change the "feel" of the island:
* `wiping`: A subtle light sweep across the pill.
* `shimmer`: A continuous metallic glint.
* `scanline`: A horizontal data-style line moving vertically.
* `beaming`: A rhythmic glowing border and shadow pulse.
* `pulse`: A slow, soft glow in the theme color.

### Pulse Configurations
The `pulse` object allows for granular control over the indicator dot:
* `speed`: Seconds per ripple.
* `count`: Number of ripples per burst. `0` shows a still dot.
* `gap`: Pause duration between bursts.

---

## 🛠️ Integration Examples

The Dynamic Island is designed to be a "Global Feedback Bridge." Below are common patterns for integrating it into larger applications.

### 1. Global Event Bridge
Connect the Island to your app's event bus to show system-wide feedback without prop-drilling.

```typescript
window.addEventListener('app:notification', (event: CustomEvent) => {
    const { title, subtitle, type } = event.detail;
    
    island.setState({
        id: Date.now().toString(),
        title: title,
        subtitle: subtitle,
        color: type === 'error' ? '#ef4444' : '#3b82f6',
        surfaceAnimation: type === 'error' ? 'beaming' : 'wiping'
    });
});
```

### 2. Auth State Monitoring
Use the Island to provide premium feedback during login/logout flows.

```typescript
// On Login Success
island.setState({
    id: 'auth-success',
    title: 'Welcome Back, Kenneth!',
    subtitle: 'Session Synchronized',
    color: '#10b981',
    pulse: { speed: 0.4, count: 3, gap: 2 }
});

island.fireParticle({
    direction: 'inbound',
    type: 'emoji',
    content: '🔐',
    color: '#10b981'
});
```

### 3. Network & Connection Status
A classic use case for the "Pulse Dot" indicator.

```typescript
window.addEventListener('offline', () => {
    island.setState({
        id: 'network-offline',
        title: 'Connection Lost',
        subtitle: 'Retrying in background...',
        color: '#94a3b8',
        pulse: { speed: 2, count: 1, gap: 0.5 }
    });
});

window.addEventListener('online', () => {
    island.setState({
        id: 'network-online',
        title: 'Back Online',
        subtitle: 'Syncing local changes',
        color: '#10b981',
        displayDuration: 3000
    });
});
```

### 4. Progress Tracking (e.g., File Upload)
Use the surface animations to indicate background processing.

```typescript
function onUploadStart() {
    island.setState({
        id: 'upload-proc',
        title: 'Uploading Files',
        subtitle: 'Sending to Cloud Storage',
        surfaceAnimation: 'shimmer', // Visual "working" state
        persist: true // Stays until another persistent state replaces it
    });
}

function onUploadComplete() {
    island.setState({
        id: 'upload-done',
        title: 'Upload Complete',
        subtitle: '3 files secured',
        color: '#10b981',
        persist: true, // Replaces the upload state, which would come back otherwise
        alwaysSentry: true, // Shrinks to the icon after 4 seconds
        displayDuration: 4000
    });
}
```
