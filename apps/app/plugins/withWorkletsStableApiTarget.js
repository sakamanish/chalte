const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

// expo-modules-core 58.2.4 compiles its worklets adapter against the
// react-native-worklets C++ API but never defines WORKLETS_STABLE_API_TARGET,
// which react-native-worklets 0.15 requires. This is the upstream fix from
// expo/expo#54332; drop this plugin once expo-modules-core ships it.

const TARGET_DIR = 'node_modules/expo-modules-core';

const PATCHES = [
  {
    file: 'android/cmake/worklets.cmake',
    search: 'target_link_libraries(\n  expo-modules-worklets\n  PRIVATE\n  ${LOG_LIB}',
    replace:
      'target_compile_definitions(\n' +
      '  expo-modules-worklets\n' +
      '  PRIVATE\n' +
      '  "WORKLETS_STABLE_API_TARGET=\\"0.14.0\\""\n' +
      ')\n\n' +
      'target_link_libraries(\n  expo-modules-worklets\n  PRIVATE\n  ${LOG_LIB}',
  },
  {
    file: 'ExpoModulesWorkletsAdapter.podspec',
    search: "  s.source_files = 'ios/WorkletsAdapter/**/*.{h,m,mm}'",
    replace:
      '  s.compiler_flags = \'-DWORKLETS_STABLE_API_TARGET=\\"0.14.0\\"\'\n' +
      "  s.source_files = 'ios/WorkletsAdapter/**/*.{h,m,mm}'",
  },
  {
    file: 'spm.config.json',
    search:
      '            "expo-modules-jsi/ExpoModulesJSI",\n' +
      '            "ExpoModulesCore",\n' +
      '            "ExpoModulesWorklets",\n' +
      '            "RNWorklets"\n' +
      '          ],\n' +
      '          "linkedFrameworks": ["Foundation"],\n' +
      '          "includeDirectories": ["."]\n' +
      '        }',
    replace:
      '            "expo-modules-jsi/ExpoModulesJSI",\n' +
      '            "ExpoModulesCore",\n' +
      '            "ExpoModulesWorklets",\n' +
      '            "RNWorklets"\n' +
      '          ],\n' +
      '          "linkedFrameworks": ["Foundation"],\n' +
      '          "includeDirectories": ["."],\n' +
      '          "compilerFlags": ["-DWORKLETS_STABLE_API_TARGET=\\"0.14.0\\""]\n' +
      '        }',
  },
];

function findPackageDir(projectRoot) {
  let dir = projectRoot;
  while (true) {
    const candidate = path.join(dir, TARGET_DIR);
    if (fs.existsSync(path.join(candidate, 'package.json'))) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function patchFile(packageDir, patch) {
  const filePath = path.join(packageDir, patch.file);
  if (!fs.existsSync(filePath)) return;
  const before = fs.readFileSync(filePath, 'utf8');
  if (before.includes('WORKLETS_STABLE_API_TARGET')) return;
  if (before.split(patch.search).length !== 2) {
    throw new Error(
      `withWorkletsStableApiTarget: could not find a unique patch location in ${filePath}. ` +
        'Check whether expo-modules-core already defines WORKLETS_STABLE_API_TARGET.',
    );
  }
  fs.writeFileSync(filePath, before.replace(patch.search, patch.replace));
}

function applyPatches(config) {
  const packageDir = findPackageDir(config.modRequest.projectRoot);
  if (!packageDir) {
    throw new Error('withWorkletsStableApiTarget: expo-modules-core is not installed');
  }
  for (const patch of PATCHES) patchFile(packageDir, patch);
  return config;
}

module.exports = (config) => {
  config = withDangerousMod(config, ['android', async (cfg) => applyPatches(cfg)]);
  config = withDangerousMod(config, ['ios', async (cfg) => applyPatches(cfg)]);
  return config;
};
