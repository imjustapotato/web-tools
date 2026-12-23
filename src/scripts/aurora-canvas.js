/* On a phone one update of the CSS aurora takes about 70 ms, as it redraws three huge gradients at full
   resolution and then blurs them. The blur hides all detail, so the same gradients are drawn on a tiny
   canvas instead and stretched to the screen. */

const UPDATES_PER_SECOND = 20;
const PIXELS_PER_DOT = 10;
const BLUR_PIXELS = 38;
const PULSE_SECONDS = 36;

/* The shapes and speeds of .aurora-band-one, -two and -three in aurora-background.css.
   Top and height are parts of the screen height, center is the middle of the gradient within the band. */
const BANDS = [
  {
    top: -0.1, height: 0.55, center: [0.4, 0.6], startAngle: 0, secondsPerTurn: 18,
    colorStops: [[0, null], [0.12, 'one'], [0.28, 'two'], [0.38, 'three'], [0.52, null], [0.66, 'four'], [0.8, null]]
  },
  {
    top: 0.05, height: 0.6, center: [0.6, 0.4], startAngle: 60, secondsPerTurn: -24,
    colorStops: [[0, null], [0.08, 'six'], [0.22, 'five'], [0.36, 'one'], [0.5, null], [0.64, 'four'], [0.78, null]]
  },
  {
    top: -0.05, height: 0.5, center: [0.3, 0.7], startAngle: 120, secondsPerTurn: 20,
    colorStops: [[0, null], [0.18, 'two'], [0.32, 'three'], [0.44, null], [0.58, 'five'], [0.72, 'six'], [0.86, null]]
  }
];

function readHighlightColor(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(`--aurora-highlight-${name}`).trim();
}

function drawBand(context, band, screenWidth, screenHeight, seconds) {
  const width = screenWidth * 2;
  const left = -screenWidth / 2;
  const top = band.top * screenHeight;
  const height = band.height * screenHeight;

  // CSS starts a conic gradient at the top, a canvas starts it on the right
  const degrees = band.startAngle + (360 * seconds) / band.secondsPerTurn - 90;
  const gradient = context.createConicGradient(
    (degrees * Math.PI) / 180, left + width * band.center[0], top + height * band.center[1]
  );
  band.colorStops.forEach(([position, color]) => gradient.addColorStop(position, color ?? 'transparent'));

  context.fillStyle = gradient;
  context.beginPath();
  context.ellipse(left + width / 2, top + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
  context.fill();
}

export function startAuroraCanvas(curtains, isStill) {
  const screenCanvas = document.createElement('canvas');
  const screenContext = screenCanvas.getContext('2d');

  // Safari has no canvas blur yet and keeps the CSS version
  if (!screenContext?.createConicGradient || !('filter' in screenContext)) return;

  const sketchCanvas = document.createElement('canvas');
  const sketchContext = sketchCanvas.getContext('2d');
  const bands = BANDS.map(band => ({
    ...band,
    colorStops: band.colorStops.map(([position, name]) => [position, name && readHighlightColor(name)])
  }));

  let seconds = 0;

  function drawAurora() {
    const { width, height } = screenCanvas;

    sketchContext.clearRect(0, 0, width, height);
    bands.forEach(band => drawBand(sketchContext, band, width, height, seconds));

    screenContext.clearRect(0, 0, width, height);
    screenContext.globalAlpha = 0.4 - 0.1 * Math.cos((seconds * Math.PI * 2) / PULSE_SECONDS);
    screenContext.filter = `blur(${BLUR_PIXELS / PIXELS_PER_DOT}px)`;
    screenContext.drawImage(sketchCanvas, 0, 0);
  }

  // Setting a size also resets the canvas, so this is only done when the size really changes
  function fitToScreen() {
    const width = Math.ceil(curtains.clientWidth / PIXELS_PER_DOT);
    const height = Math.ceil(curtains.clientHeight / PIXELS_PER_DOT);
    if (screenCanvas.width === width && screenCanvas.height === height) return;
    [screenCanvas, sketchCanvas].forEach(canvas => { canvas.width = width; canvas.height = height; });
    drawAurora();
  }

  curtains.classList.add('has-canvas');
  curtains.append(screenCanvas);
  fitToScreen();
  window.addEventListener('resize', fitToScreen);

  if (isStill) return;
  setInterval(() => {
    // A window that grew to desktop size hides the canvas and shows the CSS version again
    if (document.hidden || !screenCanvas.clientWidth) return;
    // Even steps instead of the clock, so the colors never jump ahead after the phone was busy
    seconds += 1 / UPDATES_PER_SECOND;
    drawAurora();
  }, 1000 / UPDATES_PER_SECOND);
}
