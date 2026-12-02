import { build } from "esbuild"
import { mkdirSync } from "node:fs"

mkdirSync("src/vendor", { recursive: true })

await build({
  stdin: {
    contents: `export { createClient } from "@supabase/supabase-js"\n`,
    resolveDir: process.cwd(),
    sourcefile: "supabase-entry.js"
  },
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  outfile: "src/vendor/supabase.js",
  legalComments: "none"
})
