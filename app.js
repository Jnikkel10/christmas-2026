(function () {
  'use strict';
  var experience = document.getElementById('experience');
  var artwork = document.getElementById('artwork');
  var gift = document.getElementById('gift');
  var player = document.getElementById('player');
  var slot = document.getElementById('video-slot');
  var paused = document.getElementById('paused');
  var problem = document.getElementById('problem');
  var loading = document.getElementById('loading');
  var resume = document.getElementById('resume');
  var retry = document.getElementById('retry');
  var active = false, video = null, timer = null;
  var createdAt = 0, startedAt = 0, lastTime = 0, pauseAt = 0;
  var requestedPause = false, lastClosedAt = -Infinity;
  var EXPECTED_DURATION = 20.083; // The exact published MP4 is 20.083 seconds.
  var START_TIMEOUT = 12000, FINISH_GRACE = 2200, POLL = 200;

  function now() { return Date.now(); }

  function focusElement(el) {
    try { el.focus({preventScroll:true}); }
    catch (e) { try { el.focus(); } catch (ignored) {} }
  }

  function clearTimer() {
    if (timer !== null) { clearInterval(timer); timer = null; }
  }

  // A fresh element per viewing prevents stale media events from earlier sessions.
  // Mute, pause, unload and detach the old element, even if the TV's ended event fails.
  function releaseVideo() {
    clearTimer();
    var old = video;
    video = null;
    if (!old) return;
    try { old.loop = false; old.removeAttribute('loop'); } catch (e) {}
    try { old.muted = true; old.volume = 0; } catch (e) {}
    try { old.pause(); } catch (e) {}
    try { old.removeAttribute('src'); old.load(); } catch (e) {}
    try { if (old.parentNode) old.parentNode.removeChild(old); } catch (e) {}
  }

  function presentArtwork(restoreFocus) {
    var wasActive = active || !!video;
    active = false;
    releaseVideo();
    loading.hidden = true; paused.hidden = true; problem.hidden = true;
    player.hidden = true; artwork.hidden = false;
    if (wasActive) lastClosedAt = now();
    if (restoreFocus !== false && !document.hidden && !document.webkitHidden) focusElement(gift);
  }

  function isCurrent(v) { return active && video === v; }

  function showError(v) {
    if (!isCurrent(v)) return;
    releaseVideo();
    loading.hidden = true; paused.hidden = true; problem.hidden = false;
    focusElement(retry);
  }

  function beginClock(v) {
    if (!isCurrent(v) || startedAt) return;
    // Prefer the playback clock; fall back to the approximate elapsed wall time.
    startedAt = now() - Math.max(0, Number(v.currentTime) || 0) * 1000;
    loading.hidden = true;
  }

  function observe(v) {
    if (!isCurrent(v)) return;
    if (document.hidden || document.webkitHidden) { presentArtwork(false); return; }
    // Explicitly guard against a reset/wrap that bypasses 'ended'.
    try { v.loop = false; } catch (e) {}
    var t = Number(v.currentTime) || 0;
    if (v.ended || (lastTime > 1.5 && t < lastTime - 1)) {
      presentArtwork(); return;
    }
    lastTime = Math.max(lastTime, t);
    if (t > .05) beginClock(v);
    if (requestedPause) {
      // No indefinite suspended session that could resume unexpectedly.
      if (now() - pauseAt > 60000) presentArtwork();
      return;
    }
    if (!startedAt) {
      if (now() - createdAt > START_TIMEOUT) showError(v);
      else if (now() - createdAt > 650) loading.hidden = false;
      return;
    }
    // Known clip length + bounded grace: catches broken ended events, native
    // auto-repeat, and media clocks that stall. Polling is independent of media events.
    if (now() - startedAt >= EXPECTED_DURATION * 1000 + FINISH_GRACE) {
      presentArtwork(); return;
    }
  }

  function createVideo() {
    releaseVideo();
    var v = document.createElement('video');
    v.id = 'santa';
    v.setAttribute('aria-label','Santa’s personalized Christmas video');
    v.setAttribute('playsinline','');
    v.setAttribute('webkit-playsinline','');
    v.setAttribute('preload','none');
    v.loop = false; v.controls = false; v.autoplay = false;
    v.muted = false; v.volume = 1;
    // The single static, direct MP4 source is assigned only after a deliberate click.
    video = v; createdAt = now(); startedAt = 0; lastTime = 0;
    pauseAt = 0; requestedPause = false;
    v.addEventListener('ended', function () { if (isCurrent(v)) presentArtwork(); });
    v.addEventListener('timeupdate', function () { observe(v); });
    v.addEventListener('playing', function () {
      if (!isCurrent(v)) return;
      beginClock(v);
      loading.hidden = true; paused.hidden = true; problem.hidden = true;
    });
    v.addEventListener('error', function () { showError(v); });
    v.addEventListener('pause', function () {
      if (!isCurrent(v) || v.ended) return;
      if (requestedPause) { loading.hidden = true; paused.hidden = false; focusElement(resume); }
      // Unexpected pause during a native transition is not automatically restarted.
    });
    v.addEventListener('webkitendfullscreen', function () { if (isCurrent(v)) presentArtwork(); });
    slot.appendChild(v);
    v.src = slot.getAttribute('data-source');
    return v;
  }

  function play(v) {
    if (!isCurrent(v)) return;
    try {
      var p = v.play();
      if (p && typeof p.catch === 'function') p.catch(function () { showError(v); });
    } catch (e) { showError(v); }
  }

  function startFresh() {
    paused.hidden = true; problem.hidden = true; loading.hidden = true;
    var v = createVideo();
    timer = setInterval(function () { observe(v); }, POLL);
    // Keep play() directly inside the click/OK gesture; do not request fullscreen
    // first. This lets Samsung's inline browser use its standard video element.
    play(v);
  }

  function openPresent() {
    if (active || now() - lastClosedAt < 500) return;
    active = true; artwork.hidden = true; player.hidden = false;
    player.setAttribute('tabindex','-1');
    focusElement(player);
    startFresh();
  }

  function pausePlayback() {
    if (!active || !video || requestedPause) return;
    requestedPause = true; pauseAt = now();
    try { video.pause(); } catch (e) {}
    paused.hidden = false; loading.hidden = true; focusElement(resume);
  }

  function resumePlayback() {
    if (!active || !video || !requestedPause) return;
    requestedPause = false;
    if (startedAt) startedAt += now() - pauseAt;
    paused.hidden = true; focusElement(player); play(video);
  }

  function requestFullscreen() {
    // Optional artwork-only fullscreen for desktop users; never part of playback.
    var request = experience.requestFullscreen || experience.webkitRequestFullscreen ||
                  experience.webkitRequestFullScreen || experience.mozRequestFullScreen;
    if (!request) return;
    try { var p = request.call(experience); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }

  gift.addEventListener('click', openPresent);
  resume.addEventListener('click', resumePlayback);
  retry.addEventListener('click', function () { if (active) { focusElement(player); startFresh(); } });
  document.getElementById('returnPaused').addEventListener('click', function () { presentArtwork(); });
  document.getElementById('returnProblem').addEventListener('click', function () { presentArtwork(); });

  function stopForLifecycle() { if (active || video) presentArtwork(false); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) stopForLifecycle(); });
  document.addEventListener('webkitvisibilitychange', function () { if (document.webkitHidden) stopForLifecycle(); });
  document.addEventListener('freeze', stopForLifecycle);
  window.addEventListener('pagehide', stopForLifecycle);
  window.addEventListener('beforeunload', stopForLifecycle);
  window.addEventListener('unload', stopForLifecycle);
  window.addEventListener('blur', stopForLifecycle);
  window.addEventListener('popstate', stopForLifecycle);
  window.addEventListener('pageshow', function (e) { if (e.persisted) presentArtwork(false); });
  window.addEventListener('focus', function () { if (!active) focusElement(gift); });

  document.addEventListener('keydown', function (e) {
    var key = e.key || '', code = e.keyCode || e.which || 0;
    var enter = key === 'Enter' || code === 13;
    var space = key === ' ' || key === 'Spacebar' || code === 32;
    var back = key === 'Escape' || key === 'Backspace' || key === 'BrowserBack' ||
               key === 'GoBack' || code === 27 || code === 10009 || code === 461 || code === 166;
    var stop = key === 'MediaStop' || code === 413;
    var playKey = key === 'MediaPlay' || code === 415;
    var pauseKey = key === 'MediaPause' || code === 19;
    var toggle = key === 'MediaPlayPause' || code === 10252;
    var home = key === 'Home' || code === 10133;
    if (enter || space || key === 'Tab' || /^Arrow/.test(key)) gift.classList.add('remote-focus');
    if (!active) {
      if ((enter || space) && e.target !== gift && !e.repeat) { e.preventDefault(); openPresent(); }
      else if (key.toLowerCase() === 'f') { e.preventDefault(); requestFullscreen(); }
      return;
    }
    if (home) { stopForLifecycle(); return; }
    if (back || stop) { e.preventDefault(); presentArtwork(); return; }
    if (e.repeat) return;
    if (playKey) { e.preventDefault(); resumePlayback(); return; }
    if (pauseKey) { e.preventDefault(); pausePlayback(); return; }
    if (toggle || (space && e.target.tagName !== 'BUTTON')) {
      e.preventDefault(); if (requestedPause) resumePlayback(); else pausePlayback(); return;
    }
    // Ignore stray Enter on the player (some remotes send both a key and a click).
    if (enter && e.target.tagName !== 'BUTTON') e.preventDefault();
  });

  focusElement(gift);
})();
