import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from '@/app/App.vue'
import router from '@/router'
import { startDualAutosave } from '@/stores/dualSave'
import '@/styles/tokens.css'
import '@/styles/base.css'
import '@/styles/dual.css'

const app = createApp(App).use(createPinia())
startDualAutosave()
app.use(router).mount('#app')
