import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from '@/app/App.vue'
import router from '@/router'
import '@/styles/tokens.css'
import '@/styles/base.css'
import '@/styles/dual.css'

createApp(App).use(createPinia()).use(router).mount('#app')
