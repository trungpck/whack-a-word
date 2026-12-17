import * as React from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { useLocation, useNavigate } from "react-router";
import { Book, SixteenthNotes, DatabasePlus, QuestionMark, FolderUsers, Cog, SquareArrowLeftExit, BookmarkPlus } from "lucide-react";


const items = [
  { title: "Chủ đề", href: "topic", icon: <BookmarkPlus className="size-5" /> },
  { title: "Từ vựng", href: "vocabulary", icon: <Book className="size-5" /> },
  // { title: "Âm thanh", href: "audio", icon: <SixteenthNotes className="size-5" /> },
  // { title: "Nhập hàng loạt", href: "bulk-import", icon: <DatabasePlus className="size-5" /> },
  { title: "Bộ câu hỏi", href: "question-sets", icon: <QuestionMark className="size-5" /> },
  // { title: "Học sinh", href: "students", icon: <FolderUsers className="size-5" /> },
  { title: "Cài đặt", href: "settings", icon: <Cog className="size-5" /> },
  { title: "Trở về", href: "/", icon: <SquareArrowLeftExit className="size-5" /> },

]

export function AppSidebar({
  ...props
}: React.ComponentProps<typeof Sidebar>) {
  const navigation = useNavigate();
  const location = useLocation();
  const handleOnClick = (e: string) => {
    if (e === "/") {
      navigation("/")
      return
    }
    navigation(`/teacher-page/${e}`)
  }
  return (
    <Sidebar
      {...props}
      className="border-r border-[#e4e4de] bg-[#f6f6f4]"
    >
      <SidebarHeader className="px-[35px] pb-0 pt-[26px] group-data-[collapsible=icon]:hidden">
        <h1 className="font-display text-[24px] font-extrabold leading-[1.1] text-[#1f7a2e]">
          Whack-a-Word
        </h1>
        <p className="mt-1 text-sm font-semibold text-[#5b6270]">
          Chế độ giáo viên
        </p>
      </SidebarHeader>

      <SidebarContent className="px-[19px] pt-[22px] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden group-data-[collapsible=icon]:px-2">
        <SidebarGroup className="p-0">
          <SidebarGroupContent>
            <SidebarMenu className="gap-0">
              {items.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    onClick={()=> handleOnClick(item.href)}
                    isActive={
                      item.href === "topic"
                        ? location.pathname === "/teacher-page" ||
                          location.pathname === "/teacher-page/topic"
                        : location.pathname === `/teacher-page/${item.href}`
                    }
                    className="h-12 rounded-[14px] px-4 text-[17px] font-bold text-[#5b6270]
                      group-data-[collapsible=icon]:justify-center
                      hover:bg-[#ecece8] hover:text-[#5b6270]
                      data-[active=true]:bg-[#dcf0d4] data-[active=true]:font-bold data-[active=true]:text-[#258343]"
                  >
                  <span className="flex shrink-0 items-center justify-center [&>svg]:shrink-0">{item.icon}</span>
                  <span className="group-data-[collapsible=icon]:hidden">{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  )
}
