import { Center, Loader, Stack, Text, Title } from "@mantine/core";
import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { useClubData } from "./lib/ClubDataContext";
import MapPage from "./pages/MapPage";

// Manager-only screens load on demand so donors never download them.
const AdminPage = lazy(() => import("./pages/admin/AdminPage"));
const SignInPage = lazy(() => import("./pages/SignInPage"));
const AccountPage = lazy(() => import("./pages/AccountPage"));

export default function App() {
  const { club, loading, error } = useClubData();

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
    );
  }
  if (loading) return <Loading />;
  if (!club) {
    return (
      <Center h="100dvh" p="lg">
        <Text c="dimmed">
          No club found. Run npm run seed against the emulators.
        </Text>
      </Center>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<MapPage />} />
      <Route path="/trails/:trailId" element={<MapPage />} />
      <Route path="/projects/:projectId" element={<MapPage />} />
      <Route
        path="/sign-in"
        element={
          <Suspense fallback={<Loading />}>
            <SignInPage />
          </Suspense>
        }
      />
      <Route
        path="/account"
        element={
          <Suspense fallback={<Loading />}>
            <AccountPage />
          </Suspense>
        }
      />
      <Route
        path="/admin/*"
        element={
          <Suspense fallback={<Loading />}>
            <AdminPage />
          </Suspense>
        }
      />
      <Route path="*" element={<MapPage />} />
    </Routes>
  );
}

function Loading() {
  return (
    <Center h="100dvh">
      <Loader />
    </Center>
  );
}
