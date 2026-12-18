window.haptics = (() => {
  const vibrations = { hint: 8, tick: 12, align: 22, edge: 36 };

  const spacing = { hint: 70, tick: 70, align: 45, edge: 0 };
  let playedAt = -Infinity;

  const play = (effect, intensity = 1) => {
    const now = performance.now();
    if (!navigator.userActivation?.hasBeenActive || now - playedAt < spacing[effect]) return;
    playedAt = now;
    if (navigator.playHaptics) navigator.playHaptics(effect, intensity);
    else navigator.vibrate?.(Math.round(vibrations[effect] * intensity));
  };

  document.addEventListener('click', (event) => {
    if (event.target.closest?.('button, summary')) play('tick', 0.8);
  });
  document.addEventListener('change', (event) => {
    if (event.target.matches('select, input[type="checkbox"]')) play('tick');
  }, true);

  return { play };
})();
