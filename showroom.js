/* SIVMOR GADGETS | Showroom HD
   The film and the server request run independently. The film never waits for the server.
   Only the campaign page can provide an issued coupon. No customer data is sent here. */
(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const screen = get('busy'), film = get('svFilm'), card = get('svCard');
  const face = get('svFront'), rotor = get('svRotor');
  const opts = document.currentScript.dataset;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const FACE_TIME = 348 / 60; // frame 347 is the last edge of the 3D foil
  let cache = null, active = null;
  const present = s => active === s && !s.failed;
  const wideScreen = () => innerWidth > innerHeight;

  // Both tiers are 1080p. Prefer 60 fps when the browser reports smooth,
  // efficient decoding. Use the lighter encode otherwise, including data saver.
  async function selectFilm(wide) {
    const high = wide ? opts.desktop : opts.mobile;
    const light = (wide ? opts.desktopLight : opts.mobileLight) || high;
    const net = navigator.connection;
    if (net?.saveData || ['slow-2g','2g','3g'].includes(net?.effectiveType) ||
        navigator.hardwareConcurrency <= 4 || !navigator.mediaCapabilities?.decodingInfo) return light;
    let timer;
    try {
      const support = await Promise.race([
        navigator.mediaCapabilities.decodingInfo({
          type:'file',video:{contentType:'video/mp4; codecs="avc1.64002A"',
            width:wide?1920:1080, height:wide?1080:1920, bitrate:12400000, framerate:60}
        }),
        new Promise(resolve => {timer=setTimeout(()=>resolve(null),280)})
      ]);
      return support?.supported && support.smooth && support.powerEfficient ? high : light;
    } catch {return light}
    finally {clearTimeout(timer)}
  }

  // Download a single orientation while the form is being filled. Playback from
  // the complete local blob avoids range-request stalls on mobile connections.
  function prepare(wide) {
    if (cache && cache.wide === wide) return cache;
    if (cache) {
      cache.abort?.abort();
      if (cache.url?.startsWith('blob:')) URL.revokeObjectURL(cache.url);
    }
    const slot = cache = {wide};
    const install = url => {
      if (slot !== cache) return false;
      slot.url = url;
      film.src = url;
      film.load();
      return true;
    };
    if (location.protocol === 'file:' || !URL.createObjectURL) {
      slot.ready = selectFilm(wide).then(install);
    } else {
      slot.abort = new AbortController();
      slot.ready = selectFilm(wide).then(path => {
          if(slot !== cache) throw Error('Orientation changed');
          return fetch(path,{signal:slot.abort.signal,credentials:'same-origin'});
        })
        .then(async response => {
          if (!response.ok) throw Error('Movie unavailable');
          const data = await response.blob();
          if (slot !== cache || !data.size) return false;
          return install(URL.createObjectURL(data.type === 'video/mp4' ? data :
            data.slice(0,data.size,'video/mp4')));
        }).catch(() => {
          if (slot === cache) cache = null;
          return false;
        });
    }
    return slot;
  }
  function preload() {
    if (active || cache || document.hidden || reduce.matches || navigator.connection?.saveData) return;
    try {prepare(wideScreen())} catch {cache=null}
  }
  get('poster').addEventListener('pointerdown',preload,{once:true,passive:true});
  get('claim').addEventListener('focusin',preload,{once:true});
  get('claim').addEventListener('input',preload,{once:true});

  // Keep the shop's sign inside the viewport, including on tablets and ultrawide monitors.
  function fit() {
    const s = active;
    if (!s) return;
    const w = screen.clientWidth || innerWidth, h = screen.clientHeight || innerHeight;
    const ratio = s.wide ? 16/9 : 9/16;
    const width = Math.min(Math.max(w,h*ratio),w*(s.wide?1.20:1.045),h*ratio*(s.wide?1.045:1.10));
    const height = width/ratio;
    film.style.width = width+'px';
    film.style.height = height+'px';
    let edge = 'none';
    if (width < w-1 || height < h-1) {
      const vertical = width >= w-1;
      const pad = Math.max(0,(vertical ? h-height : w-width)/2);
      const fade = pad + Math.min(46, (vertical ? height : width)*.043);
      edge = 'linear-gradient('+(vertical?'180':'90')+'deg,#061739 '+pad+
        'px,transparent '+fade+'px,transparent calc(100% - '+fade+'px),#061739 calc(100% - '+pad+'px))';
    }
    screen.style.setProperty('--edge',edge);
    const size = Math.min(w*.926, h*.96, Math.max(Math.min(w,h)*.69,width*(s.wide ? .47 : .91)));
    card.style.width = size+'px';
    card.style.setProperty('--lens',size*1.19+'px');
  }

  function cancelCue(s) {
    if (s.vfc != null) film.cancelVideoFrameCallback?.(s.vfc);
    if (s.raf != null) cancelAnimationFrame(s.raf);
    s.raf = s.vfc = null;
  }
  function detach(s) {
    cancelCue(s);
    clearTimeout(s.watch);
    clearTimeout(s.safety);
    clearTimeout(s.turn);
    clearTimeout(s.exit);
    film.onplaying = film.onerror = film.onended = film.ontimeupdate = null;
  }
  function resolve(s) {
    const done = s.done;
    s.done = null;
    done?.();
  }
  function stop() {
    const s = active;
    active = null;
    if (s) {
      detach(s);
      resolve(s);
    }
    // Teardown only. There is no pause, rewind or seek while waiting for a coupon.
    if (!film.ended && !film.paused) film.pause();
    card.hidden = true;
    card.classList.remove('sv-sealed','sv-turn');
    screen.classList.remove('sv-live','sv-extra');
    face.width = face.height = 1;
  }
  function fallback(s) {
    if (!present(s)) return;
    s.failed = true;
    detach(s);
    card.hidden = true;
    screen.classList.remove('sv-live','sv-extra');
    if (!film.ended && !film.paused) film.pause();
    if (film.error) {
      if (cache?.url?.startsWith('blob:')) URL.revokeObjectURL(cache.url);
      cache = null;
    }
    resolve(s);
  }
  function monitor(s,ms=2800) {
    clearTimeout(s.watch);
    s.watch = setTimeout(() => fallback(s), ms);
  }
  function complete(s) {
    if (!present(s) || !s.ended || !s.done || !s.frontAt) return;
    const remaining = Math.max(0,s.frontAt - performance.now());
    if (remaining < 15) resolve(s);
    else s.exit = setTimeout(() => resolve(s),remaining);
  }
  // If the server takes longer than the 3D turn, show an animated gold face.
  // Its floating motion and light sweep continue even after the film finishes.
  function turn(s) {
    const wait = Math.max(0,s.arrived + 535 - performance.now());
    s.turn = setTimeout(() => {
      if (!present(s) || !s.done) return;
      const elapsed = Math.max(0,performance.now()-s.arrived-500);
      rotor.style.setProperty('--angle',(6*Math.sin(elapsed*2*Math.PI/2520))+'deg');
      card.classList.add('sv-turn');
      s.frontAt = performance.now()+1300;
      complete(s);
    },wait);
  }
  function land(s,mediaTime) {
    if (!present(s) || s.arrived != null || mediaTime + .0001 < FACE_TIME) return;
    cancelCue(s);
    s.arrived = performance.now();
    if (s.done) s.frontAt = s.arrived+880;
    else card.classList.add('sv-sealed');
    card.hidden = false;
  }
  function cue(s) {
    if (!present(s) || s.arrived != null || s.ended) return;
    if (film.requestVideoFrameCallback) {
      s.vfc = film.requestVideoFrameCallback((now,meta) => {
        s.vfc = null;
        if (!present(s)) return;
        land(s,meta.mediaTime);
        cue(s);
      });
    } else {
      s.raf = requestAnimationFrame(() => {
        s.raf = null;
        if (!present(s)) return;
        land(s,film.currentTime);
        cue(s);
      });
    }
  }
  function ended(s) {
    if (!present(s) || s.ended) return;
    s.ended = true;
    clearTimeout(s.watch);
    land(s,film.currentTime);
    if (s.arrived == null) return fallback(s);
    if (!s.frontAt) screen.classList.add('sv-extra');
    complete(s);
  }
  async function play(s) {
    if (!present(s)) return;
    monitor(s);
    film.onplaying = () => {
      if (!present(s) || s.started) return;
      s.started = true;
      screen.classList.add('sv-live');
    };
    film.onerror = () => fallback(s);
    film.onended = () => ended(s);
    film.ontimeupdate = () => {
      if (!present(s) || s.ended) return;
      if (film.currentTime > s.lastTime) {
        s.lastTime = film.currentTime;
        monitor(s);
      }
      if (!s.armed && film.currentTime >= FACE_TIME-.92) {
        s.armed = true;
        cue(s);
      }
      if (film.currentTime >= FACE_TIME+.09) land(s,film.currentTime);
    };
    try {
      if (film.error) return fallback(s);
      if (film.currentTime > 0) film.currentTime = 0;
      film.muted = opts.sound === 'off';
      await film.play();
    } catch {
      if (!present(s) || s.ended) return;
      film.muted = true;
      try {await film.play()} catch {fallback(s)}
    }
  }

  function start() {
    if (active || reduce.matches || document.hidden) return;
    const s = active = {wide:wideScreen(),lastTime:-1};
    try {
      fit();
      const slot = prepare(s.wide);
      if (slot.url) play(s);
      else {
        monitor(s,3200);
        slot.ready.then(ok => {
          if (!present(s)) return;
          if (ok) play(s);
          else fallback(s);
        });
      }
    } catch {fallback(s)}
  }
  function reveal(coupon) {
    const s = active;
    if (!s || s.failed || document.hidden) return Promise.resolve();
    return new Promise(done => {
      s.done = done;
      // A decoder failure must not prevent the registered coupon from opening.
      s.safety = setTimeout(() => fallback(s),11900);
      try {
        face.width = coupon.width;
        face.height = coupon.height;
        face.getContext('2d').drawImage(coupon,0,0);
        if (s.arrived != null) turn(s);
      } catch {fallback(s)}
    });
  }
  window.addEventListener('resize',fit);
  document.addEventListener('visibilitychange',() => {
    if (active && document.hidden) fallback(active);
  });
  reduce.addEventListener?.('change',() => {
    if (active && reduce.matches) fallback(active);
  });
  window.SivmorShowroom = Object.freeze({start,reveal,stop});
})();
