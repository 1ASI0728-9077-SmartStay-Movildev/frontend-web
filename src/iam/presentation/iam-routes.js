export default [{
  path: 'login', name: 'login', component: () => import('./views/sign-in.vue'),
  meta: { public: true, title: 'login' },
}, {
  path: 'register', name: 'register', component: () => import('./views/sign-up.vue'),
  meta: { public: true, title: 'register' },
}];
