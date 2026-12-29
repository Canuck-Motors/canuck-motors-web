-- Keep warranty evidence private. Octet-stream is for encrypted upload fragments only.
update storage.buckets
set file_size_limit = 6000000,
    allowed_mime_types = array_append(array_remove(allowed_mime_types,'application/octet-stream'),'application/octet-stream')
where id='warranty-private' and public=false;
