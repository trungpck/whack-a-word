import { electrobun } from "@/lib/electrobun";
import type { QuestionSetApi } from "shared/schema";

export const questionSetApi: QuestionSetApi = {
  listSets: () => {
    const rpc = electrobun.rpc;
    if (!rpc) throw new Error("Bun RPC is not available");
    return rpc.request.listQuestionSets({});
  },
  listTopics: () => {
    const rpc = electrobun.rpc;
    if (!rpc) throw new Error("Bun RPC is not available");
    return rpc.request.getTopics({});
  },
  listWords: (filter) => {
    const rpc = electrobun.rpc;
    if (!rpc) throw new Error("Bun RPC is not available");
    return rpc.request.listQuestionSetWords(filter);
  },
  loadSet: (id) => {
    const rpc = electrobun.rpc;
    if (!rpc) throw new Error("Bun RPC is not available");
    return rpc.request.loadQuestionSet({ id });
  },
  saveSet: (set) => {
    const rpc = electrobun.rpc;
    if (!rpc) throw new Error("Bun RPC is not available");
    return rpc.request.saveQuestionSet(set);
  },
  deleteSet: (id) => {
    const rpc = electrobun.rpc;
    if (!rpc) throw new Error("Bun RPC is not available");
    return rpc.request.deleteQuestionSet({ id });
  },
};
