// Thin wrapper over Telegram.WebApp so the rest of the app never null-checks it.

export const tg = window.Telegram?.WebApp ?? null;
export const inTelegram = Boolean(tg?.initData);
const at = (v) => Boolean(tg?.isVersionAtLeast?.(v));

export const PAPER = '#F2F1EF';

export function setupTelegram() {
  if (!tg) return;
  tg.ready();
  tg.expand();
  if (at('6.1')) {
    tg.setHeaderColor(PAPER);
    tg.setBackgroundColor(PAPER);
  }
  if (at('7.10')) tg.setBottomBarColor(PAPER);
  // scrolling the catalog shouldn't minimise the app
  if (at('7.7')) tg.disableVerticalSwipes();
}

const hf = () => (inTelegram && at('6.1') ? tg.HapticFeedback : null);
export const haptic = {
  tap: () => hf()?.impactOccurred('light'),
  medium: () => hf()?.impactOccurred('medium'),
  heavy: () => hf()?.impactOccurred('heavy'),
  rigid: () => hf()?.impactOccurred('rigid'),
  select: () => hf()?.selectionChanged(),
  ok: () => hf()?.notificationOccurred('success'),
  warn: () => hf()?.notificationOccurred('warning'),
};

// One Telegram Back button for stacked screens (product → photo viewer, admin → product):
// Back always closes only the top-most one.
const backStack = [];
let backBound = false;
const onTgBack = () => backStack[backStack.length - 1]?.();
export const backButton = {
  show(cb) {
    if (!inTelegram || !at('6.1')) return;
    if (!backBound) {
      tg.BackButton.onClick(onTgBack);
      backBound = true;
    }
    backStack.push(cb);
    tg.BackButton.show();
  },
  hide(cb) {
    if (!inTelegram || !at('6.1')) return;
    const i = backStack.lastIndexOf(cb);
    if (i >= 0) backStack.splice(i, 1);
    if (!backStack.length) tg.BackButton.hide();
  },
};

export function openTelegramLink(url) {
  if (inTelegram) tg.openTelegramLink(url);
  else window.open(url, '_blank', 'noopener');
}

export function confirm(text) {
  return new Promise((resolve) => {
    if (inTelegram && at('6.2')) tg.showConfirm(text, (ok) => resolve(Boolean(ok)));
    else resolve(window.confirm(text));
  });
}

export const startParam = () => tg?.initDataUnsafe?.start_param ?? new URLSearchParams(location.search).get('p');
