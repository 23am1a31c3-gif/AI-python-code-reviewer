import JSZip from "jszip";
import { FLASK_BACKEND_FILES, type BundleFile } from "./flask_python_files.ts";
import { FLASK_WEB_AND_DEPLOY_FILES } from "./flask_web_files.ts";

export function getFlaskBundleFiles(): BundleFile[] {
  return [...FLASK_BACKEND_FILES, ...FLASK_WEB_AND_DEPLOY_FILES];
}

export async function buildFlaskProjectZip(): Promise<Buffer> {
  const zip = new JSZip();
  const root = zip.folder("codeguard-ai-flask");
  if (!root) {
    throw new Error("Failed to initialize ZIP archive folder.");
  }

  for (const file of getFlaskBundleFiles()) {
    root.file(file.path, file.content);
  }

  return zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}
