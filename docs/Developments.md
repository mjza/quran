You can expose your localhost to your phone with Cloudflare Quick Tunnels, which requires no account, no domain, and no firewall changes. It also gives you an instant https:// URL so mobile browser features like camera and geolocation work normally.

## 1. Install cloudflared on Windows

Open PowerShell or Command Prompt and install the tool using winget:

```bash
winget install -e --id Cloudflare.cloudflared
```

After it finishes, close and reopen your terminal so Windows recognizes the cloudflared command. You can also download the installer directly from the [Cloudflare Tunnel Downloads page](https://developers.cloudflare.com/tunnel/downloads/).

## 2. Start your Quick Tunnel

1. Make sure your local dev server is already running (for example, on port `3000` or `5173`).
1. Open a second terminal window and run:

```bash
   cloudflared tunnel --url http://localhost:3000
```

(Replace `3000` with your actual dev server port.)

## 3. Open the URL on your phone

1. Look in the terminal output for a randomly generated link ending in .trycloudflare.com (e.g., https://quiet-marble-otter.trycloudflare.com).
1. Open that URL on your phone's browser—it works over both Wi-Fi and cellular data.
1. Press Ctrl + C in the terminal whenever you want to close the tunnel.

## 4. Optional: Lock it down with email verification

Because Quick Tunnels are public on the internet while running, you can restrict access so only your email receives a login PIN:

```bash
cloudflared tunnel --url http://localhost:3000 --allowed-mail your-email@example.com
```

### 5. Troubleshooting: "Invalid Host Header" error

Some dev servers (like Vite or Webpack) block unfamiliar hostnames by default. If you see an **Invalid Host Header** error on your phone, either add `--http-host-header localhost:3000` to the `cloudflared` command or allow `.trycloudflare.com` in your dev server's allowed hosts config. [1](https://gist.github.com/randyburden/cbda4da88bc4e6cd9e17d59ecf03dcf9) For example:

```javascript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  root: "frontend",
  build: {
    outDir: "../dist",
    emptyOutDir: true,
  },
  server: {
    allowedHosts: [".trycloudflare.com"],
    proxy: {
      "/api": "http://127.0.0.1:3001",
    },
  },
});
```

> You can also set up a permanent custom domain URL instead of a temporary link that changes every restart, if you already own a domain on Cloudflare.
