import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router, type RouteRecordRaw } from 'vue-router'
import { defineComponent, nextTick, type Component } from 'vue'

const Destination = defineComponent({ template: '<div data-testid="destination" />' })

const routes: RouteRecordRaw[] = [
  { path: '/', component: Destination },
  { path: '/setup', component: Destination },
  { path: '/identity', component: Destination },
  { path: '/game', component: Destination },
  { path: '/summary', component: Destination },
  { path: '/dual/setup', component: Destination },
  { path: '/dual/identity', component: Destination },
  { path: '/dual/game', component: Destination },
  { path: '/dual/summary', component: Destination },
]

export interface ViewHarness {
  wrapper: VueWrapper
  pinia: Pinia
  router: Router
}

export const mountView = async (
  component: Component,
  path = '/',
  beforeMount?: () => void,
): Promise<ViewHarness> => {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  await router.isReady()
  beforeMount?.()
  const wrapper = mount(component, {
    attachTo: document.body,
    global: { plugins: [pinia, router], stubs: { transition: false } },
  })
  await nextTick()
  return { wrapper, pinia, router }
}
