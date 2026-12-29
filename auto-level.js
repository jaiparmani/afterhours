// Keep audio on the normal media element for background and remote playback.
// Music DNA measures the first channel for up to two minutes per local recording.
window.afterhoursAutoLevel = ({ audio, current, feature, apply, toast }) => {
  const key = 'afterhours:auto-level-v1';
  const targetDb = -18;
  const settings = document.getElementById('settings');
  const panel = document.createElement('section');
  panel.id = 'autoLevelPanel';
  panel.innerHTML = `<label style="display:flex;align-items:center;gap:10px;min-height:44px">
    <input id="autoLevel" type="checkbox" aria-describedby="autoLevelStatus"> Auto level
    </label><p id="autoLevelStatus" role="status" style="margin:0 0 8px"></p>
    <details><summary>How volume matching works</summary>
    <p>Reduces louder tracks by up to 12 dB. Quiet tracks stay at your chosen volume. Music DNA estimates average level from up to two minutes of the first channel of local files and demos. New tracks may take a moment to analyze. Unmeasured streams keep their original volume.</p>
    <p>Target −18 dBFS RMS. This estimate can differ from perceived loudness. Some mobile browsers reserve volume control for the device.</p></details><hr>`;
  const toggle = panel.querySelector('input');
  const status = panel.querySelector('[role=status]');
  const mount = () => settings?.querySelector('h2')?.after(panel);
  if (document.readyState === 'complete') mount();
  else document.addEventListener('DOMContentLoaded', mount, { once: true });

  let supported = false;
  try {
    const probe = document.createElement('audio');
    probe.volume = 0.5;
    supported = Math.abs(probe.volume - 0.5) < 0.005;
  } catch {}
  let enabled = true;
  try { enabled = localStorage.getItem(key) !== 'off'; } catch {}
  toggle.disabled = !supported;
  toggle.checked = supported && enabled;

  function measurement(t) {
    if (!(t?.demo || t?.blob)) return null;
    const f = feature(t);
    if (!f || f.estimated) return null;
    if (Number.isFinite(f.rmsDb)) return f.rmsDb;
    // Earlier reports stored RMS scaled to 0…1, clipped above 0.28.
    return Number.isFinite(f.energy) && f.energy > 0
      ? 20 * Math.log10(Math.min(f.energy, 1) * 0.28) : null;
  }

  let gain = 1, timeout, lastMeasurement;
  function update(immediate = false) {
    const t = current(), level = measurement(t);
    lastMeasurement = level;
    const cut = supported && enabled && level !== null
      ? Math.min(12, Math.max(0, level - targetDb)) : 0;
    status.textContent = !supported ? 'Unavailable here. Use the device volume buttons.'
      : !enabled ? 'Off · original track levels'
      : !t ? 'Ready for playback'
      : level === null ? 'No level measured yet · original volume'
      : cut > 0 ? 'This track · −' + cut.toFixed(1) + ' dB'
      : 'This track · no reduction needed';
    clearTimeout(timeout);
    const target = 10 ** (-cut / 20), from = gain;
    const start = performance.now();
    function ramp() {
      const f = immediate || from === target || audio.paused ? 1
        : Math.min(1, (performance.now() - start) / 500);
      gain = f === 1 ? target : from + (target - from) * f * f * (3 - 2*f);
      apply(gain);
      if (f < 1) timeout = setTimeout(ramp, 24);
    }
    ramp();
  }
  toggle.onchange = () => {
    enabled = toggle.checked;
    try { localStorage.setItem(key, enabled ? 'on' : 'off'); }
    catch { toast('Volume preference applies to this visit only'); }
    update();
  };
  function refresh() {
    if (measurement(current()) !== lastMeasurement) update();
  }
  audio.addEventListener('timeupdate', refresh);
  audio.addEventListener('playing', refresh);
  settings?.addEventListener('toggle', refresh);
  update(true);
  return { change: () => update(true) };
};
