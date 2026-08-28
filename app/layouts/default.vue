<template>
  <!-- Оболочка: белый лист со скруглением на сером поле. Прокручивается
       рабочая область, а не страница, — меню и крошки остаются на месте. -->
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
