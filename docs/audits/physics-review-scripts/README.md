# Physics review check scripts

One-off scripts behind the [`v1.1.0` physics and maths review](../physics-review-v1.1.0.md), written against commit `8c960b7`. They are not part of the test suite.

Bundle the app's physics once, from the repository root, then run a script:

```bash
npx esbuild docs/audits/physics-review-scripts/entry.ts --bundle --format=esm --outfile=docs/audits/physics-review-scripts/phys.mjs
node docs/audits/physics-review-scripts/app-vs-full-bike.mjs squareEdgeHits   # or brakingBumps, bigDrop, bermsGOuts
```

`half.mjs` is the full-bike reference model that Milestone 6 is checked against. Its rider values are estimates.
