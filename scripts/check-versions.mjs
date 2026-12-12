import fs from "node:fs/promises";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "..");

async function readText(p) {
  return fs.readFile(p, "utf8");
}

function getPackageJsonVersion(packageJsonText) {
  const pkg = JSON.parse(packageJsonText);
  if (!pkg?.version || typeof pkg.version !== "string") {
    throw new Error("package.json is missing a string 'version' field");
  }
  return pkg.version;
}

function getTauriConfigVersion(tauriConfText) {
  const conf = JSON.parse(tauriConfText);
  const version = conf?.version;
  if (!version || typeof version !== "string") {
    throw new Error("src-tauri/tauri.conf.json is missing a string 'version' field");
  }
  return version;
}

function getCargoTomlPackageVersion(cargoTomlText) {
  const lines = cargoTomlText.split(/\r?\n/);
  let inPackage = false;

  for (const line of lines) {
    const sectionMatch = line.match(/^\s*\[(.+?)\]\s*$/);
    if (sectionMatch) {
      inPackage = sectionMatch[1] === "package";
      continue;
    }
    if (!inPackage) continue;

    const versionMatch = line.match(/^\s*version\s*=\s*"(.*)"\s*$/);
    if (versionMatch) return versionMatch[1];
  }

  throw new Error('Could not find [package] version = "..." in src-tauri/Cargo.toml');
}

const paths = {
  packageJson: path.join(repoRoot, "package.json"),
  tauriConf: path.join(repoRoot, "src-tauri", "tauri.conf.json"),
  cargoToml: path.join(repoRoot, "src-tauri", "Cargo.toml"),
  packageLock: path.join(repoRoot, "package-lock.json"),
};

const [packageJsonText, tauriConfText, cargoTomlText, packageLockText] = await Promise.all([
  readText(paths.packageJson),
  readText(paths.tauriConf),
  readText(paths.cargoToml),
  readText(paths.packageLock),
]);

const pkgVersion = getPackageJsonVersion(packageJsonText);
const tauriVersion = getTauriConfigVersion(tauriConfText);
const cargoVersion = getCargoTomlPackageVersion(cargoTomlText);

const packageLock = JSON.parse(packageLockText);
const lockVersions = [packageLock.version, packageLock.packages?.[""]?.version];

const mismatches = [];
if (lockVersions.some((v) => v !== pkgVersion)) mismatches.push(`package-lock.json (${lockVersions.join(" / ")})`);
if (tauriVersion !== pkgVersion) mismatches.push(`tauri.conf.json (${tauriVersion})`);
if (cargoVersion !== pkgVersion) mismatches.push(`Cargo.toml (${cargoVersion})`);

if (mismatches.length > 0) {
  // eslint-disable-next-line no-console
  console.error(
    `Version mismatch: package.json (${pkgVersion}) vs ${mismatches.join(", ")}\n` +
      "Fix by running: npm run version:sync (and npm install for package-lock.json)"
  );
  process.exit(1);
}

// eslint-disable-next-line no-console
console.log(`Versions OK: ${pkgVersion}`);

