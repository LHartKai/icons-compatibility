# Icons Compatibility

A small Foundry VTT module for compatibility between Token effect context menus
and the Image Context module by TheRipper93.

## Current behavior

The module captures right-click events in a narrow set of Token HUD/effect UI
selectors and stops propagation before Image Context can handle them.

## Compatibility

- Foundry VTT: v14
- Image Context: intended compatibility target

## Installation

Use the manifest URL:

`https://github.com/LHartKai/icons-compatibility/releases/latest/download/module.json`

## Development

The DOM selectors are intentionally conservative and may need adjustment after
testing against the exact Token HUD markup in the target Foundry system/version.
