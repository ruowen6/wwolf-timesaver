<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/common/AppButton.vue'
import { useGameStore } from '@/stores/game'

const game = useGameStore()
const router = useRouter()
const recoveryPath = computed(() => {
  if (game.result) return '/summary'
  if (game.identityConfirmed) return '/game'
  if (game.configConfirmed) return '/identity'
  if (game.created) return '/setup'
  return '/'
})
</script>

<template>
  <section class="not-found-page">
    <div class="lost-lamp" aria-hidden="true"><span /></div>
    <span class="section-kicker">走进了没点灯的小路</span>
    <h1>这个页面不存在</h1>
    <p>别担心，当前原型状态还在。回到最近可以继续的位置吧。</p>
    <AppButton @click="router.replace(recoveryPath)">回到安全入口</AppButton>
  </section>
</template>
