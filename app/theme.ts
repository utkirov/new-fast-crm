import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

/**
 * Тёмная и светлая палитра — одной парой на каждый токен, через CSS
 * `light-dark()`. Это тот же приём, которым уже пользуется сама Aura для
 * своих непеределанных токенов (первый же осмотренный, `button.secondary`,
 * устроен как `light-dark({surface.100}, {surface.800})`), — не изобретаем
 * параллельный механизм, а продолжаем тот же.
 *
 * `light-dark()` смотрит на CSS-свойство `color-scheme`, а не сам решает
 * тёмный сейчас режим или нет: `color-scheme: light dark` на `:root` —
 * значит «как в системе», `color-scheme: dark` — принудительно тёмный.
 * Обе строки объявлены в main.css вместе с переключателем.
 */
const ld = (light: string, dark: string) => `light-dark(${light}, ${dark})`

export default definePreset(Aura, {
  semantic: {
    primary: {
      50: '#e6ede8', 100: '#c7d7cc', 200: '#a2bcaa', 300: '#7ca187',
      400: '#628d6d', 500: '#4a6b57', 600: '#3f5a49', 700: '#33493c',
      800: '#28392e', 900: '#1d2a22', 950: '#131c17',
    },
    colorScheme: {
      light: {
        primary: {
          color: ld('{primary.500}', '#7fa88f'),
          // Хвойный в тёмном режиме взят светлее — тёмный текст на нём
          // читается, белый линяет (белым по #7fa88f — 2.66:1).
          contrastColor: ld('#ffffff', '#221f1b'),
          hoverColor: ld('{primary.600}', '#729c81'),
          activeColor: ld('{primary.700}', '#658f73'),
        },
        // Фокус повторяет наше кольцо: 3px подложки акцента.
        focusRing: { width: '3px', style: 'solid', color: ld('#e6ede8', '#1e2b23'), offset: '0' },
        formField: {
          borderRadius: '11px',
          paddingX: '0.75rem',
          paddingY: '0.5625rem',
          background: ld('#fffdfa', '#211d18'),
          borderColor: ld('#e4ded4', '#443a2e'),
          hoverBorderColor: ld('#d3c9ba', '#544736'),
          focusBorderColor: ld('#4a6b57', '#7fa88f'),
          color: ld('#221f1b', '#f1ece3'),
          placeholderColor: ld('#746e64', '#9c9080'),
          disabledBackground: ld('#f7f4ee', '#2a251e'),
          disabledColor: ld('#746e64', '#9c9080'),
        },
        content: { background: ld('#fffdfa', '#211d18'), borderColor: ld('#e4ded4', '#443a2e'), color: ld('#221f1b', '#f1ece3') },
        overlay: {
          select: { borderRadius: '16px', borderColor: ld('#e4ded4', '#443a2e') },
          popover: { borderRadius: '16px', borderColor: ld('#e4ded4', '#443a2e') },
          modal: { borderRadius: '20px', borderColor: ld('#e4ded4', '#443a2e') },
        },
        text: { color: ld('#221f1b', '#f1ece3'), mutedColor: ld('#746e64', '#9c9080') },
      },
    },
  },
  components: {
    button: {
      root: {
        borderRadius: '11px',
        paddingX: '1rem',
        paddingY: '0.5625rem',
        gap: '0.5rem',
        label: { fontWeight: '500' },
        // Вторичная кнопка — лист с рамкой, а не серая заливка.
        secondary: {
          background: ld('#fffdfa', '#211d18'),
          hoverBackground: ld('#f7f4ee', '#2a251e'),
          activeBackground: ld('#efe9df', '#332c22'),
          borderColor: ld('#e4ded4', '#443a2e'),
          hoverBorderColor: ld('#d3c9ba', '#544736'),
          activeBorderColor: ld('#d3c9ba', '#544736'),
          color: ld('#221f1b', '#f1ece3'),
          hoverColor: ld('#221f1b', '#f1ece3'),
          activeColor: ld('#221f1b', '#f1ece3'),
        },
      },
      outlined: {
        secondary: {
          borderColor: ld('#e4ded4', '#443a2e'),
          hoverBackground: ld('#f7f4ee', '#2a251e'),
          activeBackground: ld('#efe9df', '#332c22'),
          color: ld('#221f1b', '#f1ece3'),
        },
      },
    },
    card: { root: { borderRadius: '18px', shadow: 'none' } },
    panel: { root: { borderRadius: '18px', borderColor: ld('#e4ded4', '#443a2e') } },
    datatable: {
      headerCell: {
        background: ld('#fffdfa', '#211d18'),
        borderColor: ld('#e4ded4', '#443a2e'),
        color: ld('#746e64', '#9c9080'),
        padding: '0.875rem 1.125rem',
      },
      bodyCell: { borderColor: ld('#e4ded4', '#443a2e'), padding: '1rem 1.125rem' },
      row: { background: ld('#fffdfa', '#211d18'), hoverBackground: ld('#f8f5f0', '#272219'), color: ld('#221f1b', '#f1ece3') },
      columnTitle: { fontWeight: '500' },
    },
    // Период и вкладки — пилюли, поэтому скругление до упора.
    selectbutton: { root: { borderRadius: '999px' } },
    togglebutton: { root: { borderRadius: '999px', padding: '0.4375rem 0.875rem' } },
    // Подчёркивание вместо заливки. Горизонтальный отступ обязателен:
    // с нулевым вкладки слипаются в одно слово.
    tabs: {
      tab: { borderWidth: '0 0 2px 0', padding: '0.75rem 1.125rem' },
      tablist: { borderColor: ld('#e4ded4', '#443a2e') },
    },
    progressbar: { root: { background: ld('#e4ded4', '#443a2e'), borderRadius: '999px', height: '0.375rem' } },
    // Скелеты первой загрузки: тот же тон, что рамки карточек, — блок
    // читается как «здесь будет карточка», а не бликует посторонним цветом.
    skeleton: { root: { background: ld('#e4ded4', '#443a2e'), animationBackground: ld('rgba(255,255,255,0.6)', 'rgba(255,255,255,0.08)') } },
    message: { root: { borderRadius: '11px' } },
    tooltip: { root: { borderRadius: '9px' } },
  },
})
