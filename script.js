const audioPlayer = document.getElementById('audioPlayer');
const visualizer = document.getElementById('visualizer');
const ctx = visualizer.getContext('2d');

const fileInput = document.getElementById('fileInput');
const positionSelect = document.getElementById('positionSelect');
const waveDirectionSelect = document.getElementById('waveDirectionSelect');
const themeSelect = document.getElementById('themeSelect');
const toggleVisualizerBtn = document.getElementById('toggleVisualizerBtn');
const downloadBtn = document.getElementById('downloadBtn');
const mediaInfo = document.getElementById('mediaInfo');
const pageTitle = document.getElementById('pageTitle');
const recordingIndicator = document.getElementById('recordingIndicator');

let audioCtx = null;
let analyser = null;
let dataArray = null;
let bufferLength = 0;
let animationId = null;
let mediaRecorder = null;
let recordedChunks = [];

let audioSourceNode = null;

let theme = themeSelect.value;
let position = positionSelect.value;
let waveDirection = waveDirectionSelect.value;
let visualizerActive = true;

const MAX_DURATION = 10 * 60; // 10 minutes max

// Debounced resize
let resizeTimeout;
function resizeCanvas() {
  visualizer.width = Math.min(window.innerWidth, 1200);
  visualizer.height = Math.min(window.innerHeight - 64, 300); // header height
}
window.addEventListener('resize', () => {
  clearTimeout(resizeTimeout);
  resizeTimeout = setTimeout(resizeCanvas, 200);
});
resizeCanvas();

function initAudioContext() {
  if (audioCtx) {
    audioCtx.close();
  }
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 256;
  bufferLength = analyser.frequencyBinCount;
  dataArray = new Uint8Array(bufferLength);
}

function connectAudioSource(element) {
  if (!audioCtx) initAudioContext();

  if (audioCtx.state === 'suspended') audioCtx.resume();

  if (audioSourceNode) {
    try {
      audioSourceNode.disconnect();
    } catch {}
    audioSourceNode = null;
  }

  audioSourceNode = audioCtx.createMediaElementSource(element);
  audioSourceNode.connect(analyser);
  analyser.connect(audioCtx.destination);
}

function stopAudio() {
  if (!audioPlayer.paused) audioPlayer.pause();
  audioPlayer.src = '';
  if (audioSourceNode) {
    try {
      audioSourceNode.disconnect();
    } catch {}
    audioSourceNode = null;
  }
  if (audioCtx) {
    audioCtx.close();
    audioCtx = null;
    analyser = null;
    dataArray = null;
  }
  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }
  clearCanvas();
  mediaInfo.textContent = '';
  pageTitle.textContent = 'Audio Visualizer';
}

fileInput.addEventListener('change', (e) => {
  if (e.target.files.length === 0) return;
  const file = e.target.files[0];
  const url = URL.createObjectURL(file);

  stopAudio();

  // Create a temporary media element to get duration and file size info
  let tempMedia;
  if (file.type.startsWith('video/')) {
    tempMedia = document.createElement('video');
  } else {
    tempMedia = document.createElement('audio');
  }
  tempMedia.preload = 'metadata';
  tempMedia.src = url;

  tempMedia.onloadedmetadata = () => {
    const duration = tempMedia.duration;
    if (duration > MAX_DURATION) {
      alert(`Sorry, max supported media length is 10 minutes. Your file is ${(duration / 60).toFixed(2)} minutes.`);
      URL.revokeObjectURL(url);
      return;
    }

    // Show info
    const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
    mediaInfo.textContent = `Duration: ${formatTime(duration)} | Size: ${sizeMB} MB`;
    pageTitle.textContent = `Audio Visualizer - ${file.name}`;

    // Now load into main audioPlayer
    audioPlayer.src = url;
    audioPlayer.load();

    connectAudioSource(audioPlayer);

    audioPlayer.play().catch(() => {});

    drawVisualizer();
  };

  tempMedia.onerror = () => {
    alert('Failed to load media metadata.');
    URL.revokeObjectURL(url);
  };
});

const raindrops = [];

function initRaindrops(count = 100) {
  raindrops.length = 0;
  for (let i = 0; i < count; i++) {
    raindrops.push({
      x: Math.random() * visualizer.width,
      y: Math.random() * visualizer.height,
      speed: 4 + Math.random() * 6,
      length: 10 + Math.random() * 20,
      splashRadius: 0,
      splashing: false,
      swayPhase: Math.random() * Math.PI * 2, // For horizontal sway
    });
  }
}

function drawVisualizer() {
  if (!visualizerActive || !analyser || !dataArray) {
    clearCanvas();
    if (animationId) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }
    return;
  }
  if (animationId) cancelAnimationFrame(animationId);
  animationId = requestAnimationFrame(drawVisualizer);

  analyser.getByteFrequencyData(dataArray);
  ctx.clearRect(0, 0, visualizer.width, visualizer.height);

  const barCount = 40; // fewer bars for bigger bars
  const step = Math.floor(bufferLength / barCount);
  const maxBarHeight = visualizer.height * 0.6;

  // Bigger bars + gap
  const barWidth = 30;
  const gap = 12;
  const totalBarsWidth = barCount * (barWidth + gap) - gap;

  let baseY;
  let growDirection; // 'down' or 'up'

  switch (position) {
    case 'top':
      baseY = 60; // margin from top, bars grow DOWN
      growDirection = 'down';
      break;
    case 'middle':
      baseY = visualizer.height / 2; // center exactly
      growDirection = 'both'; // special case: grow both directions
      break;
    case 'bottom':
      baseY = visualizer.height - 60; // margin from bottom, bars grow UP
      growDirection = 'up';
      break;
    default:
      baseY = visualizer.height / 2;
      growDirection = 'both';
  }

  switch(theme) {
    // Existing special themes
    case 'blackhole-swirl':
      drawBlackholeSwirl();
      return;
    case 'falling-bars':
      drawFallingBars();
      return;
    case 'psychedelic-wave':
      drawPsychedelicWave();
      return;
    case 'pulse-glow':
      drawPulseGlow();
      return;

    // New themes
    case 'solar-orbit':
      drawSolarOrbit(barCount, step, maxBarHeight, barWidth, gap, baseY, totalBarsWidth, growDirection);
      return;
    case 'rainfall':
      drawRainfall(barCount, step, maxBarHeight, barWidth, gap, baseY, totalBarsWidth, growDirection);
      return;
    case 'heartbeat':
      drawHeartbeat(barCount, step, maxBarHeight, barWidth, gap, baseY, totalBarsWidth, growDirection);
      return;
    case 'waverider':
      drawWaveRider(barCount, step, maxBarHeight, barWidth, gap, baseY, totalBarsWidth, growDirection);
      return;
    case 'vortexspin':
      drawVortexSpin(barCount, step, maxBarHeight, barWidth, gap, baseY, totalBarsWidth, growDirection);
      return;
    case 'echorings':
      drawEchoRings();
      return;

    // Default fallback
    default:
      drawBars(barCount, step, maxBarHeight, barWidth, gap, baseY, totalBarsWidth, growDirection);
  }
}

// === New theme implementations ===

// 1. solar-orbit: rotating glowing orange bars orbiting center
function drawSolarOrbit(barCount, step, maxBarHeight, barWidth, gap, baseY, totalBarsWidth, growDirection) {
  ctx.save();
  ctx.clearRect(0, 0, visualizer.width, visualizer.height);
  ctx.translate(visualizer.width / 2, visualizer.height / 2);

  const time = Date.now() / 1000;
  const radius = Math.min(visualizer.width, visualizer.height) / 3;

  for(let i = 0; i < barCount; i++) {
    const angle = (i / barCount) * Math.PI * 2 + time * 1.5;
    const value = dataArray[i * step] / 255;
    const length = value * maxBarHeight * 0.8;

    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    ctx.shadowColor = `rgba(255, 165, 0, ${value})`;
    ctx.shadowBlur = 20 * value;

    ctx.fillStyle = `rgba(255, 140, 0, ${0.7 * value})`;
    ctx.fillRect(0, -barWidth / 2, length, barWidth / 2);
    ctx.restore();
  }
  ctx.restore();
}

function drawRainfall() {
  ctx.clearRect(0, 0, visualizer.width, visualizer.height);

  // Calculate avg amplitude for speed/splash scale
  const avgAmplitude = dataArray.reduce((a, b) => a + b, 0) / dataArray.length / 255;

  for (const drop of raindrops) {
    if (!drop.splashing) {
      // Update sway phase for gentle horizontal motion
      drop.swayPhase += 0.12;
      const swayX = Math.sin(drop.swayPhase) * 3; // a bit stronger sway

      // Raindrop gradient (vertical line)
      const gradient = ctx.createLinearGradient(drop.x + swayX, drop.y, drop.x + swayX, drop.y + drop.length);
      gradient.addColorStop(0, 'rgba(180, 220, 255, 0.9)');
      gradient.addColorStop(1, 'rgba(100, 150, 255, 0.15)');

      ctx.strokeStyle = gradient;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(drop.x + swayX, drop.y);
      ctx.lineTo(drop.x + swayX, drop.y + drop.length);
      ctx.stroke();

      // Move drop down, speed scaled by amplitude, min speed enforced
      drop.y += drop.speed * (0.5 + avgAmplitude * 1.7);

      // When drop reaches near bottom, start splash animation
      if (drop.y > visualizer.height - 12) {
        drop.splashing = true;
        drop.splashRadius = 0;
      }
    } else {
      // Draw splash as multiple small arcs spreading wider & fading out quickly
      const splashAlpha = 0.8 * (1 - drop.splashRadius / 20);
      ctx.strokeStyle = `rgba(180, 220, 255, ${splashAlpha})`;
      ctx.lineWidth = 2;

      const centerY = visualizer.height - 12;
      const baseX = drop.x;

      ctx.beginPath();
      // Draw 5 small splashes horizontally spaced for better spread
      for (let i = -2; i <= 2; i++) {
        ctx.moveTo(baseX + i * 5, centerY);
        ctx.arc(baseX + i * 5, centerY, drop.splashRadius / 4, Math.PI, 2 * Math.PI);
      }
      ctx.stroke();

      drop.splashRadius += 2 + avgAmplitude * 4; // faster splash growth on louder audio

      // Reset raindrop once splash is done
      if (drop.splashRadius > 20) {
        drop.y = -drop.length * Math.random() * 5; // respawn above screen randomly
        drop.splashing = false;
      }
    }
  }
}


// 3. heartbeat: pulsating red glow circle in center scaled by avg amplitude
function drawHeartbeat() {
  ctx.clearRect(0, 0, visualizer.width, visualizer.height);

  // Calculate normalized amplitude
  const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
  const norm = avg / 255;

  // Heartbeat "pulse" effect synced with time + amplitude
  const time = Date.now() / 300;
  const pulse = 0.75 + 0.25 * Math.sin(time * 2 * Math.PI * 2) * norm; // 2 beats per second roughly

  const centerX = visualizer.width / 2;
  const centerY = visualizer.height / 2;
  const baseSize = Math.min(centerX, centerY) * 0.6 * pulse;

  // Draw a heart shape using Bezier curves
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.scale(baseSize / 100, baseSize / 100);

  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.bezierCurveTo(25, -60, 75, -40, 0, 40);
  ctx.bezierCurveTo(-75, -40, -25, -60, 0, -30);
  ctx.closePath();

  ctx.fillStyle = `rgba(255, 30, 30, ${0.8 * norm + 0.2})`;
  ctx.shadowColor = `rgba(255, 0, 0, ${norm})`;
  ctx.shadowBlur = 25 * norm;
  ctx.fill();

  ctx.restore();
}


// 4. waverider: horizontal sine wave bars with color gradient
function drawWaveRider(barCount, step, maxBarHeight, barWidth, gap, baseY, totalBarsWidth, growDirection) {
  ctx.save();
  ctx.clearRect(0, 0, visualizer.width, visualizer.height);

  const width = visualizer.width;
  const centerY = visualizer.height / 2;

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for(let i = 0; i < barCount; i++) {
    const value = dataArray[i * step] / 255;
    const x = (i / barCount) * width;
    const y = centerY + Math.sin(i / barCount * Math.PI * 4 + Date.now() / 300) * 50 * value;

    ctx.fillStyle = `hsl(${(i * 360 / barCount + Date.now() / 50) % 360}, 80%, 60%)`;
    ctx.fillRect(x, y, barWidth, value * maxBarHeight);
  }
  ctx.restore();
}

// 5. vortexspin: swirling spiral bars rotating around center
function drawVortexSpin(barCount, step, maxBarHeight, barWidth, gap, baseY, totalBarsWidth, growDirection) {
  ctx.save();
  ctx.clearRect(0, 0, visualizer.width, visualizer.height);
  ctx.translate(visualizer.width / 2, visualizer.height / 2);

  const time = Date.now() / 1000;
  const maxRadius = Math.min(visualizer.width, visualizer.height) / 2 * 0.8;

  for(let i = 0; i < barCount; i++) {
    const norm = dataArray[i * step] / 255;
    const angle = (i / barCount) * Math.PI * 4 + time * 2;
    const radius = (i / barCount) * maxRadius;

    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    ctx.fillStyle = `rgba(100, 200, 255, ${norm})`;
    ctx.fillRect(0, -barWidth / 2, norm * maxBarHeight * 0.7, barWidth / 2);
    ctx.restore();
  }
  ctx.restore();
}

// 6. echorings: concentric circles pulsing outwards by amplitude
function drawEchoRings() {
  ctx.clearRect(0, 0, visualizer.width, visualizer.height);

  const centerX = visualizer.width / 2;
  const centerY = visualizer.height / 2;
  const maxRadius = Math.min(centerX, centerY) * 0.8;
  const time = Date.now() / 1000;

  for(let i = 0; i < 5; i++) {
    const avg = dataArray.reduce((a,b) => a + b, 0) / dataArray.length;
    const norm = avg / 255;
    const radius = ((time * 2 + i) % 5) / 5 * maxRadius;
    const alpha = 1 - radius / maxRadius;

    ctx.beginPath();
    ctx.arc(centerX, centerY, radius * norm * maxRadius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(100, 255, 220, ${alpha * norm})`;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
}

function drawBars(barCount, step, maxBarHeight, barWidth, gap, baseY, totalBarsWidth, growDirection) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const startX = (visualizer.width - totalBarsWidth) / 2;

  // Wave direction indices
  let indices = [...Array(barCount).keys()];
  if (waveDirection === 'reverse') {
    indices.reverse();
  }
  // center-heavy affects weights, no reordering

  function getWeight(i) {
    if (waveDirection !== 'center-heavy') return 1;
    const center = (barCount - 1) / 2;
    const distance = Math.abs(i - center);
    const maxDist = center;
    return Math.cos((distance / maxDist) * (Math.PI / 2));
  }

  for (let i = 0; i < barCount; i++) {
    const idx = indices[i];
    const value = dataArray[idx * step] / 255;
    const weight = getWeight(idx);
    const barHeight = value * maxBarHeight * weight;

    const x = startX + i * (barWidth + gap);

    ctx.fillStyle = getBarColor(value, idx);

    if (growDirection === 'down') {
      // Bars grow downward from baseY
      ctx.fillRect(x, baseY, barWidth, barHeight);
    } else if (growDirection === 'up') {
      // Bars grow upward from baseY
      ctx.fillRect(x, baseY - barHeight, barWidth, barHeight);
    } else if (growDirection === 'both') {
      // Bars centered vertically on baseY: half height up and half down
      ctx.fillRect(x, baseY - barHeight / 2, barWidth, barHeight);
    }
  }

  ctx.restore();
}

function drawBlackholeSwirl() {
  const centerX = visualizer.width / 2;
  const centerY = visualizer.height / 2;
  const maxRadius = Math.min(centerX, centerY) * 0.9;

  analyser.getByteFrequencyData(dataArray);

  const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
  const norm = avg / 255;

  ctx.save();
  ctx.clearRect(0, 0, visualizer.width, visualizer.height);
  ctx.translate(centerX, centerY);

  const time = Date.now() / 1000;
  const rotation = time * norm * 3;

  ctx.rotate(rotation);

  const rings = 12;
  for (let i = 0; i < rings; i++) {
    const radius = (i / rings) * maxRadius;
    const shade = 255 - (i / rings) * 255;

    ctx.beginPath();
    ctx.strokeStyle = `rgb(${shade},${shade},${shade})`;
    ctx.lineWidth = 3;
    ctx.arc(0, 0, radius, 0, Math.PI * 2 * norm);
    ctx.stroke();
  }
  ctx.restore();
}

let fallingBarsArray = [];
function drawFallingBars() {
  const barWidth = visualizer.width / 70;
  const barCount = 70;
  const maxHeight = visualizer.height * 0.5;

  if (fallingBarsArray.length !== barCount) {
    fallingBarsArray = new Array(barCount).fill(0).map(() => ({
      y: Math.random() * visualizer.height,
      speed: 1 + Math.random() * 3,
      height: 10 + Math.random() * 50
    }));
  }

  analyser.getByteFrequencyData(dataArray);
  ctx.clearRect(0, 0, visualizer.width, visualizer.height);

  for (let i = 0; i < barCount; i++) {
    const bar = fallingBarsArray[i];
    bar.y += bar.speed;
    if (bar.y > visualizer.height) bar.y = -bar.height;

    const intensity = dataArray[Math.floor(i * bufferLength / barCount)] / 255;
    const color = `rgba(0, ${Math.floor(255 * intensity)}, 255, ${0.7 + 0.3 * intensity})`;

    ctx.fillStyle = color;
    ctx.fillRect(i * barWidth, bar.y, barWidth * 0.8, bar.height);
  }
}

function drawPsychedelicWave() {
  analyser.getByteFrequencyData(dataArray);
  ctx.clearRect(0, 0, visualizer.width, visualizer.height);

  const width = visualizer.width;
  const height = visualizer.height;
  const centerY = height / 2;

  ctx.lineWidth = 4;
  ctx.strokeStyle = `hsl(${(Date.now() / 10) % 360}, 100%, 70%)`;
  ctx.beginPath();

  for (let x = 0; x < width; x++) {
    const index = Math.floor(x / width * bufferLength);
    const value = dataArray[index] / 255;
    const y = centerY + Math.sin((x / width) * 20 + Date.now() / 300) * 50 * value;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function drawPulseGlow() {
  analyser.getByteFrequencyData(dataArray);
  ctx.clearRect(0, 0, visualizer.width, visualizer.height);

  const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
  const norm = avg / 255;

  const centerX = visualizer.width / 2;
  const centerY = visualizer.height / 2;
  const maxRadius = Math.min(centerX, centerY) * 0.8;

  ctx.beginPath();
  ctx.arc(centerX, centerY, maxRadius * norm, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(255, 100, 100, ${0.7 * norm})`;
  ctx.shadowColor = `rgba(255, 100, 100, ${norm})`;
  ctx.shadowBlur = 50 * norm;
  ctx.fill();
}

function clearCanvas() {
  ctx.clearRect(0, 0, visualizer.width, visualizer.height);
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

const themeColors = {
  'steampunk-rainbow': '#b38b4f',
  'classic-steampunk': '#c9a66b',
  'bronze-glow': '#b77339',
  'copper-flame': '#d25f25',
  'rusty-steel': '#6e6760',
  'dark-emerald': '#207550',
  'midnight-fire': '#a82f2f',
  'burnished-brass': '#bfa34f',
  'antique-gold': '#d1b056',
  'verdigris-patina': '#4ea58d',
  'oil-slick': '#3a6472',
  'smoky-copper': '#9e5b32',
  'glowing-ember': '#d14500',
  'faded-iron': '#606060',
  'psychedelic-rainbow': '#ff00ff',
  'neon-wave': '#0ff',
  'galaxy': '#6c42cc',
  'electric-blue': '#06f',
  'firestorm': '#ff2e00',
  'ice-crystal': '#67cfff',
  'blackhole-swirl': '#fff',
  'falling-bars': '#0ff',
  'psychedelic-wave': '#d62376',
  'pulse-glow': '#ff6464'
};

function getBarColor(norm, idx) {
  switch (theme) {
    case 'psychedelic-rainbow': {
      let hue = (idx * 30 + Date.now() / 20) % 360;
      return `hsl(${hue}, 100%, ${50 + 30 * norm}%)`;
    }
    case 'steampunk-rainbow': {
      let hue = (idx * 10 + Date.now() / 20) % 360;
      return `hsl(${hue}, 80%, ${40 + 30 * norm}%)`;
    }
    case 'neon-wave':
      return `hsl(180, 100%, ${50 + 40 * norm}%)`;
    case 'galaxy':
      return `hsl(270, 80%, ${20 + 60 * norm}%)`;
    case 'electric-blue':
      return `hsl(210, 90%, ${30 + 50 * norm}%)`;
    case 'firestorm':
      return `hsl(10, 100%, ${30 + 60 * norm}%)`;
    case 'ice-crystal':
      return `hsl(195, 90%, ${50 + 40 * norm}%)`;
    case 'blackhole-swirl':
      return `hsl(0, 0%, ${10 + 80 * norm}%)`;
    case 'falling-bars':
      return `rgba(0, ${Math.floor(255 * norm)}, 255, ${norm})`;
    case 'psychedelic-wave': {
      let hue = (Date.now() / 10 + idx * 20) % 360;
      return `hsl(${hue}, 90%, ${50 + 20 * norm}%)`;
    }
    case 'pulse-glow':
      return `rgba(255, 100, 100, ${norm})`;
    default:
      return themeColors[theme] || `hsl(30, 70%, ${40 + 40 * norm}%)`;
  }
}

themeSelect.addEventListener('change', () => {
  theme = themeSelect.value;
  document.body.className = `theme-${theme}`;

  // Change header background color for readability
  const header = document.querySelector('header');
  if (themeColors[theme]) {
    header.style.backgroundColor = themeColors[theme];
    header.style.color = '#fff';
    if (isColorDark(themeColors[theme])) {
      header.style.color = '#eee';
    }
  } else {
    header.style.backgroundColor = '';
    header.style.color = '#d9c7a5';
  }

  // Restart visualizer animation to apply theme changes
  if (visualizerActive) drawVisualizer();
});

positionSelect.addEventListener('change', () => {
  position = positionSelect.value;
  updateVisualizerPosition();
});

waveDirectionSelect.addEventListener('change', () => {
  waveDirection = waveDirectionSelect.value;
});

toggleVisualizerBtn.addEventListener('click', () => {
  visualizerActive = !visualizerActive;
  toggleVisualizerBtn.textContent = visualizerActive ? 'Hide Visualizer (V)' : 'Show Visualizer (V)';
  if (visualizerActive) {
    drawVisualizer();
  } else {
    if (animationId) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }
    clearCanvas();
  }
});

window.addEventListener('keydown', e => {
  if (e.key.toLowerCase() === 'v') {
    toggleVisualizerBtn.click();
  }
});

// Update canvas position and rotation based on position select
function updateVisualizerPosition() {
  visualizer.classList.remove('position-top', 'position-middle', 'position-bottom');
  switch (position) {
    case 'top':
      visualizer.classList.add('position-top');
      break;
    case 'middle':
      visualizer.classList.add('position-middle');
      break;
    case 'bottom':
      visualizer.classList.add('position-bottom');
      break;
  }
}
updateVisualizerPosition();

// Loop audio on end
audioPlayer.addEventListener('ended', () => {
  audioPlayer.currentTime = 0;
  audioPlayer.play();
});

// Download recorded audio
downloadBtn.addEventListener('click', () => {
  if (recordedChunks.length === 0) return;
  const blob = new Blob(recordedChunks, { type: 'audio/webm' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'recorded-audio.webm';
  a.click();
  URL.revokeObjectURL(url);
  recordedChunks = [];
  recordingIndicator.style.display = 'none';
});

function isColorDark(color) {
  // Simple check for dark color, input hex string like #123456
  if (!color) return false;
  const r = parseInt(color.substr(1, 2), 16);
  const g = parseInt(color.substr(3, 2), 16);
  const b = parseInt(color.substr(5, 2), 16);
  // luminance formula
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.5;
}

// Suspend AudioContext when audio pauses
audioPlayer.addEventListener('pause', () => {
  if (audioCtx && audioCtx.state === 'running') audioCtx.suspend();
});

// Resume AudioContext on play
audioPlayer.addEventListener('play', () => {
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
});

// Clear canvas on load
clearCanvas();

// =======================
// NEW THEMES
// =======================

// Example: solar-flare theme bars with bright orange glow
function drawSolarFlareBars(barCount, step, maxBarHeight, barWidth, gap, baseY, totalBarsWidth, growDirection) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const startX = (visualizer.width - totalBarsWidth) / 2;

  for (let i = 0; i < barCount; i++) {
    const value = dataArray[i * step] / 255;
    const barHeight = value * maxBarHeight;
    const x = startX + i * (barWidth + gap);

    const glowIntensity = value * 0.8;
    ctx.shadowColor = `rgba(255, 140, 0, ${glowIntensity})`;
    ctx.shadowBlur = 15 * glowIntensity;

    ctx.fillStyle = `rgba(255, 100, 0, ${0.6 + 0.4 * value})`;

    if (growDirection === 'down') {
      ctx.fillRect(x, baseY, barWidth, barHeight);
    } else if (growDirection === 'up') {
      ctx.fillRect(x, baseY - barHeight, barWidth, barHeight);
    } else {
      ctx.fillRect(x, baseY - barHeight / 2, barWidth, barHeight);
    }
  }
  ctx.restore();
}

// Example: ocean-breeze theme with smooth blue bars
function drawOceanBreezeBars(barCount, step, maxBarHeight, barWidth, gap, baseY, totalBarsWidth, growDirection) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const startX = (visualizer.width - totalBarsWidth) / 2;

  for (let i = 0; i < barCount; i++) {
    const value = dataArray[i * step] / 255;
    const barHeight = value * maxBarHeight;
    const x = startX + i * (barWidth + gap);

    ctx.fillStyle = `rgba(76, 161, 175, ${0.5 + 0.5 * value})`;

    if (growDirection === 'down') {
      ctx.fillRect(x, baseY, barWidth, barHeight);
    } else if (growDirection === 'up') {
      ctx.fillRect(x, baseY - barHeight, barWidth, barHeight);
    } else {
      ctx.fillRect(x, baseY - barHeight / 2, barWidth, barHeight);
    }
  }
  ctx.restore();
}

// Example: vintage-copper bars with subtle flicker
function drawVintageCopperBars(barCount, step, maxBarHeight, barWidth, gap, baseY, totalBarsWidth, growDirection) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const startX = (visualizer.width - totalBarsWidth) / 2;
  const flicker = 0.85 + 0.15 * Math.sin(Date.now() / 300);

  for (let i = 0; i < barCount; i++) {
    const value = dataArray[i * step] / 255;
    const barHeight = value * maxBarHeight;
    const x = startX + i * (barWidth + gap);

    ctx.fillStyle = `rgba(183, 127, 56, ${flicker * (0.6 + 0.4 * value)})`;

    if (growDirection === 'down') {
      ctx.fillRect(x, baseY, barWidth, barHeight);
    } else if (growDirection === 'up') {
      ctx.fillRect(x, baseY - barHeight, barWidth, barHeight);
    } else {
      ctx.fillRect(x, baseY - barHeight / 2, barWidth, barHeight);
    }
  }
  ctx.restore();
}

// Update drawVisualizer() to handle new themes:
const originalDrawVisualizer = drawVisualizer;
drawVisualizer = function() {
  if (!visualizerActive || !analyser || !dataArray) {
    clearCanvas();
    return;
  }

  animationId = requestAnimationFrame(drawVisualizer);
  analyser.getByteFrequencyData(dataArray);
  ctx.clearRect(0, 0, visualizer.width, visualizer.height);

  const barCount = 40;
  const step = Math.floor(bufferLength / barCount);
  const maxBarHeight = visualizer.height * 0.6;
  const barWidth = 30;
  const gap = 12;
  const totalBarsWidth = barCount * (barWidth + gap) - gap;

  let baseY;
  let growDirection;

  switch (position) {
    case 'top':
      baseY = 60;
      growDirection = 'down';
      break;
    case 'middle':
      baseY = visualizer.height / 2;
      growDirection = 'both';
      break;
    case 'bottom':
      baseY = visualizer.height - 60;
      growDirection = 'up';
      break;
    default:
      baseY = visualizer.height / 2;
      growDirection = 'both';
  }

  switch (theme) {
    case 'solar-flare':
      drawSolarFlareBars(barCount, step, maxBarHeight, barWidth, gap, baseY, totalBarsWidth, growDirection);
      break;
    case 'ocean-breeze':
      drawOceanBreezeBars(barCount, step, maxBarHeight, barWidth, gap, baseY, totalBarsWidth, growDirection);
      break;
    case 'vintage-copper':
      drawVintageCopperBars(barCount, step, maxBarHeight, barWidth, gap, baseY, totalBarsWidth, growDirection);
      break;
    // Add more theme handlers here if needed
    default:
      // Call your original function for other themes
      originalDrawVisualizer();
  }
};
