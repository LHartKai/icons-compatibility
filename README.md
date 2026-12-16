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

### Simraki's Radial Effects icon scaling

Simraki's Radial Effects wraps each token effect sprite in a PIXI container. It stores the icon's intended slot size on that container and scales the original sprite relative to its source texture.

Icons Compatibility adds a narrowly-scoped wrapper around Foundry v14's `Token._refreshEffects`. After the complete synchronous refresh wrapper chain has finished, it schedules one scale check for that token on the next animation frame. The repair:

- Restores a Simraki icon container to its 1:1 base scale when its outer scale has drifted below 1.
- Recalculates the inner effect sprite's scale from Simraki's stored slot size and the texture's original dimensions.
- Coalesces repeated refreshes for the same token within one frame.
- Runs only when Simraki's Radial Effects is active.

This compatibility does **not** require Status Icon Counters. It does not disable Simraki's hover animation or change the icon size multiplier, hexagon geometry, orbit layout, badge values, or other Canvas animations.

## Compatibility

- Foundry VTT: v14
- Target modules:
  - Image Context (`image-context`)
  - Simraki's Radial Effects (`simraki-radial-effects`)

## Installation

After a GitHub Release has been published, install using this manifest URL:

`https://github.com/LHartKai/icons-compatibility/releases/latest/download/module.json`

## Development notes

The scale repair deliberately runs after the synchronous `_refreshEffects` chain, rather than inside Simraki's own rendering function. This allows it to operate independently of wrapper registration order and without modifying Simraki's module files.

In-game testing is required to confirm behavior with the installed Foundry, Simraki, game system, and other token-effect modules.
