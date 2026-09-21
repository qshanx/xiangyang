CREATE SCHEMA rag;
INSERT INTO public.users(username,password,name,updated_at) VALUES('rag-cutover-fixture','not-a-real-password','Fixture',now());
INSERT INTO public.textbooks(name) VALUES('Rag cutover textbook');
INSERT INTO public.knowledge_bases(name,created_by_id,textbook_id,updated_at) SELECT 'Rag cutover knowledge',u.id,t.id,now() FROM public.users u CROSS JOIN public.textbooks t;
INSERT INTO public.knowledge_documents(knowledge_base_id,file_name,file_type,file_size_bytes,file_path,file_hash,uploaded_by_id,updated_at)
 SELECT kb.id,'fixture.pdf','pdf',10,'fixture.pdf',repeat('a',64),kb.created_by_id,now() FROM public.knowledge_bases kb;
INSERT INTO public.knowledge_chunks(document_id,chunk_index,content,content_hash)
 SELECT id,0,'OLD_FACT',repeat('a',64) FROM public.knowledge_documents;
INSERT INTO public.knowledge_chunks(document_id,chunk_index,content,content_hash)
 SELECT id,1,'DELETED_FACT',repeat('b',64) FROM public.knowledge_documents;
-- A public business FK must follow the live relation OID, not the frozen copy.
CREATE TABLE public.cutover_test_reference(document_id int REFERENCES public.knowledge_documents(id));
INSERT INTO public.cutover_test_reference SELECT id FROM public.knowledge_documents;
CREATE TABLE public.cutover_test_identity(name text PRIMARY KEY,live_oid oid);
INSERT INTO public.cutover_test_identity SELECT c.relname,c.oid FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN('knowledge_documents','knowledge_chunks','textbooks');
