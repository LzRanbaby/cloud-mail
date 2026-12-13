// Zone Mail liquid glass v6 — true displacement refraction, same engine
// as xingxing.cv. Chromium only; other browsers keep the CSS blur glass.
// Targets are big chrome surfaces only (header / sidebar / bottom nav /
// dialogs / login card). Inputs, buttons and mail rows never refract,
// so tapping and scrolling stay reliable.
const TARGETS = [
  { sel: '.el-header', scale: 40, blur: 8, dispersion: true },
  { sel: '.el-aside', scale: 26, blur: 6, dispersion: false },
  { sel: '.bottom-nav', scale: 64, blur: 3, dispersion: true },
  { sel: '.nav-capsule', scale: 72, blur: 2, dispersion: true },
  { sel: '.el-dialog', scale: 26, blur: 6, dispersion: false },
  { sel: '#login-box .container', scale: 30, blur: 6, dispersion: true },
];
const MAX_ACTIVE = 8;

export function initLiquidGlass() {
  if (!CSS.supports('backdrop-filter', 'url(#x)')) return;
  const SVGNS = 'http://www.w3.org/2000/svg';
  const defsSvg = document.createElementNS(SVGNS, 'svg');
  defsSvg.setAttribute('width', '0');
  defsSvg.setAttribute('height', '0');
  defsSvg.style.position = 'absolute';
  defsSvg.setAttribute('aria-hidden', 'true');
  document.body.appendChild(defsSvg);

  function sdf(x, y, w, h, r) {
    const qx = Math.abs(x - w / 2) - (w / 2 - r);
    const qy = Math.abs(y - h / 2) - (h / 2 - r);
    const ax = Math.max(qx, 0), ay = Math.max(qy, 0);
    return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - r;
  }

  function makeMap(w, h, radius, scale) {
    const f = Math.min(1, 360 / Math.max(w, h));
    const W = Math.max(8, Math.round(w * f)), H = Math.max(8, Math.round(h * f));
    const r = Math.min(radius * f, W / 2, H / 2);
    const bevel = Math.max(3, Math.min(Math.min(W, H) * 0.28, 32 * f));
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(W, H), d = img.data;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const dist = -sdf(x + .5, y + .5, W, H, r);
        let strength = 0, gx = 0, gy = 0;
        if (dist < bevel) {
          const t = Math.max(0, dist) / bevel;
          const u = 1 - t;
          const slope = Math.pow(u, 3) * Math.pow(Math.max(1 - Math.pow(u, 4), 1e-6), -0.75);
          strength = slope / (1 + slope);
          gx = sdf(x + 1.5, y + .5, W, H, r) - sdf(x - .5, y + .5, W, H, r);
          gy = sdf(x + .5, y + 1.5, W, H, r) - sdf(x + .5, y - .5, W, H, r);
          const len = Math.hypot(gx, gy) || 1; gx /= len; gy /= len;
        }
        const mag = 0.055 * (1 - strength);
        const ox = gx * strength * scale * 0.46 + (x + .5 - W / 2) / f * mag;
        const oy = gy * strength * scale * 0.46 + (y + .5 - H / 2) / f * mag;
        d[i]     = Math.max(0, Math.min(255, 128 + 255 * ox / scale));
        d[i + 1] = Math.max(0, Math.min(255, 128 + 255 * oy / scale));
        d[i + 2] = 128; d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv.toDataURL();
  }

  let seq = 0;
  const entries = new Map(); // el -> {id, filter, w, h, cfg}

  function buildFilter(el, w, h, cfg) {
    const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
    const scale = cfg.scale;
    const map = makeMap(w, h, radius, scale);
    const id = 'zm-glass-' + (seq++);
    const img = `<feImage href="${map}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>`;
    let inner;
    if (cfg.dispersion) {
      const s2 = Math.round(scale * .96), s3 = Math.round(scale * .92);
      inner = img +
        `<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="dR"/>` +
        `<feColorMatrix in="dR" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="cR"/>` +
        `<feDisplacementMap in="SourceGraphic" in2="map" scale="${s2}" xChannelSelector="R" yChannelSelector="G" result="dG"/>` +
        `<feColorMatrix in="dG" type="matrix" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="cG"/>` +
        `<feDisplacementMap in="SourceGraphic" in2="map" scale="${s3}" xChannelSelector="R" yChannelSelector="G" result="dB"/>` +
        `<feColorMatrix in="dB" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="cB"/>` +
        `<feBlend in="cR" in2="cG" mode="screen" result="rg"/>` +
        `<feBlend in="rg" in2="cB" mode="screen"/>`;
    } else {
      inner = img +
        `<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/>`;
    }
    const filter = document.createElementNS(SVGNS, 'filter');
    filter.setAttribute('id', id);
    filter.setAttribute('x', '0'); filter.setAttribute('y', '0');
    filter.setAttribute('width', w); filter.setAttribute('height', h);
    filter.setAttribute('filterUnits', 'userSpaceOnUse');
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    filter.innerHTML = inner;
    defsSvg.appendChild(filter);
    return { id, filter };
  }

  function activate(el, cfg) {
    const rect = el.getBoundingClientRect();
    const w = Math.round(rect.width), h = Math.round(rect.height);
    if (!w || !h) return;
    let e = entries.get(el);
    if (!e || Math.abs(e.w - w) > 2 || Math.abs(e.h - h) > 2) {
      if (e) e.filter.remove();
      e = { ...buildFilter(el, w, h, cfg), w, h, cfg };
      entries.set(el, e);
    }
    el.style.backdropFilter = `url(#${e.id}) blur(${cfg.blur}px) brightness(1.05) saturate(1.25)`;
  }

  function scan() {
    const found = [];
    for (const cfg of TARGETS) {
      document.querySelectorAll(cfg.sel).forEach(el => found.push([el, cfg]));
    }
    // drop entries whose element left the DOM
    for (const [el, e] of entries) {
      if (!el.isConnected) { e.filter.remove(); entries.delete(el); }
    }
    found.slice(0, MAX_ACTIVE).forEach(([el, cfg]) => { activate(el, cfg); ro.observe(el); });
  }

  let resizeTimer = null;
  const ro = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(queueScan, 180);
  });

  let queued = false;
  const queueScan = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; scan(); });
  };

  // SPA: routes/dialogs come and go
  new MutationObserver(queueScan).observe(document.body, { childList: true, subtree: true });

  // size changes regenerate the map (debounced); scrolling never does
  ro.observe(document.documentElement);

  scan();
}
