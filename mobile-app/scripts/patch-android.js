const fs = require('fs');
const path = require('path');

const pkgDir = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'java', 'in', 'digiconvo', 'restaurantpos');
fs.mkdirSync(pkgDir, { recursive: true });

const nativeSrc = path.join(__dirname, '..', 'native-src');
for (const file of ['MainActivity.java', 'DigiConvoPrinterPlugin.java']) {
  fs.copyFileSync(path.join(nativeSrc, file), path.join(pkgDir, file));
  console.log('Copied', file);
}

const manifestPath = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');

const permissions = [
  '<uses-permission android:name="android.permission.INTERNET" />',
  '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
  '<uses-permission android:name="android.permission.WAKE_LOCK" />',
  '<uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />',
  '<uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />',
  '<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />',
  '<uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />',
  '<uses-feature android:name="android.hardware.usb.host" android:required="false" />',
  '<uses-feature android:name="android.hardware.bluetooth" android:required="false" />'
];

const toInsert = permissions.filter((p) => {
  const match = p.match(/android:name="([^"]+)"/);
  return match && !manifest.includes(match[1]);
});

if (toInsert.length) {
  manifest = manifest.replace('<application', toInsert.join('\n    ') + '\n\n    <application');
}

if (!manifest.includes('android:usesCleartextTraffic')) {
  manifest = manifest.replace('<application', '<application android:usesCleartextTraffic="true"');
}

fs.writeFileSync(manifestPath, manifest, 'utf8');
console.log('Patched AndroidManifest.xml successfully.');
