import "./HomePage.css";
import { Button } from "@/components/ui/button";
import { RiSettings2Line, RiPlayCircleFill } from "@remixicon/react";
import { useNavigate } from "react-router";


export default function HomePage() {
  const navigation = useNavigate();
  return (
    <main className="home-page">

      <div className="user-and-settings">

        <Button className="settings-button" variant="ghost" size="icon" onClick={() => navigation("teacher-page")}>
          <RiSettings2Line className="size-6" />
        </Button>
      </div>
      <div className="home-play-area">
        <Button className="play-button" variant="ghost" size="lg" onClick={() => navigation("/play")}>
          <div className="play-button-icon"><RiPlayCircleFill className="size-10" /></div>
          <p className="play-button-text">Bắt đầu chơi</p>
        </Button>
      </div>

    </main>
  );
}
