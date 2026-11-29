"use client";

import { useActionState } from "react";
import { UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { guestLogin, type GuestFormState } from "./actions";

/** زر الدخول كزائر — بلا بريد أو جوال */
export function GuestLogin({ next, primary }: { next: string; primary: boolean }) {
  const [state, action, pending] = useActionState<GuestFormState, FormData>(guestLogin, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="next" value={next} />
      <Button type="submit" size="lg" variant={primary ? "primary" : "secondary"} loading={pending} className="w-full border-border">
        <UserRound aria-hidden />
        الدخول كزائر
      </Button>
      <p className="text-center text-xs leading-6 text-muted-foreground">
        جرّب المنصة دون بريد أو جوال. يُحفظ عملك على هذا المتصفح، ويمكنك ربط بريدك أو جوالك لاحقاً.
      </p>
      {state.error ? (
        <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
