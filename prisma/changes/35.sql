CREATE SCHEMA daily35;
REVOKE ALL ON SCHEMA daily35 FROM PUBLIC;
CREATE ROLE medige_professor35 NOLOGIN;
CREATE TABLE daily35.course(
 exam text PRIMARY KEY REFERENCES public."Exam"(id) ON DELETE RESTRICT,
 enabled boolean NOT NULL DEFAULT false,
 rev integer NOT NULL DEFAULT 0,
 body jsonb NOT NULL DEFAULT '{"lessons":{},"events":[]}'
);
CREATE TABLE daily35.history(
 exam text REFERENCES daily35.course, request text, rev int NOT NULL,
 actor text NOT NULL DEFAULT session_user, stamp timestamptz NOT NULL DEFAULT clock_timestamp(),
 command jsonb NOT NULL, PRIMARY KEY(exam,request), UNIQUE(exam,rev)
);
CREATE FUNCTION daily35.read(e text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,daily35 AS $$
 SELECT body||jsonb_build_object('rev',rev,'today',(now() at time zone 'Europe/Rome')::date)
 FROM daily35.course WHERE exam=e AND enabled
$$;
CREATE FUNCTION daily35.validday(v text) RETURNS boolean LANGUAGE sql AS $$
 SELECT coalesce(v ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND v::date::text=v,false)
$$;
CREATE FUNCTION daily35.words(v jsonb) RETURNS boolean LANGUAGE sql AS $$
 SELECT coalesce(jsonb_typeof(v)='string' AND length(btrim(v#>>'{}'))>0,false)
$$;
CREATE FUNCTION daily35.validate(e text,p jsonb,oldplan jsonb) RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog,daily35 AS $$
DECLARE d jsonb; i jsonb; a jsonb; prev text:=''; seen text[]:='{}'; ids text[]:='{}'; prior jsonb;
BEGIN
 IF (validday(p->>'exam') AND jsonb_array_length(p->'days') BETWEEN 1 AND 2000 AND jsonb_array_length(p->'items') BETWEEN 1 AND 5000) IS NOT TRUE THEN RAISE EXCEPTION 'invalid calendar'; END IF;
 FOR d IN SELECT value FROM jsonb_array_elements(p->'days') LOOP
  IF (validday(d->>'date') AND d->>'date'>prev AND d->>'date'<p->>'exam' AND d->>'kind' IN ('learn','review','simulation','buffer') AND d->>'minutes' ~ '^[1-9][0-9]{0,3}$' AND (d->>'minutes')::int<=1440) IS NOT TRUE THEN RAISE EXCEPTION 'invalid day'; END IF;
  prev:=d->>'date';
 END LOOP;
 FOR i IN SELECT value FROM jsonb_array_elements(p->'items') LOOP
  IF (words(i->'id') AND i->>'id' ~ '^[a-z][a-z0-9_-]{0,63}$' AND i->>'id'<>ALL(seen) AND words(i->'title') AND jsonb_array_length(i->'path')>0 AND NOT EXISTS(SELECT FROM jsonb_array_elements(i->'path') WHERE NOT words(value))
  AND jsonb_typeof(i->'needs')='array' AND NOT EXISTS(SELECT FROM jsonb_array_elements(i->'needs') n WHERE NOT words(n) OR n#>>'{}'<>ALL(seen))
  AND jsonb_array_length(i->'tasks')>0 AND i->>'from' ~ '^[1-9][0-9]*$' AND i->>'to' ~ '^[1-9][0-9]*$' AND (i->>'to')::int >= (i->>'from')::int AND words(i->'source')) IS NOT TRUE THEN RAISE EXCEPTION 'invalid topic or prerequisite'; END IF;
  IF i ? 'doc' AND NOT EXISTS(SELECT FROM public."SourceDocument" WHERE id=i->>'doc' AND "examId"=e AND "sourceType"='PDF' AND "pageCount">=(i->>'to')::int AND "storageKey" IS NOT NULL) THEN RAISE EXCEPTION 'invalid document'; END IF;
  seen:=array_append(seen,i->>'id');
  SELECT value INTO prior FROM jsonb_array_elements(oldplan->'items') WHERE value->>'id'=i->>'id';
  IF prior IS NOT NULL AND prior-'tasks' IS DISTINCT FROM i-'tasks' THEN RAISE EXCEPTION 'preserve topic identity'; END IF;
  FOR a IN SELECT value FROM jsonb_array_elements(i->'tasks') LOOP
   IF (words(a->'id') AND a->>'id' ~ '^[a-z][a-z0-9_-]{0,63}$' AND a->>'id'<>ALL(ids) AND words(a->'goal') AND a->>'kind' IN ('section','objective','practice','review','simulation') AND validday(a->>'date') AND a->>'date'<p->>'exam' AND a->>'minutes' ~ '^[1-9][0-9]{0,3}$' AND (a->>'minutes')::int<=1440) IS NOT TRUE THEN RAISE EXCEPTION 'invalid task'; END IF;
   ids:=array_append(ids,a->>'id');
  END LOOP;
  IF NOT EXISTS(SELECT FROM jsonb_array_elements(i->'tasks') WHERE value->>'kind' IN ('section','objective','practice')) THEN RAISE EXCEPTION 'missing learning task'; END IF;
  IF EXISTS(SELECT FROM jsonb_array_elements(prior->'tasks') o WHERE NOT EXISTS(SELECT FROM jsonb_array_elements(i->'tasks') n WHERE n-'date'=o-'date')) THEN RAISE EXCEPTION 'preserve required work'; END IF;
 END LOOP;
 IF EXISTS(SELECT FROM jsonb_array_elements(oldplan->'items') o WHERE o->>'id'<>ALL(seen)) THEN RAISE EXCEPTION 'missing topic'; END IF;
 IF EXISTS(SELECT FROM jsonb_array_elements(oldplan->'days') o WHERE o->>'kind'='simulation' AND NOT (p->'days') @> jsonb_build_array(o)) THEN RAISE EXCEPTION 'protected simulation'; END IF;
END $$;
CREATE FUNCTION daily35.apply(e text,k text,v int,c jsonb) RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,daily35 AS $$
DECLARE b jsonb; r int; logrow daily35.history; op text:=c->>'op'; tid text:=c->>'topic'; topic jsonb; task jsonb; lesson jsonb; status text; x jsonb; today text:=(now() at time zone 'Europe/Rome')::date::text; done int; 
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
 ELSIF op IN ('draft','verify','publish') THEN
  lesson:=b->'lessons'->tid;
  status:=coalesce(lesson->>'status','Planned');
  IF op='draft' AND status IN ('Planned','Draft','Verified') AND words(c->'text') AND jsonb_typeof(coalesce(c->'steps','[]'))='array' AND NOT EXISTS(SELECT FROM jsonb_array_elements(c->'steps') WHERE NOT words(value)) THEN
    lesson:=jsonb_build_object('status','Draft','text',c->'text','steps',coalesce(c->'steps','[]'));
  ELSIF op='verify' AND status='Draft' AND words(c->'evidence') THEN lesson:=lesson||jsonb_build_object('status','Verified','evidence',c->'evidence');
  ELSIF op='publish' AND status='Verified' THEN lesson:=lesson||'{"status":"Published"}';
  ELSE RAISE EXCEPTION 'invalid publication transition'; END IF;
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
 UPDATE daily35.course SET body=b,rev=r+1 WHERE exam=e;
 INSERT INTO daily35.history(exam,request,rev,command) VALUES(e,k,r+1,c);
 RETURN r+1;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA daily35 FROM PUBLIC;
GRANT USAGE ON SCHEMA daily35 TO medige_professor35;
GRANT EXECUTE ON FUNCTION daily35.read(text),daily35.apply(text,text,int,jsonb) TO medige_professor35;

