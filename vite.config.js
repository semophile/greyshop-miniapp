import { defineConfig } from 'vite';

// Telegram runs Mini Apps in the phone's WebView, which can be old (iOS 14, old Android).
export default defineConfig({
  build: {
    target: ['es2019', 'chrome80', 'safari13'],
    cssTarget: ['chrome80', 'safari13'],
  },
});
