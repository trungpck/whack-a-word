import { ApplicationMenu, BrowserView, BrowserWindow } from "electrobun/bun";
import type { MainRPC } from "shared/rpc";
import type { UpdateWordType } from "shared/schema";
import WordDatabase from "../database/index"
import { saveVocabularyTemplate } from "./excel-handler";
import { questionSetHandler } from "./question-set-handler";
import { topicHandler } from "./topic-handler";
// HMR: use Vite dev server if running, otherwise use bundled views
async function getMainViewUrl(): Promise<string> {
  try {
    const response = await fetch("http://localhost:5173");
    if (response.ok) {
      return "http://localhost:5173";
    }
  } catch {
    // Vite dev server not running, use bundled views
  }
  return "views://mainview/index.html";
}

// Initialize the database
export const wordDatabase = new WordDatabase();


// Define RPC handlers for webview communication
const topicRPC = topicHandler();
const questionSetRPC = questionSetHandler(wordDatabase);

const mainRPC = BrowserView.defineRPC<MainRPC>({
  maxRequestTime: 5000,
  handlers: {
    requests: {
      ping: () => "pong",
      getGreeting: () => "Greetings from the Bun side!",
      ...(topicRPC as object),
      updateWord: (input: UpdateWordType) => wordDatabase.updateWord(input),
      listQuestionSets: questionSetRPC.listQuestionSets,
      listQuestionSetWords: questionSetRPC.listQuestionSetWords,
      loadQuestionSet: questionSetRPC.loadQuestionSet,
      saveQuestionSet: questionSetRPC.saveQuestionSet,
      deleteQuestionSet: questionSetRPC.deleteQuestionSet,
      saveExcelTemplate: ({ topics }: { topics: string[] }) => saveVocabularyTemplate(topics),
      getSettings: () => wordDatabase.getSettings(),
      saveSettings: (patch) => wordDatabase.saveSettings(patch),
      resetSettings: () => wordDatabase.resetSettings(),
      getWords: () =>
        topicRPC.getWords() as {
          id: string;
          word: string;
          meaning: string;
          topic_id: number;
          topic_name: string;
          level: 1 | 2 | 3 | 4 | 5;
          audio_status: "error" | "ready" | "generating" | "missing";
          audio_source: "tts" | "recorded" | "uploaded";
          audio_path: string;
          image_path: string;
          created_at: number;
        }[],
    },
    messages: {
      log: ({ msg }) => {
        console.log("[Webview]:", msg);
      },
    },
  },
});

// Create main window
const mainWindow = new BrowserWindow({
  title: "Whack-A-Word !!",
  url: await getMainViewUrl(),
  frame: {
    width: 1200,
    height: 800,
    x: 100,
    y: 100,
  },
  hidden: true,
  rpc: mainRPC,
});

// Handle window events
mainWindow.on("close", () => {
  console.log("Main window closed");
  wordDatabase.closeConnection();
  process.exit(0);
});

mainWindow.webview.on("dom-ready", () => {
  mainWindow.show();
  mainWindow.maximize();
  console.log("Webview DOM ready");
});


