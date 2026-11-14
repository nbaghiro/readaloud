import type { ComponentType } from "react";

// Development builds only: Metro drops the require, and the screen, from a release bundle.
let Screen: ComponentType = () => null;
if (__DEV__) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- dev-only, see above
    Screen = (require("@/dev-checks.tsx") as Record<"DevChecks", ComponentType>).DevChecks;
}

export default Screen;
