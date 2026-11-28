import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const emulatorProxy = {
  '/identitytoolkit.googleapis.com': 'http://127.0.0.1:9099',
  '/securetoken.googleapis.com': 'http://127.0.0.1:9099',
  '/emulator/auth': 'http://127.0.0.1:9099',
  '/emulator/v1': 'http://127.0.0.1:9099',
  '/google.firestore.v1.Firestore': 'http://127.0.0.1:8080',
  '/v0/b': 'http://127.0.0.1:9199',
  '/__functions': {
    target: 'http://127.0.0.1:5001',
    rewrite: (path: string) => path.replace(/^\/__functions/, '/demo-trailosaurus/us-central1'),
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // In emulator mode the app talks to the emulators through the dev server, so it
  // also works when the dev server is opened through a forwarded/preview URL.
  server: { proxy: emulatorProxy, allowedHosts: true },
})
