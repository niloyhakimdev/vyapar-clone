const fs = require("fs");
const path = require("path");

function patchFile(relativePath, replacer, message) {
  const target = path.join(__dirname, "..", ...relativePath);
  if (!fs.existsSync(target)) {
    return;
  }

  const source = fs.readFileSync(target, "utf8");
  const patched = replacer(source);

  if (patched !== source) {
    fs.writeFileSync(target, patched);
    console.log(message);
  }
}

patchFile(
  [
    "node_modules",
    "expo-modules-autolinking",
    "android",
    "expo-gradle-plugin",
    "expo-autolinking-plugin-shared",
    "src",
    "main",
    "kotlin",
    "expo",
    "modules",
    "plugin",
    "Os.kt",
  ],
  (source) => source.replace('listOf("cmd", "/c") + args', 'listOf("cmd", "/d", "/c") + args'),
  "Patched Expo autolinking Windows cmd AutoRun handling.",
);

patchFile(
  ["node_modules", "react-native-gesture-handler", "src", "handlers", "gestures", "hoverGesture.ts"],
  (source) =>
    source.replace(
      /export enum HoverEffect \{[\s\S]*?\n\}/,
      `export const HoverEffect = {
  NONE: 0,
  LIFT: 1,
  HIGHLIGHT: 2,
} as const;

export type HoverEffect = (typeof HoverEffect)[keyof typeof HoverEffect];`,
    ),
  "Patched react-native-gesture-handler HoverEffect enum source.",
);

patchFile(
  ["node_modules", "react-native-gesture-handler", "lib", "module", "handlers", "gestures", "hoverGesture.js"],
  (source) =>
    source.replace(
      /export let HoverEffect = \/\*#__PURE__\*\/function \(HoverEffect\) \{[\s\S]*?\}\(\{\}\);/,
      `export const HoverEffect = {
  NONE: 0,
  LIFT: 1,
  HIGHLIGHT: 2
};`,
    ),
  "Patched react-native-gesture-handler HoverEffect module build.",
);

patchFile(
  ["node_modules", "react-native-gesture-handler", "lib", "commonjs", "handlers", "gestures", "hoverGesture.js"],
  (source) =>
    source.replace(
      /let HoverEffect = exports\.HoverEffect = \/\*#__PURE__\*\/function \(HoverEffect\) \{[\s\S]*?\}\(\{\}\);/,
      `const HoverEffect = exports.HoverEffect = {
  NONE: 0,
  LIFT: 1,
  HIGHLIGHT: 2
};`,
  ),
  "Patched react-native-gesture-handler HoverEffect CommonJS build.",
);

patchFile(
  ["node_modules", "react-native-gesture-handler", "src", "components", "ReanimatedDrawerLayout.tsx"],
  (source) =>
    source
      .replace(
        /export enum DrawerPosition \{[\s\S]*?\n\}/,
        `export const DrawerPosition = {
  LEFT: 0,
  RIGHT: 1,
} as const;

export type DrawerPosition = (typeof DrawerPosition)[keyof typeof DrawerPosition];`,
      )
      .replace(
        /export enum DrawerState \{[\s\S]*?\n\}/,
        `export const DrawerState = {
  IDLE: 0,
  DRAGGING: 1,
  SETTLING: 2,
} as const;

export type DrawerState = (typeof DrawerState)[keyof typeof DrawerState];`,
      )
      .replace(
        /export enum DrawerType \{[\s\S]*?\n\}/,
        `export const DrawerType = {
  FRONT: 0,
  BACK: 1,
  SLIDE: 2,
} as const;

export type DrawerType = (typeof DrawerType)[keyof typeof DrawerType];`,
      )
      .replace(
        /export enum DrawerLockMode \{[\s\S]*?\n\}/,
        `export const DrawerLockMode = {
  UNLOCKED: 0,
  LOCKED_CLOSED: 1,
  LOCKED_OPEN: 2,
} as const;

export type DrawerLockMode = (typeof DrawerLockMode)[keyof typeof DrawerLockMode];`,
      )
      .replace(
        /export enum DrawerKeyboardDismissMode \{[\s\S]*?\n\}/,
        `export const DrawerKeyboardDismissMode = {
  NONE: 0,
  ON_DRAG: 1,
} as const;

export type DrawerKeyboardDismissMode =
  (typeof DrawerKeyboardDismissMode)[keyof typeof DrawerKeyboardDismissMode];`,
      ),
  "Patched react-native-gesture-handler ReanimatedDrawerLayout enum source.",
);

patchFile(
  ["node_modules", "react-native-gesture-handler", "lib", "module", "components", "ReanimatedDrawerLayout.js"],
  (source) =>
    source
      .replace(
        /export let DrawerPosition = \/\*#__PURE__\*\/function \(DrawerPosition\) \{[\s\S]*?\}\(\{\}\);/,
        `export const DrawerPosition = {
  LEFT: 0,
  RIGHT: 1
};`,
      )
      .replace(
        /export let DrawerState = \/\*#__PURE__\*\/function \(DrawerState\) \{[\s\S]*?\}\(\{\}\);/,
        `export const DrawerState = {
  IDLE: 0,
  DRAGGING: 1,
  SETTLING: 2
};`,
      )
      .replace(
        /export let DrawerType = \/\*#__PURE__\*\/function \(DrawerType\) \{[\s\S]*?\}\(\{\}\);/,
        `export const DrawerType = {
  FRONT: 0,
  BACK: 1,
  SLIDE: 2
};`,
      )
      .replace(
        /export let DrawerLockMode = \/\*#__PURE__\*\/function \(DrawerLockMode\) \{[\s\S]*?\}\(\{\}\);/,
        `export const DrawerLockMode = {
  UNLOCKED: 0,
  LOCKED_CLOSED: 1,
  LOCKED_OPEN: 2
};`,
      )
      .replace(
        /export let DrawerKeyboardDismissMode = \/\*#__PURE__\*\/function \(DrawerKeyboardDismissMode\) \{[\s\S]*?\}\(\{\}\);/,
        `export const DrawerKeyboardDismissMode = {
  NONE: 0,
  ON_DRAG: 1
};`,
      ),
  "Patched react-native-gesture-handler ReanimatedDrawerLayout module build.",
);

patchFile(
  ["node_modules", "react-native-gesture-handler", "lib", "commonjs", "components", "ReanimatedDrawerLayout.js"],
  (source) =>
    source
      .replace(
        /let DrawerPosition = exports\.DrawerPosition = \/\*#__PURE__\*\/function \(DrawerPosition\) \{[\s\S]*?\}\(\{\}\);/,
        `const DrawerPosition = exports.DrawerPosition = {
  LEFT: 0,
  RIGHT: 1
};`,
      )
      .replace(
        /let DrawerState = exports\.DrawerState = \/\*#__PURE__\*\/function \(DrawerState\) \{[\s\S]*?\}\(\{\}\);/,
        `const DrawerState = exports.DrawerState = {
  IDLE: 0,
  DRAGGING: 1,
  SETTLING: 2
};`,
      )
      .replace(
        /let DrawerType = exports\.DrawerType = \/\*#__PURE__\*\/function \(DrawerType\) \{[\s\S]*?\}\(\{\}\);/,
        `const DrawerType = exports.DrawerType = {
  FRONT: 0,
  BACK: 1,
  SLIDE: 2
};`,
      )
      .replace(
        /let DrawerLockMode = exports\.DrawerLockMode = \/\*#__PURE__\*\/function \(DrawerLockMode\) \{[\s\S]*?\}\(\{\}\);/,
        `const DrawerLockMode = exports.DrawerLockMode = {
  UNLOCKED: 0,
  LOCKED_CLOSED: 1,
  LOCKED_OPEN: 2
};`,
      )
      .replace(
        /let DrawerKeyboardDismissMode = exports\.DrawerKeyboardDismissMode = \/\*#__PURE__\*\/function \(DrawerKeyboardDismissMode\) \{[\s\S]*?\}\(\{\}\);/,
        `const DrawerKeyboardDismissMode = exports.DrawerKeyboardDismissMode = {
  NONE: 0,
  ON_DRAG: 1
};`,
      ),
  "Patched react-native-gesture-handler ReanimatedDrawerLayout CommonJS build.",
);
