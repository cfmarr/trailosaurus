import { createTheme, MantineProvider } from '@mantine/core'
import '@mantine/core/styles.css'
import { Notifications } from '@mantine/notifications'
import '@mantine/notifications/styles.css'
import 'maplibre-gl/dist/maplibre-gl.css'
import './index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './auth/AuthContext'
import { ClubDataProvider } from './lib/ClubDataContext'
import { clubId } from './lib/firebase'

// System fonts: no webfont download.
const SYSTEM_FONTS = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"

const theme = createTheme({
  primaryColor: 'forest',
  primaryShade: 7,
  fontFamily: SYSTEM_FONTS,
  black: '#384041',
  headings: {
    fontFamily: SYSTEM_FONTS,
    fontWeight: '800',
  },
  defaultRadius: 'lg',
  colors: {
    // Charcoal from the logo (#384041 at shade 7, Mantine's dark body) with clay text.
    dark: ['#EFE5DB', '#ddd3ca', '#b9b2ab', '#8e9493', '#5d6667', '#4b5455', '#414a4b', '#384041', '#2f3637', '#252b2c'],
    // Jade from Coral Jade Afternoon (#0B9089 at shade 7).
    forest: ['#e6f7f6', '#c4ece9', '#8fd9d4', '#56c4be', '#2aafa8', '#14a099', '#0e9891', '#0B9089', '#087570', '#05524f'],
    // Coral (#FB7423) into terracotta (#B56042).
    blaze: ['#fff1e7', '#ffdfca', '#ffbf95', '#fd9d5f', '#fc8638', '#FB7423', '#e8641a', '#c95a2c', '#B56042', '#573324'],
    brown: ['#f6ece7', '#e9d6cc', '#d4b09f', '#bd8a72', '#a86d52', '#8f5540', '#7a4633', '#683c2b', '#573324', '#3b2218'],
  },
  components: {
    Button: { defaultProps: { radius: 'xl' } },
    Badge: { defaultProps: { radius: 'xl' } },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider theme={theme} forceColorScheme="dark">
      <Notifications position="top-center" />
      <ClubDataProvider clubId={clubId}>
        <AuthProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </AuthProvider>
      </ClubDataProvider>
    </MantineProvider>
  </StrictMode>,
)
