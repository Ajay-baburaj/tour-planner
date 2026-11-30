import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = process.env.GCLOUD_PROJECT || 'demo-tour-cms';
assert.match(projectId, /^demo-/);
for (const service of ['FIREBASE_AUTH_EMULATOR_HOST','FIRESTORE_EMULATOR_HOST']) {
  assert.match(process.env[service] ?? '', /^(?:127\.0\.0\.1|localhost):\d+$/, `${service} must point to a local emulator.`);
}
const base = 'http://127.0.0.1:4329';
const app = initializeApp({projectId});
const auth = getAuth(app);
const db = getFirestore(app);
const server = spawn(process.execPath,['dist/server/entry.mjs'],{
  stdio:'inherit',env:{...process.env, HOST:'127.0.0.1',PORT:'4329',
    TOUR_FIREBASE_PROJECT_ID:projectId,TOUR_FIREBASE_WEB_API_KEY:'test-only'},
});

const get = (path,cookie='') => fetch(base+path,{headers:cookie?{cookie}:{},redirect:'manual'});
const post = (path,data,cookie='',origin=base) => fetch(base+path,{
  method:'POST',redirect:'manual',headers:{origin,...(cookie?{cookie}:{})},body:new URLSearchParams(data),
});
const source = async (file,index=0) => JSON.parse(await readFile(`src/data/${file}.json`,'utf8'))[index];
const save = (section,id,record,action,revision,cookie,origin=base) => {
  const fields = Object.fromEntries(Object.entries(record).map(([key,value])=>[
    `field:${key}`,typeof value==='boolean'?(value?'yes':''):Array.isArray(value)?JSON.stringify(value):String(value),
  ]));
  return post(`/admin/content/${section}/?record=${id}`,{...fields,action,revision:String(revision)},cookie,origin);
};
const expectStatus = async (reply,status) => {
  assert.equal(reply.status,status,await reply.clone().text());
  return reply;
};

try {
  let ready=false;
  for(let attempt=0;attempt<40;attempt++){
    try {ready=(await get('/admin/')).ok; if(ready) break;} catch {}
    await delay(200);
  }
  assert.ok(ready,'Astro server did not start');
  const password='emulator-only-password';
  const admin=await auth.createUser({email:'admin@example.test',password,emailVerified:true});
  await auth.setCustomUserClaims(admin.uid,{admin:true});
  await auth.createUser({email:'editor@example.test',password,emailVerified:true});
  const route='/admin/content/packages/?record=tea-and-tides';
  const trip=await source('packages');
  await expectStatus(await get(route),303);
  await expectStatus(await save('packages',trip.slug,trip,'publish',0,''),401);
  await expectStatus(await post('/admin/',{action:'login',email:'editor@example.test',password}),401);
  const login=await expectStatus(await post('/admin/',{action:'login',email:'admin@example.test',password}),303);
  assert.match(login.headers.get('set-cookie') ?? '', /HttpOnly/i);
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const editor=await expectStatus(await get(route,cookie),200);
  assert.equal(editor.headers.get('cache-control'),'private, no-store');
  assert.match(await editor.text(), /Save draft/);
  await expectStatus(await save('packages',trip.slug,trip,'publish',0,cookie,'http://foreign.test'),403);
  await expectStatus(await save('packages',trip.slug,{...trip,price:0},'publish',0,cookie),400);
  await expectStatus(await save('packages',trip.slug,{...trip,price:45750},'draft',0,cookie),303);
  assert.match(await (await get(route,cookie)).text(),/value="45750"/);
  assert.doesNotMatch(await (await get('/packages/tea-and-tides/')).text(), /45,750/);
  await expectStatus(await save('packages',trip.slug,{...trip,price:45750},'publish',1,cookie),303);
  await expectStatus(await save('packages',trip.slug,trip,'publish',1,cookie),400);
  for (const path of ['/','/packages/','/packages/tea-and-tides/','/packages/itinerary/tea-and-tides/']) {
    assert.match(await (await expectStatus(await get(path),200)).text(),/45,750|data-price="45750"/,path);
  }
  const newTrip={...trip,slug:'editor-test-trip',title:'Editor test trip'};
  await expectStatus(await save('packages',newTrip.slug,newTrip,'draft',0,cookie),303);
  await expectStatus(await get('/packages/editor-test-trip/'),404);
  await expectStatus(await save('packages',newTrip.slug,newTrip,'publish',1,cookie),303);
  await expectStatus(await get('/packages/editor-test-trip/'),200);
  assert.match(await (await get('/sitemap.xml')).text(),/packages\/editor-test-trip\//);
  const modules=[
    ['destinations','munnar',{...await source('destinations'),name:'Munnar Test'},'/destinations/munnar/','Munnar Test'],
    ['vehicles','vehicle-1',{...await source('vehicles'),model:'Test Sedan'},'/taxi/','Test Sedan'],
    ['houseboats','boat-1',{...await source('houseboats'),name:'Test Houseboat'},'/houseboats/','Test Houseboat'],
    ['campaigns','kerala-honeymoon',{...await source('campaigns'),headline:'Published campaign test'},'/lp/kerala-honeymoon/','Published campaign test'],
    ['reviews','review-1',{...await source('reviews'),text:'Published traveller story test'},'/testimonials/','Published traveller story test'],
    ['settings','business',{name:'Test Journeys',location:'Kochi, Kerala',phone:'+914841234567',whatsapp:'',email:'',address:'',hours:'',mapQuery:'Kochi, Kerala',socials:[]},'/contact/','Test Journeys'],
    ['homepage','home',{eyebrow:'Kochi travel',title:'Published homepage test',accent:'at a slower pace',
      summary:'Visit Kerala at a slower pace.',poster:'hero',posterAlt:'Kerala backwaters',
      featuredDestinations:['munnar'],featuredPackages:[trip.slug],films:[{file:'backwaters',name:'Backwaters',caption:'Alleppey',coords:''}],
      offerPackage:trip.slug,offerEnds:'2027-03-31T23:59:59+05:30',showOffer:false},'/','Published homepage test'],
    ['journal','new-test-guide',{slug:'new-test-guide',title:'Published guide test',summary:'Summer days in Munnar',category:'Hills',photo:'tea',
      alt:'A tea estate in Kerala',destination:'munnar',minutes:3,order:0,body:'## A new heading\n\nA short guide to the hills.'},'/blog/new-test-guide/','Published guide test'],
  ];
  for (const [section,id,record,path,marker] of modules) {
    const sectionUrl = `/admin/content/${section}/`;
    await expectStatus(await get(sectionUrl,cookie),200);
    await expectStatus(await save(section,id,record,'draft',0,cookie),303);
    assert.doesNotMatch(await (await get(path)).text(), new RegExp(marker), `Draft leaked on ${path}`);
    await expectStatus(await save(section,id,record,'publish',1,cookie),303);
    assert.match(await (await expectStatus(await get(path),200)).text(), new RegExp(marker));
  }
  const honeymoons={action:'save-category',key:'Honeymoon',revision:JSON.stringify(['Honeymoon',80,true]),label:'Couples escapes',order:'48',active:'yes'};
  await expectStatus(await post('/admin/',honeymoons,cookie),303);
  assert.match(await (await get('/packages/?theme=Honeymoon')).text(), /<option value="Honeymoon">Couples escapes<\/option>/);
  await expectStatus(await post('/admin/',{action:'save-category',label:'Birdwatching',order:'90',active:'yes'},cookie),303);
  assert.match(await (await get('/')).text(), /Birdwatching/);
  await expectStatus(await post('/admin/',{...honeymoons,revision:JSON.stringify(['Couples escapes',48,true]),active:''},cookie),303);
  assert.doesNotMatch(await (await get('/packages/')).text(), /<option value="Honeymoon">/);
  assert.match(await (await get('/packages/?theme=Honeymoon')).text(), /<option value="Honeymoon">Couples escapes<\/option>/);
  await expectStatus(await get('/packages/tea-and-tides/'),200);
  await expectStatus(await save('homepage','home',{...modules[6][2],featuredPackages:['missing-trip']},'publish',2,cookie),400);
  assert.equal((await db.collection('adminAudit').get()).size,23);
  await expectStatus(await post('/admin/',{action:'logout'},cookie),303);
  assert.match((await get('/')).headers.get('cache-control') ?? '', /s-maxage=300/);
  assert.match((await get('/packages/')).headers.get('cache-control') ?? '', /s-maxage=30/);
  assert.doesNotMatch((await get('/packages/?theme=Honeymoon')).headers.get('cache-control') ?? '', /s-maxage/);
  const sitemap=await (await get('/sitemap.xml')).text();
  const routes=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match=>new URL(match[1]).pathname);
  assert.ok(routes.length>=60);
  for (const path of routes) await expectStatus(await get(path),200);
  for (const path of ['/mark.svg','/images/hero-720.webp','/films/backwaters.mp4']) await expectStatus(await get(path),200);
  console.log(`Verified ${routes.length} sitemap routes, media, cache boundaries, sign-in, permissions, and draft/publish across all CMS sections.`);
} finally {
  server.kill();
}
