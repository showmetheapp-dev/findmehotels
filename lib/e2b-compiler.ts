import { Sandbox } from "@e2b/code-interpreter";

export async function compileTSXtoHTML(tsx: string): Promise<string> {
  const sandbox = await Sandbox.create({ timeoutMs: 60_000 });

  try {
    await sandbox.files.write("/app/src/HotelPage.tsx", tsx);
    await sandbox.files.write(
      "/app/src/main.tsx",
      `import React from 'react'
import ReactDOM from 'react-dom/client'
import HotelPage from './HotelPage'
ReactDOM.createRoot(document.getElementById('root')!).render(<HotelPage />)
`
    );
    await sandbox.files.write(
      "/app/index.html",
      `<!DOCTYPE html><html><head><meta charset="UTF-8" />
<script src="https://cdn.tailwindcss.com"></script></head>
<body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>
`
    );
    await sandbox.files.write(
      "/app/vite.config.ts",
      `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({ plugins: [react()] })
`
    );
    await sandbox.files.write(
      "/app/package.json",
      JSON.stringify({
        name: "hotel-page",
        private: true,
        dependencies: {
          react: "^18",
          "react-dom": "^18",
          vite: "^5",
          "@vitejs/plugin-react": "^4",
          "@types/react": "^18",
          "@types/react-dom": "^18",
        },
      })
    );

    const install = await sandbox.commands.run("cd /app && npm install --silent", {
      timeoutMs: 30_000,
    });
    if (install.exitCode !== 0) throw new Error(install.stderr);

    const build = await sandbox.commands.run("cd /app && npx vite build", {
      timeoutMs: 30_000,
    });
    if (build.exitCode !== 0) throw new Error(build.stderr);

    return await sandbox.files.read("/app/dist/index.html");
  } finally {
    await sandbox.kill();
  }
}
