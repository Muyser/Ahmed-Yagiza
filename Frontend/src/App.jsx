import { Toaster } from "@/components/ui/toaster";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClientInstance } from "@/lib/query-client";
import {
  BrowserRouter as Router,
  Route,
  Routes,
  Navigate,
} from "react-router-dom";
import PageNotFound from "./lib/PageNotFound";
import { AuthProvider, useAuth } from "@/lib/AuthContext";
import UserNotRegisteredError from "@/components/UserNotRegisteredError";
import ScrollToTop from "./components/ScrollToTop";
import ProtectedRoute from "@/components/ProtectedRoute";

// صفحات الدخول
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";

// الموقع العام + تجربة الطالب بنمط Udemy
import SiteLayout from "@/components/site/SiteLayout";
import Landing from "./pages/Landing";
import AboutPage from "./pages/public/AboutPage";
import ProgramsPage from "./pages/public/ProgramsPage";
import ProgramDetailsPage from "./pages/public/ProgramDetailsPage";
import OtherPrograms from "./pages/public/OtherPrograms";
import TrainerDetailsPage from "./pages/public/TrainerDetailsPage";
import WorkshopsPage from "./pages/public/WorkshopsPage";
import WorkshopDetailsPage from "./pages/public/WorkshopDetailsPage";
import LivePage from "./pages/public/LivePage";
import GalleryPage from "./pages/public/GalleryPage";
import ContactPage from "./pages/public/ContactPage";

// لوحات التحكم والصفحات الأخرى
import AppLayout from "@/components/layout/AppLayout";
import RoleGate from "@/components/layout/RoleGate";
import Classroom from "./pages/Classroom";
import TrainerRegister from "./pages/trainer/TrainerRegister";
import TrainerDashboard from "./pages/trainer/TrainerDashboard";
import PostLogin from "./pages/PostLogin";
import TrainerProfile from "./pages/trainer/TrainerProfile";
import TrainerBook from "./pages/trainer/TrainerBook";
import TrainerBookings from "./pages/trainer/TrainerBookings";
import TrainerSessions from "./pages/trainer/TrainerSessions";
import TrainerPrograms from "./pages/trainer/TrainerPrograms";
import TrainerEnrollments from "./pages/trainer/TrainerEnrollments";
import TrainerPayments from "./pages/trainer/TrainerPayments";
import TrainerNotifications from "./pages/trainer/TrainerNotifications";

// صفحة الطالب
import StudentDashboard from "./pages/student/StudentDashboard";
import StudentCourses from "./pages/student/StudentCourses";
import StudentClassroom from "./pages/student/StudentClassroom";
import StudentClassroomEntry from "./pages/student/StudentClassroomEntry";
import StudentPrograms from "./pages/student/StudentPrograms";

// لوحات المشرف (Admin) - بدون تغيير
import AdminHome from "./pages/admin/AdminHome";
import AdminUsers from "./pages/admin/AdminUsers";
import AdminTrainers from "./pages/admin/AdminTrainers";
import AdminPrograms from "./pages/admin/AdminPrograms";
import AdminEnrollments from "./pages/admin/AdminEnrollments";
import AdminWorkshops from "./pages/admin/AdminWorkshops";
import AdminSessions from "./pages/admin/AdminSessions";
import AdminBookings from "./pages/admin/AdminBookings";
import AdminPayments from "./pages/admin/AdminPayments";
import AdminGallery from "./pages/admin/AdminGallery";
import AdminMessages from "./pages/admin/AdminMessages";
import AdminNotifications from "./pages/admin/AdminNotifications";
import AdminSettings from "./pages/admin/AdminSettings";

document.documentElement.dir = "rtl";
document.documentElement.lang = "ar";

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError } = useAuth();

  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-4 border-border border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (authError?.type === "user_not_registered") {
    return <UserNotRegisteredError />;
  }

  if (authError?.type === "auth_required") {
    return <Navigate to="/login" replace />;
  }

  return (
    <Routes>
      {/* الموقع العام + صفحات الطالب بنمط Udemy (نفس الهيدر والتنقل بعد تسجيل الدخول) */}
      <Route element={<SiteLayout />}>
        <Route path="/" element={<Landing />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/programs" element={<ProgramsPage />} />
        <Route path="/programs/:id" element={<ProgramDetailsPage />} />
        <Route path="/other-programs" element={<OtherPrograms />} />
        <Route path="/trainers/:trainerId" element={<TrainerDetailsPage />} />
        <Route path="/workshops" element={<WorkshopsPage />} />
        <Route path="/workshops/:id" element={<WorkshopDetailsPage />} />
        <Route path="/live" element={<LivePage />} />
        <Route path="/gallery" element={<GalleryPage />} />
        <Route path="/contact" element={<ContactPage />} />

        <Route
          element={
            <ProtectedRoute
              unauthenticatedElement={<Navigate to="/login" replace />}
            />
          }
        >
          <Route element={<RoleGate allow={["student"]} />}>
            <Route path="/student/dashboard" element={<StudentDashboard />} />
            <Route path="/student/courses" element={<StudentCourses />} />
            <Route path="/student/programs" element={<StudentPrograms />} />
            <Route
              path="/student/classroom"
              element={<StudentClassroomEntry />}
            />
            <Route
              path="/student/classroom/:enrollmentId"
              element={<StudentClassroom />}
            />
          </Route>
        </Route>
      </Route>

      {/* صفحات الدخول */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* الصفحات المحمية (المدرب والمشرف والقاعة المباشرة) */}
      <Route
        element={
          <ProtectedRoute
            unauthenticatedElement={<Navigate to="/login" replace />}
          />
        }
      >
        <Route path="/post-login" element={<PostLogin />} />
        <Route path="/trainer/register" element={<TrainerRegister />} />
        <Route path="/classroom/:id" element={<Classroom />} />

        {/* لوحة تحكم المشرف (Admin) */}
        <Route element={<RoleGate allow={["admin"]} />}>
          <Route element={<AppLayout />}>
            <Route path="/admin" element={<AdminHome />} />
            <Route path="/admin/users" element={<AdminUsers />} />
            <Route path="/admin/trainers" element={<AdminTrainers />} />
            <Route path="/admin/programs" element={<AdminPrograms />} />
            <Route path="/admin/enrollments" element={<AdminEnrollments />} />
            <Route path="/admin/workshops" element={<AdminWorkshops />} />
            <Route path="/admin/sessions" element={<AdminSessions />} />
            <Route path="/admin/bookings" element={<AdminBookings />} />
            <Route path="/admin/payments" element={<AdminPayments />} />
            <Route path="/admin/gallery" element={<AdminGallery />} />
            <Route path="/admin/messages" element={<AdminMessages />} />
            <Route
              path="/admin/notifications"
              element={<AdminNotifications />}
            />
            <Route path="/admin/settings" element={<AdminSettings />} />
          </Route>
        </Route>

        {/* لوحة تحكم المدرب (Trainer) */}
        <Route element={<RoleGate allow={["trainer"]} />}>
          <Route element={<AppLayout />}>
            <Route path="/trainer" element={<TrainerDashboard />} />
            <Route path="/trainer/profile" element={<TrainerProfile />} />
            <Route path="/trainer/enrollments" element={<TrainerEnrollments />} />
            <Route path="/trainer/book" element={<TrainerBook />} />
            <Route path="/trainer/bookings" element={<TrainerBookings />} />
            <Route path="/trainer/sessions" element={<TrainerSessions />} />
            <Route path="/trainer/programs" element={<TrainerPrograms />} />
            <Route path="/trainer/payments" element={<TrainerPayments />} />
            <Route
              path="/trainer/notifications"
              element={<TrainerNotifications />}
            />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};

function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  );
}

export default App;