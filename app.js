(function () {
  'use strict';

  var experience = document.getElementById('experience');
  var artwork = document.getElementById('artwork');
  var gift = document.getElementById('gift');
  var player = document.getElementById('player');
  var video = document.getElementById('santa');
  var paused = document.getElementById('paused');
  var problem = document.getElementById('problem');
  var loading = document.getElementById('loading');
  var resume = document.getElementById('resume');
  var retry = document.getElementById('retry');
  var returnPaused = document.getElementById('returnPaused');
  var returnProblem = document.getElementById('returnProblem');
  var active = false;
  var keyboardUsed = false;
  var startGeneration = 0;
  var loadingTimer = null;

  function focusElement(element) {
    try { element.focus({ preventScroll: true }); }
    catch (e) { try { element.focus(); } catch (ignored) {} }
  }

  function requestFullScreen() {
    if (document.fullscreenElement || document.webkitFullscreenElement) return;
    var request = experience.requestFullscreen || experience.webkitRequestFullscreen ||
                  experience.webkitRequestFullScreen || experience.mozRequestFullScreen;
    if (!request) return; // The player still fills the available browser viewport.
    try {
      var result = request.call(experience);
      if (result && typeof result.catch === 'function') result.catch(function () {});
    } catch (ignored) {}
  }

  function hideLoading() {
    clearTimeout(loadingTimer);
    loadingTimer = null;
    loading.hidden = true;
  }

  function showLoadingAfterDelay() {
    hideLoading();
    loadingTimer = setTimeout(function () {
      if (active && problem.hidden && paused.hidden && video.readyState < 3) loading.hidden = false;
    }, 600);
  }

  function showError() {
    if (!active) return;
    hideLoading();
    paused.hidden = true;
    problem.hidden = false;
    focusElement(retry);
  }

  function startVideo(reset) {
    if (!active) return;
    var attempt = ++startGeneration;
    paused.hidden = true;
    problem.hidden = true;
    if (reset) {
      if (video.error) video.load();
      try { video.currentTime = 0; } catch (e) {}
    }
    video.muted = false;
    showLoadingAfterDelay();
    try {
      var playback = video.play();
      if (playback && typeof playback.catch === 'function') {
        playback.catch(function () {
          if (active && attempt === startGeneration) showError();
        });
      }
    } catch (error) {
      if (attempt === startGeneration) showError();
    }
  }

  function openPresent() {
    if (active) return;
    active = true;
    artwork.hidden = true;
    player.hidden = false;
    requestFullScreen();
    // Start inside the same user gesture, including remote Enter/OK, for audio playback policies.
    startVideo(true);
    player.setAttribute('tabindex', '-1');
    focusElement(player);
  }

  function returnToArtwork() {
    if (!active) return;
    active = false;
    ++startGeneration;
    hideLoading();
    video.pause();
    try { video.currentTime = 0; } catch (e) {}
    paused.hidden = true;
    problem.hidden = true;
    player.hidden = true;
    artwork.hidden = false;
    // Remain fullscreen if the browser granted it, so the artwork reappears seamlessly.
    focusElement(gift);
  }

  function togglePlayback() {
    if (!active || !problem.hidden) return;
    if (video.paused) startVideo(false);
    else video.pause();
  }

  gift.addEventListener('click', openPresent);
  video.addEventListener('click', togglePlayback);
  resume.addEventListener('click', function () { startVideo(false); focusElement(player); });
  retry.addEventListener('click', function () { startVideo(true); focusElement(player); });
  returnPaused.addEventListener('click', returnToArtwork);
  returnProblem.addEventListener('click', returnToArtwork);
  video.addEventListener('ended', returnToArtwork);
  video.addEventListener('playing', function () {
    if (!active) return;
    hideLoading(); paused.hidden = true; problem.hidden = true;
  });
  video.addEventListener('waiting', function () { if (active) showLoadingAfterDelay(); });
  video.addEventListener('error', showError);
  video.addEventListener('pause', function () {
    if (!active || video.ended || !problem.hidden) return;
    hideLoading();
    paused.hidden = false;
    focusElement(resume);
  });

  // Native button handles pointer, Enter, and select/OK. Also handle common remote/keyboard keys.
  document.addEventListener('keydown', function (event) {
    var key = event.key || '';
    var code = event.keyCode || event.which || 0;
    var enter = key === 'Enter' || code === 13;
    var space = key === ' ' || key === 'Spacebar' || code === 32;
    var back = key === 'Escape' || key === 'Backspace' || key === 'BrowserBack' ||
               key === 'GoBack' || code === 27 || code === 10009 || code === 461;
    var mediaToggle = key === 'MediaPlayPause' || code === 10252;
    var mediaPlay = key === 'MediaPlay' || code === 415;
    var mediaPause = key === 'MediaPause' || code === 19;
    var mediaStop = key === 'MediaStop' || code === 413;

    if (!keyboardUsed && (enter || space || key === 'Tab' || /^Arrow/.test(key))) {
      keyboardUsed = true;
      gift.classList.add('remote-focus');
    }
    if (!active) {
      if ((enter || space) && event.target !== gift && !event.repeat) {
        event.preventDefault(); openPresent();
      } else if (key.toLowerCase() === 'f') {
        event.preventDefault(); requestFullScreen();
      }
      return;
    }
    if (back || mediaStop) { event.preventDefault(); returnToArtwork(); return; }
    if (event.repeat) return;
    if (mediaPlay) { event.preventDefault(); if (video.paused && problem.hidden) startVideo(false); return; }
    if (mediaPause) { event.preventDefault(); if (!video.paused) video.pause(); return; }
    if (mediaToggle || ((enter || space) && event.target.tagName !== 'BUTTON')) {
      event.preventDefault(); togglePlayback();
    }
  });

  // Focusing the single real button lets a remote immediately activate the gift.
  focusElement(gift);
})();
