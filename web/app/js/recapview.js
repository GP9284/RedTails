// The recap screen: plays the animation, records it as a video as it goes, then shares or saves it.
import { fleetGroups } from './checklist.js';
import { recap, yearsIn } from './recap.js';
import { createFilm } from './recapfilm.js';
import { h } from './ui.js';

// MP4 first, as that's what social apps take.
const TYPES = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];

export const videoType = (recorder) => (recorder ? TYPES.find((type) => recorder.isTypeSupported(type)) ?? null : null);

export function createRecapView({ journal, flown, nameOf }) {
  const $ = (id) => document.getElementById(id);
  const dialog = $('recap'), canvas = $('recap-film'), years = $('recap-year');
  let run = 0; // moves on to stop whatever is playing
  let recorder = null;
  let video = null; // the finished file
  let playing = false;
  let icon = null;

  const say = (text) => { $('recap-status').textContent = text; };

  function stop() {
    run += 1;
    playing = false;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    recorder = null;
  }

  function clear() {
    if ($('recap-save').href) URL.revokeObjectURL($('recap-save').href);
    $('recap-save').removeAttribute('href');
    video = null;
    for (const id of ['recap-share', 'recap-save', 'recap-again']) $(id).hidden = true;
  }

  /** The font and icon have to be there before they can be drawn. */
  async function ready() {
    await Promise.allSettled([600, 700, 800, 900].map((weight) => document.fonts.load(`${weight} 80px Montserrat`)));
    if (icon) return;
    const image = new Image();
    image.src = 'icons/icon-512.png';
    try {
      await image.decode();
      icon = image;
    } catch {
      // The last scene does without it.
    }
  }

  function finished(file) {
    video = file;
    const save = $('recap-save');
    save.href = URL.createObjectURL(file);
    save.download = file.name;
    save.hidden = false;
    const canShare = Boolean(navigator.canShare?.({ files: [file] }));
    $('recap-share').hidden = !canShare;
    say('Your video is ready. It has no sound, so add music when you post it.');
  }

  async function play() {
    stop();
    clear();
    const mine = run;
    say('Getting ready…');
    await ready();
    if (mine !== run) return;

    const fleet = fleetGroups([]).flatMap((group) => group.planes.map((plane) => plane.registration));
    const film = createFilm(recap(journal.all(), { year: years.value, ticked: flown.all() }), { nameOf, fleet, icon });
    const ctx = canvas.getContext('2d');
    film.draw(ctx, 0);

    const type = videoType(globalThis.MediaRecorder);
    const chunks = [];
    if (type && canvas.captureStream) {
      try {
        const made = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 8_000_000 });
        made.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
        made.onstop = () => {
          if (mine !== run) return; // stopped part way, so it's thrown away
          const plain = type.split(';')[0];
          if (!chunks.length) return say('The video couldn’t be made. Screen record the animation instead.');
          finished(new File(chunks, `RedTails ${years.value || 'flights'}.${plain.endsWith('mp4') ? 'mp4' : 'webm'}`, { type: plain }));
        };
        made.onerror = () => say('The video couldn’t be made. Screen record the animation instead.');
        made.start(1000);
        recorder = made;
      } catch {
        recorder = null;
      }
    }
    say(recorder ? 'Making your video. Keep this screen open.' : 'This browser can’t save video. Screen record the animation instead.');

    playing = true;
    const start = performance.now();
    requestAnimationFrame(function step(now) {
      if (mine !== run) return;
      const time = Math.max(0, (now - start) / 1000);
      film.draw(ctx, Math.min(time, film.duration));
      if (time < film.duration) return requestAnimationFrame(step);
      playing = false;
      $('recap-again').hidden = false;
      if (recorder) recorder.stop();
    });
  }

  years.addEventListener('change', play);
  $('recap-again').addEventListener('click', play);
  $('recap-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    stop();
    clear();
  });
  // A hidden page stops drawing, which would leave a frozen video.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || !playing) return;
    stop();
    say('Stopped because you left the app. Tap Play again.');
    $('recap-again').hidden = false;
  });
  $('recap-share').addEventListener('click', async () => {
    try {
      await navigator.share({ files: [video] });
    } catch (error) {
      if (error.name !== 'AbortError') say('It couldn’t be shared. Use Save video instead.');
    }
  });

  return {
    /** Starts on this year if there's anything in it, and otherwise on everything. */
    open() {
      const found = yearsIn(journal.all());
      years.replaceChildren(h('option', { value: '' }, 'All time'), ...found.map((year) => h('option', { value: year }, year)));
      const now = String(new Date().getFullYear());
      years.value = found.includes(now) ? now : '';
      dialog.showModal();
      play();
    },
  };
}
