// Keeps saved progress pointed at the signed-in account: on sign-in it merges
// this browser's progress with the account's, and it pushes again when the
// browser comes back online. Renders nothing.

import { useEffect, useRef } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { markReady, setAccountId } from "../../lib/progress/account";
import { forgetStudyCopy, syncStudy } from "../../lib/progress/study";
import { forgetLastCanvas } from "../../lib/sysdesign/canvas/saved";
import { forgetAccountCopy, syncProblems } from "../../lib/sysdesign/problems/progress";

export default function ProgressSync() {
  const { user, isLoading } = useAuth();
  const id = user?.id ?? null;
  const last = useRef<string | null>(null);

  useEffect(() => {
    // Until auth has loaded, the visitor may yet turn out to be signed in.
    if (isLoading) return;
    const before = last.current;
    last.current = id;
    setAccountId(id);
    if (before && before !== id) {
      forgetAccountCopy(before);
      forgetLastCanvas(before);
      forgetStudyCopy(before);
    }
    if (id) void Promise.allSettled([syncProblems(), syncStudy()]).then(() => markReady(id));
  }, [id, isLoading]);

  useEffect(() => {
    // A full sync, not just a push: it also brings in guest progress a sign-in could not merge while offline.
    const online = () => {
      void syncProblems();
      void syncStudy();
    };
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, []);

  return null;
}
