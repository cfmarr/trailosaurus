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

const theme = createTheme({
  primaryColor: 'forest',
  primaryShade: 7,
  fontFamily: "'Inter', system-ui, sans-serif",
  headings: {
    fontFamily: "'Bricolage Grotesque', 'Inter', system-ui, sans-serif",
    fontWeight: '800',
  },
  defaultRadius: 'md',
  colors: {
    forest: [
      '#edf6ef',
      '#dbeadf',
      '#b4d4bd',
      '#8bbd98',
      '#69a979',
      '#549d66',
      '#47975b',
      '#38834b',
      '#2e7441',
      '#1f3a2b',
    ],
    blaze: [
      '#fff0e8',
      '#ffe0d2',
      '#fbbfa3',
      '#f89b71',
      '#f57c47',
      '#f3692d',
      '#f35f1f',
      '#d84e13',
      '#c1440e',
      '#a83806',
    ],
  },
  components: {
    Button: { defaultProps: { radius: 'xl' } },
    Badge: { defaultProps: { radius: 'xl' } },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider theme={theme}>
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
