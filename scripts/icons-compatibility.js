/**
 * Icons Compatibility
 *
 * Prevents TheRipper93's Image Context module from opening its image menu
 * when the user right-clicks an effect in the Token HUD status-effects palette.
 *
 * The listener runs on the document body in the bubble phase. This allows the
 * Token HUD and its own effect handlers to receive the event first, while
 * stopping delegated context-menu handlers higher in the DOM tree.
 */

const MODULE_ID = "icons-compatibility";
const IMAGE_CONTEXT_MODULE_ID = "image-context";

/**
 * Selectors used by Foundry's Token HUD status-effect entries.
 * The data-action selector is used by the v14 TokenHUD action system.
 */
const EFFECT_ENTRY_SELECTOR = [
  '[data-action="effect"]',
  "[data-status-id]",
  "[data-effect-id]",
  ".effect",
  ".status-effect",
  ".effect-control"
].join(", ");

function getActiveTokenEffectEntry(target) {
  if (!(target instanceof Element)) return null;

  const hud = canvas?.tokens?.hud;
  const hudElement = hud?.element;
  const activePalette = hud?.activePalette;

  if (!(hudElement instanceof HTMLElement) || !activePalette) return null;
  if (!hudElement.contains(target)) return null;

  // Match the palette currently expanded by Foundry itself. This avoids
  // suppressing context menus elsewhere in the Token HUD or Foundry UI.
  const palette = [...hudElement.querySelectorAll("[data-palette]")]
    .find((element) =>
      element.dataset.palette === activePalette && element.contains(target)
    );

  if (!palette) return null;

  const effectEntry = target.closest(EFFECT_ENTRY_SELECTOR);
  if (!effectEntry || !palette.contains(effectEntry)) return null;

  return effectEntry;
}

Hooks.once("init", () => {
  console.log(`[${MODULE_ID}] Initialized`);
});

Hooks.once("ready", () => {
  if (!game.modules.get(IMAGE_CONTEXT_MODULE_ID)?.active) {
    console.log(
      `[${MODULE_ID}] Image Context is not active; compatibility listener was not installed.`
    );
    return;
  }

  const eventRoot = document.body;
  if (!eventRoot) {
    console.warn(`[${MODULE_ID}] Could not find document.body.`);
    return;
  }

  eventRoot.addEventListener("contextmenu", (event) => {
    const effectEntry = getActiveTokenEffectEntry(event.target);
    if (!effectEntry) return;

    // Do not let the Image Context delegated listener receive this event.
    // The Token HUD's own handlers have already received it during bubbling.
    event.preventDefault();
    event.stopImmediatePropagation();

    console.debug(
      `[${MODULE_ID}] Suppressed Image Context on Token HUD effect:`,
      effectEntry
    );
  });
});
