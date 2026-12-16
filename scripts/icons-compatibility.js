/**
 * Icons Compatibility
 *
 * Foundry VTT v14 compatibility fixes for:
 * - Image Context in the Token HUD.
 * - Simraki's Radial Effects icon scaling after token effect refreshes.
 */

const MODULE_ID = "icons-compatibility";
const IMAGE_CONTEXT_MODULE_ID = "image-context";
const SIMRAKI_RADIAL_EFFECTS_MODULE_ID = "simraki-radial-effects";

// Simraki's Radial Effects display-object flags.
// Keep these names aligned with scripts/config.js in that module.
const SIMRAKI_FLAGS = {
  IS_CONTAINER: "SRE_IsContainer",
  BG_PARAMS: "SRE_BackgroundParams",
  ANIM_NAME: "SRE_HoverAnimationName"
};

const SCALE_EPSILON = 0.001;
const pendingScaleFixes = new WeakMap();
const loggedScaleFixes = new WeakSet();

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
 * Restore one Simraki icon container to its intended, non-hover base scale.
 *
 * Simraki stores the intended icon slot size on the outer container and
 * places the original PIXI.Sprite inside it. Its base layout is:
 * - outer container scale: 1:1
 * - inner sprite scale: slotSize / max(texture original width, height)
 *
 * Recalculating the inner scale from the texture and stored slot size avoids
 * accumulating or preserving a stale scale from an earlier token refresh.
 */
function normalizeSimrakiIconContainer(container) {
  if (!container?.[SIMRAKI_FLAGS.IS_CONTAINER]) return false;

  let changed = false;

  const outerScale = container.scale;
  if (outerScale) {
    const scaleX = Number(outerScale.x);
    const scaleY = Number(outerScale.y);

    if (
      Number.isFinite(scaleX) &&
      Number.isFinite(scaleY) &&
      (scaleX < 1 - SCALE_EPSILON || scaleY < 1 - SCALE_EPSILON)
    ) {
      outerScale.set(1, 1);
      changed = true;
    }
  }

  const slotSize = Number(container[SIMRAKI_FLAGS.BG_PARAMS]?.slotSize);
  if (!Number.isFinite(slotSize) || slotSize <= 0) return changed;

  const sprite = container.children?.find(
    (child) => child instanceof PIXI.Sprite
  );
  if (!sprite?.scale || !sprite.texture) return changed;

  const textureSize = sprite.texture.orig ?? sprite.texture;
  const textureWidth = Number(textureSize.width) || slotSize;
  const textureHeight = Number(textureSize.height) || slotSize;
  const largestTextureDimension = Math.max(textureWidth, textureHeight);

  if (!Number.isFinite(largestTextureDimension) || largestTextureDimension <= 0) {
    return changed;
  }

  const expectedScale = slotSize / largestTextureDimension;
  const currentScaleX = Number(sprite.scale.x);
  const currentScaleY = Number(sprite.scale.y);

  if (
    !Number.isFinite(currentScaleX) ||
    !Number.isFinite(currentScaleY) ||
    Math.abs(currentScaleX - expectedScale) > SCALE_EPSILON ||
    Math.abs(currentScaleY - expectedScale) > SCALE_EPSILON
  ) {
    sprite.scale.set(expectedScale, expectedScale);
    changed = true;
  }

  return changed;
}

/**
 * Normalize after the complete synchronous _refreshEffects wrapper chain has
 * finished. Deferring to the next animation frame ensures this still runs
 * after Simraki's own post-refresh applyToToken call, regardless of libWrapper
 * registration order.
 *
 * Repeated refreshes for the same token within one frame are coalesced.
 */
function scheduleSimrakiScaleFix(token) {
  if (!token?.effects || typeof requestAnimationFrame !== "function") return;

  const previousFrame = pendingScaleFixes.get(token);
  if (previousFrame !== undefined) cancelAnimationFrame(previousFrame);

  const frame = requestAnimationFrame(() => {
    pendingScaleFixes.delete(token);

    if (!token?.effects || !game.modules.get(SIMRAKI_RADIAL_EFFECTS_MODULE_ID)?.active) {
      return;
    }

    let corrected = false;
    for (const child of token.effects.children ?? []) {
      corrected = normalizeSimrakiIconContainer(child) || corrected;
    }

    if (corrected && !loggedScaleFixes.has(token)) {
      loggedScaleFixes.add(token);
      console.debug(
        `[${MODULE_ID}] Restored Simraki radial effect icon scale after token refresh (token ${token.id ?? "unknown"}).`
      );
    }
  });

  pendingScaleFixes.set(token, frame);
}

/**
 * Install the Simraki-specific repair only when Simraki's Radial Effects is
 * active. Status Icon Counters is not required for this fix.
 */
function installSimrakiRefreshScaleCompatibility() {
  if (!game.modules.get(SIMRAKI_RADIAL_EFFECTS_MODULE_ID)?.active) return;

  if (typeof libWrapper === "undefined") {
    console.warn(
      `[${MODULE_ID}] Simraki's Radial Effects is active, but libWrapper is unavailable; refresh-scale compatibility was not installed.`
    );
    return;
  }

  libWrapper.register(
    MODULE_ID,
    "foundry.canvas.placeables.Token.prototype._refreshEffects",
    function (wrapped, ...args) {
      const result = wrapped(...args);
      scheduleSimrakiScaleFix(this);
      return result;
    },
    "WRAPPER"
  );

  console.log(
    `[${MODULE_ID}] Installed Simraki radial effect scale repair (independent of Status Icon Counters).`
  );
}

Hooks.once("init", () => {
  console.log(`[${MODULE_ID}] Initialized`);
});

Hooks.once("ready", () => {
  installSimrakiRefreshScaleCompatibility();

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
