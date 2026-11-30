import { firebaseServer } from './firebase';

export type Category = { key: string; label: string; order: number; active: boolean };
const labels = ['Adventure', 'Ayurveda', 'Backwater', 'Beach', 'Cultural', 'Family', 'Hill Station', 'Honeymoon', 'Pilgrimage', 'Wildlife'];
const defaults = labels.map((label, order): Category => ({ key: label, label, order: (order + 1) * 10, active: true }));
const categoryDocument = () => firebaseServer().db.doc('siteContent/packageCategories');
const sort = (categories: Category[]) => categories.slice().sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
let cache: { categories: Category[]; expires: number } | undefined;
let pending: Promise<Category[]> | undefined;

export async function readCategories({ fresh = false } = {}): Promise<Category[]> {
  if (!process.env.TOUR_FIREBASE_PROJECT_ID) return sort(defaults);
  const read = async () => {
    const document = await categoryDocument().get();
    return sort(document.exists ? document.get('items') as Category[] : defaults);
  };
  if (fresh) return read();
  if (cache && cache.expires > Date.now()) return cache.categories;
  pending ??= read().then(categories => {
    cache = { categories, expires: Date.now() + 20_000 };
    return categories;
  }).catch(error => {
    console.error('Package categories are temporarily unavailable.', error instanceof Error ? error.message : 'Unknown error');
    return cache?.categories ?? sort(defaults);
  }).finally(() => { pending = undefined; });
  return pending;
}

export class CategoryError extends Error {}

export async function saveCategory(form: FormData, actor: string) {
  const key = String(form.get('key') ?? '').trim();
  const label = String(form.get('label') ?? '').trim();
  const orderValue = String(form.get('order') ?? '');
  const order = Number(orderValue);
  if (label.length < 2 || label.length > 60 || /[\p{C}]/u.test(label)) {
    throw new CategoryError('Enter a category name with 2 to 60 visible characters.');
  }
  if (!/^\d{1,4}$/.test(orderValue)) {
    throw new CategoryError('Enter a display order between 0 and 9999.');
  }
  const active = form.get('active') === 'yes';
  const newKey = 'custom-' + globalThis.crypto.randomUUID();
  const ref = categoryDocument();
  const db = firebaseServer().db;
  await db.runTransaction(async tx => {
    const current = await tx.get(ref);
    const items = current.exists ? current.get('items') as Category[] : defaults;
    const old = items.find(category => category.key === key);
    if (key && !old) throw new CategoryError('This category no longer exists.');
    if (!key && items.length >= 100) throw new CategoryError('The category limit is 100.');
    if (items.some(category => category.key !== key && category.label.normalize('NFKC').toLowerCase() === label.normalize('NFKC').toLowerCase())) {
      throw new CategoryError('A category already uses that name.');
    }
    const revision = String(form.get('revision') ?? '');
    if (old && revision !== categoryRevision(old)) throw new CategoryError('Someone edited this category. Reload and try again.');
    const next = { key: old?.key ?? newKey, label, order, active };
    tx.set(ref, { items: [...items.filter(category => category.key !== key), next] });
    const log = db.collection('adminAudit').doc();
    tx.create(log, { actor, collection: 'packageCategories', action: old ? 'update' : 'create', key: next.key, before: old ?? null, after: next, at: new Date() });
  });
  cache = undefined;
}

export const categoryRevision = (category: Category) => JSON.stringify([category.label, category.order, category.active]);
