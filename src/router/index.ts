import { createRouter, createWebHistory } from 'vue-router'
import { useGameStore } from '@/stores/game'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: '/', name: 'home', component: () => import('@/views/HomeView.vue') },
    {
      path: '/setup',
      name: 'setup',
      component: () => import('@/views/SetupView.vue'),
      meta: { kicker: '配置演示板' },
    },
    {
      path: '/identity',
      name: 'identity',
      redirect: '/game',
    },
    {
      path: '/game',
      name: 'game',
      component: () => import('@/views/GameView.vue'),
      meta: { kicker: '演示流程' },
    },
    {
      path: '/summary',
      name: 'summary',
      component: () => import('@/views/SummaryView.vue'),
      meta: { kicker: '演示摘要' },
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/NotFoundView.vue'),
    },
  ],
})

router.beforeEach((to) => {
  const game = useGameStore()
  if (to.name === 'setup' && !game.created) return { name: 'home' }
  if (to.name === 'game' && !game.configConfirmed) {
    return game.created ? { name: 'setup' } : { name: 'home' }
  }
  if (to.name === 'summary' && !game.result) {
    if (game.configConfirmed) return { name: 'game' }
    return game.created ? { name: 'setup' } : { name: 'home' }
  }
})

export default router
