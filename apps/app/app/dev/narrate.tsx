import type { ComponentType } from "react";

type HarnessModule = { NarrateHarness: ComponentType };

// Development builds only: Metro drops the require, and the screen, from a release bundle.
let Screen: ComponentType = () => null;
if (__DEV__) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- dev-only, see above
    const harness = require("../../modules/narrate/narrate-harness.tsx") as HarnessModule;
    Screen = harness.NarrateHarness;
}

export default Screen;
