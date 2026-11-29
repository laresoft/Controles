const fs = require('fs');
const path = require('path');

const ruta = path.resolve(__dirname, '..', 'android', 'app', 'build.gradle');
let gradle = fs.readFileSync(ruta, 'utf8');

if (!gradle.includes('signingConfigs {')) {
  const firmas = `    signingConfigs {
        release {
            storeFile file(System.getenv("RUNNER_TEMP") + "/controles.p12")
            storeType "pkcs12"
            storePassword System.getenv("STORE_PASS")
            keyAlias System.getenv("KEY_ALIAS")
            keyPassword System.getenv("KEY_PASS")
        }
    }
`;
  gradle = gradle.replace(/android\s*\{/, `android {\n${firmas}`);
}

if (!gradle.includes('signingConfig signingConfigs.release')) {
  gradle = gradle.replace(
    /buildTypes\s*\{\s*release\s*\{/,
    `buildTypes {\n        release {\n            signingConfig signingConfigs.release`
  );
}

fs.writeFileSync(ruta, gradle, 'utf8');
console.log('build.gradle: firma release configurada');
