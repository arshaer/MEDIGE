-- Apply once as owner in a single transaction after changes 33–35.
CREATE TABLE daily35.edition(
 exam text NOT NULL REFERENCES daily35.course, topic text NOT NULL, version int NOT NULL,
 published timestamptz NOT NULL DEFAULT clock_timestamp(), actor text NOT NULL DEFAULT session_user,
 content jsonb NOT NULL, syllabus jsonb NOT NULL, reason text NOT NULL,
 PRIMARY KEY(exam,topic,version)
);
CREATE FUNCTION daily35.versions(e text,t text) RETURNS SETOF daily35.edition LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,daily35 AS $$
 SELECT a.* FROM daily35.edition a JOIN daily35.course c USING(exam)
 WHERE c.enabled AND a.exam=e AND a.topic=t ORDER BY version DESC
$$;
REVOKE ALL ON FUNCTION daily35.versions(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION daily35.versions(text,text) TO medige_professor35;
CREATE FUNCTION daily35.check_book(b jsonb,t jsonb) RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog,daily35 AS $$
DECLARE ch jsonb; n int:=jsonb_array_length(b->'chapters'); lo int:=(t->>'from')::int; hi int:=(t->>'to')::int; a jsonb;
BEGIN
 IF (words(b->'title') AND words(b->'intro') AND words(b->'prereq') AND n BETWEEN 1 AND 500
 AND jsonb_array_length(b->'visuals')>0 AND jsonb_typeof(b->'edges')='array'
 AND jsonb_array_length(b->'questions')>=2 AND (NOT (b?'external') OR (words(b->'external') AND words(b->'citation') AND b->>'citation' ~ '^https://'))
 AND EXISTS(SELECT FROM jsonb_array_elements(b->'questions') q WHERE q->>1='Richiamo')
 AND EXISTS(SELECT FROM jsonb_array_elements(b->'questions') q WHERE q->>1 IN ('Orale','Scritto'))) IS NOT TRUE THEN RAISE EXCEPTION 'incomplete Mastery'; END IF;
 FOR ch IN SELECT value FROM jsonb_array_elements(b->'chapters') LOOP
  IF (jsonb_array_length(ch)=7 AND jsonb_array_length(ch->1)>0 AND NOT EXISTS(SELECT FROM jsonb_array_elements(ch-1) z WHERE NOT words(z))
   AND NOT EXISTS(SELECT FROM jsonb_array_elements(ch->1) p WHERE jsonb_typeof(p)<>'number' OR p::text !~ '^[0-9]+$' OR p::int NOT BETWEEN lo AND hi)) IS NOT TRUE THEN RAISE EXCEPTION 'chapter or page invalid'; END IF;
 END LOOP;
 FOR a IN SELECT value FROM jsonb_array_elements(b->'edges') LOOP
  IF jsonb_array_length(a)<>2 OR EXISTS(SELECT FROM jsonb_array_elements(a) p WHERE jsonb_typeof(p)<>'number' OR p::text !~ '^[0-9]+$' OR p::int NOT BETWEEN 0 AND n-1) THEN RAISE EXCEPTION 'edge invalid'; END IF;
 END LOOP;
 FOR a IN SELECT value FROM jsonb_array_elements(b->'questions') LOOP
  IF (jsonb_array_length(a)=4 AND jsonb_typeof(a->0)='number' AND a->>0 ~ '^[0-9]+$' AND (a->>0)::int BETWEEN 0 AND n-1 AND NOT EXISTS(SELECT FROM jsonb_array_elements(a-0) z WHERE NOT words(z))) IS NOT TRUE THEN RAISE EXCEPTION 'question invalid'; END IF;
 END LOOP;
 FOR a IN SELECT value FROM jsonb_array_elements(b->'visuals') LOOP
  IF (jsonb_array_length(a)=4 AND words(a->1) AND jsonb_typeof(a->2)='number' AND a->>2 ~ '^[0-9]+$' AND (a->>2)::int BETWEEN lo AND hi
   AND CASE a->>0 WHEN 'path' THEN jsonb_array_length(a->3) BETWEEN 1 AND 16 WHEN 'cycle' THEN jsonb_array_length(a->3)=2 WHEN 'structure' THEN jsonb_array_length(a->3)=5 ELSE false END
   AND NOT EXISTS(SELECT FROM jsonb_array_elements(a->3) z WHERE jsonb_array_length(z)<>2 OR NOT words(z->0) OR NOT words(z->1))) IS NOT TRUE THEN RAISE EXCEPTION 'visual invalid'; END IF;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION daily35.check_book(jsonb,jsonb) FROM PUBLIC;
CREATE OR REPLACE FUNCTION daily35.apply(e text,k text,v int,c jsonb) RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,daily35 AS $$
DECLARE b jsonb; r int; logrow daily35.history; op text:=c->>'op'; tid text:=c->>'topic'; topic jsonb; task jsonb; lesson jsonb; status text; x jsonb; today text:=(now() at time zone 'Europe/Rome')::date::text; done int; lid text; uid text; edition_no int; 
BEGIN
 SELECT body,rev INTO STRICT b,r FROM daily35.course WHERE exam=e AND enabled FOR UPDATE;
 IF (c ? 'topic' AND NOT words(c->'topic')) OR (c ? 'task' AND NOT words(c->'task')) OR k IS NULL OR length(k) NOT BETWEEN 1 AND 120 OR octet_length(c::text)>2000000 THEN RAISE EXCEPTION 'invalid request'; END IF;
 SELECT * INTO logrow FROM daily35.history WHERE exam=e AND request=k;
 IF FOUND THEN
  IF logrow.command IS DISTINCT FROM c THEN RAISE EXCEPTION 'request reused'; END IF;
  RETURN logrow.rev;
 END IF;
 IF r IS DISTINCT FROM v THEN RAISE EXCEPTION 'stale revision'; END IF;
 SELECT value INTO topic FROM jsonb_array_elements(b#>'{plan,items}') WHERE value->>'id'=tid;
 IF op IN ('plan','propose','accept') THEN
  IF (op='plan')=(b ? 'plan') THEN RAISE EXCEPTION 'invalid planning phase'; END IF;
  IF op='accept' AND (c->>'proposal' IS NULL OR c->>'proposal' IS DISTINCT FROM b->>'proposalId') THEN RAISE EXCEPTION 'unknown proposal'; END IF;
  x:=CASE WHEN op='accept' THEN b->'proposal' ELSE c->'plan' END;
  PERFORM validate(e,x,b->'plan');
  IF op='propose' THEN b:=b||jsonb_build_object('proposal',x,'proposalId',k);
  ELSE b:=(b-'proposal'-'proposalId')||jsonb_build_object('plan',x); END IF;
 ELSIF topic IS NULL THEN RAISE EXCEPTION 'unknown topic';
 ELSIF op IN ('draft','verify','publish','correct') THEN
  lesson:=b->'lessons'->tid;
  status:=coalesce(lesson->>'status','Planned');
  IF op='draft' AND status IN ('Planned','Draft','Verified') AND words(c->'text') AND jsonb_typeof(coalesce(c->'steps','[]'))='array' AND NOT EXISTS(SELECT FROM jsonb_array_elements(c->'steps') WHERE NOT words(value)) THEN
    lesson:=jsonb_build_object('status','Draft','text',c->'text','steps',coalesce(c->'steps','[]'));
  ELSIF op='verify' AND status='Draft' AND words(c->'evidence') THEN lesson:=lesson||jsonb_build_object('status','Verified','evidence',c->'evidence');
  ELSIF op='publish' AND status='Verified' THEN lesson:=lesson||'{"status":"Published"}';
  ELSIF op='correct' AND status='Published' AND words(c->'reason') AND words(c->'evidence') AND words(c->'text') AND c->>'version'=coalesce(lesson->>'version','1') THEN
   IF NOT lesson?'version' THEN
    INSERT INTO daily35.edition(exam,topic,version,content,syllabus,reason) VALUES(e,tid,1,lesson,topic,'Legacy publication');
    lesson:=lesson||'{"version":1}';
   END IF;
   lesson:=lesson||jsonb_build_object('text',c->'text','evidence',c->'evidence','book',c->'book','steps','[]'::jsonb);
  ELSE RAISE EXCEPTION 'invalid publication transition'; END IF;
  IF op='draft' AND c?'book' THEN
   PERFORM check_book(c->'book',topic);
   lesson:=lesson||jsonb_build_object('book',c->'book');
  END IF;
  IF op IN ('publish','correct') THEN
   edition_no:=coalesce((lesson->>'version')::int,0)+1;
   IF lesson?'book' THEN
    PERFORM check_book(lesson->'book',topic);
    IF topic?'doc' AND NOT EXISTS(SELECT FROM public."SourceDocument" WHERE "examId"=e AND id=topic->>'doc' AND "pageCount">=(topic->>'to')::int AND "storageKey" IS NOT NULL AND "sourceType"='PDF') THEN RAISE EXCEPTION 'missing source'; END IF;
    lid:=lesson->>'readerId';
    IF lid IS NULL THEN
     uid:=gen_random_uuid()::text; lid:=gen_random_uuid()::text;
     INSERT INTO public."StudyUnit"(id,"examId",title,slug,"order") VALUES(uid,e,array_to_string(ARRAY(SELECT jsonb_array_elements_text(topic->'path')),' / '),uid,10000+r);
     INSERT INTO public."Lesson"(id,"unitId",title,slug,summary,content,"durationMinutes")
     VALUES(lid,uid,topic->>'title',lid,lesson#>>'{book,intro}',lesson->>'text',(SELECT sum((z->>'minutes')::int) FROM jsonb_array_elements(topic->'tasks') z WHERE z->>'kind' NOT IN ('review','simulation')));
     IF topic?'doc' THEN
      INSERT INTO public."SourceReference"(id,"documentId","lessonId","pageStart","pageEnd",label) VALUES(gen_random_uuid()::text,topic->>'doc',lid,(topic->>'from')::int,(topic->>'to')::int,topic->>'source');
     END IF;
    ELSE
     UPDATE public."Lesson" l SET summary=lesson#>>'{book,intro}',content=lesson->>'text' FROM public."StudyUnit" u WHERE l.id=lid AND l."unitId"=u.id AND u."examId"=e;
     IF NOT FOUND THEN RAISE EXCEPTION 'reader missing'; END IF;
    END IF;
    INSERT INTO public."StudyEntry"("examId",kind,key,payload) VALUES(e,'mastery',lid,(lesson->'book')||jsonb_build_object('edition',edition_no,'adaptiveTopic',tid))
      ON CONFLICT("examId",kind,key) DO UPDATE SET payload=excluded.payload,at=now();
    lesson:=lesson||jsonb_build_object('readerId',lid);
   END IF;
   lesson:=lesson||jsonb_build_object('version',edition_no);
   INSERT INTO daily35.edition(exam,topic,version,content,syllabus,reason) VALUES(e,tid,edition_no,lesson,topic,CASE WHEN op='correct' THEN c->>'reason' ELSE 'Published' END);
  END IF;
  b:=jsonb_set(b,ARRAY['lessons',tid],lesson);
 ELSE
  SELECT value INTO task FROM jsonb_array_elements(topic->'tasks') WHERE value->>'id'=c->>'task';
  IF op='progress' THEN
   IF task IS NULL OR (b->'lessons'->tid->>'status') IS DISTINCT FROM 'Published' OR (c->>'percent' ~ '^([1-9][0-9]?|100)$' AND c->>'actual' ~ '^[0-9]{1,4}$' AND (c->>'actual')::int<=1440) IS NOT TRUE THEN RAISE EXCEPTION 'invalid progress'; END IF;
   SELECT coalesce(max((z->>'percent')::int),0) INTO done FROM jsonb_array_elements(b->'events') z WHERE z->>'op'='progress' AND z->>'task'=c->>'task';
   IF done>=(c->>'percent')::int THEN RAISE EXCEPTION 'progress must increase'; END IF;
   IF EXISTS(SELECT FROM jsonb_array_elements(b#>'{plan,items}') i CROSS JOIN LATERAL jsonb_array_elements(i->'tasks') a WHERE ((topic->'needs') ? (i->>'id') OR (task->>'kind' IN ('review','simulation') AND i->>'id'=tid)) AND a->>'kind' NOT IN ('review','simulation') AND NOT EXISTS(SELECT FROM jsonb_array_elements(b->'events') z WHERE z->>'op'='progress' AND z->>'task'=a->>'id' AND z->>'percent'='100')) THEN RAISE EXCEPTION 'missing prerequisite'; END IF;
   IF task->>'kind' IN ('review','simulation') AND (task->>'date'>today OR (task->>'kind'='simulation' AND NOT EXISTS(SELECT FROM jsonb_array_elements(b#>'{plan,days}') d WHERE d->>'date'=today AND d->>'kind'='simulation'))) THEN RAISE EXCEPTION 'protected activity'; END IF;
  ELSIF op='assessment' THEN
   IF (words(c->'evidence') AND c->>'score' ~ '^([0-9]|[1-9][0-9]|100)$' AND c->>'kind' IN ('quiz','review','simulation')) IS NOT TRUE THEN RAISE EXCEPTION 'invalid assessment'; END IF;
  ELSIF op='faq' THEN
   IF (c->'confirmed'='true'::jsonb AND words(c->'question') AND words(c->'answer')) IS NOT TRUE THEN RAISE EXCEPTION 'unconfirmed FAQ'; END IF;
  ELSIF op='weak' THEN
   IF (words(c->'reason') AND jsonb_typeof(c->'active')='boolean') IS NOT TRUE THEN RAISE EXCEPTION 'invalid weakness'; END IF;
  ELSIF op='review' THEN
   IF (validday(c->>'date') AND c->>'date'<b#>>'{plan,exam}' AND words(c->'goal') AND c->>'minutes' ~ '^[1-9][0-9]{0,2}$' AND words(c->'id') AND c->>'id' ~ '^[a-z][a-z0-9_-]{0,63}$') IS NOT TRUE OR EXISTS(SELECT FROM jsonb_array_elements(b#>'{plan,items}') i CROSS JOIN LATERAL jsonb_array_elements(i->'tasks') a WHERE a->>'id'=c->>'id') THEN RAISE EXCEPTION 'invalid review'; END IF;
   SELECT ordinality-1 INTO done FROM jsonb_array_elements(b#>'{plan,items}') WITH ORDINALITY WHERE value->>'id'=tid;
   b:=jsonb_set(b,ARRAY['plan','items',done::text,'tasks'],(topic->'tasks')||jsonb_build_array(jsonb_build_object('id',c->>'id','date',c->>'date','goal',c->>'goal','minutes',(c->>'minutes')::int,'kind','review')));
  ELSE RAISE EXCEPTION 'unknown command'; END IF;
  b:=jsonb_set(b,'{events}',(b->'events')||jsonb_build_array(c||jsonb_build_object('at',today)));
 END IF;
 -- Mirror completed learning into the legacy lesson list without changing task weights.
 IF op IN ('progress','publish','correct','accept','review') THEN
  UPDATE public."Lesson" l SET completed=NOT EXISTS(
    SELECT FROM jsonb_array_elements(i->'tasks') a
    WHERE a->>'kind' NOT IN ('review','simulation')
      AND NOT EXISTS(SELECT FROM jsonb_array_elements(b->'events') z
       WHERE z->>'op'='progress' AND z->>'task'=a->>'id' AND z->>'percent'='100'))
  FROM jsonb_array_elements(b#>'{plan,items}') i,public."StudyUnit" u
  WHERE l.id=b->'lessons'->(i->>'id')->>'readerId' AND l."unitId"=u.id AND u."examId"=e
    AND (op='accept' OR i->>'id'=tid);
 END IF;
 UPDATE daily35.course SET body=b,rev=r+1 WHERE exam=e;
 INSERT INTO daily35.history(exam,request,rev,command) VALUES(e,k,r+1,c);
 RETURN r+1;
END $$;

ALTER TABLE medige_passkey ADD COLUMN rp text NOT NULL DEFAULT 'medige-git-ui-home-workspace-preview-arsha-ershadi.vercel.app' CHECK(rp IN ('medige-git-ui-home-workspace-preview-arsha-ershadi.vercel.app','medige.vercel.app'));
