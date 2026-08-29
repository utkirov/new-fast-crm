export type ColorTheme = 'system' | 'light' | 'dark'

const NEXT: Record<ColorTheme, ColorTheme> = { system: 'light', light: 'dark', dark: 'system' }
const LABELS: Record<ColorTheme, string> = { system: 'Как в системе', light: 'Светлая', dark: 'Тёмная' }

/**
 * Тема оформления. Цвета для обоих режимов не дублируются — они заданы
 * один раз в токенах через CSS light-dark() (main.css, app/theme.ts), а
 * здесь только переключается свойство color-scheme на <html>.
 *
 * Хранится в localStorage, а не в useState: должна пережить перезагрузку
 * страницы — SPA целиком за логином, но вкладку браузера закрывают и
 * открывают заново весь день.
 *
 * 'system' — значение по умолчанию и то, к чему возвращает третий щелчок:
 * реальный цвет тогда решает браузер по настройке ОС, а не наш код.
 */
export function useColorTheme() {
  const theme = useLocalStorage<ColorTheme>('insaff-theme', 'system')

  watch(theme, (v) => {
    if (v === 'system') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = v
  }, { immediate: true })

  const cycle = () => { theme.value = NEXT[theme.value] }
  const label = computed(() => LABELS[theme.value])

  return { theme, cycle, label }
}
