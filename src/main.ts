import '@fontsource-variable/nunito';
import './styles/base.css';
import { createPinia } from 'pinia';
import { createApp } from 'vue';
import App from './App.vue';
import { isDesktop } from './platform';
import { router } from './router';
import { useAppData } from './stores/appData';

document.documentElement.classList.toggle('desktop', isDesktop);

const app = createApp(App).use(createPinia()).use(router);
// Load the data file before the first paint, so the saved theme is there from the start.
await useAppData().load();
app.mount('#app');
