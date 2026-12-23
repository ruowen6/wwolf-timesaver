import { createRouter, createWebHistory } from 'vue-router'
import { useDualGameStore } from '@/stores/dualGame'
import { useDualSaveStore } from '@/stores/dualSave'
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
      path: '/dual/setup',
      name: 'dual-setup',
      component: () => import('@/views/DualSetupView.vue'),
      meta: { kicker: '双身份配置' },
    },
    {
      path: '/dual/identity',
      name: 'dual-identity',
      redirect: '/dual/game',
    },
    {
      path: '/dual/game',
      name: 'dual-game',
      component: () => import('@/views/DualGameView.vue'),
      meta: { kicker: '双身份主持' },
    },
    {
      path: '/dual/summary',
      name: 'dual-summary',
      component: () => import('@/views/DualSummaryView.vue'),
      meta: { kicker: '双身份复盘' },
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
  const dualGame = useDualGameStore()
  // After a reload the match is only in the save, so bring it back before checking the route.
  if (
    (to.name === 'dual-game' || to.name === 'dual-summary') &&
    (!game.created || !dualGame.configConfirmed)
  ) {
    useDualSaveStore().resume()
  }
  if (to.name === 'dual-setup' && (game.mode !== 'dual' || !game.created)) {
    game.setGameMode('dual')
    game.createGame()
  }
  if (String(to.name).startsWith('dual-') && (game.mode !== 'dual' || !game.created)) {
    return { name: 'home' }
  }
  if (to.name === 'dual-game' && !dualGame.configConfirmed) {
    return { name: 'dual-setup' }
  }
  if (to.name === 'dual-summary' && !dualGame.result) {
    return dualGame.configConfirmed ? { name: 'dual-game' } : { name: 'dual-setup' }
  }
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
