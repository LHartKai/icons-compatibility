/**
 * Icons Compatibility
 *
 * Foundry VTT v14 compatibility fixes for:
 * - Image Context in the Token HUD.
 * - Simraki's Radial Effects when used with Status Icon Counters.
 */

const MODULE_ID = "icons-compatibility";
const IMAGE_CONTEXT_MODULE_ID = "image-context";
const STATUS_COUNTER_MODULE_ID = "statuscounter";
const SIMRAKI_RADIAL_EFFECTS_MODULE_ID = "simraki-radial-effects";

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
  const palette = [...hudElement.querySelectorAll("[data-palette]")].find(
    (element) =>
      element.dataset.palette === activePalette && element.contains(target)
  );

  if (!palette) return null;

  const effectEntry = target.closest(EFFECT_ENTRY_SELECTOR);
  if (!effectEntry || !palette.contains(effectEntry)) return null;

  return effectEntry;
}

/**
 * Simraki's Radial Effects names its two-axis hover scale animation with
 * Symbol("sre-effect-hover"). Status Icon Counters adds PIXI.Text badges to
 * those same icon containers. In this combination, the transient hover scale
 * can make the complete icon/badge composition appear to stretch and then
 * snap back.
 *
 * Keep the normal 1:1 icon scale (the module's base size) while preserving
 * the opacity part of the hover animation. This is deliberately limited to
 * Simraki's own named hover animation and only runs when both modules are
 * active. Other Canvas animations remain untouched.
 */
function installSimrakiStatusCounterCompatibility() {
  const simrakiActive = game.modules.get(SIMRAKI_RADIAL_EFFECTS_MODULE_ID)?.active;
  const countersActive = game.modules.get(STATUS_COUNTER_MODULE_ID)?.active;

  if (!simrakiActive || !countersActive) return;

  if (typeof libWrapper === "undefined") {
    console.warn(
      `[${MODULE_ID}] Simraki's Radial Effects + Status Icon Counters are active, but libWrapper is unavailable; hover-scale compatibility was not installed.`
    );
    return;
  }

  libWrapper.register(
    MODULE_ID,
    "foundry.canvas.animation.CanvasAnimation.animate",
    function (wrapped, keyframes, options = {}) {
      const isSimrakiHoverAnimation =
        options?.name?.description === "sre-effect-hover";

      if (!isSimrakiHoverAnimation || !Array.isArray(keyframes)) {
        return wrapped(keyframes, options);
      }

      // Restore the intended base size in case a previous hover tween had
      // already changed the icon scale before this animation was replaced.
      const scaleKeyframe = keyframes.find(
        (keyframe) =>
          (keyframe?.attribute === "x" || keyframe?.attribute === "y") &&
          typeof keyframe?.parent?.set === "function"
      );
      scaleKeyframe?.parent?.set(1, 1);

      // Leave alpha keyframes in place so the configured hover opacity still
      // works. Only the temporary zoom keyframes are removed.
      const stableKeyframes = keyframes.filter(
        (keyframe) =>
          keyframe?.attribute !== "x" && keyframe?.attribute !== "y"
      );

      return wrapped(stableKeyframes, options);
    },
    "WRAPPER"
  );

  console.log(
    `[${MODULE_ID}] Installed stable-size compatibility for Simraki's Radial Effects + Status Icon Counters.`
  );
}

Hooks.once("init", () => {
  console.log(`[${MODULE_ID}] Initialized`);
});

Hooks.once("ready", () => {
  installSimrakiStatusCounterCompatibility();

  if (!game.modules.get(IMAGE_CONTEXT_MODULE_ID)?.active) {
    console.log(
      `[${MODULE_ID}] Image Context is not active; its context-menu compatibility listener was not installed.`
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
