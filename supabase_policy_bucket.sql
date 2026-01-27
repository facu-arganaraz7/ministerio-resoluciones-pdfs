create policy "Lectura pública de PDFs"
on storage.objects for select
to public
using (bucket_id = 'resoluciones-pdfs');

create policy "Empleados pueden subir PDFs"
on storage.objects for insert
to authenticated
with check (bucket_id = 'resoluciones-pdfs');

create policy "Empleados pueden eliminar PDFs"
on storage.objects for delete
to authenticated
using (bucket_id = 'resoluciones-pdfs');