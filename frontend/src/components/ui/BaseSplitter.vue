<script setup lang="ts">
import { ref } from "vue";

// Divisor arrastrable. No conoce tamaños: emite deltas en px (y la posición absoluta del puntero, para que el
// contenedor pueda ignorar el movimiento que su límite ya descartó) y el contenedor decide (y los limita).
const props = defineProps<{ orientation: "vertical" | "horizontal" }>(); // vertical = barra vertical (redimensiona ancho)
const emit = defineEmits<{ drag: [deltaPx: number, pointerPos?: number]; end: [] }>();
const dragging = ref(false);

const KEY_STEP = 16;
let last = 0;

const axis = (e: PointerEvent) => (props.orientation === "vertical" ? e.clientX : e.clientY);

function down(e: PointerEvent) {
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  last = axis(e);
  dragging.value = true;
  document.body.style.userSelect = "none";
}
function move(e: PointerEvent) {
  if (!(e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) return;
  const pos = axis(e);
  emit("drag", pos - last, pos);
  last = pos;
}
function up(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement;
  if (!el.hasPointerCapture(e.pointerId)) return;
  el.releasePointerCapture(e.pointerId);
  stop();
}
function stop() {
  dragging.value = false;
  document.body.style.userSelect = "";
  emit("end");
}
function key(e: KeyboardEvent) {
  const [dec, inc] = props.orientation === "vertical" ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
  if (e.key !== dec && e.key !== inc) return;
  e.preventDefault();
  emit("drag", e.key === inc ? KEY_STEP : -KEY_STEP);
  emit("end");
}
</script>

<template>
  <div
    role="separator"
    tabindex="0"
    :aria-orientation="orientation === 'vertical' ? 'vertical' : 'horizontal'"
    class="relative z-10 shrink-0 touch-none bg-border transition-[background-color,transform] before:absolute before:content-[''] hover:bg-accent focus-visible:bg-accent"
    :class="[
      orientation === 'vertical'
        ? 'w-px cursor-col-resize before:inset-y-0 before:-inset-x-1 hover:scale-x-[3] focus-visible:scale-x-[3]'
        : 'h-px cursor-row-resize before:inset-x-0 before:-inset-y-1 hover:scale-y-[3] focus-visible:scale-y-[3]',
      dragging && (orientation === 'vertical' ? 'bg-accent scale-x-[3]' : 'bg-accent scale-y-[3]'),
    ]"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
    @keydown="key"
  />
</template>
