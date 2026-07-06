import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client.js";
import { toast } from "../components/Toaster.js";

type RepoAction = "open-vscode" | "open-terminal" | "open-file-manager";

const actionLabel: Record<RepoAction, string> = {
  "open-vscode": "editor",
  "open-terminal": "terminal",
  "open-file-manager": "files",
};

export function useRepoAction(repoId: string) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (action: RepoAction) =>
      api(`/api/repos/${repoId}/${action}`, { method: "POST" }),
    onSuccess: (_data, action) => {
      qc.invalidateQueries({ queryKey: ["repo-events", repoId] });
      qc.invalidateQueries({ queryKey: ["repos"] });
      toast(`Opened ${actionLabel[action]}.`);
    },
    onError: (error) => {
      toast(`Could not open repo. ${error.message}`);
    },
  });
}
