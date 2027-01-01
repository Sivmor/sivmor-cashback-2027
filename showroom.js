/* SIVMOR GADGETS • Showroom V2
   Include once after the campaign script, just before </body>.
   Only the loading screen and reveal timing change. This script makes no API calls. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const box = byId('busy'), movie = byId('orbit'), backdrop = byId('sky');
  const result = byId('result'), coupon = byId('coupon'), main = document.querySelector('main');
  const reveal = window.revealCoupon;
  if (!box || !movie || !backdrop || !main || !coupon || !result || box.dataset.showroom ||
      typeof window.loading !== 'function' || typeof reveal !== 'function') return;
  const config = document.currentScript?.dataset || {};
  const portrait = config.mobile || './showroom.mp4';
  const landscape = config.desktop || './showroom-wide.mp4';
  const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const card = document.createElement('canvas');
  const wait = document.createElement('div');
  const css = document.createElement('style');
  css.textContent = `
    #busy[data-showroom] #orbit {
      position:absolute; inset:auto; top:50%; left:50%; display:block;
      transform:translate(-50%,-50%); object-fit:contain; pointer-events:none;
      max-width:none; max-height:none; opacity:0;
    }
    #busy[data-showroom] #sky {
      object-fit:cover; transform:scale(1.16); opacity:0;
      filter:blur(23px) brightness(.68) saturate(1.18); pointer-events:none;
    }
    #busy[data-showroom].sv-film #orbit, #busy[data-showroom].sv-fill #sky {opacity:1}
    #busy[data-showroom].sv-film .fallback {display:none}
    #busy .sv-card {
      position:absolute; left:50%; top:49.6%; height:auto; aspect-ratio:3/2;
      box-sizing:border-box; pointer-events:none; border-radius:2.4% / 3.6%;
      outline:2px solid #ffda84; background:#fff;
      box-shadow:0 12px 43px #001443a8,0 0 25px #ffd56875;
      transform-origin:50% 50%; will-change:transform;
    }
    #busy .sv-wait {
      position:absolute; left:50%; transform:translateX(-50%);
      bottom:calc(9% + env(safe-area-inset-bottom,0px)); white-space:nowrap;
      padding:10px 19px; font-size:clamp(14px,2.2vh,21px);
      background:#061740d6; border:1px solid #ffe2a06b; border-radius:28px;
    }
    #busy .sv-wait::before {
      display:inline-block; content:""; width:.72em; height:.72em; margin-right:10px;
      border:2px solid #ffe6a255; border-top-color:#ffe4a0; border-radius:50%;
      animation:sv-wait-spin .85s linear infinite;
    }
    @keyframes sv-wait-spin {to{transform:rotate(360deg)}}
  `;
  document.head.append(css);
  card.className = 'sv-card';
  card.setAttribute('aria-hidden','true');
  wait.className = 'sv-wait';
  wait.textContent = 'Preparing your coupon…';
  card.hidden = wait.hidden = true;
  box.append(card, wait);
  box.dataset.showroom = '2';
  movie.loop = false;
  movie.playsInline = true;
  movie.disablePictureInPicture = true;
  movie.disableRemotePlayback = true;
  movie.controls = false;
  let run = null, source = '';

  function prepare() {
    const wide = innerWidth > innerHeight;
    const url = wide ? landscape : portrait;
    if (source !== url || movie.error) {
      source = url;
      movie.preload = 'auto';
      movie.src = url;
    }
    return wide;
  }
  // Only request the clip for the current orientation, after a customer starts the form.
  byId('claim')?.addEventListener('input', () => {
    if (!run && !lessMotion.matches && !navigator.connection?.saveData) prepare();
  }, {once:true});

  function lock(on) {
    box.hidden = !on;
    main.inert = on;
    document.body.classList.toggle('working',on);
    document.documentElement.classList.toggle('working',on);
  }

  // Preserve the sign, title and card even on extra-tall phones and square tablets.
  function fit() {
    const s = run;
    if (!s || s.failed) return;
    const w = box.clientWidth || innerWidth, h = box.clientHeight || innerHeight;
    const ratio = s.wide ? 16/9 : 9/16;
    const width = Math.min(Math.max(w,h*ratio),w*(s.wide ? 1.20 : 1.035),h*ratio*(s.wide ? 1.035 : 1.12));
    const height = width / ratio;
    movie.style.width = width+'px';
    movie.style.height = height+'px';
    s.fill = width < w-1 || height < h-1;
    const mask = width < w-1 ? 'linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent)' :
                 height < h-1 ? 'linear-gradient(transparent,#000 5%,#000 95%,transparent)' : 'none';
    movie.style.maskImage = movie.style.webkitMaskImage = mask;
    if (!s.fill) box.classList.remove('sv-fill');
    s.cardWidth = Math.min(w*.93,h*.955,Math.max(Math.min(w,h)*.71, width*(s.wide ? .47 : .91)));
    card.style.width = s.cardWidth+'px';
  }

  function close() {
    const s = run;
    run = null;
    if (s) {
      cancelAnimationFrame(s.raf);
      clearTimeout(s.deadline);
      clearTimeout(s.stall);
    }
    movie.onplaying = movie.onended = movie.onerror = movie.ontimeupdate = null;
    movie.pause();
    box.classList.remove('sv-film','sv-fill');
    wait.hidden = card.hidden = true;
    card.width = card.height = 1;
    lock(false);
    if (s?.finish) s.finish();
  }
  // Network errors or a blocked video must never hide an issued coupon.
  function fallback(s) {
    if (run !== s || s.failed) return;
    s.failed = true;
    clearTimeout(s.stall);
    cancelAnimationFrame(s.raf);
    movie.pause();
    box.classList.remove('sv-film','sv-fill');
    wait.hidden = card.hidden = true;
    if (s.finish) close();
  }
  function watch(s) {
    clearTimeout(s.stall);
    s.stall = setTimeout(() => fallback(s), 3400);
  }
  async function play(s) {
    watch(s);
    try { await movie.play(); }
    catch {
      if (run !== s || s.failed || s.hold) return;
      movie.muted = true;
      try { await movie.play(); } catch { fallback(s); }
    }
  }

  function frame(s) {
    if (s !== run || s.failed || s.hold) return;
    const t = movie.currentTime;
    if (!s.finish && t >= 5.20) {
      s.hold = true;
      movie.pause();
      clearTimeout(s.stall);
      if (t > 5.30) movie.currentTime = 5.20;
      wait.hidden = false;
      return;
    }
    if (s.fill && movie.readyState >= 2 && Math.abs(t-s.last) > .08) {
      s.last = t;
      try {
        backdrop.getContext('2d').drawImage(movie,0,0,backdrop.width,backdrop.height);
        box.classList.add('sv-fill');
      } catch { s.fill = false; }
    }
    if (s.finish && t >= 5.755) {
      // The video supplies the gold reverse. The live PNG becomes its front as it turns.
      const p = Math.min(1,(t-5.755)/.50), e = 1-Math.pow(1-p,1.65);
      const angle = -89.8*(1-e), z = 1.7*(1-e);
      const scale = .80+.20*e+.018*Math.exp(-Math.pow((t-6.30)/.14,2));
      const bob = 1.15*(1-e) - .63*Math.sin((t-6.32)*3.29)*p;
      card.style.transform = 'translate(-50%,'+(-50+bob)+'%) perspective('+s.cardWidth*1.18+'px) rotateY('+angle+'deg) rotateZ('+z+'deg) scale('+scale+')';
      card.hidden = false;
    }
    s.raf = requestAnimationFrame(() => frame(s));
  }

  function start() {
    document.activeElement?.blur?.();
    lock(true);
    if (lessMotion.matches || document.hidden || byId('proofBox')?.hidden) return;
    const s = run = {wide:false, hold:false, failed:false, last:-1};
    try {
      s.wide = prepare();
      backdrop.width = s.wide ? 256 : 144;
      backdrop.height = s.wide ? 144 : 256;
      fit();
      movie.onplaying = () => {
        if (run !== s || s.failed || s.hold) return;
        box.classList.add('sv-film');
        cancelAnimationFrame(s.raf);
        frame(s);
      };
      movie.ontimeupdate = () => {
        if (run !== s || s.failed || s.hold) return;
        watch(s);
        if (!s.finish && movie.currentTime >= 5.20) {
          cancelAnimationFrame(s.raf);
          frame(s);
        }
      };
      movie.onended = movie.onerror = () => fallback(s);
      movie.muted = config.sound === 'off';
      if (movie.currentTime) movie.currentTime = 0;
      play(s);
    } catch { fallback(s); }
  }

  window.addEventListener('resize',fit);
  document.addEventListener('visibilitychange',() => {
    if (document.hidden && run) fallback(run);
  });
  // The campaign itself still handles verification, issue, receipt, expiry and download.
  window.loading = function(on) {
    if (on) return start();
    if (!run || run.failed || result.hidden || byId('save')?.hidden) return close();
    // The original submit handler calls revealCoupon immediately after loading(false).
    const s = run;
    queueMicrotask(() => { if (run === s && !s.finish) close(); });
  };
  window.revealCoupon = function(posterY) {
    const s = run;
    if (!s || s.failed) return reveal(posterY);
    s.finish = () => reveal(posterY);
    try {
      card.width = coupon.width;
      card.height = coupon.height;
      card.getContext('2d').drawImage(coupon,0,0);
      s.deadline = setTimeout(() => fallback(s), 10800);
      if (s.hold) {
        s.hold = false;
        wait.hidden = true;
        play(s);
      }
    } catch { fallback(s); }
  };
})();
