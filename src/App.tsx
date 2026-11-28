import { Center, Loader, Stack, Text, Title } from '@mantine/core'
import { Route, Routes } from 'react-router-dom'
import { useClubData } from './lib/ClubDataContext'
import AdminPage from './pages/admin/AdminPage'
import MapPage from './pages/MapPage'
import SignInPage from './pages/SignInPage'

export default function App() {
  const { club, loading, error } = useClubData()

  if (error && !club) {
    return (
      <Center h="100dvh" p="lg">
        <Stack align="center" gap="xs">
          <Title order={3}>Trailosaurus can&apos;t reach its data</Title>
          <Text c="dimmed" ta="center">
            {error}
          </Text>
        </Stack>
      </Center>
    )
  }
  if (loading) {
    return (
      <Center h="100dvh">
        <Loader />
      </Center>
    )
  }
  if (!club) {
    return (
      <Center h="100dvh" p="lg">
        <Text c="dimmed">No club found. Run npm run seed against the emulators.</Text>
      </Center>
    )
  }

  return (
    <Routes>
      <Route path="/" element={<MapPage />} />
      <Route path="/trails/:trailId" element={<MapPage />} />
      <Route path="/projects/:projectId" element={<MapPage />} />
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/admin/*" element={<AdminPage />} />
      <Route path="*" element={<MapPage />} />
    </Routes>
  )
}
