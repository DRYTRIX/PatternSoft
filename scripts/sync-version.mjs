import fs from "node:fs/promises";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "..");

async function readText(p) {
  return fs.readFile(p, "utf8");
}

async function writeTextIfChanged(p, next) {
  const prev = await readText(p);
  if (prev === next) return false;
  await fs.writeFile(p, next, "utf8");
  return true;
}

function getPackageJsonVersion(packageJsonText) {
  const pkg = JSON.parse(packageJsonText);
  if (!pkg?.version || typeof pkg.version !== "string") {
    throw new Error("package.json is missing a string 'version' field");
  }
  return pkg.version;
}

function setTauriConfigVersion(tauriConfText, version) {
  const conf = JSON.parse(tauriConfText);
  if (typeof conf !== "object" || conf === null) {
    throw new Error("src-tauri/tauri.conf.json must be a JSON object");
  }
  conf.version = version;
  return JSON.stringify(conf, null, 2) + "\n";
}

function setCargoTomlPackageVersion(cargoTomlText, version) {
  const newline = cargoTomlText.includes("\r\n") ? "\r\n" : "\n";
  const lines = cargoTomlText.split(/\r?\n/);
  let inPackage = false;
  let changed = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const sectionMatch = line.match(/^\s*\[(.+?)\]\s*$/);
    if (sectionMatch) {
      inPackage = sectionMatch[1] === "package";
      continue;
    }

    if (!inPackage) continue;

    const versionMatch = line.match(/^(\s*version\s*=\s*)"(.*)"\s*$/);
    if (versionMatch) {
      const prefix = versionMatch[1];
      lines[i] = `${prefix}"${version}"`;
      changed = true;
      break;
    }
  }

  if (!changed) {
    throw new Error('Could not find [package] version = "..." in src-tauri/Cargo.toml');
  }

  return lines.join(newline);
}

const paths = {
  packageJson: path.join(repoRoot, "package.json"),
  tauriConf: path.join(repoRoot, "src-tauri", "tauri.conf.json"),
  cargoToml: path.join(repoRoot, "src-tauri", "Cargo.toml"),
};

const packageJsonText = await readText(paths.packageJson);
const version = getPackageJsonVersion(packageJsonText);

const tauriConfText = await readText(paths.tauriConf);
const cargoTomlText = await readText(paths.cargoToml);

const nextTauriConfText = setTauriConfigVersion(tauriConfText, version);
const nextCargoTomlText = setCargoTomlPackageVersion(cargoTomlText, version);

const [tauriChanged, cargoChanged] = await Promise.all([
  writeTextIfChanged(paths.tauriConf, nextTauriConfText),
  writeTextIfChanged(paths.cargoToml, nextCargoTomlText),
]);

if (tauriChanged || cargoChanged) {
  // eslint-disable-next-line no-console
  console.log(`Synced app version to ${version}`);
}
