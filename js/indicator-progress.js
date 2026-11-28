export function createIndicatorProgress(indicators, duration, advance) {
  for (const button of indicators.children) {
    const track = document.createElement('span');
    track.className = 'indicator-track';
    track.setAttribute('aria-hidden', 'true');
    track.append(document.createElement('span'));
    button.append(track);
  }

  let current;
  let progress;

  return (button, running, reducedMotion) => {
    if (button !== current || reducedMotion) {
      current?.removeAttribute('data-progress');
      progress?.cancel();
      progress = undefined;
      current = button;
    }
    if (!running) {
      if (progress?.playState === 'running') progress.pause();
      return;
    }
    if (progress?.playState === 'paused') {
      progress.play();
      return;
    }
    if (progress?.playState === 'running') return;

    current.setAttribute('data-progress', '');
    progress = current.querySelector('.indicator-track > span').animate(
      [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
      { duration, fill: 'both' },
    );
    progress.onfinish = advance;
  };
}
