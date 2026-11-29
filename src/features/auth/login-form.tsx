"use client";

import { useActionState, useState } from "react";
import { Mail, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { CredentialMethod } from "@/lib/auth/methods";
import { cn } from "@/lib/utils";
import { formatSaudiMobile } from "@/lib/validation/phone";
import { authStep, type AuthFormState } from "./actions";

const METHOD_LABELS: Record<CredentialMethod, { label: string; icon: typeof Mail }> = {
  phone: { label: "رقم الجوال", icon: Smartphone },
  email: { label: "البريد الإلكتروني", icon: Mail },
};

export function LoginForm({ next, methods }: { next: string; methods: CredentialMethod[] }) {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(authStep, {
    step: "request",
    channel: methods[0],
  });
  const [selected, setSelected] = useState<CredentialMethod>(methods[0]);
  // بعد أي رد من الخادم نعرض القناة التي أرسلها
  const channel = state.error || state.step === "verify" ? state.channel : selected;

  if (state.step === "verify" && state.identifier && state.channel === "email") {
    return <EmailSentStep state={state} action={action} pending={pending} next={next} />;
  }

  if (state.step === "verify" && state.identifier) {
    const shown = state.channel === "phone" ? formatSaudiMobile(state.identifier) : state.identifier;
    return (
      <form action={action} className="flex flex-col gap-5" key={`verify-${state.channel}`}>
        <input type="hidden" name="intent" value="verify" />
        <input type="hidden" name="channel" value={state.channel} />
        <input type="hidden" name="identifier" value={state.identifier} />
        <input type="hidden" name="next" value={next} />
        <p className="text-sm text-muted-foreground">
          {state.info ?? "أدخل رمز التحقق"}{" "}
          <span dir="ltr" className="font-medium text-foreground">
            {shown}
          </span>
        </p>
        <Field id="token" label="رمز التحقق" error={state.error}>
          <Input
            name="token"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9٠-٩]{6,10}"
            maxLength={10}
            dir="ltr"
            autoFocus
            className="h-14 text-center text-2xl tracking-[0.4em]"
            required
          />
        </Field>
        <Button type="submit" size="lg" loading={pending}>
          تأكيد الدخول
        </Button>
        <button
          type="submit"
          formNoValidate
          name="intent"
          value="request"
          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          إعادة إرسال الرمز
        </button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {methods.length > 1 ? (
        <div role="tablist" aria-label="طريقة الدخول" className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1">
          {methods.map((m) => {
            const Icon = METHOD_LABELS[m].icon;
            const active = channel === m;
            return (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelected(m)}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2 rounded-lg text-sm font-medium text-muted-foreground transition-colors",
                  active && "bg-card text-foreground shadow-sm",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {METHOD_LABELS[m].label}
              </button>
            );
          })}
        </div>
      ) : null}

      <form action={action} className="flex flex-col gap-5" key={`request-${channel}`} noValidate>
        <input type="hidden" name="intent" value="request" />
        <input type="hidden" name="channel" value={channel} />
        <input type="hidden" name="next" value={next} />
        {channel === "phone" ? (
          <Field id="identifier" label="رقم الجوال" hint="سنرسل لك رمز تحقق برسالة نصية" error={state.error}>
            <Input
              name="identifier"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="05XXXXXXXX"
              dir="ltr"
              defaultValue={state.channel === "phone" ? state.raw : undefined}
              className="text-end text-lg"
              required
            />
          </Field>
        ) : (
          <Field id="identifier" label="البريد الإلكتروني" hint="سنرسل لك رابط دخول على بريدك" error={state.error}>
            <Input
              name="identifier"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="name@example.com"
              dir="ltr"
              defaultValue={state.channel === "email" ? state.raw : undefined}
              className="text-end text-lg"
              required
            />
          </Field>
        )}
        <Button type="submit" size="lg" loading={pending}>
          {channel === "email" ? "إرسال رابط الدخول" : "إرسال رمز التحقق"}
        </Button>
      </form>
    </div>
  );
}

/** بعد إرسال البريد: الرابط هو الطريق الأساسي، والرمز خيار إن احتوت الرسالة عليه */
function EmailSentStep({
  state,
  action,
  pending,
  next,
}: {
  state: AuthFormState;
  action: (formData: FormData) => void;
  pending: boolean;
  next: string;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card p-6 text-center">
        <span className="grid size-12 place-items-center rounded-xl bg-[var(--green-tint)] text-primary">
          <Mail className="size-6" aria-hidden />
        </span>
        <p className="font-semibold">تحقق من بريدك</p>
        <p className="text-sm text-muted-foreground">
          أرسلنا رابط الدخول إلى{" "}
          <span dir="ltr" className="font-medium text-foreground">
            {state.identifier}
          </span>
        </p>
        <p className="text-xs leading-6 text-muted-foreground">
          افتح الرابط من هذا الجهاز والمتصفح نفسه. إن لم تجد الرسالة فتحقق من مجلد الرسائل غير المرغوبة.
        </p>
      </div>

      <details className="group rounded-xl border border-border px-4 [&_summary::-webkit-details-marker]:hidden" open={Boolean(state.error)}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center text-sm font-medium text-primary">
          وصلك رمز من أرقام بدل الرابط؟
        </summary>
        <form action={action} className="flex flex-col gap-4 pb-4">
          <input type="hidden" name="intent" value="verify" />
          <input type="hidden" name="channel" value="email" />
          <input type="hidden" name="identifier" value={state.identifier} />
          <input type="hidden" name="next" value={next} />
          <Field id="token" label="رمز التحقق" error={state.error}>
            <Input
              name="token"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={10}
              dir="ltr"
              className="h-14 text-center text-2xl tracking-[0.4em]"
            />
          </Field>
          <Button type="submit" loading={pending}>
            تأكيد الدخول
          </Button>
        </form>
      </details>

      <form action={action}>
        <input type="hidden" name="intent" value="request" />
        <input type="hidden" name="channel" value="email" />
        <input type="hidden" name="identifier" value={state.identifier} />
        <input type="hidden" name="next" value={next} />
        <button type="submit" className="w-full text-sm font-medium text-primary underline-offset-4 hover:underline">
          إعادة إرسال الرابط
        </button>
      </form>
    </div>
  );
}
