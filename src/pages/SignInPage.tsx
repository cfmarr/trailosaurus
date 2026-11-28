import { Alert, Button, Center, Paper, Stack, Text, Title } from '@mantine/core'
import { IconBrandGoogle } from '@tabler/icons-react'
import { signInWithEmailAndPassword, signInWithPopup } from 'firebase/auth'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useClubData } from '../lib/ClubDataContext'
import { auth, googleProvider, useEmulators } from '../lib/firebase'

export default function SignInPage() {
  const { user, isManager, signOut } = useAuth()
  const { club } = useClubData()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (isManager) navigate('/admin', { replace: true })
  }, [isManager, navigate])

  async function run(fn: () => Promise<unknown>) {
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed')
    }
  }

  return (
    <Center mih="100dvh" p="md">
      <Paper withBorder radius="lg" p="xl" w="100%" maw={400}>
        <Stack>
          <img src="/logo.svg" alt="Trailosaurus logo" width={72} height={72} />
          <div>
            <div className="wordmark" style={{ fontSize: 26 }}>
              trailosaurus
            </div>
            <Title order={3}>Trail manager sign-in</Title>
            <Text size="sm" c="dimmed">
              For {club?.name ?? 'club'} managers. Donors don&apos;t need an account.
            </Text>
          </div>
          {user && !isManager && (
            <Alert color="yellow" variant="light">
              {user.email} isn&apos;t a manager for {club?.shortName}. Ask a club manager to add you.
              <Button variant="subtle" size="compact-sm" onClick={signOut} mt={6}>
                Sign out
              </Button>
            </Alert>
          )}
          {error && (
            <Alert color="red" variant="light">
              {error}
            </Alert>
          )}
          <Button
            size="md"
            leftSection={<IconBrandGoogle size={18} />}
            onClick={() => run(() => signInWithPopup(auth, googleProvider))}
          >
            Continue with Google
          </Button>
          {useEmulators && (
            <Button
              size="md"
              variant="default"
              onClick={() =>
                run(() => signInWithEmailAndPassword(auth, 'manager@potomba.test', 'trailosaurus'))
              }
            >
              Demo manager (emulator)
            </Button>
          )}
          <Button component={Link} to="/" variant="subtle" color="gray">
            Back to the map
          </Button>
        </Stack>
      </Paper>
    </Center>
  )
}
