import { RouterProvider } from 'react-router-dom';
import { AuthProvider } from './store/authStore.jsx';
import { router } from './router.jsx';

export default function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  );
}
