import {
  RouterProvider,
  createHashRouter,
} from "react-router";
import { ToastContainer } from "react-toastify";
import { Toaster } from "sonner";

import BackgroundMusic from "./BackgroundMusic";
import HomePageLayout from "./layouts/HomePageLayout/HomePageLayout";
import TeacherPageLayout from "./layouts/TeacherPageLayout/TeacherPageLayout";
import VocabularyPage from "./pages/Vocabulary/VocabularyPage";

import GamePage from "./pages/Game/GamePage";
import QuestionSetPage from "./pages/QuestionSet/QuestionSet";
import SettingsPage from "./pages/Settings/SettingsWrapper";
import StudentsPage from "./pages/Students/Students";
import ConnectedTopicPage from "./pages/Topic/ConectedTopic";


export function App() {
  return (
    <>
      <BackgroundMusic />
      <RouterProvider router={router} />
      <Toaster richColors position="top-right" />
      <ToastContainer
        position="top-center"
        theme="light"
        aria-label="Thông báo xác nhận"
      />
      <ToastContainer
        containerId="question-set-delete"
        position="top-center"
        theme="light"
        className="question-set-delete-toast-container"
        toastClassName="question-set-delete-toast"
        aria-label="Xác nhận xóa bộ câu hỏi"
      />
    </>
  );
}



const router = createHashRouter([
  {
    path: "play",
    Component: GamePage,
  },
  {
    path: "/",
    Component: HomePageLayout,
  },
  {
    path: "teacher-page",
    Component: TeacherPageLayout,
    children: [
      {
        index: true,
        element: <ConnectedTopicPage />,
      },
      {
        path: "topic",
        element: <ConnectedTopicPage />,
      },
      { path: "vocabulary", Component: VocabularyPage},
      { path: "question-sets", Component: QuestionSetPage},
      // { path: "students", Component: StudentsPage},
      { path: "settings", Component: SettingsPage}
    ]
  }
]);
