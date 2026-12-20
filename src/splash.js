// Opening sequence: chains swing in, the bulldog lands like a stamp, the wordmark is
// inked in, then the whole logo flies into its place in the page header.

import { haptic } from './tg.js';
import { settled } from './util.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE_OUT = 'cubic-bezier(.16,1,.3,1)';
const EASE_IN_OUT = 'cubic-bezier(.7,0,.2,1)';

const $ = (s) => document.querySelector(s);

export function runSplash({ onReveal }) {
  const splash = $('.splash');
  const logo = $('.splash-logo');
  const dog = $('.splash-dog');
  const word = $('.splash-word');
  const tr = $('.splash-chain--tr');
  const bl = $('.splash-chain--bl');
  const heroLogo = $('.hero-logo');


  let revealed = false;
  const reveal = () => {
    if (revealed) return;
    revealed = true;
    onReveal();
  };
  const anims = [];
  const play = (el, kf, opts) => {
    const a = el.animate(kf, { fill: 'both', ...opts });
    anims.push(a);
    return a;
  };
  const finish = () => {
    anims.forEach((a) => a.cancel());
    heroLogo.classList.add('is-on');
    splash.remove();
    reveal();
  };

  return new Promise((resolve) => {
    const done = () => {
      finish();
      resolve();
    };
    splash.addEventListener('click', done, { once: true });

    if (reduce) {
      settled(play(splash, [{ opacity: 1 }, { opacity: 0 }], { duration: 250, delay: 350 }), 700).then(done);
      return;
    }

    // 1 — chains
    play(tr, [{ transform: 'translate(38%,-38%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700, easing: EASE_OUT });
    play(bl, [{ transform: 'translate(-38%,38%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700, delay: 60, easing: EASE_OUT });

    // 2 — the stamp
    play(dog, [
      { transform: 'scale(1.9) rotate(-7deg)', opacity: 0, filter: 'blur(10px)' },
      { transform: 'scale(.93) rotate(0)', opacity: 1, filter: 'blur(0)', offset: 0.72 },
      { transform: 'scale(1)', opacity: 1, filter: 'blur(0)' },
    ], { duration: 560, delay: 180, easing: 'cubic-bezier(.5,0,.75,0)' });
    setTimeout(() => {
      if (revealed) return;
      haptic.heavy();
      play(logo, [
        { transform: 'translate(0,0)' }, { transform: 'translate(-4px,3px)' }, { transform: 'translate(3px,-2px)' },
        { transform: 'translate(-2px,1px)' }, { transform: 'translate(0,0)' },
      ], { duration: 220, easing: 'linear' });
    }, 180 + 560 * 0.72);

    // 3 — wordmark inked in, left to right
    play(word, [
      { clipPath: 'inset(0 100% 0 0)', transform: 'translateY(6px)' },
      { clipPath: 'inset(0 0% 0 0)', transform: 'none' },
    ], { duration: 460, delay: 720, easing: EASE_OUT });

    // 4 — fly into the header
    setTimeout(() => {
      if (revealed) return;
      const from = logo.getBoundingClientRect();
      const to = heroLogo.getBoundingClientRect();
      const s = to.width / from.width;
      const dx = to.left - from.left;
      const dy = to.top - from.top;
      play(logo, [
        { transform: 'translate(0,0) scale(1)' },
        { transform: `translate(${dx}px,${dy}px) scale(${s})` },
      ], { duration: 640, easing: EASE_IN_OUT, composite: 'replace' });
      play(tr, [{ transform: 'none', opacity: 1 }, { transform: 'translate(30%,-30%)', opacity: 0 }], { duration: 520, easing: EASE_IN_OUT });
      play(bl, [{ transform: 'none', opacity: 1 }, { transform: 'translate(-30%,30%)', opacity: 0 }], { duration: 520, easing: EASE_IN_OUT });
      play(splash, [{ backgroundColor: 'rgba(242,241,239,1)' }, { backgroundColor: 'rgba(242,241,239,0)' }], { duration: 420, delay: 160, easing: 'ease-out' });
      setTimeout(reveal, 260);
      setTimeout(() => {
        haptic.tap();
        done();
      }, 660);
    }, 1450);
  });
}
