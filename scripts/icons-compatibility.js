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
function getSimrakiSettingDefault(settingKey, fallback) {
const setting = game.settings.settings?.get?.(
`${SIMRAKI_MODULE_ID}.${settingKey}`
);
return setting?.default ?? fallback;
}
function renderNikTagIconContainer(renderIconContainer, sourceSprite, gridScale, iconSize) {
const settings = game.settings;
const originalGet = settings.get;
const defaultBackground = getSimrakiSettingDefault("effectBgColor", "#242731");
const defaultBorder = getSimrakiSettingDefault("effectBorderColor", "#b39d6b");
settings.get = function (moduleId, settingKey) {
if (moduleId === SIMRAKI_MODULE_ID) {
if (settingKey === "effectBgColor") return defaultBackground;
if (settingKey === "effectBorderColor") return defaultBorder;
}
return originalGet.call(this, moduleId, settingKey);
};
try {
return renderIconContainer(sourceSprite, gridScale, iconSize);
} finally {
settings.get = originalGet;
}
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
configModule
] = await Promise.all([
import(getRoute("scripts/effectManager.js")),
import(getRoute("scripts/effectOrbit.js")),
import(getRoute("scripts/renderIconContainer.js")),
import(getRoute("scripts/integrations/statusIconCounters.js")),
import(getRoute("scripts/config.js"))
]);
const EffectManager = effectManagerModule.EffectManager;
const computeEffectOrbit = effectOrbitModule.computeEffectOrbit;
const renderIconContainer = renderContainerModule.renderIconContainer;
const drawStatusCounter = statusCounterModule.drawStatusCounter;
const flags = configModule.FLAGS;
const originalApplyToToken = EffectManager?.prototype?.applyToToken;
if (
typeof originalApplyToToken !== "function" ||
typeof computeEffectOrbit !== "function" ||
typeof renderIconContainer !== "function" ||
typeof drawStatusCounter !== "function" ||
!flags
) {
console.warn(
`[${MODULE_ID}] Could not install Nik's Token Tags compatibility: Simraki's expected rendering API was not found.`
);
return;
}
if (originalApplyToToken[SIMRAKI_APPLY_PATCH_MARKER]) return;
const compatibleApplyToToken = function (token) {
if (!isNikTokenTagsCompatibilityEnabled() || !token?.effects) {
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
? renderNikTagIconContainer(
renderIconContainer,
sprite,
positions.gridScale,
positions.iconSize
)
: renderIconContainer(sprite, positions.gridScale, positions.iconSize);
token.effects.removeChild(sprite);
token.effects.addChild(container);
sprite = container;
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
"When enabled, Status Icon Counters badges and Simraki interactions are suppressed on Nik's Token Tags. Only the selected Simraki icon and orbit settings affect those tags.",
scope: "world",
config: true,
type: Boolean,
default: true,
onChange: refreshAllTokenEffects
});
console.log(`[${MODULE_ID}] Initialized`);
});
Hooks.once("ready", () => {
installSimrakiStatusCounterCompatibility();
installSimrakiRefreshScaleCompatibility();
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
