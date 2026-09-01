import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

/**
 * Редизайн-ветка: обычный современный дашборд вместо тёплого «Тихого».
 * Тот же механизм пресета и тот же приём light-dark() — меняются только
 * значения токенов, не архитектура. Нейтральный холодный slate + один
 * уверенный синий акцент + смысловые красный/фиолетовый — самый узнаваемый
 * язык типового SaaS-дашборда (Linear/Vercel/Stripe-подобные панели).
 */
const ld = (light: string, dark: string) => `light-dark(${light}, ${dark})`

export default definePreset(Aura, {
  semantic: {
    primary: {
      // 500/600/700 — ровно те тона, что ниже названы spot/hover/active:
      // ссылки {primary.500} и соседние работают без второго источника правды.
      50: '#eff6ff', 100: '#dbeafe', 200: '#bfdbfe', 300: '#93c5fd',
      400: '#3b82f6', 500: '#2563eb', 600: '#1d4ed8', 700: '#1e40af',
      800: '#1e3a8a', 900: '#172554', 950: '#0f1a3d',
    },
    colorScheme: {
      light: {
        primary: {
          color: ld('{primary.500}', '#60a5fa'),
          contrastColor: ld('#ffffff', '#0f172a'),
          hoverColor: ld('{primary.600}', '#3b82f6'),
          activeColor: ld('{primary.700}', '#2563eb'),
        },
        focusRing: { width: '3px', style: 'solid', color: ld('#eff6ff', '#16233b'), offset: '0' },
        formField: {
          borderRadius: '8px',
          paddingX: '0.75rem',
          paddingY: '0.5625rem',
          background: ld('#ffffff', '#0f172a'),
          borderColor: ld('#e2e8f0', '#334155'),
          hoverBorderColor: ld('#cbd5e1', '#475569'),
          focusBorderColor: ld('#2563eb', '#60a5fa'),
          color: ld('#0f172a', '#f1f5f9'),
          placeholderColor: ld('#64748b', '#7c8aa3'),
          disabledBackground: ld('#f1f5f9', '#111c30'),
          disabledColor: ld('#64748b', '#7c8aa3'),
        },
        content: { background: ld('#ffffff', '#0f172a'), borderColor: ld('#e2e8f0', '#334155'), color: ld('#0f172a', '#f1f5f9') },
        overlay: {
          select: { borderRadius: '10px', borderColor: ld('#e2e8f0', '#334155') },
          popover: { borderRadius: '10px', borderColor: ld('#e2e8f0', '#334155') },
          modal: { borderRadius: '14px', borderColor: ld('#e2e8f0', '#334155') },
        },
        text: { color: ld('#0f172a', '#f1f5f9'), mutedColor: ld('#64748b', '#7c8aa3') },
      },
    },
  },
  components: {
    button: {
      root: {
        borderRadius: '8px',
        paddingX: '1rem',
        paddingY: '0.5625rem',
        gap: '0.5rem',
        label: { fontWeight: '500' },
        // Вторичная кнопка — лист с рамкой, а не серая заливка.
        secondary: {
          background: ld('#ffffff', '#0f172a'),
          hoverBackground: ld('#f8fafc', '#16202f'),
          activeBackground: ld('#f1f5f9', '#1c2839'),
          borderColor: ld('#e2e8f0', '#334155'),
          hoverBorderColor: ld('#cbd5e1', '#475569'),
          activeBorderColor: ld('#cbd5e1', '#475569'),
          color: ld('#0f172a', '#f1f5f9'),
          hoverColor: ld('#0f172a', '#f1f5f9'),
          activeColor: ld('#0f172a', '#f1f5f9'),
        },
      },
      outlined: {
        secondary: {
          borderColor: ld('#e2e8f0', '#334155'),
          hoverBackground: ld('#f8fafc', '#16202f'),
          activeBackground: ld('#f1f5f9', '#1c2839'),
          color: ld('#0f172a', '#f1f5f9'),
        },
      },
    },
    // Карточки и панели теперь стоят на сером холсте (--color-paper),
    // поэтому им нужна собственная тень — граница одна её не заменит,
    // как в «Тихом»: там карточка была того же тона, что сама оболочка.
    // light-dark() typa только цвет, поэтому им обёрнута сама rgba, а не
    // вся тень целиком — та же поправка, что в --shadow-card из main.css.
    card: { root: { borderRadius: '12px', shadow: '0 1px 2px light-dark(rgba(15,23,42,0.06), rgba(0,0,0,0.3)), 0 1px 3px light-dark(rgba(15,23,42,0.08), rgba(0,0,0,0.4))' } },
    panel: { root: { borderRadius: '12px', borderColor: ld('#e2e8f0', '#334155') } },
    datatable: {
      headerCell: {
        background: ld('#ffffff', '#0f172a'),
        borderColor: ld('#e2e8f0', '#334155'),
        color: ld('#64748b', '#7c8aa3'),
        padding: '0.875rem 1.125rem',
      },
      bodyCell: { borderColor: ld('#e2e8f0', '#334155'), padding: '1rem 1.125rem' },
      row: { background: ld('#ffffff', '#0f172a'), hoverBackground: ld('#f8fafc', '#16202f'), color: ld('#0f172a', '#f1f5f9') },
      columnTitle: { fontWeight: '500' },
    },
    // Период и вкладки — пилюли, поэтому скругление до упора.
    selectbutton: { root: { borderRadius: '999px' } },
    togglebutton: { root: { borderRadius: '999px', padding: '0.4375rem 0.875rem' } },
    // Подчёркивание вместо заливки. Горизонтальный отступ обязателен:
    // с нулевым вкладки слипаются в одно слово.
    tabs: {
      tab: { borderWidth: '0 0 2px 0', padding: '0.75rem 1.125rem' },
      tablist: { borderColor: ld('#e2e8f0', '#334155') },
    },
    progressbar: { root: { background: ld('#e2e8f0', '#334155'), borderRadius: '999px', height: '0.375rem' } },
    // Скелеты первой загрузки: тот же тон, что рамки карточек, — блок
    // читается как «здесь будет карточка», а не бликует посторонним цветом.
    skeleton: { root: { background: ld('#e2e8f0', '#334155'), animationBackground: ld('rgba(255,255,255,0.6)', 'rgba(255,255,255,0.08)') } },
    message: { root: { borderRadius: '8px' } },
    tooltip: { root: { borderRadius: '8px' } },
  },
})
