import { createRouter, createWebHashHistory } from 'vue-router';

// Hash history: GitHub Pages has no server-side routing, and every URL keeps working offline.
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/appraise' },
    { path: '/appraise', name: 'appraise', component: () => import('./views/AppraiseView.vue'), meta: { title: 'Appraise' } },
    { path: '/den', name: 'den', component: () => import('./views/DenView.vue'), meta: { title: 'The Den' } },
    { path: '/team', name: 'team', component: () => import('./views/TeamView.vue'), meta: { title: 'Weekly Team' } },
    { path: '/dex', name: 'dex', component: () => import('./views/DexView.vue'), meta: { title: 'Dex' } },
    { path: '/settings', name: 'settings', component: () => import('./views/SettingsView.vue'), meta: { title: 'Settings' } },
  ],
  scrollBehavior: () => ({ top: 0 }),
});
