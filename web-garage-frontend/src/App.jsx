import React, { Suspense, lazy } from 'react';
import { Routes, Route, BrowserRouter as Router } from 'react-router-dom';

import { UserProvider } from './context/UserContext.jsx'; 
// Import your components
import ProfilePage from './components/Profile/Profile.jsx'; // 1. Import the new Profile component
import LandingPage from './components/LandingPage/LandingPage.jsx';
import SchoolDashboard from './components/SchoolDashboard/SchoolDashboard.jsx';
import SchoolSignUp from './components/SchoolSignUp/SchoolSignUp.jsx';
import StudentSignUp from './components/StudentSignUp/StudentSignUp.jsx';
import LoginForm from './components/LoginForm/LoginForm.jsx';
import StudentDashboard from './components/StudentDashboard/StudentDashboard.jsx'; // Your new dashboard
import TeacherDashboard from './components/TeacherDashboard/TeacherDashboard.jsx'; // Example for another dashboard
import ProtectedRoute from './components/ProtectedRoute.jsx'; // The guard
import Leaderboard from './components/LeaderBoard/LeaderBoard.jsx';
import TeacherSignUp from './components/TeacherSignUp/TeacherSignUp.jsx';
import NotificationsPage from './components/NotificationsPage/NotificationsPage.jsx';
import RoleSelection from './components/RoleSelection/RoleSelection.jsx';
import GameShell from './games/GameShell.jsx';
import ErrorBoundary from './components/layout/ErrorBoundary.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import ChatPage from './pages/ChatPage.jsx';
import StudyTasksPage from './pages/StudyTasksPage.jsx';
import StudyHome from './pages/study/StudyHome.jsx';
import ChapterOverview from './pages/study/ChapterOverview.jsx';
import CardReader from './pages/study/CardReader.jsx';
import StudentTasksPage from './pages/tasks/StudentTasksPage.jsx';
import StudentTaskDetail from './pages/tasks/StudentTaskDetail.jsx';

const StyleGuide = import.meta.env.DEV
  ? lazy(() => import('./pages/StyleGuide.jsx'))
  : null;

function App() {
  return (
  <Router>
    <UserProvider>
    <ErrorBoundary>
    <Routes>
      {/* --- Public Routes ---*/}
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginForm />} />
      <Route path="/signup" element={<RoleSelection />} />
      <Route path="/signup/student" element={<StudentSignUp />} />
      <Route path="/signup/teacher" element={<TeacherSignUp />} />
      <Route path="/signup/school" element={<SchoolSignUp />} />

      {/* --- Protected Routes --- */}
      <Route element={<ProtectedRoute />}>
        <Route path="/student-dashboard" element={<StudentDashboard />} />
        <Route path="/teacher-dashboard" element={<TeacherDashboard />} />
        <Route path="/school-dashboard" element={<SchoolDashboard />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/student/leaderboard" element={<Leaderboard />}/>
        <Route path="/student/play/:gameId" element={<GameShell />} />
        <Route path="/student/study" element={<StudyHome />} />
        <Route path="/student/study/:chapterId" element={<ChapterOverview />} />
        <Route path="/student/study/:chapterId/card/:order" element={<CardReader />} />
        <Route path="/student/study/:chapterId/complete" element={<CardReader forceChapterComplete />} />
        <Route path="/student/tasks" element={<StudentTasksPage />} />
        <Route path="/student/tasks/:taskId" element={<StudentTaskDetail />} />
        <Route path="/student/study-tasks" element={<StudyTasksPage />} />
        <Route path="/chat" element={<ChatPage />} />
      </Route>

      {import.meta.env.DEV && StyleGuide && (
        <Route
          path="/styleguide"
          element={
            <Suspense fallback={<div className="p-6 text-text">Loading styleguide...</div>}>
              <StyleGuide />
            </Suspense>
          }
        />
      )}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </ErrorBoundary>
    </UserProvider>
  </Router>
  );
}

export default App;
