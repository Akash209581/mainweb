"use client";

import { useCallback, useEffect, useState } from "react";

interface Challenge {
  a: number;
  b: number;
  token: string;
}

/**
 * Signed verification question, submitted with the surrounding form as
 * `captchaToken` and `captchaAnswer`. Change `key` to request a new question.
 */
export function VerificationChallenge({
  labelClassName,
  inputClassName
}: {
  labelClassName?: string;
  inputClassName?: string;
}) {
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [failed, setFailed] = useState(false);
  const [answer, setAnswer] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    setChallenge(null);
    setFailed(false);
    setAnswer("");
    try {
      const response = await fetch("/ICGIT/api/challenge", { cache: "no-store", signal });
      if (!response.ok) throw new Error("Verification unavailable");
      setChallenge(await response.json());
    } catch {
      if (!signal?.aborted) setFailed(true);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  return (
    <div>
      <label className={labelClassName}>
        {challenge
          ? `Verification: what is ${challenge.a} + ${challenge.b}?`
          : failed
            ? "Verification could not be loaded."
            : "Loading verification…"}
        <input
          required
          name="captchaAnswer"
          inputMode="numeric"
          autoComplete="off"
          maxLength={2}
          disabled={!challenge}
          value={answer}
          onChange={(event) => setAnswer(event.target.value)}
          className={inputClassName}
        />
      </label>
      <input type="hidden" name="captchaToken" value={challenge?.token ?? ""} />
      <button type="button" className="mt-1 text-xs underline" onClick={() => void load()}>
        New question
      </button>
    </div>
  );
}
