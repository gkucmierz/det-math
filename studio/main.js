import { createApp } from 'vue';
import '@gkucmierz/nano-ui/style.css';
import './style.css';
import { tracker } from '@gkucmierz/analytics';
import App from './App.vue';

try {
  if (tracker && tracker.init) {
    tracker.init({
      appId: 'det-math',
      serverUrl: 'https://analytics.7u.pl',
    });
  }
} catch {
  // offline/local safe
}

createApp(App).mount('#app');
