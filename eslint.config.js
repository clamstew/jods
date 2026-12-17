import typescriptParser from "@typescript-eslint/parser";
import typescriptPlugin from "@typescript-eslint/eslint-plugin";

export default [
  {
    files: ["**/*.ts", "**/*.tsx"], // Apply this configuration to TypeScript files
    languageOptions: {
      parser: typescriptParser,
      ecmaVersion: 2020,
      sourceType: "module",
    },
    plugins: {
      "@typescript-eslint": typescriptPlugin,
    },
    rules: {
      ...typescriptPlugin.configs.recommended.rules, // Start with recommended rules
      "@typescript-eslint/explicit-function-return-type": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_" },
      ],
      // vite.strip-debug.js only matches `debug.log/warn/error/...(...)` (and
      // `ns.debug.*`) as ExpressionStatements. Aliases, destructuring, and
      // optional chaining bypass the plugin and can leak message strings into
      // dist/. Keep call sites as plain `debug.<method>(...)`.
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "VariableDeclarator[init.name='debug'][id.type='Identifier']",
          message:
            "Do not alias `debug` — vite.strip-debug.js will not remove aliased calls. Use `debug.log/warn/error(...)` directly.",
        },
        {
          selector:
            "VariableDeclarator[init.name='debug'][id.type='ObjectPattern']",
          message:
            "Do not destructure `debug` — vite.strip-debug.js will not remove destructured calls. Use `debug.log/warn/error(...)` directly.",
        },
        {
          selector:
            "VariableDeclarator[init.type='MemberExpression'][init.object.name='debug'][init.property.name=/^(log|warn|error|configure|isEnabled)$/]",
          message:
            "Do not alias `debug` methods — vite.strip-debug.js will not remove aliased calls. Call `debug.<method>(...)` directly.",
        },
        {
          selector:
            "MemberExpression[optional=true][object.name='debug'][property.name=/^(log|warn|error|configure|isEnabled)$/]",
          message:
            "Do not use optional chaining on `debug` (`debug?.log`) — vite.strip-debug.js will not strip it. Use `debug.log(...)`.",
        },
        {
          selector:
            "ImportSpecifier[imported.name='debug'][local.name!='debug']",
          message:
            "Do not import `debug` under an alias — vite.strip-debug.js will not remove aliased calls. Import as `debug`.",
        },
      ],
    },
  },
];
