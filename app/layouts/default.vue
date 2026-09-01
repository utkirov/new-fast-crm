<template>
  <!-- Оболочка: горизонтальная шапка сверху во всю ширину, под ней
       крошки и рабочая область. Прокручивается рабочая область, а не
       страница, — шапка и крошки остаются на месте. -->
  <div class="shell">
    <AppSidebar />
    <div class="shell-work">
      <AppTopbar />
      <main class="shell-scroll">
        <slot />
      </main>
    </div>
  </div>
</template>
