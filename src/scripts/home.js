import gsap from 'gsap';
import '@iconify/iconify';
import { startAuroraCanvas } from './aurora-canvas.js';
import monitoMonitaIcon from '../assets/icons/monito-monita.svg';

// Tools Metadata Database
const toolsData = {
  "schedule-plotter": {
    kicker: "Planner",
    title: "Schedule Plotter",
    tagline: "Plot your classes and spot conflicts",
    description: "Plot class schedules, check conflict matches, and spot overlaps or dead hours beforehand. Built local-first with support for local saves, JSON exports, and PNG image downloads. Seamlessly integrates with the companion extension for auto-plotting.",
    features: [
      "Visual weekly calendar grid",
      "Conflict and overlap indicators",
      "Save snapshots locally or export JSON",
      "Companion extension auto-plotting support"
    ],
    notIncluded: ["Convincing your 7 AM professor to move the class"],
    launchUrl: "/schedule-visualizer/",
    launchText: "Launch Plotter",
    theme: "theme-primary",
    previewType: "schedule",
    disabled: false,
    screenshots: [
      "./screenshots/schedule-plotter/plotter-v2.4.0-dark.webp",
      "./screenshots/schedule-plotter/plotter-v2.4.0-light.webp"
    ]
  },
  "portal-parser": {
    kicker: "Parser",
    title: "Pre-requisite Mapping",
    tagline: "See what each subject requires",
    description: "Know your curriculum pre-requisites, plan ahead towards your target subjects like Capstone, Thesis, and OJT. Extracts and visualizes the pre-requisite tree from the portal's curriculum page, highlighting locked and unlocked subjects based on your current progress. Provides a Mermaid code export for easy sharing and documentation.",
    features: [
      "Interactive Graph visualization",
      "Extract curriculum from portal",
      "Highlight prerequisites",
      "Copy and paste generated Mermaid code"
    ],
    notIncluded: ["Taking the prerequisites for you"],
    launchUrl: "/portal-parser/",
    launchText: "Launch Parser",
    theme: "theme-secondary",
    previewType: "parser",
    disabled: false,
    screenshots: [
      "./screenshots/portal-parser/mapping-v2.1.1-dark.webp",
      "./screenshots/portal-parser/mapping-v2.1.1-light.webp"
    ]
  },
  "active-page-utility": {
    kicker: "Extension",
    title: "Active-Page Utility",
    tagline: "Keeps tabs active when you switch away",
    description: "A Browser Extension that spoofs the whitelisted domains as active tabs, preventing the detection of tab switches and backgrounding. Allowing you to change tabs without those websites knowing that you ever left their page, while you are doing something else. ;)",
    features: [
      "Bypass active tab checking",
      "Custom domain whitelist filtering",
      "Block Tab Switch Detection",
      "Frame host Detection for Cross Domains inside iFrames"
    ],
    notIncluded: ["Guaranteeing you won't get called on"],
    launchUrl: "/active-page-utility/",
    launchText: "View Extension Page",
    theme: "theme-tertiary",
    previewType: "utility",
    disabled: false,
    screenshots: [
      "./screenshots/active-page-utility/apu.webp",
      "./screenshots/active-page-utility/page-v2.0.0.webp"
    ]
  },
  "companion-page": {
    kicker: "Extension",
    title: "Web Tools Companion",
    tagline: "Syncs the school portal with the tools",
    description: "A Companion Browser Extension that integrates with the web tools to provide enhanced features and seamless connectivity. Notably includes a live schedule sync as you add or drop subjects during enrollment, or extract those schedules from SAF and have them auto-plot in the Schedule Plotter web app.",
    features: [
      "Sync OSES schedule to plotter live",
      "Extract curriculum details in one click",
      "Floating Dynamic Island notifications",
      "Chromium and Firefox support"
    ],
    notIncluded: ["Securing you the last slot in the good professor's section"],
    launchUrl: "/companion-page/",
    launchText: "View Companion Page",
    theme: "theme-tertiary",
    previewType: "companion",
    disabled: false,
    screenshots: [
      "./screenshots/companion/popup-v1.1.0.webp",
      "./screenshots/companion/page-v1.1.0.webp"
    ]
  },
  "pka-toolkit": {
    kicker: "Reverse Engineering",
    title: "Tracer Toolkit",
    tagline: "For Cisco Packet Tracer activities",
    description: "An advanced reverse engineering and analysis suite for Cisco Packet Tracer (.pka/.pkt) activities. Utilizes a high-performance Rust core to decrypt Twofish/EAX-encrypted activity files into raw XML for direct modification, bypassing manual edits on hundreds of thousands of lines of configuration. Features native/cross-platform memory injection to bypass version checks, unlock restricted interfaces, prevent activity resets, and extract network topologies into interactive graphs.",
    features: [
      "Decrypt/Encrypt .pka/.pkt activities via Twofish EAX",
      "Process memory patches to unlock interfaces & bypass versions",
      "Prevent session resets on username/email credential changes",
      "Extract and map network topologies to Graphviz DOT graphs",
      "Cross-platform GUI (Tauri 2), CLI, and Web interfaces"
    ],
    notIncluded: ["A valid alibi for your Cisco instructor"],
    launchUrl: "/tracer-toolkit/",
    launchText: "Probably",
    theme: "theme-quaternary",
    previewType: "toolkit",
    disabled: false,
    launchDisabled: true,
    screenshots: [
      "./screenshots/tracer-toolkit/tracer-status.webp",
      "./screenshots/tracer-toolkit/tracer-convert.webp",
      "./screenshots/tracer-toolkit/tracer-inject.webp",
      "./screenshots/tracer-toolkit/tracer-mod.webp"
    ]
  }
};

// Separate websites with no preview here, so only the All tools list links to them
const otherSites = [
  {
    title: "Monito Monita",
    tagline: "Draw names for your gift exchange from anywhere",
    url: "https://secretsanta.kendavila.me/",
    iconUrl: monitoMonitaIcon
  }
];

// Select DOM Elements
const homeShell = document.querySelector('.home-shell');
const heroIntro = document.getElementById('hero-intro-content');
const heroCardPanel = document.getElementById('hero-card-panel');
const previewPanel = document.getElementById('hub-preview-panel');
const dockItems = document.querySelectorAll('.dock-item');

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* On a phone the dock sits at the bottom of the screen. home.css uses the same condition. */
const phoneLayout = window.matchMedia('(max-width: 760px), (max-height: 500px)');

if (phoneLayout.matches) startAuroraCanvas(document.querySelector('.aurora-curtains'), prefersReducedMotion);

const ALL_TOOLS_ID = 'all-tools';

let autoPeekIntervalId = null;
let autoPeekTimeoutId1 = null;
let autoPeekTimeoutId2 = null;

// Clear any active auto-peek timers
function stopAutoPeekTimer() {
  if (autoPeekIntervalId) {
    clearInterval(autoPeekIntervalId);
    autoPeekIntervalId = null;
  }
  if (autoPeekTimeoutId1) {
    clearTimeout(autoPeekTimeoutId1);
    autoPeekTimeoutId1 = null;
  }
  if (autoPeekTimeoutId2) {
    clearTimeout(autoPeekTimeoutId2);
    autoPeekTimeoutId2 = null;
  }
}

// Start auto-peek swapping cycle
function startAutoPeekTimer(visualCanvas) {
  stopAutoPeekTimer(); // Ensure no duplicates
  
  const stackLayers = visualCanvas.querySelectorAll('.stack-layer');
  if (stackLayers.length < 2) return;
  
  const mockupLayer = visualCanvas.querySelector('.layer-mockup');
  const screenshotsLayer = visualCanvas.querySelector('.layer-screenshots');
  
  function triggerSwapToScreenshots() {
    if (!mockupLayer || !screenshotsLayer) return;
    if (mockupLayer.classList.contains('active')) {
      mockupLayer.classList.remove('active');
      mockupLayer.classList.add('inactive');
      screenshotsLayer.classList.remove('inactive');
      screenshotsLayer.classList.add('active');
    }
  }
  
  function triggerSwapToMockup() {
    if (!mockupLayer || !screenshotsLayer) return;
    if (screenshotsLayer.classList.contains('active')) {
      screenshotsLayer.classList.remove('active');
      screenshotsLayer.classList.add('inactive');
      mockupLayer.classList.remove('inactive');
      mockupLayer.classList.add('active');
    }
  }

  // First peek: swap to screenshots after 3.5s, back to mockup at 7.5s (gives user time to understand)
  autoPeekTimeoutId1 = setTimeout(triggerSwapToScreenshots, 3500);
  autoPeekTimeoutId2 = setTimeout(triggerSwapToMockup, 7500);
  
  // Recurring peeks: repeat every 18s (swap to screenshots for 4s, then back)
  autoPeekIntervalId = setInterval(() => {
    triggerSwapToScreenshots();
    autoPeekTimeoutId2 = setTimeout(triggerSwapToMockup, 4000);
  }, 18000);
}

// Custom HTML mockup renderers
function getMockupHTML(type) {
  if (type === "schedule") {
    return `
      <div class="mockup-schedule">
        <div class="mockup-grid-header">
          <div>M</div><div>T</div><div>W</div><div>T</div><div>F</div>
        </div>
        <div class="mockup-grid-body">
          <div class="mockup-block bg-emerald" style="grid-column: 1; grid-row: 2/5;">CCS101</div>
          <div class="mockup-block bg-cyan" style="grid-column: 2; grid-row: 4/7;">GED102</div>
          <div class="mockup-block bg-emerald" style="grid-column: 3; grid-row: 2/5;">CCS101</div>
          <div class="mockup-block bg-purple" style="grid-column: 4; grid-row: 3/5;">CCS103</div>
          <div class="mockup-block bg-rose conflict" style="grid-column: 5; grid-row: 3/6;">CONFLICT</div>
        </div>
      </div>
    `;
  }

  if (type === "parser") {
    return `
      <div class="mockup-parser">
        <svg class="parser-svg-overlay">
          <line x1="28%" y1="20%" x2="50%" y2="50%" stroke="rgba(82, 227, 172, 0.4)" stroke-width="2" />
          <line x1="72%" y1="20%" x2="50%" y2="50%" stroke="rgba(255, 255, 255, 0.15)" stroke-width="2" />
          <line x1="50%" y1="50%" x2="50%" y2="80%" stroke="rgba(255, 255, 255, 0.15)" stroke-width="2" />
        </svg>
        <div class="parser-row">
          <div class="mockup-node active">CCS101</div>
          <div class="mockup-node locked">MATH101</div>
        </div>
        <div class="parser-row">
          <div class="mockup-node active">CCS102</div>
        </div>
        <div class="parser-row">
          <div class="mockup-node locked">CCS103</div>
        </div>
      </div>
    `;
  }

  if (type === "utility") {
    return `
      <div class="mockup-browser">
        <div class="browser-header">
          <div class="browser-dots">
            <span class="dot"></span><span class="dot"></span><span class="dot"></span>
          </div>
          <div class="browser-address">feu.instructure.com</div>
        </div>
        <div class="browser-body">
          <div class="utility-pulse-ring"></div>
          <div class="utility-status">
            <span class="iconify" data-icon="mdi:shield-check"></span>
            <span>Tab Spoof Active</span>
          </div>
        </div>
      </div>
    `;
  }

  if (type === "companion") {
    return `
      <div class="mockup-companion">
        <div class="companion-island">
          <div class="island-logo"></div>
          <div class="island-text">Connected to Web Tools</div>
        </div>
        <div class="companion-sync">
          <div class="sync-dot"></div>
        </div>
      </div>
    `;
  }

  if (type === "toolkit") {
    return `
      <div class="mockup-terminal">
        <div class="terminal-header">pka-toolkit-cli</div>
        <div class="terminal-body">
          <div class="line"><span class="prompt">$</span> pka-toolkit --sniff</div>
          <div class="line success">[OK] Interface online: eth0</div>
          <div class="line info">[PKT] Recv TCP len: 128 (AES-256)</div>
          <div class="line warning">[DEC] Decrypting payload...</div>
          <div class="line success">[DATA] Decrypted: "Hello World"</div>
        </div>
      </div>
    `;
  }
  return "";
}

// Update Preview DOM elements
// The build fills in the versions in the dock tooltips, so they are read from there
function getReleaseInfo(toolId) {
  const tooltipMeta = document.querySelector(`.dock-item[data-tool="${toolId}"] .tooltip-meta`);
  const [version, platforms] = tooltipMeta.textContent.split('•');
  return { version: version.trim(), platforms: platforms.split(',').map(platform => platform.trim()) };
}

// Phones only show the first sentence; home.css hides the rest there
function getDescriptionHTML(description) {
  const [firstSentence, ...otherSentences] = description.split('. ');
  if (otherSentences.length === 0) return description;
  return `${firstSentence}. <span class="description-rest">${otherSentences.join('. ')}</span>`;
}

function updatePreviewContent(toolId, data) {
  // Update theme class on preview panel
  previewPanel.className = `hub-preview ${data.theme} theme-${toolId}`;

  // Update kicker, title, description
  document.getElementById('prev-kicker').textContent = data.kicker;
  document.getElementById('prev-title').textContent = data.title;
  document.getElementById('prev-desc').innerHTML = getDescriptionHTML(data.description);

  // Render features and not-included items
  const featuresList = document.getElementById('prev-features');
  const featuresHTML = data.features.map(feat => `<li>${feat}</li>`).join('');
  const notIncludedHTML = (data.notIncluded || []).map(item => `<li class="not-included">${item}</li>`).join('');
  featuresList.innerHTML = featuresHTML + notIncludedHTML;

  // Render platform badges
  const tagsContainer = document.getElementById('prev-tags');

  const { version, platforms } = getReleaseInfo(toolId);

  // Inject dynamic tags and version tag
  tagsContainer.innerHTML = `
    <span class="platform-tag" style="border-color: rgba(255, 255, 255, 0.25); font-weight: 900; color: #fff;">${version}</span>
    ${platforms.map(plat => `<span class="platform-tag">${plat}</span>`).join('')}
  `;

  // Update launch button action
  const launchBtn = document.getElementById('prev-launch-btn');
  const launchText = document.getElementById('prev-launch-text');

  launchText.textContent = data.launchText;

  if (data.disabled || data.launchDisabled) {
    // Without an address the keyboard skips the link too
    launchBtn.removeAttribute('href');
    launchBtn.classList.add('btn-disabled');
    launchBtn.setAttribute('aria-disabled', 'true');
    launchBtn.style.pointerEvents = 'none';
  } else {
    launchBtn.href = data.launchUrl;
    launchBtn.classList.remove('btn-disabled');
    launchBtn.removeAttribute('aria-disabled');
    launchBtn.style.pointerEvents = 'auto';
  }

  // Render Visual Mockup or Stack
  const visualCanvas = document.getElementById('prev-visual-canvas');
  stopAutoPeekTimer(); // Always clear previous timers on swap
  
  if (data.screenshots && data.screenshots.length > 0) {
    visualCanvas.innerHTML = `
      <div class="visual-stack">
        <!-- Mockup Layer -->
        <div class="stack-layer layer-mockup active" data-layer="mockup">
          ${getMockupHTML(data.previewType)}
          <div class="inactive-indicator-badge">
            <span class="iconify" data-icon="mdi:cursor-default-click-outline"></span>
            <span>Click to Swap</span>
          </div>
        </div>
        <!-- Screenshots Layer -->
        <div class="stack-layer layer-screenshots inactive" data-layer="screenshots">
          <div class="screenshot-window">
            <div class="screenshot-window-header">
              <div class="window-dots">
                <span class="dot dot-red"></span><span class="dot dot-yellow"></span><span class="dot dot-green"></span>
              </div>
              <div class="window-title">${data.title}</div>
              <button class="window-zoom-btn" id="screenshot-zoom-trigger" aria-label="Open fullscreen screenshot">
                <span class="iconify" data-icon="mdi:fullscreen"></span>
              </button>
            </div>
            <div class="screenshot-carousel">
              <div class="carousel-track">
                ${data.screenshots.map((src, idx) => `
                  <div class="carousel-slide ${idx === 0 ? 'active' : ''}" data-slide="${idx}">
                    <img src="${src}" alt="${data.title} Screenshot ${idx + 1}" loading="lazy">
                  </div>
                `).join('')}
              </div>
              <button class="carousel-btn btn-prev" aria-label="Previous screenshot">
                <span class="iconify" data-icon="mdi:chevron-left"></span>
              </button>
              <button class="carousel-btn btn-next" aria-label="Next screenshot">
                <span class="iconify" data-icon="mdi:chevron-right"></span>
              </button>
              <div class="carousel-dots">
                ${data.screenshots.map((_, idx) => `
                  <button class="carousel-dot ${idx === 0 ? 'active' : ''}" data-dot="${idx}" aria-label="Go to screenshot ${idx + 1}"></button>
                `).join('')}
              </div>
            </div>
          </div>
          <div class="inactive-indicator-badge">
            <span class="iconify" data-icon="mdi:cursor-default-click-outline"></span>
            <span>Click to Swap</span>
          </div>
        </div>
      </div>
    `;

    // Layer Swapping Logic
    const stackLayers = visualCanvas.querySelectorAll('.stack-layer');
    stackLayers.forEach(layer => {
      layer.addEventListener('click', (e) => {
        if (layer.classList.contains('inactive')) {
          stopAutoPeekTimer(); // Stop auto-swapping permanently once user interacts
          stackLayers.forEach(l => {
            l.classList.remove('active');
            l.classList.add('inactive');
          });
          layer.classList.remove('inactive');
          layer.classList.add('active');
          e.stopPropagation();
        }
      });
    });

    // Carousel Slide Navigation Logic
    const screenshotsLayer = visualCanvas.querySelector('.layer-screenshots');
    if (screenshotsLayer) {
      let currentSlideIndex = 0;
      const slides = screenshotsLayer.querySelectorAll('.carousel-slide');
      const dots = screenshotsLayer.querySelectorAll('.carousel-dot');
      
      function showSlide(index) {
        if (index < 0) index = slides.length - 1;
        if (index >= slides.length) index = 0;
        currentSlideIndex = index;
        
        slides.forEach((slide, idx) => {
          slide.classList.toggle('active', idx === currentSlideIndex);
        });
        dots.forEach((dot, idx) => {
          dot.classList.toggle('active', idx === currentSlideIndex);
        });
      }
      
      const prevBtn = screenshotsLayer.querySelector('.btn-prev');
      const nextBtn = screenshotsLayer.querySelector('.btn-next');
      
      if (prevBtn) {
        prevBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          showSlide(currentSlideIndex - 1);
        });
      }
      
      if (nextBtn) {
        nextBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          showSlide(currentSlideIndex + 1);
        });
      }
      
      dots.forEach((dot, idx) => {
        dot.addEventListener('click', (e) => {
          e.stopPropagation();
          showSlide(idx);
        });
      });

      // Fullscreen Zoom/Lightbox Triggers
      const zoomTrigger = screenshotsLayer.querySelector('#screenshot-zoom-trigger');
      const carouselTrack = screenshotsLayer.querySelector('.carousel-track');

      function handleImageZoom(e) {
        e.stopPropagation();
        if (screenshotsLayer.classList.contains('active')) {
          stopAutoPeekTimer(); // Stop peek on lightbox open
          const activeImg = screenshotsLayer.querySelector('.carousel-slide.active img');
          if (activeImg) {
            openLightbox(activeImg.src);
          }
        }
      }

      if (zoomTrigger) {
        zoomTrigger.addEventListener('click', handleImageZoom);
      }
      if (carouselTrack) {
        carouselTrack.addEventListener('click', handleImageZoom);
      }
    }

    // Start auto-peek teasers
    startAutoPeekTimer(visualCanvas);

  } else {
    // Graceful degradation: render single interactive mockup
    visualCanvas.innerHTML = `
      <div class="mockup-standalone">
        ${getMockupHTML(data.previewType)}
      </div>
    `;
  }
}

function showPanelContent(toolId) {
  if (toolId === ALL_TOOLS_ID) {
    stopAutoPeekTimer();
    previewPanel.className = 'hub-preview theme-all-tools';
  } else {
    updatePreviewContent(toolId, toolsData[toolId]);
  }

  // On a phone these two scroll, and new content has to start at its top
  previewPanel.querySelectorAll('.preview-details, .tool-list').forEach(scroller => { scroller.scrollTop = 0; });
}

/* Morph between the centered card and the small header */
const introGlass = heroIntro.querySelector('.intro-glass');
const introTitle = heroIntro.querySelector('h1');
const introTexts = [...heroIntro.querySelectorAll('.eyebrow, .hero-copy')];
const hubDock = document.getElementById('hub-dock-nav');

let morphAnimations = [];

function getMorphTiming() {
  // A short, plain move on phones; desktop has the room for a softer one that settles with a slight spring
  if (phoneLayout.matches) return { duration: 420, easing: 'cubic-bezier(0.25, 1, 0.3, 1)' };
  return { duration: 700, easing: 'cubic-bezier(0.3, 1.12, 0.35, 1)' };
}

function measureIntro() {
  return {
    glass: introGlass.getBoundingClientRect(),
    glassRadius: getComputedStyle(introGlass).borderRadius,
    title: introTitle.getBoundingClientRect(),
    dock: hubDock.getBoundingClientRect(),
    texts: introTexts.map(text => ({ box: text.getBoundingClientRect(), opacity: Number(getComputedStyle(text).opacity) }))
  };
}

// Only moves and scales, so the text itself is not laid out again on every frame
function moveFrom(element, first, last, timing) {
  const offsetX = (first.left + first.width / 2) - (last.left + last.width / 2);
  const offsetY = (first.top + first.height / 2) - (last.top + last.height / 2);
  return element.animate({
    translate: [`${offsetX}px ${offsetY}px`, '0px 0px'],
    scale: [first.width / last.width, 1]
  }, timing);
}

// The glass really changes its size, as scaling it would squash the round corners. It has no content, so that is cheap.
function reshapeGlass(first, last, timing) {
  const restingInset = parseFloat(getComputedStyle(introGlass).top);
  const insets = [
    first.glass.top - last.glass.top,
    last.glass.right - first.glass.right,
    last.glass.bottom - first.glass.bottom,
    first.glass.left - last.glass.left
  ].map(distance => `${distance + restingInset}px`);
  return introGlass.animate({
    inset: [insets.join(' '), `${restingInset}px`],
    borderRadius: [first.glassRadius, last.glassRadius]
  }, timing);
}

// The small header has no room for these texts, so a copy fades out where they were
function fadeOutCopy(text, first, last) {
  const copy = text.cloneNode(true);
  copy.classList.add('fading-copy');
  copy.setAttribute('aria-hidden', 'true');
  copy.style.left = `${first.box.left - last.glass.left}px`;
  copy.style.top = `${first.box.top - last.glass.top}px`;
  copy.style.width = `${first.box.width}px`;
  heroIntro.append(copy);

  const fade = copy.animate({ opacity: [first.opacity, 0] }, { duration: 140, fill: 'forwards' });
  fade.onfinish = () => copy.remove();
  return fade;
}

function morphIntro(applyLayout) {
  // Measured before stopping a running morph, so a quick second tap continues from where things are
  const first = measureIntro();
  morphAnimations.forEach(animation => animation.cancel());
  heroIntro.querySelectorAll('.fading-copy').forEach(copy => copy.remove());
  applyLayout();
  if (prefersReducedMotion) return;

  const last = measureIntro();
  const timing = getMorphTiming();
  morphAnimations = [reshapeGlass(first, last, timing), moveFrom(introTitle, first.title, last.title, timing)];
  if (first.dock.top !== last.dock.top) morphAnimations.push(moveFrom(hubDock, first.dock, last.dock, timing));

  introTexts.forEach((text, index) => {
    const wasShown = first.texts[index].box.width > 0;
    const isShown = last.texts[index].box.width > 0;
    if (wasShown && !isShown) morphAnimations.push(fadeOutCopy(text, first.texts[index], last));
    if (isShown && !wasShown) {
      morphAnimations.push(text.animate({ opacity: [0, 1] }, {
        duration: timing.duration / 2, delay: timing.duration / 3, fill: 'backwards'
      }));
    }
  });
}

// First selection: the intro shrinks to a header while the panel fades in below it
function openHub(toolId) {
  morphIntro(() => {
    homeShell.classList.remove('centered');
    showPanelContent(toolId);
  });
  heroCardPanel.classList.add('is-visible');
}

const PANEL_BODIES = '.preview-content-wrap, .tool-list';

function closeHub() {
  stopAutoPeekTimer();
  // A cross-fade that is still running would show its tool after the panel is closed or reopened
  gsap.killTweensOf(PANEL_BODIES);
  gsap.set(PANEL_BODIES, { clearProps: 'opacity,transform' });

  morphIntro(() => {
    homeShell.classList.add('centered');
    heroCardPanel.classList.remove('is-visible');
    markActiveDockItem(null);
  });
}

// Cross-fade the panel body when the card is already open
function swapPreview(toolId) {
  if (prefersReducedMotion) {
    showPanelContent(toolId);
    return;
  }

  gsap.killTweensOf(PANEL_BODIES);
  gsap.to(PANEL_BODIES, {
    opacity: 0,
    y: 10,
    scale: 0.98,
    duration: 0.25,
    ease: "power2.out",
    onComplete: () => {
      showPanelContent(toolId);
      gsap.to(PANEL_BODIES, {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.45,
        ease: "power2.out"
      });
    }
  });
}

function markActiveDockItem(activeId) {
  dockItems.forEach(item => {
    const isActive = item.dataset.tool === activeId;
    item.classList.toggle('active', isActive);
    item.querySelector('.dock-select-btn').setAttribute('aria-current', isActive);
  });
}

// Select Tool Trigger Handler
function selectTool(toolId) {
  // A tool without a dock icon on this screen is reached through All tools, so that one stays lit
  const isInDock = [...dockItems].some(item => item.dataset.tool === toolId && item.getClientRects().length > 0);
  markActiveDockItem(isInDock ? toolId : ALL_TOOLS_ID);

  if (homeShell.classList.contains('centered')) {
    openHub(toolId);
  } else {
    swapPreview(toolId);
  }
}

// Set up Dock Item Click Event Listeners
const dockSelectButtons = document.querySelectorAll('.dock-select-btn');
dockSelectButtons.forEach(button => {
  const parentItem = button.closest('.dock-item');
  const toolId = parentItem.getAttribute('data-tool');
  button.addEventListener('click', () => selectTool(toolId));
});

function getToolGroup(tool) {
  if (tool.launchDisabled) return 'Not released yet';
  return tool.kicker === 'Extension' ? 'Browser extensions' : 'Web apps';
}

function getRowTextHTML(iconUrl, { title, tagline }) {
  return `
    <img class="tool-row-icon" src="${iconUrl}" alt="">
    <span class="tool-row-text">
      <strong>${title}</strong>
      <span>${tagline}</span>
    </span>
  `;
}

function getToolRowHTML(toolId) {
  const tool = toolsData[toolId];
  const iconUrl = document.querySelector(`.dock-item[data-tool="${toolId}"] .dock-icon`).src;
  const content = `
    ${getRowTextHTML(iconUrl, tool)}
    <span class="tool-row-version">${getReleaseInfo(toolId).version}</span>
  `;

  // There is nothing to open yet, so the row shows the preview instead
  if (tool.launchDisabled) return `<button type="button" class="tool-row" data-preview="${toolId}">${content}</button>`;
  return `<a class="tool-row" href="${tool.launchUrl}">${content}</a>`;
}

// The label is on a wrapper because Iconify hides the icon itself from screen readers
function getOtherSiteRowHTML(site) {
  return `
    <a class="tool-row" href="${site.url}" target="_blank" rel="noopener">
      ${getRowTextHTML(site.iconUrl, site)}
      <span class="tool-row-arrow" role="img" aria-label="Opens in a new tab"><span class="iconify" data-icon="mdi:open-in-new"></span></span>
    </a>
  `;
}

function renderToolList() {
  const rowsByGroup = new Map();
  Object.keys(toolsData).forEach(toolId => {
    const group = getToolGroup(toolsData[toolId]);
    rowsByGroup.set(group, [...(rowsByGroup.get(group) ?? []), `<li>${getToolRowHTML(toolId)}</li>`]);
  });

  rowsByGroup.set('My other sites', otherSites.map(site => `<li>${getOtherSiteRowHTML(site)}</li>`));

  const toolGroups = document.getElementById('tool-groups');
  toolGroups.innerHTML = [...rowsByGroup].map(([group, rows]) => `
    <section>
      <h3>${group}</h3>
      <ul>${rows.join('')}</ul>
    </section>
  `).join('');

  toolGroups.querySelectorAll('[data-preview]').forEach(row => {
    row.addEventListener('click', () => {
      selectTool(row.dataset.preview);
      // The row disappears with the list, so keyboard focus moves to the dock button that is lit now
      document.querySelector('.dock-item.active .dock-select-btn').focus();
    });
  });
}

renderToolList();

// Global Fullscreen Lightbox Controller
const globalLightbox = document.getElementById('global-lightbox');
const lightboxImg = document.getElementById('lightbox-img');
const lightboxClose = document.getElementById('lightbox-close');

function openLightbox(src) {
  if (!globalLightbox || !lightboxImg) return;
  lightboxImg.src = src;
  globalLightbox.classList.add('is-open');
  globalLightbox.setAttribute('aria-hidden', 'false');
}

function closeLightbox() {
  if (!globalLightbox || !lightboxImg) return;
  globalLightbox.classList.remove('is-open');
  globalLightbox.setAttribute('aria-hidden', 'true');
  setTimeout(() => {
    lightboxImg.src = "";
  }, 300);
}

if (lightboxClose) {
  lightboxClose.addEventListener('click', closeLightbox);
}

if (globalLightbox) {
  globalLightbox.addEventListener('click', (e) => {
    if (e.target === globalLightbox) {
      closeLightbox();
    }
  });
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && globalLightbox && globalLightbox.classList.contains('is-open')) {
    closeLightbox();
  }
});

// Click the collapsed hero-intro pill to revert to centered state
heroIntro.addEventListener('click', () => {
  if (!homeShell.classList.contains('centered')) closeHub();
});

// Proactively reveal page layout on load
document.body.classList.add('page-ready');
