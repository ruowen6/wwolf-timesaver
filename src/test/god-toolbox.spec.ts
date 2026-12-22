import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import GodToolbox from '@/components/dual/GodToolbox.vue'
import { defaultDualConfig } from '@/mocks/dualBoard'
import { useDualGameStore } from '@/stores/dualGame'

describe('上帝工具箱', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
    const game = useDualGameStore()
    game.configure({
      ...defaultDualConfig,
      cardCounts: { ...defaultDualConfig.cardCounts },
      variants: {
        ...defaultDualConfig.variants,
        rolePriority: [...defaultDualConfig.variants.rolePriority],
      },
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('预设一分钟使用全屏遮罩，并在 30 秒与最后 5 秒触发闪烁', async () => {
    const wrapper = mount(GodToolbox, { attachTo: document.body })
    await wrapper.get('summary').trigger('click')
    await wrapper.get('[data-testid="timer-60"]').trigger('click')

    expect(document.body.querySelector('[data-testid="god-timer-time"]')?.textContent).toBe('01:00')

    vi.advanceTimersByTime(30_016)
    await wrapper.vm.$nextTick()
    expect(document.body.querySelector('[data-testid="god-timer-time"]')?.textContent).toBe('00:30')
    expect(document.body.querySelector('[data-testid="god-timer-overlay"]')?.classList.contains('god-timer-overlay--flash')).toBe(true)

    vi.advanceTimersByTime(25_000)
    await wrapper.vm.$nextTick()
    expect(document.body.querySelector('[data-testid="god-timer-time"]')?.textContent).toBe('00:05')
    expect(document.body.querySelector('[data-testid="god-timer-overlay"]')?.classList.contains('god-timer-overlay--flash')).toBe(true)
    wrapper.unmount()
  })
})
