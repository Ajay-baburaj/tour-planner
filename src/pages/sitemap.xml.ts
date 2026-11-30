import {published} from '../server/content';
import type {APIRoute} from 'astro';
export const GET:APIRoute=async({site})=>{
  const [journal,places,trips,campaigns]=await Promise.all([published('journal'),published('destinations'),published('packages'),published('campaigns')]);
  const routes=['/','/packages/','/destinations/','/kerala/','/taxi/','/houseboats/','/blog/','/about/','/services/','/testimonials/','/contact/','/credits/',
    ...places.map(place=>`/destinations/${place.slug}/`),
    ...trips.map(trip=>`/packages/${trip.slug}/`),
    ...journal.map(post=>`/blog/${post.slug}/`),
    ...campaigns.map(campaign=>`/lp/${campaign.slug}/`)];
  const urls=routes.map(path=>`<url><loc>${new URL(path,site).href}</loc></url>`).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,{headers:{'Content-Type':'application/xml; charset=utf-8'}});
};
