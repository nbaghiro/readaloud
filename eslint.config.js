import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

const pureRule = (who, allowed) => ({
    "no-restricted-imports": [
        "error",
        {
            patterns: [
                {
                    regex: "^(\\.\\./)+(apps|packages|scripts)?(/|$)",
                    message: `${who} imports nothing from the repo by relative path.`,
                },
                {
                    regex: `^(@readaloud/(?!${allowed})|app$|react|expo)`,
                    message: `${who} is plain TypeScript with no app, React or Expo code.`,
                },
            ],
        },
    ],
});

export default tseslint.config(
    {
        ignores: [
            "**/node_modules/**",
            "**/dist/**",
            "**/.expo/**",
            "**/.astro/**",
            "**/ios/**",
            "**/android/**",
            "**/expo-env.d.ts",
            ".scratchpad/**",
            ".ref/**",
            "scripts/.cache/**",
            "apps/app/fixtures/demo/**",
        ],
    },
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
        files: ["**/*.{ts,tsx}"],
        plugins: { "react-hooks": reactHooks },
        rules: {
            ...reactHooks.configs.recommended.rules,
            "@typescript-eslint/no-explicit-any": "error",
            "@typescript-eslint/consistent-type-imports": "error",
            "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
            "no-console": "error",
            "no-void": "error",
        },
    },
    {
        files: ["**/*.{js,cjs,mjs}"],
        languageOptions: { globals: { ...globals.node } },
    },
    {
        // React Native bundles images, fonts and fixtures through require().
        files: ["apps/app/**"],
        rules: {
            "@typescript-eslint/no-require-imports": [
                "error",
                { allow: ["\\.(png|jpe?g|webp|otf|ttf|json)$"] },
            ],
        },
    },
    {
        files: ["apps/app/metro.config.js"],
        rules: { "@typescript-eslint/no-require-imports": "off" },
    },
    {
        // The site stands alone: it imports nothing from the app or the packages.
        files: ["apps/site/**"],
        rules: {
            "no-restricted-imports": [
                "error",
                {
                    patterns: [
                        {
                            regex: "^(@readaloud/|app$|(\\.\\./)+(app|packages)(/|$))",
                            message: "The site imports nothing from the app or the packages.",
                        },
                    ],
                },
            ],
        },
    },
    {
        files: ["packages/core/**"],
        rules: pureRule("core", "$^"),
    },
    {
        files: ["packages/arxiv/**"],
        rules: pureRule("arxiv", "core/"),
    },
    {
        // The demo data build is a command-line tool and reports what it does.
        files: ["scripts/**"],
        rules: { "no-console": "off" },
    },
);
