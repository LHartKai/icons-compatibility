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

### Simraki's Radial Effects + Status Icon Counters

Simraki's Radial Effects animates effect icons on hover by scaling their containers up and then back to their base size. Status Icon Counters adds value/duration badges to those same icon containers.

When both modules are active, Icons Compatibility filters only Simraki's named hover-scale animation. It preserves the animation's opacity keyframes and keeps the icon container at its normal 1:1 scale. This avoids the temporary size change while keeping the configured base icon size and the counter badges intact.

The compatibility wrapper is narrowly scoped to the `sre-effect-hover` animation. It does not alter other Canvas animations, token effects, counter values, or Simraki's icon layout.

## Compatibility

- Foundry VTT: v14
- Target modules:
  - Image Context (`image-context`)
  - Simraki's Radial Effects (`simraki-radial-effects`)
  - Status Icon Counters (`statuscounter`)

## Installation

After a GitHub Release has been published, install using this manifest URL:

`https://github.com/LHartKai/icons-compatibility/releases/latest/download/module.json`

## Development notes

The Status Icon Counters integration in Simraki's Radial Effects creates PIXI text badges within each effect icon container. The compatibility behavior is designed to retain the configured base icon dimensions while preventing the temporary hover zoom in this module combination.

In-game testing is required to confirm behavior with the exact installed module versions and game system.
