import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const removedFiles = [
  "src/components/SceneCanvas.tsx",
  "src/components/SceneErrorBoundary.tsx",
  "src/components/VisualFallback.tsx",
  "src/components/three/SmokeRibbonScene.tsx",
  "src/components/three/RibbonField.tsx",
  "src/components/three/PostProcessing.tsx",
  "src/components/three/ribbonShaders.ts",
  "src/hooks/useDeviceTier.ts",
  "src/hooks/useScrollDirector.ts",
  "src/store/scrollStore.ts",
  "src/scene/presets.ts",
  "src/scene/quality.ts",
  "src/scene/ribbonSeeds.ts",
  "src/scene/scrollMath.ts",
  "src/scene/types.ts",
];

const replacedVisualFiles = [
  "src/components/SignalGardenPlot.tsx",
  "src/components/SignalGardenBoundary.tsx",
  "src/garden/formations.ts",
  "src/garden/motion.ts",
  "src/garden/types.ts",
  "src/hooks/useSignalGardenDirector.ts",
  "scripts/check-signal-garden-budget.mjs",
];

describe("Portfolio architecture", () => {
  it("removes superseded visual runtimes", () => {
    for (const file of removedFiles) expect(existsSync(file), file).toBe(false);
    for (const file of replacedVisualFiles) {
      expect(existsSync(file), file).toBe(false);
    }
  });

  it("removes the 3D and old state runtime from package.json", () => {
    const packageJson = JSON.parse(readFileSync("package.json", "utf8"));
    const allDependencies = {
      ...packageJson.dependencies,
      ...packageJson.devDependencies,
    };
    for (const dependency of [
      "@react-three/drei",
      "@react-three/fiber",
      "@react-three/postprocessing",
      "@types/three",
      "three",
      "zustand",
    ]) {
      expect(allDependencies).not.toHaveProperty(dependency);
    }
  });
});
