import { z } from 'astro/zod';
import { getCollection } from 'astro:content';
import { site } from '../site.config';
import packages from '../data/packages.json';
import destinations from '../data/destinations.json';
import vehicles from '../data/vehicles.json';
import houseboats from '../data/houseboats.json';
import campaigns from '../data/campaigns.json';
import reviews from '../data/reviews.json';

const text = z.string().trim().min(1).max(6000);
const name = text.max(160);
const short = z.string().trim().max(160);
export const slugSchema = z.string().max(96).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const assets = ['hero', ...Object.keys(import.meta.glob('/public/images/*-960.webp')).map(path => path.split('/').at(-1)!.replace('-960.webp', ''))];
const image = z.string().refine(value => assets.includes(value), 'Choose an existing image key.');
const number = z.number().int().min(0).max(10_000_000);
const entries = z.array(z.object({title:name, text})).max(60);
const names = z.array(name).max(60);
const slugs = z.array(slugSchema).max(60);
const price = number.min(1);

const phone = z.string().trim().regex(/^$|^\+?[0-9][0-9 ()-]{6,24}$/);
const httpsLink = z.url({protocol:/^https$/});
export const schemas = {
  journal:z.object({slug:slugSchema,title:name,summary:text,category:name,photo:image,alt:name,destination:slugSchema,
    minutes:number.min(1).max(120),order:number,body:z.string().trim().min(1).max(12000)}),
  settings:z.object({name,location:name,phone,whatsapp:phone,email:z.union([z.email(),z.literal('')]),address:short,hours:short,mapQuery:name,
    socials:z.array(z.object({label:name,url:httpsLink})).max(12)}),
  packages: z.object({slug:slugSchema, title:name, route:names.min(1), places:names.min(1), theme:name,
    region:z.enum(['Kerala','Domestic','International']), days:number.min(1).max(60), price, badge:short,
    summary:text, highlights:names, images:z.array(image).min(1).max(12), itinerary:entries.min(1),
    popularity:number, months:z.array(number.min(1).max(12)).min(1).max(12), maxGuests:number.min(1).max(60),
  }).refine(value => value.route.length === value.places.length, {message:'Route and places must have the same number of entries.'})
    .refine(value => value.itinerary.length === value.days, {message:'Itinerary entries must match the number of days.'}),
  destinations: z.object({slug:slugSchema, name, malayalam:short, region:name, image, km:number, season:name, summary:text,
    attractions:entries, stay:text, lat:z.number().min(-90).max(90), lon:z.number().min(-180).max(180)}),
  vehicles: z.object({model:name, category:name, image, seats:number.min(1), bags:number, ac:z.boolean(), day:price,
    km:price, minimum:number, bata:number, popular:z.boolean()}),
  houseboats: z.object({name, type:name, base:name, image, bedrooms:number, guests:number.min(1).max(60),
    price, cruises:names.min(1), description:text}),
  campaigns: z.object({slug:slugSchema, label:name, headline:name, summary:text, price, unit:name, image,
    tripIds:slugs, include:names, faq:z.array(z.tuple([name,text])).max(30)}),
  reviews: z.object({trip:slugSchema, title:name, image, rating:number.min(1).max(5), text, tag:name}),
  homepage: z.object({eyebrow:name, title:name, accent:name, summary:text, poster:image, posterAlt:name,
    featuredDestinations:slugs.min(1).max(6), featuredPackages:slugs.min(1).max(6),
    films:z.array(z.object({file:z.enum(['backwaters','tea-country','houseboat']),name,caption:name,coords:short})).min(1).max(3)
      .refine(films => new Set(films.map(film => film.file)).size === films.length, 'Film keys must be unique.'),
    offerPackage:slugSchema, offerEnds:z.iso.datetime({offset:true}), showOffer:z.boolean()}),
};

export type Section = keyof typeof schemas;
export type Content<K extends Section> = z.infer<(typeof schemas)[K]>;
export const sectionLabels: Record<Section,string> = {
  journal:'Travel journal', settings:'Business and contact settings',
  packages:'Packages and prices', destinations:'Destinations', vehicles:'Taxi fleet', houseboats:'Houseboats',
  campaigns:'Campaign pages', reviews:'Traveller stories', homepage:'Homepage',
};

const home = {
  eyebrow:'Private journeys across Kerala', title:'Kerala,', accent:'at its own pace.',
  summary:'Tea country at first light. A night on the backwaters. Private journeys from Kochi, built around the way you like to travel.',
  poster:'hero', posterAlt:'A timber boat glides past coconut palms on the Alleppey backwaters',
  featuredDestinations:['munnar','alleppey','varkala'], featuredPackages:packages.slice(0,3).map(trip=>trip.slug),
  films:[
    {file:'backwaters', name:'Backwaters', caption:'Alleppey Backwaters', coords:'09°30′ N · 76°20′ E'},
    {file:'tea-country', name:'Tea Country', caption:'Munnar, Western Ghats', coords:'10°05′ N · 77°03′ E'},
    {file:'houseboat', name:'Houseboat', caption:'Alleppey Houseboats', coords:'09°30′ N · 76°20′ E'},
  ],
  offerPackage:'tea-and-tides', offerEnds:'2027-03-31T23:59:59+05:30', showOffer:true,
};

const keyed = <T>(values:T[], key:(item:T,index:number)=>string) => Object.fromEntries(values.map((item,index)=>[key(item,index),item]));
export const singleRecord: Partial<Record<Section,string>> = {homepage:'home',settings:'business'};

const seeds: { [K in Section]: Record<string,Content<K>> } = {
  settings:{business:schemas.settings.parse(site)}, journal:{},
  packages:keyed(packages, item=>item.slug) as Record<string,Content<'packages'>>,
  destinations:keyed(destinations,item=>item.slug),
  vehicles:keyed(vehicles,(_,index)=>`vehicle-${index+1}`),
  houseboats:keyed(houseboats,(_,index)=>`boat-${index+1}`),
  campaigns:keyed(campaigns,item=>item.slug) as Record<string,Content<'campaigns'>>,
  reviews:keyed(reviews,(_,index)=>`review-${index+1}`),
  homepage:{home:schemas.homepage.parse(home)},
};
let journalDefaults: Promise<Record<string,Content<'journal'>>> | undefined;

export async function defaultsFor<K extends Section>(section:K): Promise<Record<string,Content<K>>> {
  if (section !== 'journal') return seeds[section];
  journalDefaults ??= getCollection('blog').then(articles => keyed(articles.map(article => schemas.journal.parse({
    ...article.data, slug:article.id, body:article.body,
  })), article => article.slug)).catch(error=>{ journalDefaults=undefined; throw error; });
  return await journalDefaults as Record<string,Content<K>>;
}

export const isSection = (key: string): key is Section => Object.hasOwn(schemas,key);
