import { site as defaults, whatsappLink } from '../site.config';
import { listPublished } from './content';

export async function siteSettings() {
  const { business } = await listPublished('settings');
  return {
    ...defaults,
    ...business,
    formspree: process.env.PUBLIC_FORMSPREE_ENDPOINT || defaults.formspree,
    newsletter: process.env.PUBLIC_NEWSLETTER_ENDPOINT || defaults.newsletter,
  };
}

export const siteWhatsApp = (site: {whatsapp:string}) => (message:string) => whatsappLink(site.whatsapp,message);
