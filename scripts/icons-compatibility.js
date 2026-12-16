/**
 * Icons Compatibility
 *
 * Small, narrowly-scoped compatibility fixes for Foundry VTT v14.
 *
 * 1. Prevents TheRipper93's Image Context module from opening its image menu
 *    when the user right-clicks an effect in the Token HUD status-effects palette.
 * 2. When Status Icon Counters is active, normalizes non-uniform scaling on
 *    token effect display objects after a token refresh. This prevents a
 *    status icon (or its wrapper) from being rendered wider/taller temporarily
 *    when another module refreshes the counter overlay.
 */

const MODULE_ID = "icons-compatibility";
const IMAGE_CONTEXT_MODULE_ID = "image-context";
const STATUS_COUNTER_MODULE_ID = "statuscounter";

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
 * Correct a non-uniform scale while preserving the object's vertical scale.
 *
 * Token status icons are square source assets (or are clipped/masked by their
 * icon renderer). If a module leaves a display object with different X/Y
 * scales during a refresh, the icon appears stretched. Applying the same
 * magnitude to both axes preserves the intended size while removing the
 * distortion. Negative scale signs are retained for flipped objects.
 */
function normalizeDisplayObjectScale(displayObject) {
  const scale = displayObject?.scale;
  if (!scale) return false;

  const scaleX = Number(scale.x);
  const scaleY = Number(scale.y);

  if (!Number.isFinite(scaleX) || !Number.isFinite(scaleY)) return false;
  if (scaleY === 0 || Math.abs(scaleX - scaleY) < 0.001) return false;

  const normalizedX = Math.sign(scaleX || 1) * Math.abs(scaleY);
  const normalizedY = Math.sign(scaleY || 1) * Math.abs(scaleY);

  if (typeof scale.set === "function") {
    scale.set(normalizedX, normalizedY);
  } else {
    scale.x = normalizedX;
    scale.y = normalizedY;
  }

  return true;
}

const pendingTokenScaleFixes = new WeakSet();
const loggedTokenScaleFixes = new WeakSet();

/**
 * Status Icon Counters can cause status effects to be refreshed while their
 * canvas icon wrappers are being updated. Normalize only the Token's effect
 * container and its direct icon children, and only while Status Icon Counters
 * is active. Running on the next animation frame lets the other refresh
 * handlers finish before the final scale is applied.
 */
function installStatusCounterScaleCompatibility() {
  Hooks.on("refreshToken", (token) => {
    if (!game.modules.get(STATUS_COUNTER_MODULE_ID)?.active) return;
    if (!token?.effects || pendingTokenScaleFixes.has(token)) return;
    if (typeof requestAnimationFrame !== "function") return;

    pendingTokenScaleFixes.add(token);

    requestAnimationFrame(() => {
      pendingTokenScaleFixes.delete(token);

      // The module may have been disabled between scheduling and execution.
      if (!game.modules.get(STATUS_COUNTER_MODULE_ID)?.active) return;

      const effectContainer = token.effects;
      const displayObjects = [
        effectContainer,
        ...(effectContainer.children ?? [])
      ];

      let corrected = false;
      for (const displayObject of displayObjects) {
        corrected = normalizeDisplayObjectScale(displayObject) || corrected;
      }

      // Keep the console useful when diagnosing an installation, without
      // emitting a message on every token refresh.
      if (corrected && !loggedTokenScaleFixes.has(token)) {
        loggedTokenScaleFixes.add(token);
        console.debug(
          `[${MODULE_ID}] Corrected non-uniform status icon scaling for token ${token.id}.`
        );
      }
    });
  });
}

Hooks.once("init", () => {
  console.log(`[${MODULE_ID}] Initialized`);
});

Hooks.once("ready", () => {
  installStatusCounterScaleCompatibility();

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
