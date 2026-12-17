import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import type { TopicInputType, TopicType, WordType } from "shared/schema";
import { electrobun } from "@/lib/electrobun";
import TopicPage from "./TopicPage";

export default function ConnectedTopicPage() {
  const [topics, setTopics] = useState<TopicType[]>([]);
  const [words, setWords] = useState<WordType[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const navigate = useNavigate();
  const rpc = electrobun.rpc;

  useEffect(() => {
    let active = true;

    async function loadTopics() {
      try {
        if (!rpc) throw new Error("Bun RPC is not available");
        const [topicResult, wordResult] = await Promise.all([
          rpc.request.getTopics({}),
          rpc.request.getWords({}),
        ]);
        if (active) {
          setTopics(topicResult);
          setWords(wordResult);
        }
      } catch (error) {
        if (active) {
          setLoadError(error instanceof Error ? error.message : String(error));
        }
      }
    }

    void loadTopics();
    return () => {
      active = false;
    };
  }, []);

  async function createTopic(input: TopicInputType) {
    
    if (!rpc) throw new Error("Bun RPC is not available");
    const created = await rpc.request.createTopic(input);
    setTopics((current) => [...current, created]);
    setLoadError(null);
  }

  async function updateTopics(id: number, input: TopicInputType) {
    
    if (!rpc) throw new Error("Bun RPC is not available");
    await rpc.request.updateTopics({ id, input });
    setTopics((current) =>
      current.map((topic) => (topic.id === id ? { ...topic, ...input } : topic)),
    );
    setLoadError(null);
  }
  async function deleteTopic(id: number, moveToId: number | null) {
    if (!rpc) throw new Error("Bun RPC is not available");
    await rpc.request.deleteTopic({ id, moveToId });
    setTopics((current) => {
      const deleted = current.find((topic) => topic.id === id);
      return current
        .filter((topic) => topic.id !== id)
        .map((topic) =>
          topic.id === moveToId && deleted
            ? {
                ...topic,
                wordCount: topic.wordCount + deleted.wordCount,
                audioCount: (topic.audioCount ?? 0) + (deleted.audioCount ?? 0),
              }
            : topic,
        );
    });
    setLoadError(null);
  }

  return (
    <>
      {loadError && (
        <p role="alert" className="p-3 text-sm text-[#a3261d]">
          Could not load topics: {loadError}
        </p>
      )}
      <TopicPage
        topics={topics}
        words={words}
        onCreate={createTopic}
        onUpdate={updateTopics}
        onDelete={deleteTopic}
        onViewWords={(topicId) => {
          const selectedTopic = topics.find((topic) => topic.id === topicId);
          navigate("/teacher-page/vocabulary", {
            state: {
              viewTopicId: topicId,
              viewTopicName: selectedTopic?.name,
            },
          });
        }}
        onAddWord={(topicId) =>
          navigate("/teacher-page/vocabulary", { state: { addWordTopicId: topicId } })
        }
      />
    </>
  );
}