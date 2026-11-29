import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, CircleCheck } from "lucide-react";
import { PROJECT_STATUS_LABELS, PROPERTY_TYPE_LABELS, WIZARD_STEPS, WORK_TYPE_LABELS, stepHref } from "@/features/projects/labels";
import { WizardSteps } from "@/features/projects/wizard-steps";
import { requireUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "تفاصيل المشروع" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ProjectPage({ params, searchParams }: PageProps<"/account/projects/[projectId]">) {
  const { projectId } = await params;
  const { created, saved } = await searchParams;
  await requireUser(`/account/projects/${projectId}`);
  if (!UUID.test(projectId)) notFound();

  // RLS: يعيد المشروع فقط إن كان المستخدم يملك صلاحية رؤيته
  const supabase = await createClient();
  const { data: project } = await supabase
    .from("projects")
    .select("id, name, city, district, property_type, work_type, description, status, current_step, created_at")
    .eq("id", projectId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!project) notFound();

  const details = [
    ["المدينة", project.city],
    ["الحي", project.district ?? "—"],
    ["نوع العقار", PROPERTY_TYPE_LABELS[project.property_type]],
    ["نوع العمل", WORK_TYPE_LABELS[project.work_type]],
    ["الحالة", PROJECT_STATUS_LABELS[project.status]],
    ["تاريخ الإنشاء", formatDate(project.created_at)],
  ];

  return (
    <div className="container-page max-w-3xl py-8 sm:py-12">
      <Link href="/account" className="text-sm text-muted-foreground hover:text-foreground">
        → مشاريعي
      </Link>
      <div className="mt-4">
        <WizardSteps current={project.current_step} />
      </div>
      {created || saved ? (
        <p role="status" className="mt-6 flex items-center gap-2 rounded-xl bg-[var(--green-tint)] px-4 py-3 text-sm text-primary">
          <CircleCheck className="size-5" aria-hidden />
          {saved === "measurements" ? "حُفظت المقاسات. الخطوة التالية قيد الإطلاق." : "تم حفظ مشروعك. يمكنك العودة لإكماله في أي وقت."}
        </p>
      ) : null}
      <h1 className="mt-6 text-2xl font-bold sm:text-3xl">{project.name}</h1>
      {project.description ? <p className="mt-2 text-muted-foreground">{project.description}</p> : null}

      <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-3">
        {details.map(([k, v]) => (
          <div key={k} className="bg-card p-4">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="mt-1 font-medium">{v}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-8 flex flex-col gap-3">
        <h2 className="font-semibold">خطوات التصميم</h2>
        <ol className="flex flex-col gap-2">
          {WIZARD_STEPS.map((label, idx) => {
            const n = idx + 1;
            const href = n === 1 ? null : stepHref(project.id, n);
            const done = n < project.current_step;
            const current = n === project.current_step;
            const reachable = href && n <= project.current_step;
            return (
              <li key={label}>
                {reachable ? (
                  <Link
                    href={href}
                    className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 hover:shadow-sm"
                  >
                    <span className="flex items-center gap-3">
                      <StepBadge n={n} done={done} current={current} />
                      <span className="font-medium">{label}</span>
                    </span>
                    <span className="text-sm text-primary">{done ? "تعديل" : "متابعة"}</span>
                  </Link>
                ) : (
                  <div className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-dashed border-border px-4 text-muted-foreground">
                    <span className="flex items-center gap-3">
                      <StepBadge n={n} done={n === 1} current={false} />
                      <span>{label}</span>
                    </span>
                    <span className="text-xs">{n === 1 ? "مكتملة" : href ? "" : "قريباً"}</span>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

function StepBadge({ n, done, current }: { n: number; done: boolean; current: boolean }) {
  return (
    <span
      className={
        done
          ? "grid size-8 place-items-center rounded-full bg-primary text-primary-foreground"
          : current
            ? "grid size-8 place-items-center rounded-full border-2 border-primary text-sm font-semibold text-primary"
            : "grid size-8 place-items-center rounded-full border border-border text-sm"
      }
      aria-hidden
    >
      {done ? <Check className="size-4" /> : n}
    </span>
  );
}
