-- =============================================================================
-- معمار المنزل — 0012: حفظ لقطات العرض بالواقع المعزز
-- العميل يلتقط صورة لمطبخه المقترح فوق الكاميرا ويحفظها في مشروعه.
-- تُخزن في حاوية generated-designs تحت مجلده، وتُسجل في generated_designs
-- بمزود 'ar_snapshot' (ليست ناتج ذكاء اصطناعي).
-- =============================================================================

-- رفع اللقطات: داخل مجلد العميل ولمشروع يملكه فقط
create policy ar_snapshots_owner_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'generated-designs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[2] = 'ar'
    and private.owns_project(private.try_uuid((storage.foldername(name))[3]))
  );
create policy ar_snapshots_owner_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'generated-designs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[2] = 'ar'
  );

-- تسجيل اللقطة: العميل يسجل لقطات مشروعه فقط، ولا يستطيع انتحال ناتج ذكاء اصطناعي
create policy generated_designs_owner_ar_insert on public.generated_designs for insert to authenticated
  with check (
    provider = 'ar_snapshot'
    and status = 'succeeded'
    and customer_id = (select auth.uid())
    and private.owns_project(project_id)
    and storage_path like (select auth.uid())::text || '/ar/' || project_id::text || '/%'
    and exists (
      select 1 from public.design_sessions s
      where s.id = design_session_id and s.project_id = generated_designs.project_id
    )
  );
create policy generated_designs_owner_ar_delete on public.generated_designs for delete to authenticated
  using (provider = 'ar_snapshot' and customer_id = (select auth.uid()));
