import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { finishPhotosStep } from "@/features/projects/photos/actions";
import { PhotoUploader, type RoomImageView } from "@/features/projects/photos/photo-uploader";
import { getOwnedProject } from "@/features/projects/queries";
import { WizardSteps } from "@/features/projects/wizard-steps";
import { ROOM_IMAGE } from "@/lib/images/constraints";

export const metadata: Metadata = { title: "صور المطبخ" };

const tips = [
  "صوّر في إضاءة النهار وافتح الستائر.",
  "صورة شاملة من زاوية الباب، وصورة لكل جدار.",
  "أظهر النوافذ والأبواب ومواقع الماء والغاز.",
  "أزل الأغراض من الأسطح قدر الإمكان.",
];

export default async function PhotosStepPage({ params, searchParams }: PageProps<"/account/projects/[projectId]/photos">) {
  const { projectId } = await params;
  const { error } = await searchParams;
  const { profile, project, supabase } = await getOwnedProject(projectId, `/account/projects/${projectId}/photos`);

  const { data: rows } = await supabase
    .from("room_images")
    .select("id, storage_path, width, height")
    .eq("project_id", projectId)
    .eq("kind", "room")
    .order("sort_order")
    .order("created_at");

  // روابط موقعة قصيرة الأجل — الحاوية خاصة
  const paths = (rows ?? []).map((r) => r.storage_path);
  const { data: signed } = paths.length
    ? await supabase.storage.from(ROOM_IMAGE.bucket).createSignedUrls(paths, 60 * 60)
    : { data: [] };
  const urlByPath = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const images: RoomImageView[] = (rows ?? []).map((r) => ({
    id: r.id,
    url: urlByPath.get(r.storage_path) ?? null,
    width: r.width,
    height: r.height,
  }));
  const enough = images.length >= ROOM_IMAGE.minCount;

  return (
    <div className="container-page max-w-3xl py-8 sm:py-12">
      <Link href={`/account/projects/${projectId}`} className="text-sm text-muted-foreground hover:text-foreground">
        → {project.name}
      </Link>
      <div className="mt-4">
        <WizardSteps current={2} />
      </div>
      <div className="mt-8">
        <p className="eyebrow">الخطوة 2</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">صور المطبخ</h1>
        <p className="mt-2 text-muted-foreground">
          ارفع من {ROOM_IMAGE.minCount} إلى {ROOM_IMAGE.maxCount} صور للمطبخ الحالي أو المساحة الفارغة. نضغطها تلقائياً
          ونحفظها في تخزين خاص.
        </p>
      </div>

      <ul className="mt-6 grid gap-2 rounded-2xl bg-secondary p-4 text-sm text-muted-foreground sm:grid-cols-2">
        {tips.map((t) => (
          <li key={t} className="flex gap-2">
            <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
            {t}
          </li>
        ))}
      </ul>

      {error === "min" ? (
        <p role="alert" className="mt-6 rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
          أضف {ROOM_IMAGE.minCount} صور على الأقل للمتابعة.
        </p>
      ) : null}

      <div className="mt-6">
        <PhotoUploader
          projectId={projectId}
          customerId={profile.id}
          images={images}
          consented={Boolean(project.photo_consent_at)}
        />
      </div>

      <form action={finishPhotosStep} className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-between">
        <input type="hidden" name="projectId" value={projectId} />
        <Button asChild variant="secondary" size="lg" className="border-border">
          <Link href="/account">حفظ والعودة لاحقاً</Link>
        </Button>
        <Button type="submit" size="lg" disabled={!enough}>
          التالي: المقاسات
        </Button>
      </form>
    </div>
  );
}
