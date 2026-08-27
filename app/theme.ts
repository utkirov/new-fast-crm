import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

/**
 * PrimeVue, перекрашенный в «Разворот».
 *
 * Кит приносит поведение — сортировку, фильтры, доступность, — а внешний вид
 * остаётся проектным: ключевые ступени совпадают с токенами из main.css
 * один в один, чтобы кнопка PrimeVue и наша карточка были одного цвета.
 */
export default definePreset(Aura, {
  semantic: {
    primary: {
      50: '#eef6f2', 100: '#d5e9e0', 200: '#abd3c2', 300: '#74b69d',
      400: '#3d9375', 500: '#0b6b4f', 600: '#095b43', 700: '#074a37',
      800: '#05392a', 900: '#04291e', 950: '#021a13',
    },
    colorScheme: {
      light: {
        primary: {
          color: '{primary.500}',
          contrastColor: '#ffffff',
          hoverColor: '{primary.600}',
          activeColor: '{primary.700}',
        },
        // Фокус повторяет наше кольцо: 3px подложки акцента.
        focusRing: { width: '3px', style: 'solid', color: '#e7f1ed', offset: '0' },
        formField: {
          borderRadius: '9px',
          paddingX: '0.75rem',
          paddingY: '0.5625rem',
          background: '#ffffff',
          borderColor: '#e3e9e6',
          hoverBorderColor: '#d2dad7',
          focusBorderColor: '#0b6b4f',
          color: '#171d1b',
          placeholderColor: '#6a7774',
          disabledBackground: '#f3f6f4',
          disabledColor: '#6a7774',
        },
        content: { background: '#ffffff', borderColor: '#e3e9e6', color: '#171d1b' },
        text: { color: '#171d1b', mutedColor: '#6a7774' },
      },
    },
  },
  components: {
    button: {
      root: { borderRadius: '9px', paddingX: '1.125rem', paddingY: '0.5625rem', gap: '0.5rem' },
    },
    datatable: {
      headerCell: { background: '#fafcfb', borderColor: '#e3e9e6', color: '#6a7774', padding: '0.8125rem 1rem' },
      bodyCell: { borderColor: '#e3e9e6', padding: '0.875rem 1rem' },
      row: { background: '#ffffff', hoverBackground: '#fafcfb', color: '#171d1b' },
    },
  },
})
