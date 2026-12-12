import { create } from 'zustand'
import { yakitTheme } from '@/hook/useTheme/themeBridge'

export type Theme = 'light' | 'dark'
export type ThemeMode = Theme | 'system'

// mini-yakit: the app is light-only. Kept for aux-window compatibility.
export function resolveTheme(_theme: ThemeMode): Theme {
  return 'light'
}

// mini-yakit: the app is light-only. The dark theme code paths are removed.
function applyLightTheme() {
  document.documentElement.setAttribute('data-theme', 'light')
  localStorage.setItem('theme', 'light')
}

const useThemeStore = create<{
  theme: ThemeMode
  setTheme: (theme: ThemeMode) => void
  syncTheme: (theme: ThemeMode) => void
  previewTheme: (theme: ThemeMode) => void
}>((set) => {
  applyLightTheme()

  return {
    theme: 'light',
    syncTheme: () => {
      applyLightTheme()
      set({ theme: 'light' })
    },
    previewTheme: () => {
      applyLightTheme()
      set({ theme: 'light' })
    },
    setTheme: () => {
      applyLightTheme()
      set({ theme: 'light' })
      yakitTheme.setTheme('light')
    },
  }
})

function useThemeHook() {
  return {
    theme: 'light' as Theme,
    themeMode: 'light' as ThemeMode,
    setTheme: useThemeStore((s) => s.setTheme),
    syncTheme: useThemeStore((s) => s.syncTheme),
    previewTheme: useThemeStore((s) => s.previewTheme),
  }
}

/** theme：当前实际亮/暗；themeMode：用户选的 system/light/dark */
export const useTheme = Object.assign(useThemeHook, {
  getState: useThemeStore.getState,
  setState: useThemeStore.setState,
  subscribe: useThemeStore.subscribe,
})
