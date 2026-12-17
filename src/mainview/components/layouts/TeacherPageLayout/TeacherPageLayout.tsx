import React from "react";
import TeacherPage from "../../pages/TeacherPage/TeacherPage";
import SideBarLayout from "./SideBarLayout";

export default function TeacherPageLayout() {
  return (
    <div>
      <SideBarLayout children={<TeacherPage />} />
    </div>
  );
}
