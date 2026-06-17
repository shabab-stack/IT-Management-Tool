import { RouterProvider } from 'react-router-dom';
import { AuthProvider } from './store/authStore.jsx';
import { ConfirmProvider } from './components/common/ConfirmProvider.jsx';
import { router } from './router.jsx';

export default function App() {
  return (
    <AuthProvider>
      <ConfirmProvider>
        <RouterProvider router={router} />
      </ConfirmProvider>
    </AuthProvider>
  );
}
