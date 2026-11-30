import { firebaseServer } from './firebase';
import { readCategories } from './categories';
import { schemas, defaultsFor, singleRecord, slugSchema, type Content, type Section } from './content-schema';

type RecordState<K extends Section> = { published?: Content<K>; draft?: Content<K>; revision: number };
class ContentError extends Error {}
export { ContentError };
const cache = new Map<Section, {expires:number; values: Record<string,unknown>}>();
const pending = new Map<Section, Promise<Record<string,unknown>>>();

const collection = (section: Section) => firebaseServer().db.collection(`cms_${section}`);
const decode = <K extends Section>(section:K, value: unknown) =>
  typeof value === 'string' ? schemas[section].parse(JSON.parse(value)) as Content<K> : undefined;

export async function listPublished<K extends Section>(section:K): Promise<Record<string,Content<K>>> {
  if (!process.env.TOUR_FIREBASE_PROJECT_ID) return defaultsFor(section);
  const cached = cache.get(section);
  if (cached && cached.expires > Date.now()) return cached.values as Record<string,Content<K>>;
  const reading = pending.get(section) ?? (async () => {
    const docs = await collection(section).where('isPublished','==',true).get();
    const values = {...await defaultsFor(section)};
    for (const doc of docs.docs) {
      const value = decode(section,doc.get('published'));
      if (value) Object.defineProperty(values,doc.id,{value, enumerable:true, configurable:true, writable:true});
    }
    cache.set(section,{expires:Date.now()+20_000,values});
    return values;
  })().finally(()=>pending.delete(section));
  pending.set(section,reading);
  return await reading as Record<string,Content<K>>;
}

export const published = async <K extends Section>(section:K) => Object.values(await listPublished(section)) as Content<K>[];

export async function editorRecords<K extends Section>(section:K): Promise<Map<string,RecordState<K>>> {
  const seeds = await defaultsFor(section);
  const records = new Map<string,RecordState<K>>(Object.entries(seeds).map(([id,published])=>[id,{published,revision:0}] as const));
  const docs = await collection(section).get();
  for (const doc of docs.docs) records.set(doc.id, {
    draft:decode(section,doc.get('draft')), published:decode(section,doc.get('published')) ?? seeds[doc.id],
    revision:doc.get('revision'),
  });
  return records;
}

export async function writeContent<K extends Section>(section:K,id:string,form:FormData,actor:string) {
  if (!slugSchema.safeParse(id).success || (singleRecord[section] && id!==singleRecord[section]) || Object.hasOwn(Object.prototype,id)) throw new ContentError('Use a valid record ID.');
  const raw = form.get('payload');
  if (typeof raw !== 'string' || Buffer.byteLength(raw,'utf8') > 80_000) throw new ContentError('Content is too large or missing.');
  let input:unknown;
  try { input = JSON.parse(raw); } catch { throw new ContentError('Check the structured fields for invalid JSON.'); }
  const result = schemas[section].safeParse(input);
  if (!result.success) throw new ContentError(result.error.issues.map(issue=>`${issue.path.join('.') || 'Content'}: ${issue.message}`).slice(0,8).join(' · '));
  const value = result.data as Content<K>;
  if ('slug' in value && value.slug!==id) throw new ContentError('The slug must match the record ID. Published URLs stay stable.');
  const action = form.get('action');
  if (action!=='draft' && action!=='publish') throw new ContentError('Choose Save draft or Publish.');
  const expected = String(form.get('revision'));
  if (!/^\d{1,10}$/.test(expected)) throw new ContentError('Reload the editor before saving.');
  if (action==='publish') {
    const check = (keys:string[], bank:Record<string,unknown>, field:string) => {
      const missing = keys.filter(key=>!Object.hasOwn(bank,key));
      if (missing.length) throw new ContentError(`Unknown ${field}: ${missing.join(', ')}.`);
    };
    if ('featuredPackages' in value) {
      check([...value.featuredPackages,value.offerPackage],await listPublished('packages'),'packages');
      check(value.featuredDestinations,await listPublished('destinations'),'destinations');
    }
    if ('destination' in value) check([value.destination],await listPublished('destinations'),'destination');
    if ('tripIds' in value) check(value.tripIds,await listPublished('packages'),'packages');
    if ('trip' in value) check([value.trip],await listPublished('packages'),'package');
    if ('theme' in value && !(await readCategories({fresh:true})).some(category=>category.key===value.theme)) {
      throw new ContentError('Choose an existing category key from the category dashboard.');
    }
  }
  const seeds = await defaultsFor(section);
  const db=firebaseServer().db;
  await db.runTransaction(async tx=>{
    const ref=collection(section).doc(id);
    const record=await tx.get(ref);
    const revision=record.get('revision') ?? 0;
    if (Number(expected)!==revision) throw new ContentError('This record changed. Reload before saving.');
    const payload=JSON.stringify(value);
    tx.set(ref,{draft:payload,revision:revision+1,updatedAt:new Date(),updatedBy:actor,
      ...(action==='publish' ? {published:payload,isPublished:true,publishedAt:new Date()} : {})},{merge:true});
    tx.create(db.collection('adminAudit').doc(),{actor,collection:section,key:id,action,at:new Date(),revision:revision+1,
      before:record.get(action==='publish'?'published':'draft') ?? (Object.hasOwn(seeds,id) ? JSON.stringify(seeds[id]) : null),after:payload});
  });
  const olderRead = pending.get(section);
  if (olderRead) await olderRead.catch(()=>{});
  cache.delete(section);
}
