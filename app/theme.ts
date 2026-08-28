import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

/**
 * PrimeVue, перекрашенный в «Bloom».
 *
 * Кит приносит поведение — сортировку, фильтры, доступность, — а внешний вид
 * остаётся проектным: ступени палитры совпадают с токенами из main.css
 * один в один, чтобы кнопка PrimeVue и наша карточка были одного цвета.
 *
 * Скруглений два: поле и кнопка 10px, карточка и панель 16px. Теней нет
 * нигде — в референсе всю работу делают границы.
 */
export default definePreset(Aura, {
  semantic: {
    primary: {
      50: '#e6f2ee', 100: '#c2e0d6', 200: '#8ecbb8', 300: '#54b096',
      400: '#219a7c', 500: '#088666', 600: '#067254', 700: '#055d45',
      800: '#044836', 900: '#033527', 950: '#02221a',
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
        focusRing: { width: '3px', style: 'solid', color: '#e6f2ee', offset: '0' },
        formField: {
          borderRadius: '10px',
          paddingX: '0.75rem',
          paddingY: '0.5625rem',
          background: '#ffffff',
          borderColor: '#e7e8e6',
          hoverBorderColor: '#d5d7d4',
          focusBorderColor: '#088666',
          color: '#0e0f10',
          placeholderColor: '#71756f',
          disabledBackground: '#f5f6f5',
          disabledColor: '#71756f',
        },
        content: { background: '#ffffff', borderColor: '#e7e8e6', color: '#0e0f10' },
        overlay: {
          select: { borderRadius: '14px', borderColor: '#e7e8e6' },
          popover: { borderRadius: '14px', borderColor: '#e7e8e6' },
          modal: { borderRadius: '18px', borderColor: '#e7e8e6' },
        },
        text: { color: '#0e0f10', mutedColor: '#71756f' },
      },
    },
  },
  components: {
    button: {
      root: {
        borderRadius: '10px',
        paddingX: '1rem',
        paddingY: '0.5625rem',
        gap: '0.5rem',
        label: { fontWeight: '500' },
        // Вторичная кнопка в референсе — белая с рамкой, а не серая заливка.
        secondary: {
          background: '#ffffff',
          hoverBackground: '#f5f6f5',
          activeBackground: '#ececea',
          borderColor: '#e7e8e6',
          hoverBorderColor: '#d5d7d4',
          activeBorderColor: '#d5d7d4',
          color: '#0e0f10',
          hoverColor: '#0e0f10',
          activeColor: '#0e0f10',
        },
      },
      outlined: {
        secondary: {
          borderColor: '#e7e8e6',
          hoverBackground: '#f5f6f5',
          activeBackground: '#ececea',
          color: '#0e0f10',
        },
      },
    },
    card: { root: { borderRadius: '16px', shadow: 'none' } },
    panel: { root: { borderRadius: '16px', borderColor: '#e7e8e6' } },
    datatable: {
      headerCell: {
        background: '#ffffff',
        borderColor: '#e7e8e6',
        color: '#71756f',
        padding: '0.75rem 1rem',
      },
      bodyCell: { borderColor: '#e7e8e6', padding: '0.875rem 1rem' },
      row: { background: '#ffffff', hoverBackground: '#fafafa', color: '#0e0f10' },
      columnTitle: { fontWeight: '500' },
    },
    // Период и вкладки в референсе — пилюли, поэтому скругление до упора.
    selectbutton: { root: { borderRadius: '999px' } },
    togglebutton: { root: { borderRadius: '999px', padding: '0.4375rem 0.875rem' } },
    // Подчёркивание вместо заливки. Горизонтальный отступ обязателен:
    // с нулевым вкладки слипаются в одно слово.
    tabs: {
      tab: { borderWidth: '0 0 2px 0', padding: '0.75rem 1.125rem' },
      tablist: { borderColor: '#e7e8e6' },
    },
    progressbar: { root: { background: '#e7e8e6', borderRadius: '999px', height: '0.375rem' } },
    message: { root: { borderRadius: '10px' } },
    tooltip: { root: { borderRadius: '8px' } },
  },
})
