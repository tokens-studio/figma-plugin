import JSZip from "jszip";
import { glob } from "glob";
import * as fs from "fs-extra";

const PLUGIN_DIR = "packages/tokens-studio-for-figma";

async function bundle() {
  const zip = new JSZip();

  // Stop before zipping a build that didn't happen or failed half way.
  const manifest = JSON.parse(fs.readFileSync(`${PLUGIN_DIR}/manifest.json`, "utf8"));
  for (const field of ["main", "ui"]) {
    const file = `${PLUGIN_DIR}/${manifest[field]}`;
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf8").trim() === "") {
      throw new Error(`${file} (manifest "${field}") is missing or empty. Run the build first.`);
    }
  }

  fs.ensureDirSync("dist");
  const files = await glob(
    [
      `${PLUGIN_DIR}/dist/*.js`,
      `${PLUGIN_DIR}/dist/*.html`,
    ],
    { nodir: true },
  );

  await Promise.all(
    files.map(async (file) => {
      await zip.file(file, fs.readFileSync(file, "utf8"));
    }),
  );

  await zip.file(
    `${PLUGIN_DIR}/manifest.json`,
    fs.readFileSync(`${PLUGIN_DIR}/manifest.json`, "utf8"),
  );
  await zip.file(
    `${PLUGIN_DIR}/package.json`,
    fs.readFileSync(`${PLUGIN_DIR}/package.json`, "utf8"),
  );

  const file = await zip.generateAsync({ type: "nodebuffer" });
  fs.writeFileSync("dist/bundle.zip", file);
  console.log(`Wrote dist/bundle.zip with ${files.length} compiled files.`);
}

bundle().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
