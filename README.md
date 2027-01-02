# rart-site

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)

Official bilingual (**中文 / English**) GitHub Pages showcase for **RART (Rust Acoustic Radiance Transfer)** — an open-source Rust spatial acoustics & real-time binaural audio ecosystem.

**Live Site**: [https://tk166.github.io/rart-site/](https://tk166.github.io/rart-site/)

## What It Includes

- **Overview (`index.html`)**: Core capabilities, headline benchmark metrics, and quick links into all 11 public test scenes.
- **Acoustic Benchmarks (`rooms.html`)**: Interactive dashboard with a grouped left sidebar across 3 public datasets:
  1. **BRAS Real Halls (CR2, CR3, CR4)** — interactive Three.js 3D watertight manifold models, per-band T20 reverberation curves, C80/D50 clarity charts, and exact data tables.
  2. **BRAS Reference Scenes (RS1–RS6)** — free-field reflection, multi-order parallel plates, 9-plate array, and UTD/BTM edge diffraction benchmarks.
  3. **SRIRACHA Lab (SR, SRA)** — 64-mic / 32×32 source-grid 3D viewer and T30 benchmarks under bare and strongly non-uniform absorption.
- **Acoustic Theory (`theory.html`)**: Bilingual mathematical reference covering the shared foundations (ISO 9613-1 air absorption, 1 m reference pressure, zero-latency LR-4 filterbank, Schroeder crossover, directional HRTF) and all six acoustic paths (Direct, Early Specular, Early Diffuse, Low-Frequency FEM Modal, ART/MoD-ART Late Pole Tail, and Multiband Orthogonal FDN) with 15 academic citations and a bilingual inline SVG signal-flow diagram.
- **Engineering (`engineering.html`)**: Showcase of the three core repositories, compile-time feature isolation SVG architecture diagram, quality gates, and CLI quick start.

All frontend dependencies (`three.js`, `ECharts`, `KaTeX`) are self-hosted in `vendor/` with zero build step and zero external CDN requests.

## Local Preview

```bash
python3 -m http.server 8080
# Open http://127.0.0.1:8080/
```

## Ecosystem

- **[rart-core](https://github.com/tk166/rart-core)** — shared spatial acoustics & real-time DSP core library
- **[rart-baker](https://github.com/tk166/rart-baker)** — offline room acoustics baking CLI & QA gates
- **[rart-spatial-renderer](https://github.com/tk166/rart-spatial-renderer)** — real-time binaural renderer & open head-tracking host

## License

Licensed under the **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)**. See [LICENSE](LICENSE) for details.
