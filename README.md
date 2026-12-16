# Icons Compatibility

A small Foundry VTT v14 compatibility module for Image Context and Simraki's Radial Effects.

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

This compatibility targets Simraki's current 3.x container structure and does **not** require Status Icon Counters. It does not disable hover animation or change the configured icon size multiplier, hexagon geometry, orbit layout, or counter values.

## Compatibility

- Foundry VTT: v14
- Target modules:
  - Image Context (`image-context`)
  - Simraki's Radial Effects 3.x (`simraki-radial-effects`)

## Installation

After a GitHub Release has been published, install using this manifest URL:

`https://github.com/LHartKai/icons-compatibility/releases/latest/download/module.json`

## Development notes

The refresh repair runs after the synchronous `_refreshEffects` chain, rather than inside Simraki's own rendering function. This avoids modifying Simraki's files and keeps the compatibility independent of Status Icon Counters.

In-game testing is required to confirm behavior with the installed Foundry, Simraki, game system, and other token-effect modules.
