# Scalarverse

An interactive WebGL **3D keyspace observatory** — a navigable digital twin of
the theoretical $2^{256}$ scalar universe, built with Three.js.

Every scalar in the space maps **deterministically** to a Star Point:

```
scalar ──► mock address label      (SHA-256, domain-separated — label only)
       ──► XYZ position            (hash projection + modeled density field)
       ──► spectral class / wealth / twinkle phase
```

Because the mapping is deterministic, *any* scalar — sampled or not — can be
located in the universe: type it into **Locate a scalar** and the camera flies
to its exact star. That is the digital twin: the point exists mathematically
whether or not it has been rendered.

## The environment

- **Nebula field** — spectral background whose glow concentrates where the
  modeled wallet population is dense (exchange hubs, clusters).
- **Quantum foam** — micro-particles filling the hypervolume.
- **Curve lattice** — faint geometric grid whose luminance follows the same
  density function.
- **Star Points** — mock wallets as celestial bodies: $N_{wallets}$ is a
  configurable input (no ceiling); rendering samples up to 200,000 points and
  the panel reports the aggregate of values per visible dot. Zooming refines
  the level of detail.

A true t-SNE of $2^{256}$ points is not computable; the projection is a
deterministic, measure-preserving pseudo-random embedding — the same scalar
always lands on the same star.

## Simulation disclaimer

This project is a **visual playground**. Scalars are mock. Address labels
(`btc:mock:…`, `eth:mock:…`) are simulation labels derived from hashes of the
scalar — they are **not** valid addresses. The wallet population is
statistically modeled (Zipf luminosity, exchange-hub clustering, cosmic
voids), inspired by published blockchain-distribution studies but fully
synthetic. This project does not derive real wallet keys, inspect balances, or
connect to a blockchain.

## Use

Open the deployed page, drag to orbit, scroll to zoom, click a star to inspect
its mock scalar and mock address IDs, or enter any decimal / `0x`-hex scalar to
locate its exact star. Select a mock space size from 2^64 through 2^256.

## Architecture

Zero build step — static ES modules with a vendored Three.js:

```
index.html            page shell, UI panels, import map
src/main.js           engine orchestration
src/keyspace.js       pure math: scalar → star mapping, mock addresses
src/population.js     mock wallet sampling, chunked geometry fill
src/field.js          nebula, quantum foam, curve lattice
src/controls.js       orbit / fly camera
src/ui.js             panels, inspector, locate-a-scalar
src/shaders.js        GLSL programs (stars, nebula)
vendor/three.*        Three.js r187 (MIT), vendored for self-contained deploys
```

## Deployment

The `scalarverse` Vercel project is connected to this repository. Commits
pushed to `main` trigger Vercel deployments.
