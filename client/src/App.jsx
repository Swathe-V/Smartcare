import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Register from './pages/Register';
import Notifications from './pages/Notifications';
import Dashboard from './pages/patient/Dashboard';
import FindDoctor from './pages/patient/FindDoctor';
import DoctorDetails from './pages/patient/DoctorDetails';
import BookAppointment from './pages/patient/BookAppointment';
import Confirmation from './pages/patient/Confirmation';
import LiveQueue from './pages/patient/LiveQueue';
import MyAppointments from './pages/patient/MyAppointments';
import DoctorDashboard from './pages/doctor/DoctorDashboard';
import TodaysQueue from './pages/doctor/TodaysQueue';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminDoctors from './pages/admin/AdminDoctors';
import AdminAppointments from './pages/admin/AdminAppointments';
import AdminQueues from './pages/admin/AdminQueues';
import AdminAnalytics from './pages/admin/AdminAnalytics';

const home = (role) => (role === 'doctor' ? '/doctor' : role === 'admin' ? '/admin' : '/');
function Protected({ roles }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={home(user.role)} replace />;
  return <Outlet />;
}

export default function App() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to={home(user.role)} replace /> : <Login role="patient" />} />
      <Route path="/doctor/login" element={user ? <Navigate to={home(user.role)} replace /> : <Login role="doctor" />} />
      <Route path="/admin/login" element={user ? <Navigate to={home(user.role)} replace /> : <Login role="admin" />} />
      <Route path="/register" element={user ? <Navigate to={home(user.role)} replace /> : <Register />} />

      <Route element={<Protected />}><Route element={<Layout />}><Route path="/notifications" element={<Notifications />} /></Route></Route>

      <Route element={<Protected roles={['patient']} />}>
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/doctors" element={<FindDoctor />} />
          <Route path="/doctors/:id" element={<DoctorDetails />} />
          <Route path="/book/:id" element={<BookAppointment />} />
          <Route path="/appointments" element={<MyAppointments />} />
          <Route path="/appointments/:id/confirmation" element={<Confirmation />} />
          <Route path="/queue" element={<LiveQueue />} />
        </Route>
      </Route>

      <Route element={<Protected roles={['doctor']} />}>
        <Route element={<Layout />}>
          <Route path="/doctor" element={<DoctorDashboard />} />
          <Route path="/doctor/queue" element={<TodaysQueue />} />
        </Route>
      </Route>

      <Route element={<Protected roles={['admin']} />}>
        <Route element={<Layout />}>
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/doctors" element={<AdminDoctors />} />
          <Route path="/admin/appointments" element={<AdminAppointments />} />
          <Route path="/admin/queues" element={<AdminQueues />} />
          <Route path="/admin/analytics" element={<AdminAnalytics />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to={user ? home(user.role) : '/login'} replace />} />
    </Routes>
  );
}
