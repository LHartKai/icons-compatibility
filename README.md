# Icons Compatibility

A small Foundry VTT v14 compatibility module for Image Context, Simraki's Radial Effects, and Nik's Token Tags.

## Purpose

### Image Context

Image Context adds a right-click menu to images throughout Foundry. When right-clicking a status-effect icon in the Token HUD, that image menu can appear over the Token HUD interaction.

Icons Compatibility suppresses the `contextmenu` event only when all of these conditions are met:

1. The Image Context module (`image-context`) is installed and active.
2. The event originates from an effect entry in the Token HUD.
3. The Token HUD currently has an expanded palette containing that effect entry.

The listener runs during event bubbling on `document.body`, after the Token HUD's own element-level handlers have had the opportunity to process the event. Right-clicks elsewhere in Foundry are left alone.

### Simraki's Radial Effects 3.x icon scaling

Simraki's Radial Effects wraps each token effect sprite in a PIXI container. It stores the intended icon slot size on the container and scales the original sprite relative to its source texture.

Icons Compatibility adds a narrowly-scoped wrapper around Foundry v14's `Token._refreshEffects`. After the synchronous refresh wrapper chain finishes, it schedules one scale check for that token on the next animation frame. The repair:

- Restores Simraki icon containers whose outer scale has drifted below 1:1.
- Recalculates the inner effect sprite scale from Simraki's stored slot size and the texture's original dimensions.
- Coalesces repeated refreshes for the same token within one animation frame.
- Runs only when Simraki's Radial Effects is active.

This compatibility targets Simraki's current 3.x container structure and does **not** require Status Icon Counters. Its scale repair does not change the configured icon size multiplier, hexagon geometry, orbit layout, or counter values for ordinary effects. When Status Icon Counters is also active, a separate compatibility wrapper suppresses only Simraki's named hover-scale animation while preserving its opacity animation.

### Simraki's Radial Effects + Status Icon Counters

When Simraki's Radial Effects and Status Icon Counters (`statuscounter`) are both active, Icons Compatibility filters only Simraki's named `sre-effect-hover` animation. It removes the temporary X/Y scale keyframes while preserving the alpha keyframes, so configured hover opacity remains available without zooming the icon-and-counter composition.

This is independent of the Nik's Token Tags setting below and does not change counter values or orbit placement.

### Nik's Token Tags + Status Icon Counters + Simraki

When Nik's Token Tags (`niks-token-tags`) and Simraki's Radial Effects (`simraki-radial-effects`) are active, Icons Compatibility detects Nik's letter effects through the `flags.niks-token-tags.combatLetter` flag.

For those letter tags only, the compatibility:

- Skips Simraki's Status Icon Counters badge renderer, so the tag letter is not covered by a stack/duration counter.
- Keeps the Nik tag ActiveEffect permanent until Nik removes it; duration fields are cleared on creation, existing tags are normalized, and external Status Icon Counters duration changes are rejected while the compatibility is enabled.
- Prevents Simraki hover animation, click actions, and tooltips from treating the tag as a regular active effect.
- Removes Simraki's background, border, and decorative frame entirely from the Nik tag. The original Nik icon remains visible; Simraki's icon shape is used only as a clipping mask, with no outline or background drawn.

The following Simraki settings remain active for Nik's Token Tags:

- Orbit Trajectory / Orbit Shape
- Effect Icon Shape
- Effect Size Multiplier
- Effect Opacity
- Icon Spacing
- Start Angle
- Base Orbit Radius
- Reverse Direction

All other Simraki settings are excluded from the tag rendering/interaction path.

The world setting **Nik's Token Tags Compatibility** controls this behavior and is enabled by default. While enabled, Nik's tags remain permanent until Nik removes them; Status Icon Counters cannot assign their duration. Turning it off restores Simraki's normal handling of those effects, including its Status Icon Counters integration.

## Compatibility

- Foundry VTT: v14
- Target modules:
  - Image Context (`image-context`)
  - Simraki's Radial Effects 3.x (`simraki-radial-effects`)
  - Nik's Token Tags (`niks-token-tags`)
  - Status Icon Counters (`statuscounter`, optional; used by Simraki's counter integration)

## Installation

After a GitHub Release has been published, install using this manifest URL:

`https://github.com/LHartKai/icons-compatibility/releases/latest/download/module.json`

## Development notes

The refresh repair runs after the synchronous `_refreshEffects` chain, rather than inside Simraki's own rendering function. The Nik's Token Tags integration wraps Simraki's exported effect-rendering method at runtime and does not modify either third-party module's files.

In-game testing is required to confirm behavior with the installed Foundry, Simraki, Nik's Token Tags, game system, and other token-effect modules.
