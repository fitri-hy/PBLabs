import { Input } from "./input";
import {
  VirtualKeyMapping,
  VirtualKeyMappingOptions
} from "./virtual-keymapping";
import { isTouchPlayDevice } from "./touchDevice";

export interface CreateVirtualControlsOptions
  extends VirtualKeyMappingOptions {
  /** Mount even on a non-touch device (desktop testing). */
  forceEnable?: boolean;
}

// Touch PLAY (virtual controls + no Pointer Lock) only when the primary pointer is coarse.
// A touchscreen laptop reports maxTouchPoints > 0 / any-pointer: coarse but is played with a
// mouse: mounting the mapping there blocks Pointer Lock and kills every physical mouse button.

export function createVirtualControls(
  input: Input,
  options: CreateVirtualControlsOptions = {}
): VirtualKeyMapping | null {
  const { forceEnable, ...mappingOptions } = options;

  if (!forceEnable && !isTouchPlayDevice()) {
    return null;
  }

  const controls = new VirtualKeyMapping(input, mappingOptions);

  controls.mount();

  return controls;
}

/**
 * Pasang sumber state menu ESC setelah Game selesai dibuat.
 * VKM sengaja dimount sebelum Game.create() (urutan main.ts), sedangkan
 * window.__pb hanya ada pada ?debug=1. Helper ini membuat factory tetap
 * tidak bergantung pada global debug dan tidak mengubah urutan startup.
 */
export function bindVirtualControlsEscMenu(
  controls: VirtualKeyMapping | null,
  game: {
    onEscMenuOpenChange: (listener: (open: boolean) => void) => () => void;
  },
): void {
  controls?.bindEscMenu(
    game.onEscMenuOpenChange.bind(game),
  );
}
