# Icons Compatibility

A small Foundry VTT v14 compatibility module for **Image Context** by TheRipper93.

## Purpose

Image Context adds a right-click menu to images throughout Foundry. When right-clicking a status-effect icon in the Token HUD, that image menu can appear over the Token HUD interaction.

Icons Compatibility suppresses the contextmenu event only when all of these conditions are met:

1. The Image Context module (image-context) is installed and active.
2. The event originates from an effect entry in the Token HUD.
3. The Token HUD currently has an expanded palette containing that effect entry.

The listener runs during event bubbling on document.body, after the Token HUD's own element-level handlers have had the opportunity to process the event. Right-clicks elsewhere in Foundry are left alone.

## Compatibility

- Foundry VTT: v14
- Target module: Image Context by TheRipper93 (image-context)

## Installation

After a GitHub Release has been published, install using this manifest URL:

https://github.com/LHartKai/icons-compatibility/releases/latest/download/module.json

## Development notes

The Image Context package is distributed as a protected module, so its internal event-listener implementation is not available for direct inspection. The compatibility behavior therefore targets the documented image context-menu interaction and Foundry v14's public TokenHUD API (canvas.tokens.hud, activePalette, and the effect action).

In-game testing is required to confirm the exact interaction with the installed Image Context version and game system.
