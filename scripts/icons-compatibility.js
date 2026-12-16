/**
 * Icons Compatibility
 *
 * Foundry VTT v14 compatibility fixes for:
 * - Image Context in the Token HUD.
 * - Simraki's Radial Effects icon scaling after token-effect refreshes.
 */

const MODULE_ID = "icons-compatibility";
const IMAGE_CONTEXT_MODULE_ID = "image-context";
const SIMRAKI_MODULE_ID = "simraki-radial-effects";

const SIMRAKI_FLAGS = {
  IS_CONTAINER: "SRE_IsContainer",
  BG_PARAMS: "SRE_BackgroundParams",
  ANIM_NAME: "SRE_HoverAnimationName"
};

const SCALE_EPSILON = 0.001;
const pendingScaleFixes = new WeakMap();
const loggedScaleFixes = new WeakSet();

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
 * Repair a Simraki 3.x effect container without changing its configured size.
 *
 * The outer PIXI.Container normally stays at scale 1:1. Simraki's hover
 * animation may enlarge it, so only a drift below 1 is corrected. The inner
 * sprite's base scale is derived from Simraki's stored slotSize and the source
 * texture's original dimensions on every token-effects refresh.
 */
function normalizeSimrakiIconContainer(container) {
  if (!container?.[SIMRAKI_FLAGS.IS_CONTAINER]) return false;

  let corrected = false;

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
      corrected = true;
    }
  }

  const slotSize = Number(container[SIMRAKI_FLAGS.BG_PARAMS]?.slotSize);
  if (!Number.isFinite(slotSize) || slotSize <= 0) return corrected;

  const effectSprite = container.children?.find(
    (child) => child instanceof PIXI.Sprite
  );
  if (!effectSprite?.texture || !effectSprite.scale) return corrected;

  const texture = effectSprite.texture.orig ?? effectSprite.texture;
  const textureWidth = Number(texture.width);
  const textureHeight = Number(texture.height);
  const largestTextureDimension = Math.max(textureWidth, textureHeight);

  if (!Number.isFinite(largestTextureDimension) || largestTextureDimension <= 0) {
    return corrected;
  }

  const expectedScale = slotSize / largestTextureDimension;
  const actualScaleX = Number(effectSprite.scale.x);
  const actualScaleY = Number(effectSprite.scale.y);

  if (
    !Number.isFinite(actualScaleX) ||
    !Number.isFinite(actualScaleY) ||
    Math.abs(actualScaleX - expectedScale) > SCALE_EPSILON ||
    Math.abs(actualScaleY - expectedScale) > SCALE_EPSILON
  ) {
    effectSprite.scale.set(expectedScale, expectedScale);
    corrected = true;
  }

  return corrected;
}

/**
 * Coalesce repeated refreshes and repair after the synchronous
 * _refreshEffects wrapper chain has completed. This ensures Simraki's own
 * applyToToken work has run before we normalize the display objects.
 */
function scheduleSimrakiScaleFix(token) {
  if (!token?.effects || typeof requestAnimationFrame !== "function") return;

  const previousFrame = pendingScaleFixes.get(token);
  if (previousFrame !== undefined) cancelAnimationFrame(previousFrame);

  const frame = requestAnimationFrame(() => {
    pendingScaleFixes.delete(token);

    if (!token?.effects || !game.modules.get(SIMRAKI_MODULE_ID)?.active) return;

    let corrected = false;
    for (const child of token.effects.children ?? []) {
      corrected = normalizeSimrakiIconContainer(child) || corrected;
    }

    if (corrected && !loggedScaleFixes.has(token)) {
      loggedScaleFixes.add(token);
      console.debug(
        `[${MODULE_ID}] Restored Simraki 3.x radial icon scale after token refresh (token ${token.id ?? "unknown"}).`
      );
    }
  });

  pendingScaleFixes.set(token, frame);
}

function installSimrakiRefreshScaleCompatibility() {
  if (!game.modules.get(SIMRAKI_MODULE_ID)?.active) return;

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
    `[${MODULE_ID}] Installed Simraki 3.x radial icon scale repair (independent of Status Icon Counters).`
  );
}

Hooks.once("init", () => {
  console.log(`[${MODULE_ID}] Initialized`);
});

Hooks.once("ready", () => {
  installSimrakiRefreshScaleCompatibility();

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

    event.preventDefault();
    event.stopImmediatePropagation();

    console.debug(
      `[${MODULE_ID}] Suppressed Image Context on Token HUD effect:`,
      effectEntry
    );
  });
});
