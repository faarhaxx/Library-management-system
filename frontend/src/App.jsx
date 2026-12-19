import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import BooksPage from './pages/BooksPage';
import CategoriesAuthorsPage from './pages/CategoriesAuthorsPage';
import CirculationPage from './pages/CirculationPage';
import DashboardPage from './pages/DashboardPage';
import FinesPage from './pages/FinesPage';
import LibrariansPage from './pages/LibrariansPage';
import LoginPage from './pages/LoginPage';
import MyBooksPage from './pages/MyBooksPage';
import ProfilePage from './pages/ProfilePage';
import RegisterPage from './pages/RegisterPage';
import ReportsPage from './pages/ReportsPage';
import ReservationsPage from './pages/ReservationsPage';
import StudentsPage from './pages/StudentsPage';
import TransactionsPage from './pages/TransactionsPage';

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<Layout />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/books" element={<BooksPage />} />
                <Route path="/reservations" element={<ReservationsPage />} />
                <Route path="/fines" element={<FinesPage />} />
                <Route path="/transactions" element={<TransactionsPage />} />
                <Route path="/profile" element={<ProfilePage />} />

                {/* Student Routes */}
                <Route element={<ProtectedRoute allowedRoles={['STUDENT']} />}>
                  <Route path="/my-books" element={<MyBooksPage />} />
                </Route>

                {/* Admin & Librarian Routes */}
                <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'LIBRARIAN']} />}>
                  <Route path="/categories" element={<CategoriesAuthorsPage />} />
                  <Route path="/circulation" element={<CirculationPage />} />
                  <Route path="/students" element={<StudentsPage />} />
                  <Route path="/reports" element={<ReportsPage />} />
                </Route>

                {/* Admin Only Routes */}
                <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
                  <Route path="/librarians" element={<LibrariansPage />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
