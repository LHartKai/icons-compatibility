const MODULE_ID = "icons-compatibility";
const IMAGE_CONTEXT_MODULE_ID = "image-context";
const SIMRAKI_MODULE_ID = "simraki-radial-effects";
const STATUS_COUNTER_MODULE_ID = "statuscounter";
const NIKS_TOKEN_TAGS_MODULE_ID = "niks-token-tags";
const NIKS_TOKEN_TAGS_COMPAT_SETTING = "niksTokenTagsCompatibility";
const SIMRAKI_APPLY_PATCH_MARKER = Symbol.for(
"icons-compatibility.niks-token-tags.applyToToken"
);
const NIK_TAG_CONTAINER_MARKER = Symbol.for("icons-compatibility.niks-token-tags.container");
const SIMRAKI_FLAGS = {
IS_CONTAINER: "SRE_IsContainer",
IS_PROCESSED: "SRE_IsProcessed",
EFFECT: "SRE_ActiveEffect",
BG_PARAMS: "SRE_BackgroundParams",
ANIM_NAME: "SRE_HoverAnimationName",
STATUS_COUNTER_TEXT: "SRE_StatusCounterText"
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
function isNikTokenTagEffect(effect) {
if (!effect) return false;
const letter = effect.getFlag?.(NIKS_TOKEN_TAGS_MODULE_ID, "combatLetter") ??
foundry.utils.getProperty(
effect,
`flags.${NIKS_TOKEN_TAGS_MODULE_ID}.combatLetter`
);
return Boolean(letter);
}
const PERMANENT_NIK_TAG_DURATION = Object.freeze({
  startTime: null,
  seconds: null,
  combat: null,
  rounds: null,
  turns: null
});

/**
 * Nik's Token Tags currently creates marker effects without any duration.
 * Treat those effects as permanent until Nik removes them from the actor.
 * Status Icon Counters may write ActiveEffect.duration fields; this bridge
 * rejects those writes for Nik's marker effects only.
 */
function setPermanentNikTagDurationOnCreate(effect) {
  if (!effect?.updateSource) return;
  effect.updateSource({ duration: { ...PERMANENT_NIK_TAG_DURATION } });
}

function setPermanentNikTagDurationOnUpdate(changes) {
  if (!changes || typeof changes !== "object") return;

  // Both dotted and expanded duration updates are used by Foundry modules.
  for (const key of Object.keys(changes)) {
    if (key === "duration" || key.startsWith("duration.")) {
      delete changes[key];
    }
  }

  changes.duration = { ...PERMANENT_NIK_TAG_DURATION };
}

function collectActorsWithNikTags() {
  const actors = new Set();

  for (const actor of game.actors ?? []) actors.add(actor);
  for (const combat of game.combats ?? []) {
    for (const combatant of combat.combatants ?? []) {
      if (combatant.actor) actors.add(combatant.actor);
    }
  }
  for (const token of canvas?.tokens?.placeables ?? []) {
    if (token.actor) actors.add(token.actor);
  }
  for (const scene of game.scenes ?? []) {
    for (const tokenDocument of scene.tokens ?? []) {
      if (tokenDocument.actor) actors.add(tokenDocument.actor);
    }
  }

  return actors;
}

async function normalizeExistingNikTagDurations() {
  if (!isNikTokenTagsCompatibilityEnabled()) return;

  const updates = [];
  for (const actor of collectActorsWithNikTags()) {
    for (const effect of actor.effects ?? []) {
      if (!isNikTokenTagEffect(effect)) continue;

      const duration = effect.duration ?? {};
      const durationFields = ["startTime", "seconds", "combat", "rounds", "turns"];
      const hasDuration = durationFields.some(
        (key) => duration[key] !== null && duration[key] !== undefined
      );
      if (!hasDuration) continue;

      updates.push(
        effect.update(
          { duration: { ...PERMANENT_NIK_TAG_DURATION } },
          { animate: false }
        ).catch((error) => {
          console.warn(
            `[${MODULE_ID}] Could not make Nik token tag permanent on "${actor.name}":`,
            error
          );
        })
      );
    }
  }

  await Promise.all(updates);
}

function installNikTokenTagDurationCompatibility() {
  if (!game.modules.get(NIKS_TOKEN_TAGS_MODULE_ID)?.active) return;

  Hooks.on("preCreateActiveEffect", (effect) => {
    if (!isNikTokenTagsCompatibilityEnabled()) return;
    if (!isNikTokenTagEffect(effect)) return;
    setPermanentNikTagDurationOnCreate(effect);
  });

  Hooks.on("preUpdateActiveEffect", (effect, changes) => {
    if (!isNikTokenTagsCompatibilityEnabled()) return;
    if (!isNikTokenTagEffect(effect)) return;
    setPermanentNikTagDurationOnUpdate(changes);
  });

  // A post-create guard also covers other modules that add duration defaults
  // later in the pre-create hook chain.
  Hooks.on("createActiveEffect", (effect) => {
    if (!isNikTokenTagsCompatibilityEnabled()) return;
    if (!isNikTokenTagEffect(effect)) return;

    const duration = effect.duration ?? {};
    const durationFields = ["startTime", "seconds", "combat", "rounds", "turns"];
    const hasDuration = durationFields.some(
      (key) => duration[key] !== null && duration[key] !== undefined
    );
    if (hasDuration) {
      void effect.update(
        { duration: { ...PERMANENT_NIK_TAG_DURATION } },
        { animate: false }
      );
    }
  });

  void normalizeExistingNikTagDurations();
  console.log(
    `[${MODULE_ID}] Nik token tag duration is controlled by Nik and remains permanent until the tag is removed.`
  );
}

function isNikTokenTagsCompatibilityEnabled() {
if (!game.modules.get(NIKS_TOKEN_TAGS_MODULE_ID)?.active) return false;
try {
return game.settings.get(MODULE_ID, NIKS_TOKEN_TAGS_COMPAT_SETTING) !== false;
} catch (error) {
return true;
}
}
function refreshAllTokenEffects() {
for (const token of canvas?.tokens?.placeables ?? []) {
token._refreshEffects?.();
token.renderFlags?.set({ redrawEffects: true });
}
}
/**
 * Build the same shape used by Simraki as a clipping mask, without drawing
 * Simraki's background or border. The Nik icon artwork remains the visible tag.
 */
function getNikTagMaskShape(shape, size, effectShapes) {
  const radius = size / 2;

  if (shape === effectShapes.ROUNDED_SQUARE) {
    return new PIXI.RoundedRectangle(-radius, -radius, size, size, size * 0.2);
  }

  if (shape === effectShapes.HEXAGON || shape === effectShapes.FLAT_HEXAGON) {
    const points = [];
    const isFlat = shape === effectShapes.FLAT_HEXAGON;
    for (let index = 0; index < 6; index++) {
      let angle = (Math.PI / 3) * index;
      if (!isFlat) angle += Math.PI / 6;
      points.push(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    return new PIXI.Polygon(points);
  }

  if (shape === effectShapes.TRIANGLE) {
    const corner = Math.cos(Math.PI / 6);
    return new PIXI.Polygon([
      0, radius,
      corner * radius, -radius * 0.5,
      -corner * radius, -radius * 0.5
    ]);
  }

  return new PIXI.Circle(0, 0, radius);
}

/**
 * Remove any previous Simraki frame and prepare only Nik's source icon.
 * Icon shape remains available as a clip mask; no Simraki background,
 * outline, border, or decorative frame is drawn around the tag.
 */
function normalizeNikTagIconContainer(container, iconSize, getSetting, settingKeys, effectShapes, flags) {
  const iconSprite = container.children?.find((child) => child instanceof PIXI.Sprite);
  if (!iconSprite?.texture) return false;

  const shape = getSetting(settingKeys.EFFECT_SHAPE);
  const opacity = getSetting(settingKeys.EFFECT_OPACITY);
  const previousStyle = container[NIK_TAG_CONTAINER_MARKER];
  const alreadyBare =
    previousStyle &&
    typeof previousStyle === "object" &&
    previousStyle.iconSize === iconSize &&
    previousStyle.shape === shape &&
    previousStyle.opacity === opacity &&
    previousStyle.texture === iconSprite.texture &&
    container.children.length === 1 &&
    iconSprite.children?.length === 1 &&
    iconSprite.mask?.parent === iconSprite;

  // Avoid allocating a new PIXI mask on every token refresh when nothing
  // about this tag's allowed presentation settings has changed.
  if (alreadyBare) return false;

  // Remove the mask created by Simraki on the previous version of this patch,
  // then remove every nested decoration before applying the clean mask.
  const oldMask = iconSprite.mask;
  iconSprite.mask = null;
  for (const child of [...(iconSprite.children ?? [])]) {
    iconSprite.removeChild(child);
    child.destroy?.({ children: true });
  }
  if (oldMask && !oldMask.destroyed) oldMask.destroy?.({ children: true });

  for (const child of [...(container.children ?? [])]) {
    if (child === iconSprite) continue;
    container.removeChild(child);
    child.destroy?.({ children: true });
  }

  const texture = iconSprite.texture.orig ?? iconSprite.texture;
  const textureWidth = Number(texture.width) || iconSize;
  const textureHeight = Number(texture.height) || iconSize;
  const largestTextureDimension = Math.max(textureWidth, textureHeight);
  if (!Number.isFinite(largestTextureDimension) || largestTextureDimension <= 0) {
    return false;
  }

  const iconScale = iconSize / largestTextureDimension;
  iconSprite.scale.set(iconScale, iconScale);
  iconSprite.anchor.set(0.5);
  iconSprite.position.set(0, 0);

  const maskSize = 1.1 * Math.min(textureWidth, textureHeight);
  const mask = new PIXI.Graphics();
  mask.beginFill(0xffffff);
  mask.drawShape(
    getNikTagMaskShape(shape, maskSize, effectShapes)
  );
  mask.endFill();
  iconSprite.addChild(mask);
  iconSprite.mask = mask;

  container.scale.set(1, 1);
  container.alpha = opacity;
  container[flags.IS_CONTAINER] = true;
  container[NIK_TAG_CONTAINER_MARKER] = {
    iconSize,
    shape,
    opacity,
    texture: iconSprite.texture
  };
  return true;
}

function createNikTagIconContainer(sourceSprite, iconSize, getSetting, settingKeys, effectShapes, flags) {
  const container = new PIXI.Container();
  container.zIndex = sourceSprite.zIndex;
  container.addChild(sourceSprite);
  normalizeNikTagIconContainer(container, iconSize, getSetting, settingKeys, effectShapes, flags);
  return container;
}

/**
 * When the world compatibility switch is disabled, return a clean Nik
 * container to Simraki's regular renderer so the original frame/counter
 * behavior is restored rather than leaving a previously stripped icon bare.
 */
function restoreNikTagContainers(token, renderIconContainer, flags) {
  for (const container of [...(token?.effects?.children ?? [])]) {
    if (!container?.[NIK_TAG_CONTAINER_MARKER]) continue;

    const iconSprite = container.children?.find((child) => child instanceof PIXI.Sprite);
    const params = container[flags.BG_PARAMS];
    if (!iconSprite || !params) continue;

    const position = { x: container.position.x, y: container.position.y };
    const gridScale = Number(params.gridScale) || 1;
    const slotSize = Number(params.slotSize) || iconSprite.width;

    container.removeChild(iconSprite);
    const restored = renderIconContainer(iconSprite, gridScale, slotSize);
    restored.position.set(position.x, position.y);
    restored.zIndex = container.zIndex;
    restored[flags.BG_PARAMS] = { ...params };

    token.effects.removeChild(container);
    token.effects.addChild(restored);
    container.destroy?.({ children: true });
  }

  token?.effects?.sortChildren?.();
}
function removeStatusCounterBadges(container, flags) {
for (const child of [...(container.children ?? [])]) {
if (!child?.[flags.STATUS_COUNTER_TEXT]) continue;
container.removeChild(child);
child.destroy?.();
}
}
async function installSimrakiNikTokenTagsCompatibility() {
if (!game.modules.get(SIMRAKI_MODULE_ID)?.active) return;
if (!game.modules.get(NIKS_TOKEN_TAGS_MODULE_ID)?.active) return;
try {
const getRoute = (path) =>
foundry.utils.getRoute(`modules/${SIMRAKI_MODULE_ID}/${path}`);
const [
effectManagerModule,
effectOrbitModule,
renderContainerModule,
statusCounterModule,
configModule,
  settingsModule
] = await Promise.all([
import(getRoute("scripts/effectManager.js")),
import(getRoute("scripts/effectOrbit.js")),
import(getRoute("scripts/renderIconContainer.js")),
import(getRoute("scripts/integrations/statusIconCounters.js")),
import(getRoute("scripts/config.js")),
      import(getRoute("scripts/settings.js"))
]);
const EffectManager = effectManagerModule.EffectManager;
const computeEffectOrbit = effectOrbitModule.computeEffectOrbit;
const renderIconContainer = renderContainerModule.renderIconContainer;
const drawStatusCounter = statusCounterModule.drawStatusCounter;
const flags = configModule.FLAGS;
const getSetting = settingsModule.getSetting;
const settingKeys = configModule.SETTING;
const effectShapes = configModule.EFFECT_SHAPES;
const originalApplyToToken = EffectManager?.prototype?.applyToToken;
if (
typeof originalApplyToToken !== "function" ||
typeof computeEffectOrbit !== "function" ||
typeof renderIconContainer !== "function" ||
typeof drawStatusCounter !== "function" ||
typeof getSetting !== "function" ||
!settingKeys ||
!effectShapes ||
!flags
) {
console.warn(
`[${MODULE_ID}] Could not install Nik's Token Tags compatibility: Simraki's expected rendering API was not found.`
);
return;
}
if (originalApplyToToken[SIMRAKI_APPLY_PATCH_MARKER]) return;
const compatibleApplyToToken = function (token) {
if (!token?.effects) {
return originalApplyToToken.apply(this, arguments);
}
if (!isNikTokenTagsCompatibilityEnabled()) {
restoreNikTagContainers(token, renderIconContainer, flags);
return originalApplyToToken.apply(this, arguments);
}
const background = token.effects.bg;
if (!background) return originalApplyToToken.apply(this, arguments);
const effectSprites = token.effects.children.filter((child) => {
if (child === background || child === token.effects.overlay) return false;
return (
(!child[flags.IS_PROCESSED] && child instanceof PIXI.Sprite) ||
child[flags.IS_CONTAINER]
);
});
if (!effectSprites.length) return;
const activeEffects = this._adapter?.getActiveEffects?.(token);
if (!Array.isArray(activeEffects)) {
return originalApplyToToken.apply(this, arguments);
}
const hasNikTags = effectSprites.some((sprite) =>
isNikTokenTagEffect(activeEffects[sprite.zIndex])
);
if (!hasNikTags) return originalApplyToToken.apply(this, arguments);
background.clear();
const positions = computeEffectOrbit(token, effectSprites.length);
if (!positions) return;
for (let index = 0; index < effectSprites.length; index++) {
let sprite = effectSprites[index];
const effect = activeEffects[sprite.zIndex] ?? null;
const isNikTag = isNikTokenTagEffect(effect);
const position = positions.list[index];
if (sprite instanceof PIXI.Sprite && !sprite[flags.IS_PROCESSED]) {
sprite[flags.IS_PROCESSED] = true;
const container = isNikTag
? createNikTagIconContainer(
sprite,
positions.iconSize,
getSetting,
settingKeys,
effectShapes,
flags
)
: renderIconContainer(sprite, positions.gridScale, positions.iconSize);
token.effects.removeChild(sprite);
token.effects.addChild(container);
sprite = container;
} else if (isNikTag && sprite[flags.IS_CONTAINER]) {
normalizeNikTagIconContainer(
sprite,
positions.iconSize,
getSetting,
settingKeys,
effectShapes,
flags
);
}
sprite.position.set(position.x, position.y);
sprite[flags.BG_PARAMS] = {
gridScale: positions.gridScale,
slotSize: positions.iconSize
};
if (isNikTag) {
sprite[NIK_TAG_CONTAINER_MARKER] = true;
sprite[flags.EFFECT] = null;
removeStatusCounterBadges(sprite, flags);
} else {
sprite[flags.EFFECT] = effect;
drawStatusCounter(sprite, effect, positions.iconSize);
}
}
token.effects.sortChildren();
};
compatibleApplyToToken[SIMRAKI_APPLY_PATCH_MARKER] = true;
EffectManager.prototype.applyToToken = compatibleApplyToToken;
console.log(
`[${MODULE_ID}] Installed selective Simraki compatibility for Nik's Token Tags.`
);
refreshAllTokenEffects();
} catch (error) {
console.warn(
`[${MODULE_ID}] Could not install Nik's Token Tags compatibility with Simraki's Radial Effects:`,
error
);
}
}
function normalizeSimrakiIconContainer(container) {
if (!container?.[SIMRAKI_FLAGS.IS_CONTAINER]) return false;
if (container[NIK_TAG_CONTAINER_MARKER] && isNikTokenTagsCompatibilityEnabled()) return false;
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
/**
 * Status Icon Counters adds PIXI.Text badges to Simraki's effect containers.
 * When both modules are active, remove only Simraki's named hover-scale
 * keyframes while retaining alpha keyframes. This prevents the badge/icon
 * composition from temporarily zooming without changing its layout or values.
 */
function installSimrakiStatusCounterCompatibility() {
  const simrakiActive = game.modules.get(SIMRAKI_MODULE_ID)?.active;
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

      const scaleKeyframe = keyframes.find(
        (keyframe) =>
          (keyframe?.attribute === "x" || keyframe?.attribute === "y") &&
          typeof keyframe?.parent?.set === "function"
      );
      scaleKeyframe?.parent?.set(1, 1);

      // Keep the configured hover opacity; suppress only temporary zoom.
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
game.settings.register(MODULE_ID, NIKS_TOKEN_TAGS_COMPAT_SETTING, {
name: "Nik's Token Tags Compatibility",
hint:
"When enabled, Nik's Token Tags remain permanent until Nik removes them; Status Icon Counters cannot assign their duration, and Simraki interactions/badges are suppressed. Only the selected Simraki icon and orbit settings affect the tags.",
scope: "world",
config: true,
type: Boolean,
default: true,
onChange: (enabled) => {
      refreshAllTokenEffects();
      if (enabled) void normalizeExistingNikTagDurations();
    }
});
console.log(`[${MODULE_ID}] Initialized`);
});
Hooks.once("ready", () => {
installSimrakiStatusCounterCompatibility();
installSimrakiRefreshScaleCompatibility();
installNikTokenTagDurationCompatibility();
  void installSimrakiNikTokenTagsCompatibility();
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
