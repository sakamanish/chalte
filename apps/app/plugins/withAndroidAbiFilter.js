const fs = require('fs');
const { withDangerousMod } = require('expo/config-plugins');

// Debug dev-client APKs package all four Android ABIs with debug native libs
// (~300 MB, too large to sideload reliably on a phone). Physical devices are
// arm64; x86/x86_64 are for emulators and armeabi-v7a is legacy. Restrict the
// generated gradle.properties to arm64-v8a.

const ABI_LINE = 'reactNativeArchitectures=arm64-v8a';

module.exports = (config) =>
  withDangerousMod(config, [
    'android',
    async (cfg) => {
      const file = `${cfg.modRequest.platformProjectRoot}/gradle.properties`;
      const before = fs.readFileSync(file, 'utf8');
      const re = /^reactNativeArchitectures=.*$/m;
      if (!re.test(before)) {
        throw new Error('withAndroidAbiFilter: reactNativeArchitectures not found in gradle.properties');
      }
      fs.writeFileSync(file, before.replace(re, ABI_LINE));
      return cfg;
    },
  ]);
