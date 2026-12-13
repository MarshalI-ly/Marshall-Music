const $ = (s) => document.querySelector(s);
let S = {}, st = { playing: false };
let lastTitle = null, lastArt = null;

function applySettings(s) {
  S = s;
  document.documentElement.style.setProperty('--a', s.accent);
  document.documentElement.style.setProperty('--a2', s.accent2);
  $('#bars').style.display = s.widgetBars ? 'block' : 'none';
  document.body.classList.toggle('nospin', !s.spinCd);
}

function update(s) {
  st = s;
  if (s.title !== lastTitle) {
    lastTitle = s.title;
    const t = $('#t');
    t.textContent = s.title || 'Nothing playing';
    t.style.animation = 'none';
    requestAnimationFrame(() => {
      const over = t.scrollWidth - t.parentElement.clientWidth;
      if (over > 0) {
        t.style.setProperty('--sh', -(over + 12) + 'px');
        t.style.animation = `marq ${Math.max(6, over / 18)}s linear infinite alternate`;
      }
    });
  }
  if (s.thumb !== lastArt) { lastArt = s.thumb; $('#art').src = s.thumb || ''; }
  document.body.classList.toggle('paused', !s.playing);
  $('#pp').innerHTML = s.playing ? '&#9208;' : '&#9654;';
}

$('#prev').onclick = () => api.cmd('prev');
$('#next').onclick = () => api.cmd('next');
$('#pp').onclick = () => api.cmd('toggle');
$('#cd').ondblclick = () => api.cmd('show');
$('#cd').onclick = () => api.cmd('show');

// animated sound bars
const N = 22, lv = new Array(N).fill(0);
const cv = $('#bars'), ctx = cv.getContext('2d');
function frame(ms) {
  const t = ms / 1000;
  const beat = Math.pow((Math.sin(t * Math.PI * 2 * 1.9) + 1) / 2, 4);
  for (let i = 0; i < N; i++) {
    const x = i / N;
    let tg = 0.05;
    if (st.playing) {
      const v = (Math.sin(t * 3.1 + i * 0.7) + Math.sin(t * 5.3 + i * 1.5) * 0.7 + Math.sin(t * 1.3 + i * 0.3) * 0.9) / 2.6 * 0.5 + 0.5;
      tg = Math.min(1, v * (1 - x * 0.4) * 0.8 + beat * 0.35 * (1 - x));
    }
    lv[i] += (tg - lv[i]) * 0.2;
  }
  if (S.widgetBars !== false) {
    const W = cv.width, H = cv.height, bw = W / N;
    ctx.clearRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, H, 0, 0);
    g.addColorStop(0, S.accent || '#a78bfa'); g.addColorStop(1, S.accent2 || '#f472b6');
    ctx.fillStyle = g;
    for (let i = 0; i < N; i++) {
      const h = Math.max(2, lv[i] * H);
      ctx.beginPath();
      ctx.roundRect(i * bw + 1, H - h, bw - 2, h, 2);
      ctx.fill();
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

api.getSettings().then(applySettings);
api.onSettings(applySettings);
api.getState().then((s) => s && update(s));
api.onState(update);
